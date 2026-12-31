"use client";

import * as React from "react";
import L from "leaflet";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  Popup,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

interface OrderTrackingMapProps {
  warehouseLat: number;
  warehouseLng: number;
  warehouseName?: string;
  customerLat: number;
  customerLng: number;
  agentLat?: number | null;
  agentLng?: number | null;
}

const warehouseIcon = L.divIcon({
  className: "hopp-warehouse-pin",
  html: `<div style="width:24px;height:24px;border-radius:6px;background:#222222;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const customerIcon = L.divIcon({
  className: "hopp-customer-pin",
  html: `<div style="width:26px;height:26px;border-radius:9999px;background:#ff385c;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

const agentIcon = L.divIcon({
  className: "hopp-agent-pin",
  html: `<div style="width:24px;height:24px;border-radius:9999px;background:#222222;border:3px solid #ff385c;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

export default function OrderTrackingMap({
  warehouseLat,
  warehouseLng,
  warehouseName = "Hopp Dark Store",
  customerLat,
  customerLng,
  agentLat,
  agentLng,
}: OrderTrackingMapProps) {
  const [routeCoords, setRouteCoords] = React.useState<[number, number][]>([
    [warehouseLat, warehouseLng],
    [customerLat, customerLng],
  ]);

  React.useEffect(() => {
    let active = true;
    const url = `https://router.project-osrm.org/route/v1/driving/${warehouseLng},${warehouseLat};${customerLng},${customerLat}?overview=full&geometries=geojson`;

    fetch(url)
      .then((r) => r.json())
      .then((data: {
        routes?: Array<{ geometry?: { coordinates?: [number, number][] } }>;
      }) => {
        if (!active) return;
        const coords = data.routes?.[0]?.geometry?.coordinates;
        if (coords && coords.length > 0) {
          setRouteCoords(coords.map(([lng, lat]) => [lat, lng]));
        }
      })
      .catch(() => {
        // Keep straight-line fallback if OSRM is unreachable
      });

    return () => {
      active = false;
    };
  }, [warehouseLat, warehouseLng, customerLat, customerLng]);

  const centerLat = (warehouseLat + customerLat) / 2;
  const centerLng = (warehouseLng + customerLng) / 2;

  return (
    <div className="relative z-0 isolate h-80 w-full overflow-hidden rounded-md border border-hairline">
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={13}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Polyline
          positions={routeCoords}
          pathOptions={{ color: "#222222", weight: 4, opacity: 0.75 }}
        />
        <Marker position={[warehouseLat, warehouseLng]} icon={warehouseIcon}>
          <Popup>{warehouseName}</Popup>
        </Marker>
        <Marker position={[customerLat, customerLng]} icon={customerIcon}>
          <Popup>Delivery drop-point</Popup>
        </Marker>
        {typeof agentLat === "number" && typeof agentLng === "number" && (
          <Marker position={[agentLat, agentLng]} icon={agentIcon}>
            <Popup>Delivery partner</Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
}
