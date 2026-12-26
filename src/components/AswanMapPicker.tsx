'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, MapPin, Navigation } from 'lucide-react';
import { findNearestAswanPlace } from '@/lib/aswanPlaces';

export interface LatLng {
    lat: number;
    lng: number;
}

interface AswanMapPickerProps {
    pickupCoords: LatLng | null;
    dropoffCoords: LatLng | null;
    activePin: 'pickup' | 'dropoff';
    onChangeActivePin: (pin: 'pickup' | 'dropoff') => void;
    onChangePickup: (coords: LatLng, autoLabel?: string) => void;
    onChangeDropoff: (coords: LatLng, autoLabel?: string) => void;
}

declare global {
    interface Window {
        L?: {
            map: (el: HTMLElement, opts?: Record<string, unknown>) => LeafletMap;
            tileLayer: (url: string, opts?: Record<string, unknown>) => { addTo: (m: LeafletMap) => void };
            circleMarker: (latlng: [number, number], opts?: Record<string, unknown>) => LeafletMarker;
        };
    }
}

interface LeafletMap {
    on: (event: string, cb: () => void) => void;
    getCenter: () => { lat: number; lng: number };
    setView: (latlng: [number, number], zoom: number) => void;
    flyTo?: (latlng: [number, number], zoom: number, opts?: Record<string, unknown>) => void;
    remove: () => void;
}

interface LeafletMarker {
    addTo: (m: LeafletMap) => LeafletMarker;
    setLatLng: (latlng: [number, number]) => void;
    bindTooltip: (text: string, opts?: Record<string, unknown>) => LeafletMarker;
}

const ASWAN_CENTER: [number, number] = [24.0889, 32.8998];

export default function AswanMapPicker({
    pickupCoords,
    dropoffCoords,
    activePin,
    onChangeActivePin,
    onChangePickup,
    onChangeDropoff
}: AswanMapPickerProps) {
    const mapContainerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<LeafletMap | null>(null);
    const pickupMarkerRef = useRef<LeafletMarker | null>(null);
    const dropoffMarkerRef = useRef<LeafletMarker | null>(null);
    const activePinRef = useRef<'pickup' | 'dropoff'>(activePin);
    const onChangePickupRef = useRef(onChangePickup);
    const onChangeDropoffRef = useRef(onChangeDropoff);
    const isProgrammaticMoveRef = useRef(false);
    const lastDraggedCoordsRef = useRef<LatLng | null>(null);
    const reverseAbortRef = useRef<AbortController | null>(null);

    const [mapReady, setMapReady] = useState(false);
    const [locating, setLocating] = useState(false);

    useEffect(() => {
        activePinRef.current = activePin;
    }, [activePin]);

    useEffect(() => {
        onChangePickupRef.current = onChangePickup;
    }, [onChangePickup]);

    useEffect(() => {
        onChangeDropoffRef.current = onChangeDropoff;
    }, [onChangeDropoff]);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        if (!document.getElementById('leaflet-css-cdn')) {
            const link = document.createElement('link');
            link.id = 'leaflet-css-cdn';
            link.rel = 'stylesheet';
            link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
            document.head.appendChild(link);
        }

        const initMap = () => {
            if (!window.L || !mapContainerRef.current || mapRef.current) return;
            const L = window.L;
            const map = L.map(mapContainerRef.current, {
                center: ASWAN_CENTER,
                zoom: 14,
                zoomControl: false
            });

            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap'
            }).addTo(map);

            // Center Pin Drag: update active pin whenever user finishes dragging map
            map.on('moveend', () => {
                if (isProgrammaticMoveRef.current) {
                    isProgrammaticMoveRef.current = false;
                    return;
                }
                const c = map.getCenter();
                const coords = {
                    lat: Math.round(c.lat * 100000) / 100000,
                    lng: Math.round(c.lng * 100000) / 100000
                };
                lastDraggedCoordsRef.current = coords;
                const pin = activePinRef.current;
                const nearest = findNearestAswanPlace(coords.lat, coords.lng);
                const immediateLabel = nearest
                    ? `قرب ${nearest.name}`
                    : `نقطة على الخريطة (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`;

                if (pin === 'pickup') {
                    onChangePickupRef.current(coords, immediateLabel);
                } else {
                    onChangeDropoffRef.current(coords, immediateLabel);
                }

                // If outside local landmark radius, enrich with fast Photon reverse geocoding
                if (!nearest) {
                    if (reverseAbortRef.current) reverseAbortRef.current.abort();
                    const controller = new AbortController();
                    reverseAbortRef.current = controller;
                    fetch(`https://photon.komoot.io/reverse?lat=${coords.lat}&lon=${coords.lng}`, {
                        signal: controller.signal
                    })
                        .then((r) => (r.ok ? r.json() : null))
                        .then((data) => {
                            const props = data?.features?.[0]?.properties;
                            if (!props) return;
                            const parts = [props.name, props.street, props.district, props.city]
                                .filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0);
                            const uniqueParts = Array.from(new Set(parts)).slice(0, 2);
                            if (uniqueParts.length === 0) return;
                            const resolvedLabel = uniqueParts.join(' — ');
                            if (pin === 'pickup') {
                                onChangePickupRef.current(coords, resolvedLabel);
                            } else {
                                onChangeDropoffRef.current(coords, resolvedLabel);
                            }
                        })
                        .catch(() => {
                            // Keep immediate fallback label on network error/abort
                        });
                }
            });

            mapRef.current = map;
            setMapReady(true);
        };

        let deferTimer: ReturnType<typeof setTimeout> | null = null;
        if (window.L) {
            initMap();
        } else {
            deferTimer = setTimeout(() => {
                const existingScript = document.getElementById('leaflet-js-cdn') as HTMLScriptElement | null;
                if (existingScript) {
                    existingScript.addEventListener('load', initMap);
                } else {
                    const script = document.createElement('script');
                    script.id = 'leaflet-js-cdn';
                    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
                    script.async = true;
                    script.onload = initMap;
                    document.body.appendChild(script);
                }
            }, 120);
        }

        return () => {
            if (deferTimer) clearTimeout(deferTimer);
            if (mapRef.current) {
                mapRef.current.remove();
                mapRef.current = null;
                pickupMarkerRef.current = null;
                dropoffMarkerRef.current = null;
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sync pickup marker
    useEffect(() => {
        if (!mapReady || !window.L || !mapRef.current || !pickupCoords) return;
        const pos: [number, number] = [pickupCoords.lat, pickupCoords.lng];
        if (!pickupMarkerRef.current) {
            pickupMarkerRef.current = window.L
                .circleMarker(pos, { radius: 9, color: '#f59e0b', fillColor: '#f59e0b', fillOpacity: 0.9, weight: 3 })
                .addTo(mapRef.current)
                .bindTooltip('الاستلام', { permanent: true, direction: 'top' });
        } else {
            pickupMarkerRef.current.setLatLng(pos);
        }
        const isFromDrag =
            lastDraggedCoordsRef.current &&
            lastDraggedCoordsRef.current.lat === pickupCoords.lat &&
            lastDraggedCoordsRef.current.lng === pickupCoords.lng;
        if (activePinRef.current === 'pickup' && !isFromDrag) {
            isProgrammaticMoveRef.current = true;
            if (mapRef.current.flyTo) mapRef.current.flyTo(pos, 15, { duration: 0.5 });
            else mapRef.current.setView(pos, 15);
        }
    }, [mapReady, pickupCoords]);

    // Sync dropoff marker
    useEffect(() => {
        if (!mapReady || !window.L || !mapRef.current || !dropoffCoords) return;
        const pos: [number, number] = [dropoffCoords.lat, dropoffCoords.lng];
        if (!dropoffMarkerRef.current) {
            dropoffMarkerRef.current = window.L
                .circleMarker(pos, { radius: 9, color: '#10b981', fillColor: '#10b981', fillOpacity: 0.9, weight: 3 })
                .addTo(mapRef.current)
                .bindTooltip('التوصيل', { permanent: true, direction: 'top' });
        } else {
            dropoffMarkerRef.current.setLatLng(pos);
        }
        const isFromDrag =
            lastDraggedCoordsRef.current &&
            lastDraggedCoordsRef.current.lat === dropoffCoords.lat &&
            lastDraggedCoordsRef.current.lng === dropoffCoords.lng;
        if (activePinRef.current === 'dropoff' && !isFromDrag) {
            isProgrammaticMoveRef.current = true;
            if (mapRef.current.flyTo) mapRef.current.flyTo(pos, 15, { duration: 0.5 });
            else mapRef.current.setView(pos, 15);
        }
    }, [mapReady, dropoffCoords]);

    const handleUseMyLocation = () => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) return;
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const coords = {
                    lat: Math.round(pos.coords.latitude * 100000) / 100000,
                    lng: Math.round(pos.coords.longitude * 100000) / 100000
                };
                const nearest = findNearestAswanPlace(coords.lat, coords.lng);
                const label = nearest ? `موقعي (قرب ${nearest.name})` : 'موقعي الحالي';
                if (activePin === 'pickup') {
                    onChangePickup(coords, label);
                    onChangeActivePin('dropoff');
                } else {
                    onChangeDropoff(coords, label);
                }
                isProgrammaticMoveRef.current = true;
                mapRef.current?.setView([coords.lat, coords.lng], 15);
                setLocating(false);
            },
            () => setLocating(false),
            { enableHighAccuracy: true, timeout: 8000 }
        );
    };

    return (
        <div className="relative w-full h-64 sm:h-72 rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
            <div ref={mapContainerRef} className="w-full h-full z-0" />

            {/* Fixed Center Pin (Uber/InDrive Style) */}
            <div className="pointer-events-none absolute inset-0 z-[400] flex items-center justify-center">
                <div className="flex flex-col items-center -translate-y-4">
                    <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg mb-1 ${
                            activePin === 'pickup' ? 'bg-amber-500 text-slate-950' : 'bg-emerald-500 text-slate-950'
                        }`}
                    >
                        {activePin === 'pickup' ? 'حرّك لتحديد الاستلام' : 'حرّك لتحديد التوصيل'}
                    </span>
                    <div
                        className={`w-5 h-5 rounded-full border-4 border-white shadow-xl ${
                            activePin === 'pickup' ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                    />
                    <div className="w-0.5 h-3 bg-white/90 shadow" />
                </div>
            </div>

            {/* Floating Top Controls */}
            <div className="absolute top-2.5 right-2.5 left-2.5 z-[400] flex items-center justify-between gap-2 pointer-events-none">
                <div className="flex gap-1.5 pointer-events-auto">
                    <button
                        type="button"
                        onClick={() => onChangeActivePin('pickup')}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold shadow-lg flex items-center gap-1 active:scale-95 transition ${
                            activePin === 'pickup'
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-950/90 text-slate-200 border border-slate-700'
                        }`}
                    >
                        <MapPin className="w-3.5 h-3.5" /> الاستلام {pickupCoords ? '✓' : ''}
                    </button>
                    <button
                        type="button"
                        onClick={() => onChangeActivePin('dropoff')}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold shadow-lg flex items-center gap-1 active:scale-95 transition ${
                            activePin === 'dropoff'
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-slate-950/90 text-slate-200 border border-slate-700'
                        }`}
                    >
                        <Navigation className="w-3.5 h-3.5" /> التوصيل {dropoffCoords ? '✓' : ''}
                    </button>
                </div>

                <button
                    type="button"
                    onClick={handleUseMyLocation}
                    disabled={locating}
                    className="pointer-events-auto px-2.5 py-1.5 rounded-xl bg-slate-950/90 border border-blue-500/40 text-blue-300 text-xs font-bold shadow-lg flex items-center gap-1 active:scale-95"
                >
                    <Crosshair className="w-3.5 h-3.5" />
                    {locating ? '...' : 'موقعي'}
                </button>
            </div>
        </div>
    );
}
