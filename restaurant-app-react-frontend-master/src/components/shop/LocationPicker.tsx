import { useState, useEffect, useCallback } from "react";
import { MapContainer, TileLayer, Marker, AttributionControl, useMap, useMapEvents } from "react-leaflet";
import { Loader2, LocateFixed } from "lucide-react";
import type { Marker as LeafletMarker } from "leaflet";
import { CARTO_TILE_URL, CARTO_ATTRIBUTION, CARTO_SUBDOMAINS } from "@/components/shop/mapConfig";
import type { RestaurantLocation } from "@/types";

const DEFAULT_CENTER: [number, number] = [20.5937, 78.9629]; // India

async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
    const data = (await res.json()) as { display_name?: string };
    return data.display_name ?? "";
  } catch {
    return "";
  }
}

// Recenters the map and picks the browser's current location once, if no pin yet.
function AutoLocate({ enabled, onLocate }: { enabled: boolean; onLocate: (lat: number, lng: number) => void }) {
  const map = useMap();
  useEffect(() => {
    if (!enabled || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        map.setView([p.coords.latitude, p.coords.longitude], 16);
        onLocate(p.coords.latitude, p.coords.longitude);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000 }
    );
    // Run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  return null;
}

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

interface LocationPickerProps {
  value: RestaurantLocation | null;
  onChange: (location: RestaurantLocation) => void;
}

export function LocationPicker({ value, onChange }: LocationPickerProps) {
  const [pos, setPos] = useState<[number, number] | null>(value ? [value.lat, value.lng] : null);
  const [address, setAddress] = useState(value?.address ?? "");
  const [loading, setLoading] = useState(false);

  const update = useCallback(
    async (lat: number, lng: number): Promise<void> => {
      setPos([lat, lng]);
      setLoading(true);
      const addr = await reverseGeocode(lat, lng);
      setAddress(addr);
      setLoading(false);
      onChange({ lat, lng, address: addr || undefined });
    },
    [onChange]
  );

  return (
    <div className="space-y-2">
      <div className="relative z-0 h-52 rounded-lg overflow-hidden border border-card-border dark:border-gray-700">
        <MapContainer center={pos ?? DEFAULT_CENTER} zoom={pos ? 16 : 5} style={{ height: "100%", width: "100%" }} attributionControl={false}>
          {/* prefix={false} drops the "Leaflet" branding; the OSM/CARTO credit stays (license-required). */}
          <AttributionControl prefix={false} />
          <TileLayer url={CARTO_TILE_URL} attribution={CARTO_ATTRIBUTION} subdomains={CARTO_SUBDOMAINS} />
          <AutoLocate enabled={!value} onLocate={update} />
          <ClickHandler onPick={update} />
          {pos && (
            <Marker
              position={pos}
              draggable
              eventHandlers={{
                dragend: (e) => {
                  const ll = (e.target as LeafletMarker).getLatLng();
                  update(ll.lat, ll.lng);
                },
              }}
            />
          )}
        </MapContainer>
      </div>
      <p className="flex items-start gap-1.5 text-xs text-subtle dark:text-gray-400">
        {loading ? (
          <Loader2 size={13} className="animate-spin shrink-0 mt-0.5" />
        ) : (
          <LocateFixed size={13} className="shrink-0 mt-0.5" />
        )}
        <span>{address || "Tap the map or drag the pin to set your delivery location."}</span>
      </p>
    </div>
  );
}
