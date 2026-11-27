'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Layers, Truck, MapPin, Navigation, Maximize2, Shield, RefreshCw } from 'lucide-react';

interface Vehicle {
  id: string;
  vehicleNumber: string;
  make?: string;
  model: string;
  currentLat: number;
  currentLng: number;
  status: string;
  fuelLevel?: number;
}

interface Warehouse {
  id: string;
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  capacity?: number;
}

interface LogisticsMapProps {
  vehicles?: Vehicle[];
  warehouses?: Warehouse[];
  selectedShipment?: any;
  driverCoords?: { lat: number; lng: number } | null;
  zoomLevel?: number;
  center?: [number, number];
  height?: string;
  routeGeojson?: {type:string;coordinates:number[][]}|null;
}

export default function LogisticsMap({
  vehicles = [],
  warehouses = [],
  selectedShipment = null,
  driverCoords = null,
  zoomLevel = 11,
  center = [37.7749, -122.4194],
  height = '480px',
  routeGeojson=null
}: LogisticsMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const routeLayerRef = useRef<any>(null);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [mapReady,setMapReady]=useState(false);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (!isClient || !mapContainerRef.current) return;

    let L: any;
    const initMap = async () => {
      try {
        L = (await import('leaflet')).default;

        if (!mapInstanceRef.current && mapContainerRef.current) {
          const map = L.map(mapContainerRef.current, {
            center: center,
            zoom: zoomLevel,
            zoomControl: false,
            attributionControl: true
          });

          // High-performance OpenStreetMap standard tiles (crisp, zero watermark)
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            subdomains: 'abc',
            attribution: '&copy; OpenStreetMap contributors',
          }).addTo(map);

          L.control.zoom({ position: 'bottomright' }).addTo(map);

          markersLayerRef.current = L.layerGroup().addTo(map);
          routeLayerRef.current = L.layerGroup().addTo(map);
          mapInstanceRef.current = map;
          setMapReady(true);
        }

        renderMarkers(L);
      } catch (err) {
        console.error('Leaflet load error:', err);
      }
    };

    initMap();

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [isClient]);

  // Update markers when props change
  useEffect(() => {
    if (!mapInstanceRef.current || typeof window === 'undefined') return;
    import('leaflet').then((module) => {
      renderMarkers(module.default);
    });
  }, [vehicles, warehouses, selectedShipment, driverCoords, filterStatus,mapReady,routeGeojson]);

  const escapeHtml=(value:unknown)=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]||character));
  const renderMarkers = (L: any) => {
    if (!mapInstanceRef.current || !markersLayerRef.current || !routeLayerRef.current) return;

    markersLayerRef.current.clearLayers();
    routeLayerRef.current.clearLayers();
    if(routeGeojson?.type==='LineString'&&routeGeojson.coordinates?.length){L.geoJSON(routeGeojson,{style:{color:'#34d399',weight:4}}).addTo(routeLayerRef.current);}

    // 1. Render Warehouses
    warehouses.forEach(wh => {
      const whIcon = L.divIcon({
        className: 'custom-warehouse-pin',
        html: `
          <div style="background-color: #064e3b; border: 2px solid #10b981; color: white; border-radius: 8px; padding: 4px 7px; font-size: 10px; font-weight: bold; box-shadow: 0 4px 12px rgba(6, 78, 59, 0.5); display: flex; align-items: center; gap: 4px; white-space: nowrap;">
            <span style="display: inline-block; width: 6px; height: 6px; background-color: #34d399; border-radius: 50%;"></span>
            ${escapeHtml(wh.code)}
          </div>
        `,
        iconSize: [60, 24],
        iconAnchor: [30, 12]
      });

      L.marker([wh.latitude, wh.longitude], { icon: whIcon })
        .bindPopup(`
          <div style="font-family: sans-serif; font-size: 12px; color: #0f172a; padding: 4px;">
            <strong style="color: #064e3b; font-size: 13px;">${escapeHtml(wh.name)}</strong><br/>
            <span>Depot Code: ${escapeHtml(wh.code)}</span><br/>
            <span>Capacity: ${wh.capacity ?? 'N/A'} units</span>
          </div>
        `)
        .addTo(markersLayerRef.current);
    });

    // 2. Render Fleet Vehicles
    const filteredVehicles = filterStatus === 'ALL'
      ? vehicles
      : vehicles.filter(v => v.status === filterStatus);

    filteredVehicles.forEach(veh => {
      const isTransit = veh.status === 'IN_TRANSIT';
      const bgColor = isTransit ? '#059669' : (veh.status === 'MAINTENANCE' ? '#d97706' : '#0f766e');
      const pulseHtml = isTransit ? `<span class="animate-ping" style="position: absolute; top:-4px; right:-4px; width: 8px; height: 8px; background: #34d399; border-radius: 50%; opacity: 0.75;"></span>` : '';

      const vehicleIcon = L.divIcon({
        className: 'custom-vehicle-pin',
        html: `
          <div style="position: relative; background: ${bgColor}; border: 1.5px solid #ffffff; color: white; border-radius: 12px; padding: 3px 6px; font-size: 9.5px; font-weight: 700; box-shadow: 0 4px 10px rgba(0,0,0,0.3); display: flex; align-items: center; gap: 3px;">
            ${pulseHtml}
            <span>🚚 ${veh.vehicleNumber}</span>
          </div>
        `,
        iconSize: [75, 24],
        iconAnchor: [37, 12]
      });

      L.marker([veh.currentLat, veh.currentLng], { icon: vehicleIcon })
        .bindPopup(`
          <div style="font-family: sans-serif; font-size: 11px; color: #0f172a; padding: 4px;">
            <strong style="font-size: 13px; color: #064e3b;">${veh.vehicleNumber}</strong><br/>
            <span>Model: ${veh.model}</span><br/>
            <span>Status: <strong style="color: ${bgColor};">${veh.status}</strong></span><br/>
            <span>Battery/Fuel: ${veh.fuelLevel ?? 'N/A'}%</span>
          </div>
        `)
        .addTo(markersLayerRef.current);
    });

    // 3. Render Driver Live Location if present
    if (driverCoords) {
      const driverIcon = L.divIcon({
        className: 'custom-driver-pin',
        html: `
          <div style="position: relative; background: #0284c7; border: 2px solid #ffffff; color: white; border-radius: 50%; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; font-size: 12px; box-shadow: 0 0 16px #0284c7;">
            🎯
          </div>
        `,
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      });

      L.marker([driverCoords.lat, driverCoords.lng], { icon: driverIcon })
        .bindPopup(`<strong>Active Driver GPS Position</strong><br/>Lat: ${driverCoords.lat.toFixed(4)}, Lng: ${driverCoords.lng.toFixed(4)}`)
        .addTo(markersLayerRef.current);
    }

    // 4. Render Selected Shipment Origin, Destination & Route Polyline
    if (selectedShipment && Number.isFinite(selectedShipment.recipientLat) && Number.isFinite(selectedShipment.recipientLng)) {
      const destIcon = L.divIcon({
        className: 'custom-dest-pin',
        html: `
          <div style="background: #e11d48; border: 2px solid #ffffff; color: white; border-radius: 12px; padding: 3px 6px; font-size: 9.5px; font-weight: bold; box-shadow: 0 4px 10px rgba(0,0,0,0.3);">
            📍 Destination
          </div>
        `,
        iconSize: [80, 24],
        iconAnchor: [40, 12]
      });

      L.marker([selectedShipment.recipientLat, selectedShipment.recipientLng], { icon: destIcon })
        .bindPopup(`<strong>Consignee:</strong> ${escapeHtml(selectedShipment.recipientName)}<br/>${escapeHtml(selectedShipment.recipientAddress)}`)
        .addTo(markersLayerRef.current);

      const originLat = selectedShipment.senderLat ?? 37.6547;
      const originLng = selectedShipment.senderLng ?? -122.4077;

      // Draw polyline route connecting origin and destination
      const routePoints = [
        [originLat, originLng],
        [selectedShipment.recipientLat, selectedShipment.recipientLng]
      ];

      L.polyline(routePoints, {
        color: '#059669',
        weight: 4,
        opacity: 0.85,
        dashArray: '6, 8',
        lineCap: 'round'
      }).addTo(routeLayerRef.current);
    }
  };

  const handleResetCenter = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView(center, zoomLevel);
    }
  };

  return (
    <div className="relative w-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 shadow-xl" style={{ height }}>
      {/* Floating Control Panel */}
      <div className="absolute top-4 left-4 z-[500] flex flex-wrap items-center gap-2 bg-slate-950/85 backdrop-blur-md border border-slate-800/90 rounded-xl p-1.5 shadow-xl text-xs">
        <div className="flex items-center space-x-1 px-2 text-slate-400 font-semibold uppercase text-[10px] tracking-wider">
          <Truck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Fleet Layer:</span>
        </div>
        {(['ALL', 'IN_TRANSIT', 'AVAILABLE', 'MAINTENANCE'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilterStatus(st)}
            className={`px-2.5 py-1 rounded-lg font-medium text-[11px] transition-all ${
              filterStatus === st
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            {st === 'ALL' ? 'All Units' : st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Floating Telemetry Badge */}
      <div className="absolute bottom-4 left-4 z-[500] bg-slate-950/85 backdrop-blur-md border border-slate-800 px-3 py-1.5 rounded-xl shadow-lg flex items-center space-x-3 text-xs">
        <span className="flex items-center space-x-1.5 text-emerald-400 font-bold">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>{vehicles.length} Assets Tracked</span>
        </span>
        <span className="text-slate-500">•</span>
        <span className="text-slate-300 font-medium">{warehouses.length} Regional Depots</span>
        <button
          type="button"
          onClick={handleResetCenter}
          title="Reset map view"
          className="ml-2 p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Map Container */}
      <div ref={mapContainerRef} className="w-full h-full" />
    </div>
  );
}
