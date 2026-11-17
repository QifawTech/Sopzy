"""Road-distance routing for one-rider multi-store trips.

Primary provider is OSRM (public demo by default, override with
OSRM_BASE_URL for a self-hosted instance). If GOOGLE_MAPS_API_KEY is set,
Google Distance Matrix is preferred for matrices and Routes API for
point-to-point ETAs. If neither is available we fall back to Haversine
distance with a 25 km/h city-speed estimate so checkout never blocks on a
routing outage.
"""

from __future__ import annotations

import itertools
import math
import time
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import get_settings

_CACHE: dict[str, tuple[float, Any]] = {}
_CACHE_TTL = 600.0
_CACHE_CAP = 128


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lng / 2) ** 2
    )
    return 2 * radius * math.asin(math.sqrt(a))


def _cache_get(key: str) -> Any | None:
    hit = _CACHE.get(key)
    if hit is None:
        return None
    exp, value = hit
    if time.monotonic() > exp:
        _CACHE.pop(key, None)
        return None
    return value


def _cache_set(key: str, value: Any) -> None:
    while len(_CACHE) >= _CACHE_CAP:
        _CACHE.pop(next(iter(_CACHE)), None)
    _CACHE[key] = (time.monotonic() + _CACHE_TTL, value)


def _coord_key(points: list[tuple[float, float]]) -> str:
    return "|".join(f"{lat:.5f},{lng:.5f}" for lat, lng in points)


def _haversine_matrix(points: list[tuple[float, float]]) -> tuple[list[list[float]], list[list[float]], str]:
    distances: list[list[float]] = []
    durations: list[list[float]] = []
    for lat1, lng1 in points:
        drow: list[float] = []
        trow: list[float] = []
        for lat2, lng2 in points:
            km = haversine_km(lat1, lng1, lat2, lng2)
            drow.append(round(km * 1000, 1))
            trow.append(round((km / 25.0) * 3600, 1))
        distances.append(drow)
        durations.append(trow)
    return distances, durations, "haversine"


async def _osrm_matrix(points: list[tuple[float, float]]) -> tuple[list[list[float]], list[list[float]], str]:
    settings = get_settings()
    base = (getattr(settings, "osrm_base_url", "") or "https://router.project-osrm.org").rstrip("/")
    coords = ";".join(f"{lng:.6f},{lat:.6f}" for lat, lng in points)
    url = f"{base}/table/v1/driving/{coords}"
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.get(
            url,
            params={"annotations": "distance,duration"},
            headers={"User-Agent": "Sopzy/1.0"},
        )
    if response.status_code != 200:
        raise RuntimeError(f"OSRM {response.status_code}")
    body = response.json()
    distances = body.get("distances")
    durations = body.get("durations")
    if not distances or not durations:
        raise RuntimeError("OSRM matrix empty")
    return distances, durations, "osrm"


async def _google_matrix(points: list[tuple[float, float]]) -> tuple[list[list[float]], list[list[float]], str]:
    settings = get_settings()
    key = getattr(settings, "google_maps_api_key", "") or ""
    if not key:
        raise RuntimeError("Google key missing")
    coords = "|".join(f"{lat:.6f},{lng:.6f}" for lat, lng in points)
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.get(
            "https://maps.googleapis.com/maps/api/distancematrix/json",
            params={
                "origins": coords,
                "destinations": coords,
                "mode": "driving",
                "key": key,
            },
        )
    if response.status_code != 200:
        raise RuntimeError(f"Google {response.status_code}")
    body = response.json()
    if body.get("status") != "OK":
        raise RuntimeError(f"Google {body.get('status')}")
    rows = body.get("rows") or []
    distances: list[list[float]] = []
    durations: list[list[float]] = []
    for row in rows:
        drow: list[float] = []
        trow: list[float] = []
        for element in row.get("elements") or []:
            if element.get("status") != "OK":
                raise RuntimeError("Google element not OK")
            drow.append(float(element["distance"]["value"]))
            trow.append(float(element["duration"]["value"]))
        distances.append(drow)
        durations.append(trow)
    if len(distances) != len(points):
        raise RuntimeError("Google matrix shape")
    return distances, durations, "google"


async def road_matrix(points: list[tuple[float, float]]) -> tuple[list[list[float]], list[list[float]], str]:
    """Distance (metres) + duration (seconds) matrix between all points."""
    if len(points) < 2:
        return [[0.0]], [[0.0]], "haversine"
    key = _coord_key(points)
    cached = _cache_get(key)
    if cached is not None:
        return cached
    result: tuple[list[list[float]], list[list[float]], str] | None = None
    settings = get_settings()
    if getattr(settings, "google_maps_api_key", ""):
        try:
            result = await _google_matrix(points)
        except Exception:
            result = None
    if result is None:
        try:
            result = await _osrm_matrix(points)
        except Exception:
            result = None
    if result is None:
        result = _haversine_matrix(points)
    _cache_set(key, result)
    return result


@dataclass
class PointEta:
    distance_km: float
    duration_min: float
    provider: str


async def _google_point_route(
    origin: tuple[float, float], destination: tuple[float, float]
) -> PointEta:
    key = getattr(get_settings(), "google_maps_api_key", "") or ""
    if not key:
        raise RuntimeError("Google key missing")
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.post(
            "https://routes.googleapis.com/directions/v2:computeRoutes",
            headers={
                "Content-Type": "application/json",
                "X-Goog-Api-Key": key,
                "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
            },
            json={
                "origin": {
                    "location": {
                        "latLng": {
                            "latitude": origin[0],
                            "longitude": origin[1],
                        }
                    }
                },
                "destination": {
                    "location": {
                        "latLng": {
                            "latitude": destination[0],
                            "longitude": destination[1],
                        }
                    }
                },
                "travelMode": "DRIVE",
                "routingPreference": "TRAFFIC_AWARE",
                "computeAlternativeRoutes": False,
                "units": "METRIC",
            },
        )
    if response.status_code != 200:
        raise RuntimeError(f"Google Routes {response.status_code}")
    routes = response.json().get("routes") or []
    if not routes:
        raise RuntimeError("Google Routes empty")
    route = routes[0]
    duration_raw = str(route.get("duration") or "").strip()
    if duration_raw.endswith("s"):
        duration_raw = duration_raw[:-1]
    if not duration_raw:
        raise RuntimeError("Google Routes duration")
    return PointEta(
        distance_km=round(float(route["distanceMeters"]) / 1000.0, 2),
        duration_min=round(float(duration_raw) / 60.0, 1),
        provider="google",
    )


async def _osrm_point_route(
    origin: tuple[float, float], destination: tuple[float, float]
) -> PointEta:
    base = (
        getattr(get_settings(), "osrm_base_url", "")
        or "https://router.project-osrm.org"
    ).rstrip("/")
    url = (
        f"{base}/route/v1/driving/"
        f"{origin[1]:.6f},{origin[0]:.6f};"
        f"{destination[1]:.6f},{destination[0]:.6f}"
    )
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.get(
            url,
            params={"overview": "false"},
            headers={"User-Agent": "Sopzy/1.0"},
        )
    if response.status_code != 200:
        raise RuntimeError(f"OSRM {response.status_code}")
    body = response.json()
    if body.get("code") != "Ok":
        raise RuntimeError(f"OSRM {body.get('code')}")
    routes = body.get("routes") or []
    if not routes:
        raise RuntimeError("OSRM route empty")
    route = routes[0]
    return PointEta(
        distance_km=round(float(route["distance"]) / 1000.0, 2),
        duration_min=round(float(route["duration"]) / 60.0, 1),
        provider="osrm",
    )


async def point_eta(
    origin_lat: float,
    origin_lng: float,
    dest_lat: float,
    dest_lng: float,
) -> PointEta:
    origin = (float(origin_lat), float(origin_lng))
    destination = (float(dest_lat), float(dest_lng))
    if getattr(get_settings(), "google_maps_api_key", ""):
        try:
            return await _google_point_route(origin, destination)
        except Exception:
            pass
    try:
        return await _osrm_point_route(origin, destination)
    except Exception:
        pass
    distance = haversine_km(origin[0], origin[1], destination[0], destination[1])
    return PointEta(
        distance_km=round(distance, 2),
        duration_min=round((distance / 25.0) * 60.0, 1),
        provider="haversine",
    )


@dataclass
class PointGeometry:
    points: list[tuple[float, float]]
    distance_km: float
    duration_min: float
    provider: str


_GEO_CACHE: dict[str, tuple[float, PointGeometry]] = {}
_GEO_CACHE_TTL = 15.0
_GEO_CACHE_CAP = 64


async def _osrm_geometry(
    origin: tuple[float, float], destination: tuple[float, float]
) -> PointGeometry:
    base = (
        getattr(get_settings(), "osrm_base_url", "")
        or "https://router.project-osrm.org"
    ).rstrip("/")
    url = (
        f"{base}/route/v1/driving/"
        f"{origin[1]:.6f},{origin[0]:.6f};"
        f"{destination[1]:.6f},{destination[0]:.6f}"
    )
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.get(
            url,
            params={"overview": "full", "geometries": "geojson"},
            headers={"User-Agent": "Sopzy/1.0"},
        )
    if response.status_code != 200:
        raise RuntimeError(f"OSRM {response.status_code}")
    body = response.json()
    if body.get("code") != "Ok":
        raise RuntimeError(f"OSRM {body.get('code')}")
    routes = body.get("routes") or []
    if not routes:
        raise RuntimeError("OSRM route empty")
    route = routes[0]
    coords = (route.get("geometry") or {}).get("coordinates") or []
    points = [(float(lat), float(lng)) for lng, lat in coords]
    if len(points) < 2:
        raise RuntimeError("OSRM geometry empty")
    return PointGeometry(
        points=points,
        distance_km=round(float(route["distance"]) / 1000.0, 2),
        duration_min=round(float(route["duration"]) / 60.0, 1),
        provider="osrm",
    )


async def point_geometry(
    origin_lat: float,
    origin_lng: float,
    dest_lat: float,
    dest_lng: float,
) -> PointGeometry:
    """Road polyline from origin to destination. Short cache: rider moves."""
    key = (
        f"{float(origin_lat):.4f},{float(origin_lng):.4f}|"
        f"{float(dest_lat):.4f},{float(dest_lng):.4f}"
    )
    now = time.monotonic()
    hit = _GEO_CACHE.get(key)
    if hit is not None and now <= hit[0]:
        return hit[1]
    try:
        result = await _osrm_geometry(
            (float(origin_lat), float(origin_lng)),
            (float(dest_lat), float(dest_lng)),
        )
    except Exception:
        distance = haversine_km(
            float(origin_lat), float(origin_lng), float(dest_lat), float(dest_lng)
        )
        result = PointGeometry(
            points=[
                (float(origin_lat), float(origin_lng)),
                (float(dest_lat), float(dest_lng)),
            ],
            distance_km=round(distance, 2),
            duration_min=round((distance / 25.0) * 60.0, 1),
            provider="straight",
        )
    while len(_GEO_CACHE) >= _GEO_CACHE_CAP:
        _GEO_CACHE.pop(next(iter(_GEO_CACHE)), None)
    _GEO_CACHE[key] = (now + _GEO_CACHE_TTL, result)
    return result


async def route_via_stops(
    stops: list[dict[str, float]],
    drop_lat: float,
    drop_lng: float,
    optimize_by: str = "eta",
    rider_lat: float | None = None,
    rider_lng: float | None = None,
) -> PointGeometry:
    """Road polyline from rider (or first stop) through all stops to drop."""
    from itertools import permutations

    if not stops:
        return PointGeometry(
            points=[],
            distance_km=0.0,
            duration_min=0.0,
            provider="haversine",
        )

    points: list[tuple[float, float]] = []
    start_idx: int | None = None
    has_origin = rider_lat is not None and rider_lng is not None
    if has_origin:
        points.append((rider_lat, rider_lng))
        start_idx = 0
    stop_offset = len(points)
    points.extend((s["lat"], s["lng"]) for s in stops)
    drop_index = len(points)
    points.append((drop_lat, drop_lng))

    await optimize_stops(
        stops, drop_lat, drop_lng, optimize_by, rider_lat, rider_lng
    )

    best_order: list[int] = []
    best_cost = float("inf")
    metric_points = points
    for perm in permutations(range(len(stops))):
        order = list(perm)
        total_dist = 0.0
        prev = start_idx if has_origin else stop_offset + order[0]
        for idx in order:
            node = stop_offset + idx
            dist, _ = await _distance_between(
                metric_points[prev], metric_points[node]
            )
            total_dist += dist
            prev = node
        dist_to_drop, _ = await _distance_between(points[prev], points[drop_index])
        total_dist += dist_to_drop
        if total_dist < best_cost:
            best_cost = total_dist
            best_order = order

    ordered_points: list[tuple[float, float]] = []
    if has_origin:
        ordered_points.append(points[0])
    for idx in best_order:
        ordered_points.append(points[stop_offset + idx])
    ordered_points.append(points[drop_index])

    coords = ";".join(f"{lng:.6f},{lat:.6f}" for lat, lng in ordered_points)
    base = (
        getattr(get_settings(), "osrm_base_url", "")
        or "https://router.project-osrm.org"
    ).rstrip("/")
    url = f"{base}/route/v1/driving/{coords}"
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.get(
            url,
            params={"overview": "full", "geometries": "geojson"},
            headers={"User-Agent": "Sopzy/1.0"},
        )
    if response.status_code != 200:
        raise RuntimeError(f"OSRM {response.status_code}")
    body = response.json()
    if body.get("code") != "Ok":
        raise RuntimeError(f"OSRM {body.get('code')}")
    routes = body.get("routes") or []
    if not routes:
        raise RuntimeError("OSRM route empty")
    route = routes[0]
    coords_geo = (route.get("geometry") or {}).get("coordinates") or []
    points_out = [(float(lat), float(lng)) for lng, lat in coords_geo]

    total_dist = sum(
        haversine_km(a[0], a[1], b[0], b[1]) for a, b in zip(points_out, points_out[1:])
    )
    return PointGeometry(
        points=points_out,
        distance_km=round(total_dist, 2),
        duration_min=round(total_dist / 25.0 * 60.0, 1),
        provider="osrm",
    )


async def _distance_between(
    p1: tuple[float, float], p2: tuple[float, float]
) -> tuple[float, float]:
    km = haversine_km(p1[0], p1[1], p2[0], p2[1])
    return km, km / 25.0


@dataclass
class RouteResult:
    order: list[int]
    distance_km: float
    duration_min: float
    provider: str
    optimize_by: str
    leg_distance_km: list[float]
    leg_duration_min: list[float]


async def optimize_stops(
    stops: list[dict[str, float]],
    drop_lat: float,
    drop_lng: float,
    optimize_by: str = "eta",
    rider_lat: float | None = None,
    rider_lng: float | None = None,
) -> RouteResult:
    """Best order to visit every store, ending at the customer drop.

    Stops carry at least lat/lng. `order` indexes into the input list.
    A rider GPS origin is included when dispatching an actual trip.
    """
    if not stops:
        return RouteResult([], 0.0, 0.0, "haversine", optimize_by, [], [])
    points: list[tuple[float, float]] = []
    has_origin = rider_lat is not None and rider_lng is not None
    if has_origin:
        points.append((float(rider_lat), float(rider_lng)))
    stop_offset = len(points)
    points.extend((float(s["lat"]), float(s["lng"])) for s in stops)
    drop_index = len(points)
    points.append((float(drop_lat), float(drop_lng)))

    distances, durations, provider = await road_matrix(points)
    metric = durations if optimize_by == "eta" else distances

    def path_cost(order: list[int], values: list[list[float]]) -> float:
        prev = 0 if has_origin else stop_offset + order[0]
        total = 0.0
        for idx in order:
            node = stop_offset + idx
            if node != prev:
                total += values[prev][node]
            prev = node
        total += values[prev][drop_index]
        return total

    best_order: list[int] | None = None
    best_cost = float("inf")
    n = len(stops)
    for perm in itertools.permutations(range(n)):
        cost = path_cost(list(perm), metric)
        if cost < best_cost:
            best_cost = cost
            best_order = list(perm)
    assert best_order is not None
    total_distance = path_cost(best_order, distances)
    total_seconds = path_cost(best_order, durations)
    sequence: list[int] = []
    if has_origin:
        sequence.append(0)
    sequence.extend(stop_offset + idx for idx in best_order)
    sequence.append(drop_index)
    leg_distance_km = [
        round(distances[a][b] / 1000.0, 2) for a, b in zip(sequence, sequence[1:])
    ]
    leg_duration_min = [
        round(durations[a][b] / 60.0, 1) for a, b in zip(sequence, sequence[1:])
    ]
    return RouteResult(
        order=best_order,
        distance_km=round(total_distance / 1000.0, 2),
        duration_min=round(total_seconds / 60.0, 1),
        provider=provider,
        optimize_by=optimize_by,
        leg_distance_km=leg_distance_km,
        leg_duration_min=leg_duration_min,
    )
