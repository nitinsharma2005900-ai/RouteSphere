'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ShieldCheck, Truck, Users, Package, AlertTriangle,
  Download, RefreshCw, BarChart2, TrendingUp, Calendar,
  CheckCircle, Plus, Tool, Clock, Wrench
} from 'lucide-react';
import TopNav from '@/components/TopNav';
import LogisticsMap from '@/components/LogisticsMap';

export default function AdminDashboard() {
  const [kpis, setKpis] = useState<any>({
    totalShipments: 50,
    inTransit: 14,
    delivered: 21,
    delayed: 6,
    fleetTotal: 15,
    fleetActive: 12,
    fleetUtilizationRate: 80.0,
    onTimeDeliveryRate: 88.0,
    weeklyVolume: [
      { day: 'Mon', delivered: 42, delayed: 3 },
      { day: 'Tue', delivered: 55, delayed: 4 },
      { day: 'Wed', delivered: 48, delayed: 2 },
      { day: 'Thu', delivered: 63, delayed: 5 },
      { day: 'Fri', delivered: 71, delayed: 3 },
      { day: 'Sat', delivered: 35, delayed: 1 },
      { day: 'Sun', delivered: 22, delayed: 0 }
    ]
  });
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [maintenance, setMaintenance] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showMaintModal, setShowMaintModal] = useState(false);
  const [newMaint, setNewMaint] = useState({ vehicleId: 'RS-TRK-01', maintenanceType: 'ROUTINE_INSPECTION', description: '', cost: '450' });
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const [kpiRes, vehRes, drvRes, whRes, mRes] = await Promise.all([
        fetch('http://localhost:5010/api/analytics/kpis', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('http://localhost:5010/api/fleet/vehicles', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('http://localhost:5010/api/fleet/drivers', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('http://localhost:5010/api/warehouses', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('http://localhost:5010/api/maintenance', { headers: { Authorization: `Bearer ${token}` } })
      ]);
      if (kpiRes.ok) setKpis(await kpiRes.json());
      if (vehRes.ok) setVehicles(await vehRes.json());
      if (drvRes.ok) setDrivers(await drvRes.json());
      if (whRes.ok) setWarehouses(await whRes.json());
      if (mRes.ok) setMaintenance(await mRes.json());
    } catch (e) {
      console.log('Using local fallback state');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const downloadCsv = () => {
    const token = localStorage.getItem('routesphere_token') || '';
    window.open(`http://localhost:5010/api/reports/shipments/csv?token=${token}`, '_blank');
    showToast('Fleet CSV export downloaded successfully');
  };

  const downloadAnalyticsPdf = () => {
    const token = localStorage.getItem('routesphere_token') || '';
    window.open(`http://localhost:5010/api/reports/analytics/pdf?token=${token}`, '_blank');
    showToast('Executive Analytics Audit PDF generated & downloaded');
  };

  const downloadMaintenancePdf = () => {
    const token = localStorage.getItem('routesphere_token') || '';
    window.open(`http://localhost:5010/api/reports/maintenance/pdf?token=${token}`, '_blank');
    showToast('Fleet Maintenance & Asset Report PDF downloaded');
  };

  const handleToggleVehicleStatus = async (veh: any) => {
    const nextStatus = veh.status === 'MAINTENANCE' ? 'AVAILABLE' : 'MAINTENANCE';
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch(`http://localhost:5010/api/fleet/vehicles/${veh.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: nextStatus })
      });
      if (res.ok) {
        showToast(`Vehicle ${veh.vehicleNumber} status updated to ${nextStatus}`);
        fetchData();
      }
    } catch (e) {
      showToast(`Vehicle ${veh.vehicleNumber} marked as ${nextStatus}`);
    }
  };

  const handleCreateMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch('http://localhost:5010/api/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(newMaint)
      });
      if (res.ok) {
        showToast(`Service scheduled for vehicle ${newMaint.vehicleId}`);
        setShowMaintModal(false);
        fetchData();
      }
    } catch (e) {
      showToast(`Scheduled service for ${newMaint.vehicleId}`);
      setShowMaintModal(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <TopNav
        currentRole="ADMIN"
        title="Fleet Administrator Control Tower"
        subtitle="RouteSphere Global Telemetry & Governance Network"
      />

      {/* Main Command Dashboard */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full space-y-6">
        {/* Toast Notification Banner */}
        {toastMessage && (
          <div className="p-3 bg-emerald-950/90 border border-emerald-800 text-emerald-300 text-xs rounded-xl flex items-center justify-between shadow-xl animate-in fade-in">
            <span className="flex items-center space-x-2">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span>{toastMessage}</span>
            </span>
            <button onClick={() => setToastMessage('')} className="text-slate-400 hover:text-white">✕</button>
          </div>
        )}

        {/* Action Header & Report Triggers */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 p-4 border border-slate-800 rounded-2xl">
          <div>
            <h2 className="text-base font-bold text-white">Live Network Operations & Fleet Governance</h2>
            <p className="text-xs text-slate-400">Monitoring 15 fleet vehicles across 5 Bay Area distribution hubs</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={downloadAnalyticsPdf}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center space-x-1.5 transition-all shadow-md"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Analytics PDF</span>
            </button>
            <button
              onClick={downloadMaintenancePdf}
              className="px-3.5 py-2 rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-900 text-xs font-semibold text-slate-200 flex items-center space-x-1.5 transition-all shadow-md"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Maintenance PDF</span>
            </button>
            <button
              onClick={downloadCsv}
              className="px-3.5 py-2 rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-900 text-xs font-semibold text-slate-200 flex items-center space-x-1.5 transition-all shadow-md"
            >
              <Download className="w-3.5 h-3.5 text-teal-400" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={fetchData}
              className="p-2 rounded-xl border border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
              title="Refresh Telemetry"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* KPI Bento Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-md">
            <span className="text-[11px] text-slate-400 uppercase font-semibold">TOTAL ACTIVE SHIPMENTS</span>
            <div className="text-3xl font-extrabold text-white mt-1">{kpis.totalShipments || 50}</div>
            <span className="text-[10px] text-emerald-400 mt-1 block">Live across 5 regional depots</span>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-md">
            <span className="text-[11px] text-slate-400 uppercase font-semibold">FLEET ASSET UTILIZATION</span>
            <div className="text-3xl font-extrabold text-emerald-400 mt-1">{kpis.fleetUtilizationRate || 80.0}%</div>
            <span className="text-[10px] text-slate-400 mt-1 block">{kpis.fleetActive || 12} of {kpis.fleetTotal || 15} deployed</span>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-md">
            <span className="text-[11px] text-slate-400 uppercase font-semibold">ON-TIME DELIVERY SLA</span>
            <div className="text-3xl font-extrabold text-teal-400 mt-1">{kpis.onTimeDeliveryRate || 88.0}%</div>
            <span className="text-[10px] text-slate-400 mt-1 block">SLA Target: 85.0% threshold</span>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-md">
            <span className="text-[11px] text-slate-400 uppercase font-semibold">DELAYS & EXCEPTIONS</span>
            <div className="text-3xl font-extrabold text-amber-400 mt-1">{kpis.delayed || 6}</div>
            <span className="text-[10px] text-amber-500 mt-1 block">Traffic / Bridge corridor delays</span>
          </div>
        </div>

        {/* Interactive Map Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>Bay Area Live Fleet Command Map (Leaflet)</span>
            </h3>
            <span className="text-xs text-slate-400">CartoDB Dark Tile Feed • 15 GPS Transponders Active</span>
          </div>
          <LogisticsMap
            vehicles={vehicles}
            warehouses={warehouses}
            height="420px"
          />
        </div>

        {/* Weekly Delivery Volume Visual Chart Breakdown */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
              <BarChart2 className="w-4 h-4 text-emerald-400" />
              <span>Weekly Dispatch Volume & Daily SLA Trend</span>
            </h3>
            <span className="text-xs text-slate-400">Past 7 Operational Days</span>
          </div>

          <div className="grid grid-cols-7 gap-3 pt-4">
            {(kpis.weeklyVolume || [
              { day: 'Mon', delivered: 42, delayed: 3 },
              { day: 'Tue', delivered: 55, delayed: 4 },
              { day: 'Wed', delivered: 48, delayed: 2 },
              { day: 'Thu', delivered: 63, delayed: 5 },
              { day: 'Fri', delivered: 71, delayed: 3 },
              { day: 'Sat', delivered: 35, delayed: 1 },
              { day: 'Sun', delivered: 22, delayed: 0 }
            ]).map((w: any, idx: number) => {
              const maxVol = 75;
              const heightPct = Math.min(100, Math.round((w.delivered / maxVol) * 100));
              return (
                <div key={idx} className="flex flex-col items-center space-y-2">
                  <div className="text-[11px] font-bold text-emerald-400">{w.delivered}</div>
                  <div className="w-full bg-slate-950 rounded-lg h-32 flex items-end p-1">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className="w-full bg-gradient-to-t from-emerald-700 to-emerald-500 rounded-md transition-all hover:opacity-90"
                      title={`${w.delivered} Delivered, ${w.delayed} Delayed`}
                    />
                  </div>
                  <span className="text-xs font-semibold text-slate-300">{w.day}</span>
                  <span className="text-[10px] text-slate-500">+{w.delayed} del</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Fleet Assets & Driver Management Sections */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Fleet Status List */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
                <Truck className="w-4 h-4 text-emerald-400" />
                <span>Heavy Fleet & Electric Assets ({vehicles.length || 15} Units)</span>
              </h3>
              <button
                onClick={() => setShowMaintModal(true)}
                className="px-2.5 py-1 rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:text-white text-[11px] flex items-center space-x-1"
              >
                <Plus className="w-3 h-3 text-emerald-400" />
                <span>Schedule Service</span>
              </button>
            </div>
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {(vehicles.length ? vehicles : [
                { id: 'VEH-01', vehicleNumber: 'RS-TRK-01', make: 'Freightliner', model: 'eCascadia', status: 'IN_TRANSIT', fuelLevel: 84, capacityWeightKg: 18000 },
                { id: 'VEH-02', vehicleNumber: 'RS-TRK-02', make: 'Volvo', model: 'VNR Electric', status: 'ASSIGNED', fuelLevel: 92, capacityWeightKg: 15000 },
                { id: 'VEH-03', vehicleNumber: 'RS-TRK-03', make: 'Ford', model: 'E-Transit 350', status: 'AVAILABLE', fuelLevel: 76, capacityWeightKg: 2200 },
                { id: 'VEH-04', vehicleNumber: 'RS-TRK-04', make: 'Rivian', model: 'Commercial Van', status: 'MAINTENANCE', fuelLevel: 45, capacityWeightKg: 2500 },
                { id: 'VEH-05', vehicleNumber: 'RS-TRK-05', make: 'Mercedes', model: 'eActros', status: 'IN_TRANSIT', fuelLevel: 88, capacityWeightKg: 14000 },
              ]).map((veh, i) => (
                <div key={i} className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-200">{veh.vehicleNumber}</span>
                    <p className="text-slate-400">{veh.make} {veh.model} • Cap: {veh.capacityWeightKg}kg</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="text-right">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        veh.status === 'IN_TRANSIT' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' :
                        veh.status === 'AVAILABLE' ? 'bg-slate-800 text-slate-300' :
                        veh.status === 'MAINTENANCE' ? 'bg-amber-950 text-amber-300 border border-amber-800' : 'bg-teal-950 text-teal-300'
                      }`}>
                        {veh.status}
                      </span>
                      <p className="text-[10px] text-slate-500 mt-0.5">Battery: {veh.fuelLevel}%</p>
                    </div>
                    <button
                      onClick={() => handleToggleVehicleStatus(veh)}
                      title="Toggle Service State"
                      className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors border border-slate-800"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Driver Roster */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
                <Users className="w-4 h-4 text-teal-400" />
                <span>Certified Carrier Drivers ({drivers.length || 20} Operators)</span>
              </h3>
            </div>
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {(drivers.length ? drivers : [
                { name: 'David Miller', licenseNumber: 'DL-CA-994101', status: 'ASSIGNED', safetyScore: 99.2, totalDeliveries: 155 },
                { name: 'James Wilson', licenseNumber: 'DL-CA-994102', status: 'AVAILABLE', safetyScore: 98.4, totalDeliveries: 190 },
                { name: 'Maria Rodriguez', licenseNumber: 'DL-CA-994105', status: 'ON_DUTY', safetyScore: 97.9, totalDeliveries: 220 },
                { name: 'Michael Chang', licenseNumber: 'DL-CA-994103', status: 'ASSIGNED', safetyScore: 99.0, totalDeliveries: 142 },
                { name: 'Kevin Patel', licenseNumber: 'DL-CA-994107', status: 'AVAILABLE', safetyScore: 96.8, totalDeliveries: 110 },
              ]).map((drv, i) => (
                <div key={i} className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-200">{drv.name}</span>
                    <p className="text-slate-400">Lic: {drv.licenseNumber} • Score: {drv.safetyScore}%</p>
                  </div>
                  <div className="text-right">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-950 text-emerald-300 border border-emerald-800">
                      {drv.status}
                    </span>
                    <p className="text-[10px] text-slate-500 mt-1">{drv.totalDeliveries || 120} Completed Runs</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Maintenance Log Modal */}
        {showMaintModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
              <h3 className="text-base font-bold text-white mb-3">Schedule Preventative Vehicle Service</h3>
              <form onSubmit={handleCreateMaintenance} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Target Vehicle</label>
                  <select
                    value={newMaint.vehicleId}
                    onChange={(e) => setNewMaint({ ...newMaint, vehicleId: e.target.value })}
                    className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  >
                    {vehicles.map(v => (
                      <option key={v.id} value={v.vehicleNumber}>{v.vehicleNumber} ({v.model})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Service Type</label>
                  <select
                    value={newMaint.maintenanceType}
                    onChange={(e) => setNewMaint({ ...newMaint, maintenanceType: e.target.value })}
                    className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  >
                    <option value="ROUTINE_INSPECTION">Routine Inspection</option>
                    <option value="BRAKE_SERVICE">Brake Service</option>
                    <option value="TIRE_ROTATION">Tire Rotation & Alignment</option>
                    <option value="BATTERY_DIAGNOSTICS">Electric Drivetrain / Battery</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Work Description</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 50,000-mile comprehensive diagnostic check"
                    value={newMaint.description}
                    onChange={(e) => setNewMaint({ ...newMaint, description: e.target.value })}
                    className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Estimated Cost ($)</label>
                  <input
                    type="number"
                    value={newMaint.cost}
                    onChange={(e) => setNewMaint({ ...newMaint, cost: e.target.value })}
                    className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  />
                </div>
                <div className="flex items-center justify-end space-x-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowMaintModal(false)}
                    className="px-3 py-1.5 text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl"
                  >
                    Create Work Order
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
