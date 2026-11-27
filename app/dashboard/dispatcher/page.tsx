'use client';
import { apiFetch as fetch, downloadReport } from '@/lib/api';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Layers, Truck, Play, CheckCircle2, AlertCircle, RefreshCw,
  MapPin, Clock, Calendar, ArrowRight, Download, Navigation,
  Plus, AlertTriangle, FileText, Search
} from 'lucide-react';
import TopNav from '@/components/TopNav';
import LogisticsMap from '@/components/LogisticsMap';

export default function DispatcherDashboard() {
  const [shipments, setShipments] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [selectedShipment, setSelectedShipment] = useState<any>(null);
  const [selectedVehicle, setSelectedVehicle] = useState('');
  const [selectedDriver, setSelectedDriver] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [optimizing, setOptimizing] = useState(false);
  const [optimizationResult, setOptimizationResult] = useState<any>(null);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDelayModal, setShowDelayModal] = useState(false);
  const [delayReason, setDelayReason] = useState('Heavy traffic congestion on Bay Bridge');
  const [newOrder, setNewOrder] = useState({
    recipientName: '',
    recipientAddress: '',
    recipientPhone: '+1 (555) 492-8811',
    weightKg: 85,
    volumeM3: 0.5,
    recipientLat: 37.7749,
    recipientLng: -122.4194,
    packageCount: 2,
    priority: 'EXPEDITED',
    description: 'Commercial Electronics Freight'
  });

  const loadData = async () => {
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const [sRes, vRes, dRes, wRes] = await Promise.all([
        fetch('/api/shipments', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/fleet/vehicles', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/fleet/drivers', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/warehouses', { headers: { Authorization: `Bearer ${token}` } })
      ]);
      if (sRes.ok) {
        const data = await sRes.json();
        setShipments(data.shipments || []);
        if (data.shipments?.length && !selectedShipment) setSelectedShipment(data.shipments[0]);
      }
      if (vRes.ok) setVehicles(await vRes.json());
      if (dRes.ok) setDrivers(await dRes.json());
      if (wRes.ok) setWarehouses(await wRes.json());
    } catch (e) {
      console.error('Unable to load data');
    }
  };

  useEffect(() => {
    loadData();
    const timer=setInterval(loadData,10000);return()=>clearInterval(timer);
  }, []);

  const handleAssignDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipment || !selectedVehicle || !selectedDriver) {
      setMessage({ text: 'Please select both vehicle and driver.', type: 'error' });
      return;
    }

    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch('/api/dispatch/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          shipmentId: selectedShipment.id,
          vehicleId: selectedVehicle,
          driverId: selectedDriver
        })
      });

      if (res.ok) {
        setMessage({ text: `Shipment ${selectedShipment.trackingNumber} successfully assigned and dispatched!`, type: 'success' });
        loadData();
      } else {
        const err = await res.json();
        setMessage({ text: err.message || err.error || 'Assignment error', type: 'error' });
      }
    } catch (e) {
      setMessage({ text: 'Assignment failed. Check resource availability and retry.', type: 'error' });
    }
  };

  const handleRunVrpOptimization = async () => {
    setOptimizing(true);
    setMessage(null);
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch('/api/routes/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          depot_latitude: 37.6547,
          depot_longitude: -122.4077,
          stops: shipments.filter(s => ['PENDING','READY_FOR_DISPATCH','WAREHOUSE_RECEIVED','LOADING'].includes(s.status)).slice(0,50).map(s => ({id:s.id,address:s.recipientAddress,latitude:s.recipientLat,longitude:s.recipientLng,demand_weight_kg:s.weightKg,demand_volume_m3:s.volumeM3})),
          vehicle: { id: vehicles.find(v => v.status === 'AVAILABLE')?.id || 'unassigned', max_weight_kg: vehicles.find(v => v.status === 'AVAILABLE')?.capacityWeightKg || 2000, max_volume_m3: vehicles.find(v => v.status === 'AVAILABLE')?.capacityVolumeM3 || 15, average_speed_kmh: 40 }
        })
      });

      if (res.ok) {
        const data = await res.json();
        setOptimizationResult(data);
        setMessage({ text: `Python 2-Opt heuristic VRP optimization computed: saved ${data.distance_savings_km} km (${data.percentage_savings}%)`, type: 'success' });
      }
    } catch (e) {
      setMessage({ text: 'Optimization failed. Check the route constraints and retry.', type: 'error' });
    } finally {
      setOptimizing(false);
    }
  };

  const handleCreateShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch('/api/shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(newOrder)
      });
      if (res.ok) {
        const created = await res.json();
        setMessage({ text: `Created shipment order ${created.trackingNumber}`, type: 'success' });
        setShowCreateModal(false);
        loadData();
      }
    } catch (e) {
      setMessage({ text: 'Shipment could not be saved. Please retry.', type: 'error' });
    }
  };

  const handleReportDelay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipment) return;
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch('/api/dispatch/report-delay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          shipmentId: selectedShipment.id,
          reason: delayReason,
          delayMinutes: 35
        })
      });
      if (res.ok) {
        setMessage({ text: `Delay alert registered for ${selectedShipment.trackingNumber}. ETA adjusted.`, type: 'success' });
        setShowDelayModal(false);
        loadData();
      }
    } catch (e) {
      setMessage({ text: 'Delay could not be saved. Please retry.', type: 'error' });
    }
  };

  const downloadManifestPdf = () => {
    const token = localStorage.getItem('routesphere_token') || '';
    downloadReport(`/api/reports/dispatch-manifest/pdf?token=${token}`);
  };

  const downloadRouteOptPdf = () => {
    const token = localStorage.getItem('routesphere_token') || '';
    downloadReport(`/api/reports/route-optimization/pdf?token=${token}`);
  };

  const filteredShipments = shipments.filter(s => {
    const matchesSearch = !searchFilter.trim() ||
      s.trackingNumber.toLowerCase().includes(searchFilter.toLowerCase()) ||
      s.recipientName?.toLowerCase().includes(searchFilter.toLowerCase()) ||
      s.recipientAddress?.toLowerCase().includes(searchFilter.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <TopNav
        currentRole="DISPATCHER"
        title="Dispatcher Desk & Dynamic Sequencing"
        subtitle="Carrier Allocation, Capacity Enforcement & VRP Optimization"
      />

      <main className="flex-1 p-6 max-w-7xl mx-auto w-full space-y-6">
        {/* Action Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/60 p-4 border border-slate-800 rounded-2xl">
          <div>
            <h2 className="text-base font-bold text-white">Central Dispatch & Capacity Allocation Desk</h2>
            <p className="text-xs text-slate-400">Automated vehicle routing problem solver with live carrier validation</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs flex items-center space-x-1.5 transition-all shadow-md"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Shipment</span>
            </button>
            <button
              onClick={handleRunVrpOptimization}
              disabled={optimizing}
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs flex items-center space-x-1.5 transition-all shadow-md"
            >
              <Play className={`w-3.5 h-3.5 ${optimizing ? 'animate-spin' : ''}`} />
              <span>{optimizing ? 'Solving VRP...' : 'Run Python VRP'}</span>
            </button>
            <button
              onClick={downloadManifestPdf}
              className="px-3.5 py-2 rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-900 text-xs font-semibold text-slate-200 flex items-center space-x-1.5 transition-all shadow-md"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Dispatch Manifest PDF</span>
            </button>
            {optimizationResult && (
              <button
                onClick={downloadRouteOptPdf}
                className="px-3.5 py-2 rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-900 text-xs font-semibold text-slate-200 flex items-center space-x-1.5 transition-all shadow-md"
              >
                <Download className="w-3.5 h-3.5 text-teal-400" />
                <span>Route Audit PDF</span>
              </button>
            )}
            <button
              onClick={loadData}
              className="p-2 rounded-xl border border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Feedback Message */}
        {message && (
          <div className={`p-4 rounded-xl text-xs flex items-center justify-between ${
            message.type === 'success' ? 'bg-emerald-950 border border-emerald-800 text-emerald-300' : 'bg-red-950 border border-red-800 text-red-300'
          }`}>
            <span>{message.text}</span>
            <button onClick={() => setMessage(null)} className="text-slate-400 hover:text-white">✕</button>
          </div>
        )}

        {/* Map Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>Regional Dispatch Radar & Active Corridor</span>
            </h3>
            {selectedShipment && (
              <span className="text-xs text-slate-400">
                Target Route: {selectedShipment.senderName} ➔ {selectedShipment.recipientName}
              </span>
            )}
          </div>
          <LogisticsMap
            routeGeojson={optimizationResult?.polyline_geojson}
            vehicles={vehicles}
            warehouses={warehouses}
            selectedShipment={selectedShipment}
            height="380px"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Shipment List with Filters */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 lg:col-span-1 flex flex-col shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Shipment Orders ({filteredShipments.length})</h3>
            </div>

            {/* Search and Status Dropdown */}
            <div className="space-y-2 mb-4">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input aria-label="Filter shipments..."
                  type="text"
                  placeholder="Filter shipments..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-emerald-500"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[10px]">
                {['ALL', 'PENDING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2 py-1 rounded-lg transition-all ${
                      statusFilter === st ? 'bg-emerald-600 text-white font-semibold' : 'bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto space-y-2 max-h-[500px] pr-1">
              {filteredShipments.map((s) => (
                <div
                  key={s.id}
                  onClick={() => setSelectedShipment(s)}
                  className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                    selectedShipment?.id === s.id
                      ? 'border-emerald-500 bg-emerald-950/40 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{s.trackingNumber}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded ${
                      s.status === 'DELIVERED' ? 'bg-emerald-950 text-emerald-300' :
                      s.status === 'IN_TRANSIT' ? 'bg-teal-950 text-teal-300' :
                      s.status === 'DISPATCHED' ? 'bg-emerald-900 text-emerald-200' : 'bg-slate-800 text-slate-300'
                    }`}>
                      {s.status}
                    </span>
                  </div>
                  <p className="text-slate-400 text-[11px] mt-1 truncate">{s.recipientAddress}</p>
                  <p className="text-slate-300 text-[11px] mt-1 truncate">{s.recipientName}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-500 mt-2">
                    <span>Weight: <strong className="text-slate-300">{s.weightKg} kg</strong></span>
                    <span>Priority: {s.priority}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Center & Right Column: Assignment & Optimization Details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Assignment Desk */}
            {selectedShipment && (
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500">Active Selection</span>
                    <h3 className="text-base font-bold text-white">
                      Assignment & Dispatch Manifest: <span className="text-emerald-400">{selectedShipment.trackingNumber}</span>
                    </h3>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setShowDelayModal(true)}
                      className="px-3 py-1.5 rounded-xl border border-amber-900/60 bg-amber-950/40 hover:bg-amber-900 text-amber-300 text-xs font-medium flex items-center space-x-1"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Report Delay</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                  <div>
                    <span className="text-slate-500">CONSIGNEE</span>
                    <p className="font-bold text-white mt-0.5">{selectedShipment.recipientName}</p>
                    <p className="text-slate-400 text-[11px]">{selectedShipment.recipientAddress}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">PAYLOAD & SPECS</span>
                    <p className="font-bold text-emerald-400 mt-0.5">{selectedShipment.weightKg} kg • {selectedShipment.packageCount || 1} Packages</p>
                    <p className="text-slate-400 text-[11px]">Status: {selectedShipment.status}</p>
                  </div>
                </div>

                <form onSubmit={handleAssignDispatch} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Select Fleet Vehicle</label>
                    <select aria-label="Select Fleet Vehicle"
                      value={selectedVehicle}
                      onChange={(e) => setSelectedVehicle(e.target.value)}
                      className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-emerald-500"
                    >
                      <option value="">-- Choose Fleet Vehicle --</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.vehicleNumber}>
                          {v.vehicleNumber} ({v.model} - Cap: {v.capacityWeightKg}kg - {v.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Select Certified Driver</label>
                    <select aria-label="Select Certified Driver"
                      value={selectedDriver}
                      onChange={(e) => setSelectedDriver(e.target.value)}
                      className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-emerald-500"
                    >
                      <option value="">-- Choose Driver --</option>
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.status} - Safety {d.safetyScore}%)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2 pt-2 flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                      Enforces server-side vehicle capacity checking before commit.
                    </span>
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center space-x-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirm & Dispatch Vehicle</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Python Route Optimization Result Card */}
            {optimizationResult && (
              <div className="bg-slate-900/80 border border-emerald-900/60 rounded-2xl p-6 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] text-emerald-400 uppercase font-bold tracking-wider">
                      2-Opt heuristic Python Microservice Result
                    </span>
                    <h3 className="text-base font-bold text-white">VRP Nearest-Neighbor & 2-Opt Sequence</h3>
                  </div>
                  <div className="text-right">
                    <span className="text-sm text-emerald-400 font-extrabold">-{optimizationResult.percentage_savings}% Distance Saved</span>
                    <p className="text-[10px] text-slate-400">{optimizationResult.distance_savings_km} km eliminated</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
                    <span className="text-slate-500 font-semibold">OPTIMIZED DISTANCE</span>
                    <p className="text-xl font-bold text-white mt-0.5">{optimizationResult.total_distance_km} km</p>
                    <span className="text-[10px] text-slate-400">Baseline FIFO: {optimizationResult.baseline_distance_km} km</span>
                  </div>
                  <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
                    <span className="text-slate-500 font-semibold">ESTIMATED DRIVING TIME</span>
                    <p className="text-xl font-bold text-teal-400 mt-0.5">{optimizationResult.total_duration_min} min</p>
                    <span className="text-[10px] text-emerald-400">CO2 Saved: ~1.9 kg</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-400">Optimized Stop Execution Sequence:</span>
                  {optimizationResult.optimized_stops?.map((stop: any) => (
                    <div key={stop.sequence} className="p-2.5 bg-slate-950/40 rounded-lg border border-slate-800/80 flex items-center justify-between text-xs">
                      <div className="flex items-center space-x-2">
                        <span className="w-5 h-5 rounded-full bg-emerald-900 text-emerald-300 font-bold flex items-center justify-center text-[10px]">
                          {stop.sequence}
                        </span>
                        <span className="font-medium text-slate-200">{stop.address}</span>
                      </div>
                      <span className="text-[10px] text-slate-400">+{stop.distance_from_prev_km} km ({stop.driving_time_min}m)</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Create Shipment Order Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
              <h3 className="text-base font-bold text-white mb-4">Create New Commercial Shipment Order</h3>
              <form onSubmit={handleCreateShipment} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Recipient Organization / Name</label>
                  <input aria-label="Recipient Organization / Name"
                    type="text"
                    required
                    placeholder="e.g. BioTech Research Labs"
                    value={newOrder.recipientName}
                    onChange={(e) => setNewOrder({ ...newOrder, recipientName: e.target.value })}
                    className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Destination Address</label>
                  <input aria-label="Destination Address"
                    type="text"
                    required
                    placeholder="e.g. 750 Mission Bay Blvd, San Francisco, CA"
                    value={newOrder.recipientAddress}
                    onChange={(e) => setNewOrder({ ...newOrder, recipientAddress: e.target.value })}
                    className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <label className="text-slate-400">Volume (m³)<input aria-label="Volume (m³)" type="number" min="0.001" step="0.001" required value={newOrder.volumeM3} onChange={e=>setNewOrder({...newOrder,volumeM3:Number(e.target.value)})} className="mt-1 w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"/></label>
                  <label className="text-slate-400">Destination latitude<input aria-label="Destination latitude" type="number" min="-90" max="90" step="any" required value={newOrder.recipientLat} onChange={e=>setNewOrder({...newOrder,recipientLat:Number(e.target.value)})} className="mt-1 w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"/></label>
                  <label className="text-slate-400">Destination longitude<input aria-label="Destination longitude" type="number" min="-180" max="180" step="any" required value={newOrder.recipientLng} onChange={e=>setNewOrder({...newOrder,recipientLng:Number(e.target.value)})} className="mt-1 w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"/></label>
                </div>
                <p className="text-slate-500">Sandbox coordinates default to central San Francisco. Set the actual destination coordinates for route planning.</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Weight (kg)</label>
                    <input aria-label="Weight (kg)"
                      type="number"
                      required
                      value={newOrder.weightKg}
                      onChange={(e) => setNewOrder({ ...newOrder, weightKg: Number(e.target.value) })}
                      className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Priority Class</label>
                    <select aria-label="Priority Class"
                      value={newOrder.priority}
                      onChange={(e) => setNewOrder({ ...newOrder, priority: e.target.value })}
                      className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
                    >
                      <option value="STANDARD">Standard</option>
                      <option value="EXPEDITED">Expedited</option>
                      <option value="CRITICAL_MEDICAL">Critical / Medical</option>
                    </select>
                  </div>
                </div>
                <div className="flex items-center justify-end space-x-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-3 py-1.5 text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl"
                  >
                    Create Shipment
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Delay Report Modal */}
        {showDelayModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
              <h3 className="text-base font-bold text-white mb-2">Report Transit Delay & Exception</h3>
              <p className="text-xs text-slate-400 mb-4">Adjusts customer ETA and generates persistent in-app alert</p>
              <form onSubmit={handleReportDelay} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Reason for Delay</label>
                  <input aria-label="Reason for Delay"
                    type="text"
                    required
                    value={delayReason}
                    onChange={(e) => setDelayReason(e.target.value)}
                    className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  />
                </div>
                <div className="flex items-center justify-end space-x-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowDelayModal(false)}
                    className="px-3 py-1.5 text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-xl"
                  >
                    Broadcast Delay Alert
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
