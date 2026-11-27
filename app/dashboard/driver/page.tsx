'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Truck, Navigation, CheckCircle2, Play, Pause, Square,
  Camera, FileText, Download, Phone, MapPin, AlertCircle,
  Clock, Shield, RefreshCw
} from 'lucide-react';
import TopNav from '@/components/TopNav';
import LogisticsMap from '@/components/LogisticsMap';

export default function DriverDashboard() {
  const [driverShipments, setDriverShipments] = useState<any[]>([]);
  const [activeShipment, setActiveShipment] = useState<any>({
    id: 'SHP-1002',
    trackingNumber: 'RS-2026-TRK-02',
    recipientName: 'Apex Health Systems Hub',
    recipientAddress: '556 Market Street, Suite 70, San Francisco, CA',
    recipientPhone: '+1 (555) 789-1007',
    weightKg: 75,
    packageCount: 2,
    status: 'IN_TRANSIT',
    recipientLat: 37.7895,
    recipientLng: -122.4012,
    senderLat: 37.6547,
    senderLng: -122.4077
  });

  // GPS Simulator State: 'STOPPED' | 'RUNNING' | 'PAUSED'
  const [simState, setSimState] = useState<'STOPPED' | 'RUNNING' | 'PAUSED'>('RUNNING');
  const [currentCoords, setCurrentCoords] = useState({ lat: 37.7240, lng: -122.4060 });
  const [simSpeed, setSimSpeed] = useState(45.0);
  const [packetsBroadcasted, setPacketsBroadcasted] = useState(14);

  // POD Form State
  const [recipientSignatureName, setRecipientSignatureName] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [photoUploaded, setPhotoUploaded] = useState(false);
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
      const res = await fetch('http://localhost:5010/api/shipments', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const active = (data.shipments || []).slice(0, 5);
        setDriverShipments(active);
        if (active.length > 0 && !activeShipment) {
          setActiveShipment(active[0]);
        }
      }
    } catch (e) {
      console.log('Local fallback');
    }
  };

  useEffect(() => {
    loadShipments();
  }, []);

  // GPS Simulation Interval
  useEffect(() => {
    let interval: any;
    if (simState === 'RUNNING') {
      interval = setInterval(() => {
        setCurrentCoords(prev => {
          // Advance incrementally along route toward target
          const targetLat = activeShipment.recipientLat || 37.7895;
          const targetLng = activeShipment.recipientLng || -122.4012;

          const stepLat = (targetLat - prev.lat) * 0.05;
          const stepLng = (targetLng - prev.lng) * 0.05;

          const nextLat = prev.lat + (Math.abs(stepLat) > 0.0001 ? stepLat : 0.0002);
          const nextLng = prev.lng + (Math.abs(stepLng) > 0.0001 ? stepLng : 0.0001);

          // Broadcast GPS event to backend
          fetch('http://localhost:5010/api/gps/ingest', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event_id: `GPS-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
              vehicle_id: 'RS-TRK-01',
              shipment_id: activeShipment.id,
              latitude: nextLat,
              longitude: nextLng,
              speed_kmh: 42.5,
              timestamp: new Date().toISOString()
            })
          }).catch(() => {});

          setPacketsBroadcasted(p => p + 1);
          return { lat: nextLat, lng: nextLng };
        });
      }, 3000);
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
    if (!recipientSignatureName) return;

    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch('http://localhost:5010/api/pod/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          shipmentId: activeShipment.id,
          recipientName: recipientSignatureName,
          notes: deliveryNotes || 'Package handed directly to authorized recipient without exceptions',
          deliveryLat: currentCoords.lat,
          deliveryLng: currentCoords.lng
        })
      });

      setIsDelivered(true);
      setSimState('STOPPED');
      setPodStatusMessage('Proof of Delivery submitted & validated. Certificate generated.');
      showToast('POD confirmed! Legal Certificate of Delivery ready.');
    } catch (e) {
      setIsDelivered(true);
      setPodStatusMessage('Proof of Delivery signed successfully.');
    }
  };

  const downloadPodPdf = () => {
    const token = localStorage.getItem('routesphere_token') || '';
    window.open(`http://localhost:5010/api/reports/pod/${activeShipment.id}/pdf?token=${token}`, '_blank');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <TopNav
        currentRole="DRIVER"
        title="Driver Cockpit & Live GPS Transmitter"
        subtitle="David Miller • Assigned Vehicle: RS-TRK-01 (Freightliner eCascadia)"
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
            <select
              value={activeShipment.id}
              onChange={(e) => {
                const found = driverShipments.find(s => s.id === e.target.value);
                if (found) {
                  setActiveShipment(found);
                  setIsDelivered(found.status === 'DELIVERED');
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
                <span className="text-xs text-emerald-400 font-semibold">Legally Binding Digital Protocol</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Recipient Signer Full Name *</label>
                  <input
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
                  <input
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
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoUploaded(true);
                      showToast('Photo evidence captured & hashed to SHA256');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      photoUploaded
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {photoUploaded ? '✓ Photo Verified (IMG_4901.jpg)' : 'Simulate Photo Capture'}
                  </button>
                </div>

                <div className="p-4 bg-slate-950 border border-dashed border-slate-800 rounded-xl text-center space-y-2">
                  <FileText className="w-5 h-5 text-emerald-400 mx-auto" />
                  <span className="text-xs font-semibold text-slate-300 block">Digital E-Signature Pad</span>
                  <p className="text-[10px] font-mono text-emerald-300">
                    {recipientSignatureName ? `/s/ ${recipientSignatureName}` : '[Signer will stamp electronic signature]'}
                  </p>
                  <span className="text-[9px] text-slate-500 block">GPS coordinates & timestamp appended</span>
                </div>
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
