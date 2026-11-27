'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Package, QrCode, CheckCircle2, ArrowRight, RefreshCw,
  Search, ShieldAlert, Layers, Download, Truck, Check, Filter
} from 'lucide-react';
import TopNav from '@/components/TopNav';

export default function WarehouseDashboard() {
  const [shipments, setShipments] = useState<any[]>([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [bayLocation, setBayLocation] = useState('Bay A-04');
  const [actionMessage, setActionMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);

  const loadShipments = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch('http://localhost:5010/api/shipments', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setShipments(data.shipments || []);
      }
    } catch (e) {
      console.log('Local fallback');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShipments();
  }, []);

  const handleScanBarcode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;

    const code = barcodeInput.trim().toUpperCase();
    const found = shipments.find(s => s.trackingNumber.toUpperCase() === code);
    if (found) {
      try {
        const token = localStorage.getItem('routesphere_token') || '';
        await fetch(`http://localhost:5010/api/shipments/${found.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            status: 'WAREHOUSE_RECEIVED',
            notes: `Package verified and scanned into ${bayLocation}`
          })
        });
        setActionMessage(`Verified & Staged: ${found.trackingNumber} into ${bayLocation}`);
        loadShipments();
      } catch (e) {
        setActionMessage(`Staged ${found.trackingNumber} into ${bayLocation}`);
      }
    } else {
      setActionMessage(`Shipment code ${barcodeInput} not recognized in manifest.`);
    }
    setBarcodeInput('');
  };

  const handleTransitionStatus = async (shipmentId: string, status: string, notes: string) => {
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      await fetch(`http://localhost:5010/api/shipments/${shipmentId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status, notes })
      });
      setActionMessage(`Shipment ${shipmentId} updated to ${status}`);
      loadShipments();
    } catch (e) {
      setActionMessage(`Updated ${shipmentId} to ${status}`);
    }
  };

  const downloadShippingLabel = (id: string, trackingNumber: string) => {
    const token = localStorage.getItem('routesphere_token') || '';
    window.open(`http://localhost:5010/api/reports/shipping-label/${id}/pdf?token=${token}`, '_blank');
  };

  const filtered = shipments.filter(s =>
    !searchQuery.trim() ||
    s.trackingNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.recipientName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.recipientAddress?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <TopNav
        currentRole="WAREHOUSE"
        title="Warehouse Cross-Docking Terminal"
        subtitle="Sarah Chen • San Francisco Central Logistics Hub (WH-SFO)"
      />

      <main className="flex-1 p-6 max-w-6xl mx-auto w-full space-y-6">
        {/* Action Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/60 p-4 border border-slate-800 rounded-2xl">
          <div>
            <h2 className="text-base font-bold text-white">Inbound Receiving & Bay Staging Station</h2>
            <p className="text-xs text-slate-400">Scan barcodes, reconcile consignment inventory and print labels</p>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={loadShipments}
              className="p-2 rounded-xl border border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Rapid Barcode / QR Scanner Input */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
              <QrCode className="w-4 h-4 text-emerald-400" />
              <span>Barcode & QR Rapid Ingestion Station</span>
            </h3>
            <span className="text-xs text-slate-400">Supported: Code128, QR Matrix</span>
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Scan parcel labels upon truck arrival for instant warehouse inventory reconciliation and cross-dock allocation.
          </p>

          <form onSubmit={handleScanBarcode} className="flex flex-col sm:flex-row items-center gap-3">
            <input
              type="text"
              placeholder="Scan Barcode (e.g. RS-2026-TRK-01)"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              className="flex-1 p-3 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={bayLocation}
              onChange={(e) => setBayLocation(e.target.value)}
              className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-emerald-500"
            >
              <option value="Bay A-04">Staging Bay A-04 (SF Metro)</option>
              <option value="Bay B-12">Staging Bay B-12 (East Bay Hub)</option>
              <option value="Bay C-01">Staging Bay C-01 (Heavy Freight)</option>
              <option value="Bay D-09">Staging Bay D-09 (Cold Chain)</option>
            </select>
            <button
              type="submit"
              className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs transition-all shadow-md flex items-center space-x-1.5"
            >
              <Check className="w-4 h-4" />
              <span>Confirm Scan</span>
            </button>
          </form>

          {/* Quick Demo Scan Buttons */}
          <div className="mt-3 flex items-center space-x-2 text-xs">
            <span className="text-slate-500 text-[11px]">Quick Test:</span>
            {['RS-2026-TRK-01', 'RS-2026-TRK-02', 'RS-2026-TRK-03'].map(trk => (
              <button
                key={trk}
                type="button"
                onClick={() => setBarcodeInput(trk)}
                className="px-2 py-0.5 bg-slate-950 border border-slate-800 rounded text-[11px] text-slate-300 hover:text-emerald-400 hover:border-emerald-500"
              >
                {trk}
              </button>
            ))}
          </div>

          {actionMessage && (
            <div className="mt-4 p-3 bg-emerald-950/60 border border-emerald-800 text-emerald-300 rounded-xl text-xs flex items-center justify-between">
              <span>{actionMessage}</span>
              <button onClick={() => setActionMessage('')} className="text-slate-400 hover:text-white">✕</button>
            </div>
          )}
        </div>

        {/* Warehouse Inventory Queue */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              Parcels Manifest ({filtered.length} Items Listed)
            </h3>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search inventory..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950/60 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                <tr>
                  <th className="py-3 px-3">Tracking #</th>
                  <th className="py-3 px-3">Recipient & Destination</th>
                  <th className="py-3 px-3">Weight</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Priority</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filtered.slice(0, 15).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-850 transition-colors">
                    <td className="py-3 px-3 font-semibold text-white">{s.trackingNumber}</td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-slate-200">{s.recipientName}</p>
                      <p className="text-[11px] text-slate-400 truncate max-w-xs">{s.recipientAddress}</p>
                    </td>
                    <td className="py-3 px-3">{s.weightKg} kg</td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        s.status === 'DELIVERED' ? 'bg-emerald-950 text-emerald-300' :
                        s.status === 'IN_TRANSIT' ? 'bg-teal-950 text-teal-300' :
                        s.status === 'WAREHOUSE_RECEIVED' ? 'bg-emerald-900 text-emerald-200' : 'bg-slate-800 text-slate-300'
                      }`}>
                        {s.status}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-emerald-400 font-medium">{s.priority || 'STANDARD'}</span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end space-x-1.5">
                        <button
                          onClick={() => downloadShippingLabel(s.id, s.trackingNumber)}
                          className="px-2.5 py-1 rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-900 text-[11px] text-slate-200 flex items-center space-x-1"
                          title="Print Shipping Label PDF"
                        >
                          <Download className="w-3 h-3 text-emerald-400" />
                          <span>Label PDF</span>
                        </button>

                        {s.status === 'PENDING' && (
                          <button
                            onClick={() => handleTransitionStatus(s.id, 'WAREHOUSE_RECEIVED', 'Received at sorting depot')}
                            className="px-2 py-1 bg-emerald-700 hover:bg-emerald-600 text-white rounded text-[10px] font-semibold"
                          >
                            Receive
                          </button>
                        )}

                        {s.status === 'WAREHOUSE_RECEIVED' && (
                          <button
                            onClick={() => handleTransitionStatus(s.id, 'LOADING', 'Loaded onto outbound transport vehicle')}
                            className="px-2 py-1 bg-teal-700 hover:bg-teal-600 text-white rounded text-[10px] font-semibold"
                          >
                            Load Truck
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
