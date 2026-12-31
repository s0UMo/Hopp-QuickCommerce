"use client";

import * as React from "react";
import { MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { cn } from "@/lib/cn";

interface LeafletPinMapProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  className?: string;
}

function MapRecenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();

  React.useEffect(() => {
    const c = map.getCenter();
    if (Math.abs(c.lat - lat) > 0.0001 || Math.abs(c.lng - lng) > 0.0001) {
      map.setView([lat, lng], map.getZoom(), { animate: true });
    }
  }, [lat, lng, map]);

  return null;
}

function MapMoveHandler({
  lat,
  lng,
  onChange,
}: {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const map = useMapEvents({
    moveend() {
      const center = map.getCenter();
      if (
        Math.abs(center.lat - lat) > 0.00001 ||
        Math.abs(center.lng - lng) > 0.00001
      ) {
        onChange(center.lat, center.lng);
      }
    },
    click(e) {
      map.setView(e.latlng, map.getZoom(), { animate: true });
    },
  });

  return null;
}

export default function LeafletPinMap({
  lat,
  lng,
  onChange,
  className,
}: LeafletPinMapProps) {
  return (
    <div
      className={cn(
        "relative z-0 isolate h-72 w-full overflow-hidden rounded-md border border-hairline",
        className
      )}
    >
      <MapContainer
        center={[lat, lng]}
        zoom={16}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapRecenter lat={lat} lng={lng} />
        <MapMoveHandler lat={lat} lng={lng} onChange={onChange} />
      </MapContainer>

      {/* Fixed Center Pin */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 z-[450] -translate-x-1/2 -translate-y-full"
      >
        <div className="flex flex-col items-center">
          <div className="h-6 w-6 rounded-full border-[3px] border-white bg-rausch shadow-md" />
          <div className="h-4 w-0.5 bg-rausch" />
          <div className="h-1.5 w-3 rounded-full bg-black/25" />
        </div>
      </div>
    </div>
  );
}
