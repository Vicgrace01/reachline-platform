"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import type { MarketOutlets } from "@/lib/types";

type LeafletApi = typeof import("leaflet");
type Market = MarketOutlets["market"];
type Outlet = MarketOutlets["outlets"][number];
type DevicePoint = { latitude: number; longitude: number; accuracy: number };

const TILE_URL =
  process.env.NEXT_PUBLIC_MAP_TILE_URL ||
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const TILE_CREDIT =
  process.env.NEXT_PUBLIC_MAP_TILE_CREDIT || "OpenStreetMap contributors";

function validCoordinates(latitude: number, longitude: number) {
  return Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 &&
    longitude >= -180 && longitude <= 180;
}

function stateColor(state: Outlet["state"]) {
  if (state === "IN_STOCK") return "#27834c";
  if (state === "OUT_OF_STOCK") return "#c95642";
  return "#92998d";
}

function popupElement(title: string, detail: string) {
  const root = document.createElement("div");
  root.className = "rl-map-popup";
  const heading = document.createElement("strong");
  heading.textContent = title;
  const caption = document.createElement("small");
  caption.textContent = detail;
  root.append(heading, caption);
  return root;
}

export default function ReachlineMap({
  market,
  outlets,
  compact = false,
}: {
  market: Market;
  outlets: Outlet[];
  compact?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const leafletRef = useRef<LeafletApi | null>(null);
  const gpsLayerRef = useRef<Leaflet.LayerGroup | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");
  const [locating, setLocating] = useState(false);
  const [devicePoint, setDevicePoint] = useState<DevicePoint | null>(null);
  const [locationMessage, setLocationMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    let createdMap: Leaflet.Map | null = null;

    async function initialise() {
      try {
        if (!validCoordinates(market.latitude, market.longitude)) {
          setMapError("This market does not yet have usable coordinates.");
          return;
        }

        const L = await import("leaflet");
        if (cancelled || !containerRef.current) return;

        const map = L.map(containerRef.current, {
          zoomControl: true,
          attributionControl: true,
          preferCanvas: true,
        });
        createdMap = map;
        mapRef.current = map;
        leafletRef.current = L;

        map.setView([market.latitude, market.longitude], 13);
        L.tileLayer(TILE_URL, {
          maxZoom: 19,
          attribution: TILE_ATTRIBUTION,
        }).addTo(map);

        const points = outlets.filter(
          outlet => validCoordinates(outlet.latitude, outlet.longitude),
        );

        for (const outlet of points) {
          const marker = L.circleMarker(
            [outlet.latitude, outlet.longitude],
            {
              radius: 6,
              color: "#fffdf8",
              weight: 1.5,
              fillColor: stateColor(outlet.state),
              fillOpacity: 0.96,
            },
          );
          const coordinateLabel = outlet.synthetic
            ? "Synthetic demo coordinate Â· not a surveyed location"
            : "API-recorded coordinate Â· verification not established";
          marker.bindPopup(
            popupElement(
              outlet.name,
              `${outlet.state.replaceAll("_", " ")} Â· ${outlet.channel} Â· ${coordinateLabel}`,
            ),
          );
          marker.addTo(map);
        }

        const gpsLayer = L.layerGroup().addTo(map);
        gpsLayerRef.current = gpsLayer;

        const boundsPoints: [number, number][] = [
          [market.latitude, market.longitude],
          ...points.map(outlet => [outlet.latitude, outlet.longitude] as [number, number]),
        ];
        if (boundsPoints.length > 1) {
          const bounds = L.latLngBounds(boundsPoints);
          if (bounds.isValid()) map.fitBounds(bounds.pad(0.18), { maxZoom: 15 });
        }

        setMapReady(true);
        window.requestAnimationFrame(() => map.invalidateSize());
      } catch (error) {
        if (!cancelled) {
          setMapError(
            error instanceof Error
              ? `Map could not be loaded: ${error.message}`
              : "Map could not be loaded.",
          );
        }
      }
    }

    setMapReady(false);
    setMapError("");
    void initialise();

    return () => {
      cancelled = true;
      if (createdMap) createdMap.remove();
      if (mapRef.current === createdMap) mapRef.current = null;
      gpsLayerRef.current = null;
      leafletRef.current = null;
    };
  }, [market.id, market.latitude, market.longitude, outlets]);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = gpsLayerRef.current;
    if (!mapReady || !L || !map || !layer) return;

    layer.clearLayers();
    if (!devicePoint) return;

    L.circle(
      [devicePoint.latitude, devicePoint.longitude],
      {
        radius: Math.max(devicePoint.accuracy, 5),
        color: "#2879cf",
        weight: 1,
        fillColor: "#2879cf",
        fillOpacity: 0.09,
      },
    ).addTo(layer);

    L.circleMarker(
      [devicePoint.latitude, devicePoint.longitude],
      {
        radius: 7,
        color: "#ffffff",
        weight: 2,
        fillColor: "#2879cf",
        fillOpacity: 1,
      },
    )
      .bindPopup(
        popupElement(
          "Your device location",
          `Browser GPS estimate Â· Â±${Math.round(devicePoint.accuracy)} m accuracy Â· not an outlet verification`,
        ),
      )
      .addTo(layer);

    map.setView([devicePoint.latitude, devicePoint.longitude], 16, {
      animate: true,
    });
  }, [devicePoint, mapReady]);

  const locateMe = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationMessage("Location is not supported by this browser.");
      return;
    }

    setLocating(true);
    setLocationMessage("Requesting permission to read this device's locationâ€¦");
    navigator.geolocation.getCurrentPosition(
      position => {
        const point = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        };
        setDevicePoint(point);
        setLocationMessage(
          `Device location captured Â· approximately Â±${Math.round(point.accuracy)} m accuracy.`,
        );
        setLocating(false);
      },
      error => {
        const messages: Record<number, string> = {
          1: "Location permission was denied. Allow location access in the browser to use GPS.",
          2: "The device could not determine a location. Try again where GPS reception is stronger.",
          3: "Location request timed out. Try again.",
        };
        setLocationMessage(messages[error.code] || "Could not obtain the device location.");
        setLocating(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 30000,
      },
    );
  }, []);

  const syntheticCount = outlets.filter(outlet => outlet.synthetic).length;

  return (
    <div className={`rl-geo-map ${compact ? "rl-geo-map--compact" : ""}`}>
      <div className="rl-map-toolbar">
        <div>
          <strong>{market.name}</strong>
          <small>{outlets.length} outlet records Â· interactive street map</small>
        </div>
        <button type="button" onClick={locateMe} disabled={locating}>
          {locating ? "Locatingâ€¦" : "Locate me"}
        </button>
      </div>
      <div
        ref={containerRef}
        className="rl-map-canvas"
        role="application"
        aria-label={`Interactive street map for ${market.name}`}
      />
      {!mapReady && !mapError && (
        <div className="rl-map-overlay">Loading street mapâ€¦</div>
      )}
      {mapError && <div className="rl-map-error">{mapError}</div>}
      {locationMessage && <p className="rl-map-location-message">{locationMessage}</p>}
      <div className="rl-map-legend">
        <span><i className="green" /> In stock</span>
        <span><i className="red" /> Out of stock</span>
        <span><i className="grey" /> Unknown / stale / unverified</span>
        {devicePoint && <span><i className="blue" /> Device location</span>}
      </div>
      <div className="rl-map-source-note">
        {syntheticCount > 0
          ? `${syntheticCount} of ${outlets.length} outlet pins use synthetic demo coordinates; they are not surveyed store locations.`
          : "Outlet pins use API-recorded coordinates; their physical locations have not been independently verified."}
        {" "}Map tiles Â© {TILE_CREDIT}.
        {" "}<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Report a map issue</a>
      </div>
    </div>
  );
}