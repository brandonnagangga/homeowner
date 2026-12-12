"use client";

import * as React from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface LeafletMapPickerProps {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  onSelectLocation: (lat: number, lng: number) => void;
}

export function LeafletMapPicker({
  latitude,
  longitude,
  radiusMeters,
  onSelectLocation,
}: LeafletMapPickerProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const markerRef = React.useRef<L.CircleMarker | null>(null);
  const circleRef = React.useRef<L.Circle | null>(null);

  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([latitude, longitude], 17);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const circle = L.circle([latitude, longitude], {
      radius: radiusMeters,
      color: "#15803D",
      fillColor: "#DCFCE7",
      fillOpacity: 0.45,
      weight: 2,
    }).addTo(map);

    const marker = L.circleMarker([latitude, longitude], {
      radius: 7,
      color: "#166534",
      fillColor: "#15803D",
      fillOpacity: 1,
      weight: 2,
    }).addTo(map);

    map.on("click", (event: L.LeafletMouseEvent) => {
      const nextLat = Number(event.latlng.lat.toFixed(6));
      const nextLng = Number(event.latlng.lng.toFixed(6));
      onSelectLocation(nextLat, nextLng);
    });

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // Initialize map once; updates handled in the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (!mapRef.current || !markerRef.current || !circleRef.current) return;
    markerRef.current.setLatLng([latitude, longitude]);
    circleRef.current.setLatLng([latitude, longitude]);
    circleRef.current.setRadius(radiusMeters);
    mapRef.current.panTo([latitude, longitude]);
  }, [latitude, longitude, radiusMeters]);

  return (
    <div
      ref={containerRef}
      className="h-72 w-full rounded-xl border border-[#E5E7EB]"
      aria-label="Interactive OpenStreetMap location picker"
    />
  );
}
