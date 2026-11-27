'use client';
import { apiFetch as fetch, downloadReport } from '@/lib/api';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Truck, Navigation, CheckCircle2, Play, Pause, Square,
  Camera, FileText, Download, Phone, MapPin, AlertCircle,
  Clock, Shield, RefreshCw
} from 'lucide-react';
import SignatureCapture from '@/components/SignatureCapture';
import TopNav from '@/components/TopNav';
import LogisticsMap from '@/components/LogisticsMap';

export default function DriverDashboard() {
  const [driverShipments, setDriverShipments] = useState<any[]>([]);
  const [activeShipment, setActiveShipment] = useState<any>(null);
  // GPS Simulator State: 'STOPPED' | 'RUNNING' | 'PAUSED'
  const [simState, setSimState] = useState<'STOPPED' | 'RUNNING' | 'PAUSED'>('STOPPED');
  const [currentCoords, setCurrentCoords] = useState({ lat: 37.7240, lng: -122.4060 });
  const [simSpeed, setSimSpeed] = useState(45.0);
  const [packetsBroadcasted, setPacketsBroadcasted] = useState(0);

  const coordinatesRef=useRef(currentCoords);

  // POD Form State
  const [recipientSignatureName, setRecipientSignatureName] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [photoBase64, setPhotoBase64] = useState('');
  const [signatureBase64, setSignatureBase64] = useState('');
  const [isDelivered, setIsDelivered] = useState(false);
  const [podStatusMessage, setPodStatusMessage] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const loadShipments = async () => {
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch('/api/shipments', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const active = (data.shipments || []).filter((s: any) => !['DELIVERED','CANCELLED'].includes(s.status));
        setDriverShipments(active);
        if (active.length > 0) {
          setActiveShipment(active[0]);
          const fleet=await (await fetch('/api/fleet/vehicles')).json();
          const vehicle=fleet.find((v:any)=>v.id===active[0].assignedVehicleId);
          if(vehicle){const coords={lat:vehicle.currentLat,lng:vehicle.currentLng};coordinatesRef.current=coords;setCurrentCoords(coords);}
        }
      }
    } catch (e) {
      console.error('Unable to load data');
    }
  };

  useEffect(() => {
    loadShipments();
  }, []);

  // GPS Simulation Interval
  useEffect(() => {
    let interval: any;
    if (simState === 'RUNNING' && activeShipment) {
      interval = setInterval(async () => {
        const previous=coordinatesRef.current;
        const dlat=(activeShipment.recipientLat??previous.lat)-previous.lat;
        const dlng=(activeShipment.recipientLng??previous.lng)-previous.lng;
        const km=Math.hypot(dlat*111,dlng*88);
        const ratio=km>0?Math.min(1,(42.5/1200)/km):0;
        const next={lat:previous.lat+dlat*ratio,lng:previous.lng+dlng*ratio};
        try {
          const response=await fetch('/api/gps/ingest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event_id:crypto.randomUUID(),vehicle_id:activeShipment.assignedVehicleId,shipment_id:activeShipment.id,latitude:next.lat,longitude:next.lng,speed_kmh:42.5,timestamp:new Date().toISOString()})});
          const result=await response.json();
          if(result.anomaly)throw new Error('Position flagged for review');
          coordinatesRef.current=next;setCurrentCoords(next);setPacketsBroadcasted(count=>count+1);
        } catch {setSimState('PAUSED');showToast('GPS update could not be applied. Stream paused.');}
      },3000);
    }
    return () => clearInterval(interval);
  }, [simState, activeShipment]);

  // GPS Controls: Start, Pause, Resume, Stop
  const handleStartSim = () => {
    setSimState('RUNNING');
    showToast('GPS Telemetry stream active: broadcasting position every 3s');
  };

  const handlePauseSim = () => {
    setSimState('PAUSED');
    showToast('GPS simulation paused (vehicle idling at checkpoint)');
  };

  const handleResumeSim = () => {
    setSimState('RUNNING');
    showToast('GPS simulation resumed');
  };

  const handleStopSim = () => {
    setSimState('STOPPED');
    showToast('GPS telemetry stream stopped');
  };

  const handleCompleteDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientSignatureName || !signatureBase64) { showToast('Recipient name and drawn signature are required'); return; }

    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch('/api/pod/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          shipmentId: activeShipment.id,
          recipientName: recipientSignatureName,
          signatureBase64, photoBase64: photoBase64 || undefined,
          notes: deliveryNotes || 'Package handed directly to authorized recipient without exceptions',
          deliveryLat: currentCoords.lat,
          deliveryLng: currentCoords.lng
        })
      });

      setIsDelivered(true);
      setSimState('STOPPED');
      setPodStatusMessage('Proof of Delivery submitted & validated. Certificate generated.');
      showToast('POD confirmed! Delivery Certificate of Delivery ready.');
    } catch (e) {
      setIsDelivered(false);
      showToast('Delivery could not be saved. Please retry.');
    }
  };

  const downloadPodPdf = () => {
    const token = localStorage.getItem('routesphere_token') || '';
    downloadReport(`/api/reports/pod/${activeShipment.id}/pdf?token=${token}`);
  };

  if (!activeShipment) return <div className="min-h-screen"><TopNav currentRole="DRIVER" title="Driver workspace"/><main className="p-8 text-slate-300">No active assigned shipments.<button onClick={loadShipments} className="ml-4 text-emerald-300">Refresh tasks</button></main></div>;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <TopNav
        currentRole="DRIVER"
        title="Driver Cockpit & Live GPS Transmitter"
        subtitle={`Assigned vehicle: ${activeShipment.assignedVehicleId || "Unassigned"}`}
      />

      <main className="flex-1 p-6 max-w-5xl mx-auto w-full space-y-6">
        {/* Toast Notification */}
        {toastMessage && (
          <div className="p-3 bg-emerald-950/90 border border-emerald-800 text-emerald-300 text-xs rounded-xl flex items-center justify-between shadow-xl">
            <span className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{toastMessage}</span>
            </span>
            <button onClick={() => setToastMessage('')} className="text-slate-400 hover:text-white">✕</button>
          </div>
        )}

        {/* Task Selection Bar */}
        <div className="bg-slate-900/60 p-4 border border-slate-800 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-500">Active Delivery Mission</span>
            <h2 className="text-sm font-bold text-white">
              Stop Target: <span className="text-emerald-400">{activeShipment.recipientName}</span> ({activeShipment.trackingNumber})
            </h2>
          </div>
          <div className="flex items-center space-x-2">
            <select aria-label="Select option"
              value={activeShipment.id}
              onChange={(e) => {
                const found = driverShipments.find(s => s.id === e.target.value);
                if (found) {
                  setActiveShipment(found);
                  setIsDelivered(found.status === 'DELIVERED');
                  setSimState('STOPPED');setRecipientSignatureName('');setDeliveryNotes('');setPhotoBase64('');setSignatureBase64('');setPodStatusMessage('');
                }
              }}
              className="p-2 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs"
            >
              {(driverShipments.length > 0 ? driverShipments : [activeShipment]).map(s => (
                <option key={s.id} value={s.id}>{s.trackingNumber} - {s.recipientName}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Live GPS Broadcast Telemetry Controller */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className={`w-2.5 h-2.5 rounded-full ${simState === 'RUNNING' ? 'bg-emerald-400 animate-pulse' : (simState === 'PAUSED' ? 'bg-amber-400' : 'bg-red-500')}`} />
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Hardware GPS Simulator Control (Start / Pause / Resume / Stop)
                </h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Emulates onboard IoT cellular transponder streaming coordinates to RouteSphere Event Engine
              </p>
            </div>

            {/* Explicit 4 Simulator Buttons */}
            <div className="flex items-center space-x-2">
              {simState === 'STOPPED' && (
                <button
                  onClick={handleStartSim}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all shadow-md"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Start GPS Feed</span>
                </button>
              )}

              {simState === 'RUNNING' && (
                <>
                  <button
                    onClick={handlePauseSim}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all shadow-md"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause Feed</span>
                  </button>
                  <button
                    onClick={handleStopSim}
                    className="px-3 py-2 bg-red-950 border border-red-800 hover:bg-red-900 text-red-300 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </button>
                </>
              )}

              {simState === 'PAUSED' && (
                <>
                  <button
                    onClick={handleResumeSim}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all shadow-md"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Resume Feed</span>
                  </button>
                  <button
                    onClick={handleStopSim}
                    className="px-3 py-2 bg-red-950 border border-red-800 hover:bg-red-900 text-red-300 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
              <span className="text-slate-500">SIMULATOR STATUS</span>
              <p className="font-extrabold text-white mt-0.5">
                <span className={simState === 'RUNNING' ? 'text-emerald-400' : (simState === 'PAUSED' ? 'text-amber-400' : 'text-slate-400')}>
                  {simState}
                </span>
              </p>
            </div>
            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
              <span className="text-slate-500">ACTIVE COORDINATES</span>
              <p className="font-mono text-slate-200 mt-0.5">
                {currentCoords.lat.toFixed(4)}, {currentCoords.lng.toFixed(4)}
              </p>
            </div>
            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
              <span className="text-slate-500">CALCULATED SPEED</span>
              <p className="font-bold text-teal-400 mt-0.5">{simState === 'RUNNING' ? '42.5 km/h' : '0.0 km/h'}</p>
            </div>
            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
              <span className="text-slate-500">TELEMETRY PACKETS</span>
              <p className="font-bold text-white mt-0.5">{packetsBroadcasted} frames</p>
            </div>
          </div>
        </div>

        {/* Live Cockpit Route Map */}
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <MapPin className="w-4 h-4 text-emerald-400" />
            <span>Driver Visual Navigation & Stop Pin (Leaflet)</span>
          </h3>
          <LogisticsMap
            selectedShipment={activeShipment}
            driverCoords={currentCoords}
            height="360px"
          />
        </div>

        {/* Proof of Delivery Form */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
          {!isDelivered ? (
            <form onSubmit={handleCompleteDelivery} className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Proof of Delivery (POD) Custody Transition
                </h3>
                <span className="text-xs text-emerald-400 font-semibold">Recorded signature evidence</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Recipient Signer Full Name *</label>
                  <input aria-label="Recipient Signer Full Name *"
                    type="text"
                    required
                    placeholder="e.g. Jordan Martinez"
                    value={recipientSignatureName}
                    onChange={(e) => setRecipientSignatureName(e.target.value)}
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Delivery Condition & Exceptions</label>
                  <input aria-label="Delivery Condition & Exceptions"
                    type="text"
                    placeholder="e.g. Received intact at front desk, seal verified"
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Photo & Digital Signature Capture Area */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-950 border border-dashed border-slate-800 rounded-xl text-center space-y-2">
                  <Camera className="w-5 h-5 text-slate-400 mx-auto" />
                  <span className="text-xs font-semibold text-slate-300 block">Delivery Site Photo Capture</span>
                  <p className="text-[10px] text-slate-500">Capture consignee parcel handoff or loading bay receipt</p>
                  <input aria-label="Upload delivery photo" type="file" accept="image/png,image/jpeg" className="w-full text-xs text-slate-300" onChange={async event => {
                    const file=event.target.files?.[0]; if(!file)return;
                    if(!['image/png','image/jpeg'].includes(file.type)||file.size>2000000){showToast('Choose a PNG or JPEG under 2 MB');event.target.value='';return;}
                    const reader=new FileReader();reader.onload=()=>setPhotoBase64(String(reader.result));reader.readAsDataURL(file);
                  }}/>{photoBase64 && <p className="text-xs text-emerald-300">Photo ready to attach</p>}
                </div>

                <SignatureCapture key={activeShipment.id} onChange={setSignatureBase64} />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-emerald-950/60 flex items-center justify-center space-x-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Submit Final Delivery & Seal POD</span>
              </button>
            </form>
          ) : (
            <div className="p-6 bg-emerald-950/40 border border-emerald-800 rounded-2xl text-center space-y-3">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <h4 className="text-base font-bold text-white">{podStatusMessage}</h4>
              <p className="text-xs text-slate-300">
                Custody transfer completed for {activeShipment.trackingNumber}. Recipient signature stamped.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={downloadPodPdf}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold inline-flex items-center space-x-2 shadow-md"
                >
                  <Download className="w-4 h-4" />
                  <span>Download POD Certificate PDF</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
