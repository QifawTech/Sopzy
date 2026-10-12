import { MapContainer, TileLayer, Marker, AttributionControl } from "react-leaflet";
import { CARTO_TILE_URL, CARTO_ATTRIBUTION, CARTO_SUBDOMAINS } from "@/components/shop/mapConfig";
import type { RestaurantLocation } from "@/types";

interface LocationViewProps {
  location: RestaurantLocation;
}

// Read-only map showing a pinned delivery location (e.g. on the order detail page).
export function LocationView({ location }: LocationViewProps) {
  const pos: [number, number] = [location.lat, location.lng];
  return (
    <div className="space-y-2">
      <div className="relative z-0 h-52 rounded-lg overflow-hidden border border-card-border">
        <MapContainer
          center={pos}
          zoom={16}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
          attributionControl={false}
        >
          <AttributionControl prefix={false} />
          <TileLayer url={CARTO_TILE_URL} attribution={CARTO_ATTRIBUTION} subdomains={CARTO_SUBDOMAINS} />
          <Marker position={pos} />
        </MapContainer>
      </div>
      {location.address && <p className="text-sm text-subtle">{location.address}</p>}
    </div>
  );
}
