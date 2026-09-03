import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

// Bundlers break Leaflet's default marker image paths — set them explicitly. Importing
// this module (for the tile constants below) applies the fix as a side effect.
L.Marker.prototype.options.icon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

// Clean, free (no API key) basemap style. The OSM/CARTO credit is license-required.
export const CARTO_TILE_URL = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
export const CARTO_ATTRIBUTION = "&copy; OpenStreetMap &copy; CARTO";
export const CARTO_SUBDOMAINS = "abcd";
