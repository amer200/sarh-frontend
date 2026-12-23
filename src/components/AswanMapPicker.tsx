'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, MapPin, Navigation } from 'lucide-react';

export interface LatLng {
    lat: number;
    lng: number;
}

interface AswanMapPickerProps {
    pickupCoords: LatLng | null;
    dropoffCoords: LatLng | null;
    onChangePickup: (coords: LatLng) => void;
    onChangeDropoff: (coords: LatLng) => void;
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
    on: (event: string, cb: (e: { latlng: { lat: number; lng: number } }) => void) => void;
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
    onChangePickup,
    onChangeDropoff
}: AswanMapPickerProps) {
    const mapContainerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<LeafletMap | null>(null);
    const pickupMarkerRef = useRef<LeafletMarker | null>(null);
    const dropoffMarkerRef = useRef<LeafletMarker | null>(null);
    const activePinRef = useRef<'pickup' | 'dropoff'>('pickup');

    const [activePin, setActivePin] = useState<'pickup' | 'dropoff'>('pickup');
    const [mapReady, setMapReady] = useState(false);
    const [locating, setLocating] = useState(false);

    useEffect(() => {
        activePinRef.current = activePin;
    }, [activePin]);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        // Inject Leaflet CSS once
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
                zoom: 13
            });

            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap'
            }).addTo(map);

            map.on('click', (e) => {
                const coords = {
                    lat: Math.round(e.latlng.lat * 100000) / 100000,
                    lng: Math.round(e.latlng.lng * 100000) / 100000
                };
                if (activePinRef.current === 'pickup') {
                    onChangePickup(coords);
                    setActivePin('dropoff');
                } else {
                    onChangeDropoff(coords);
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
            }, 180);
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
                .circleMarker(pos, { radius: 10, color: '#f59e0b', fillColor: '#f59e0b', fillOpacity: 0.85, weight: 3 })
                .addTo(mapRef.current)
                .bindTooltip('الاستلام', { permanent: true, direction: 'top' });
        } else {
            pickupMarkerRef.current.setLatLng(pos);
        }
        if (mapRef.current.flyTo) {
            mapRef.current.flyTo(pos, 14, { duration: 0.6 });
        } else {
            mapRef.current.setView(pos, 14);
        }
    }, [mapReady, pickupCoords]);

    // Sync dropoff marker
    useEffect(() => {
        if (!mapReady || !window.L || !mapRef.current || !dropoffCoords) return;
        const pos: [number, number] = [dropoffCoords.lat, dropoffCoords.lng];
        if (!dropoffMarkerRef.current) {
            dropoffMarkerRef.current = window.L
                .circleMarker(pos, { radius: 10, color: '#10b981', fillColor: '#10b981', fillOpacity: 0.85, weight: 3 })
                .addTo(mapRef.current)
                .bindTooltip('التوصيل', { permanent: true, direction: 'top' });
        } else {
            dropoffMarkerRef.current.setLatLng(pos);
        }
        if (mapRef.current.flyTo) {
            mapRef.current.flyTo(pos, 14, { duration: 0.6 });
        } else {
            mapRef.current.setView(pos, 14);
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
                if (activePin === 'pickup') {
                    onChangePickup(coords);
                    setActivePin('dropoff');
                } else {
                    onChangeDropoff(coords);
                }
                mapRef.current?.setView([coords.lat, coords.lng], 15);
                setLocating(false);
            },
            () => setLocating(false),
            { enableHighAccuracy: true, timeout: 8000 }
        );
    };

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5">
                    <button
                        type="button"
                        onClick={() => setActivePin('pickup')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                            activePin === 'pickup'
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-800 text-slate-300'
                        }`}
                    >
                        <MapPin className="w-3.5 h-3.5" />
                        1. حدد الاستلام {pickupCoords ? '✓' : ''}
                    </button>
                    <button
                        type="button"
                        onClick={() => setActivePin('dropoff')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                            activePin === 'dropoff'
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-slate-800 text-slate-300'
                        }`}
                    >
                        <Navigation className="w-3.5 h-3.5" />
                        2. حدد التوصيل {dropoffCoords ? '✓' : ''}
                    </button>
                </div>
                <button
                    type="button"
                    onClick={handleUseMyLocation}
                    disabled={locating}
                    className="px-3 py-1.5 rounded-lg bg-blue-500/20 text-blue-300 text-xs font-bold flex items-center gap-1 hover:bg-blue-500/30"
                >
                    <Crosshair className="w-3.5 h-3.5" />
                    {locating ? 'جاري التحديد...' : '📍 موقعي الحالي'}
                </button>
            </div>

            <div
                ref={mapContainerRef}
                className="w-full h-56 rounded-xl overflow-hidden border border-slate-700 bg-slate-900 z-0"
            />
            <p className="text-[11px] text-slate-400">
                اضغط على الخريطة لتحديد نقطة الاستلام ثم نقطة التوصيل لحساب المسافة والحد الأدنى أوتوماتيك.
            </p>
        </div>
    );
}
