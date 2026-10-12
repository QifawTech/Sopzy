import { useState } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import { CARTO_TILE_URL, CARTO_ATTRIBUTION, CARTO_SUBDOMAINS } from "@/components/shop/mapConfig";

const INDIA_CENTER: [number, number] = [20.5937, 78.9629];

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

interface StorePinMapProps {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
}

/** Click map to drop the shop pin. Fee distance is measured from here. */
export function StorePinMap({ lat, lng, onChange }: StorePinMapProps) {
  const [center] = useState<[number, number]>(lat != null && lng != null ? [lat, lng] : INDIA_CENTER);
  return (
    <div>
      <div className="relative z-0 h-56 overflow-hidden rounded-lg border border-card-border">
        <MapContainer center={center} zoom={lat != null ? 15 : 5} style={{ height: "100%", width: "100%" }}>
          <TileLayer url={CARTO_TILE_URL} attribution={CARTO_ATTRIBUTION} subdomains={CARTO_SUBDOMAINS} />
          <ClickHandler onPick={onChange} />
          {lat != null && lng != null && <Marker position={[lat, lng]} />}
        </MapContainer>
      </div>
      <p className="mt-1 text-xs text-subtle">
        {lat != null && lng != null
          ? `Pin: ${lat.toFixed(5)}, ${lng.toFixed(5)} — click map to move.`
          : "Click the map to drop the shop pin."}
      </p>
    </div>
  );
}
