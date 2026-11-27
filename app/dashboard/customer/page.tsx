'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Users, Package, Download, MapPin, Clock, CheckCircle2,
  AlertTriangle, Search, FileText, ArrowRight, ShieldCheck, RefreshCw
} from 'lucide-react';
import TopNav from '@/components/TopNav';
import LogisticsMap from '@/components/LogisticsMap';

export default function CustomerDashboard() {
  const [shipments, setShipments] = useState<any[]>([]);
  const [selectedShipment, setSelectedShipment] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchCustomerShipments = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch('http://localhost:5010/api/shipments', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setShipments(data.shipments || []);
        if (data.shipments?.length && !selectedShipment) {
          fetchShipmentDetails(data.shipments[0].id);
        }
      }
    } catch (e) {
      console.log('Local fallback');
    } finally {
      setLoading(false);
    }
  };

  const fetchShipmentDetails = async (id: string) => {
    try {
      const token = localStorage.getItem('routesphere_token') || '';
      const res = await fetch(`http://localhost:5010/api/shipments/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setSelectedShipment(await res.json());
      }
    } catch (e) {
      const found = shipments.find(s => s.id === id);
      if (found) setSelectedShipment(found);
    }
  };

  useEffect(() => {
    fetchCustomerShipments();
  }, []);

  const downloadShipmentPdf = (id: string) => {
    const token = localStorage.getItem('routesphere_token') || '';
    window.open(`http://localhost:5010/api/reports/shipment-summary/${id}/pdf?token=${token}`, '_blank');
  };

  const downloadPodPdf = (id: string) => {
    const token = localStorage.getItem('routesphere_token') || '';
    window.open(`http://localhost:5010/api/reports/pod/${id}/pdf?token=${token}`, '_blank');
  };

  const downloadLabelPdf = (id: string) => {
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
        currentRole="CUSTOMER"
        title="Customer Consignee Portal"
        subtitle="Apex Global Logistics LLC • Verified Commercial Account"
      />

      <main className="flex-1 p-6 max-w-7xl mx-auto w-full space-y-6">
        {/* Action Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/60 p-4 border border-slate-800 rounded-2xl">
          <div>
            <h2 className="text-base font-bold text-white">Consignment Orders & Custody Verification</h2>
            <p className="text-xs text-slate-400">Real-time checkpoint verification and legal delivery documents</p>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={fetchCustomerShipments}
              className="p-2 rounded-xl border border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
              title="Refresh Orders"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Shipment History List */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 lg:col-span-1 flex flex-col shadow-xl">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-3">
              Your Consignment Orders ({filtered.length})
            </h3>

            <div className="relative mb-3">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search orders..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-emerald-500"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[550px] pr-1">
              {filtered.map((s) => (
                <div
                  key={s.id}
                  onClick={() => fetchShipmentDetails(s.id)}
                  className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                    selectedShipment?.id === s.id
                      ? 'border-emerald-500 bg-emerald-950/40 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{s.trackingNumber}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded ${
                      s.status === 'DELIVERED' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-slate-800 text-slate-300'
                    }`}>
                      {s.status}
                    </span>
                  </div>
                  <p className="text-slate-400 text-[11px] mt-1 truncate">{s.recipientAddress}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-500 mt-2">
                    <span>Weight: {s.weightKg} kg</span>
                    <span>{new Date(s.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Selected Shipment Details and Verified Downloads */}
          <div className="lg:col-span-2 space-y-6">
            {selectedShipment ? (
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-4 gap-3">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500">Live Telemetry Details</span>
                    <h3 className="text-xl font-bold text-emerald-400 mt-0.5">{selectedShipment.trackingNumber}</h3>
                    <p className="text-xs text-slate-400 mt-1">{selectedShipment.description || 'Commercial Freight Consignment'}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => downloadShipmentPdf(selectedShipment.id)}
                      className="px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-900 text-xs font-semibold text-slate-200 flex items-center space-x-1.5 transition-all shadow-md"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Summary PDF</span>
                    </button>
                    <button
                      onClick={() => downloadLabelPdf(selectedShipment.id)}
                      className="px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-900 text-xs font-semibold text-slate-200 flex items-center space-x-1.5 transition-all shadow-md"
                    >
                      <Download className="w-3.5 h-3.5 text-teal-400" />
                      <span>Label PDF</span>
                    </button>
                    {selectedShipment.status === 'DELIVERED' && (
                      <button
                        onClick={() => downloadPodPdf(selectedShipment.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center space-x-1.5 transition-all shadow-md"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>POD Certificate</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Delay Alert Notification Banner */}
                {selectedShipment.isDelayed && (
                  <div className="p-3 bg-amber-950/60 border border-amber-800 text-amber-300 text-xs rounded-xl flex items-center space-x-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                    <span>Transit Advisory: {selectedShipment.delayReason || 'Regional corridor congestion. Updated ETA calculated.'}</span>
                  </div>
                )}

                {/* Origin & Destination Bento Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                    <span className="text-slate-500 font-semibold uppercase text-[10px]">Origin Supplier</span>
                    <p className="text-slate-200 font-bold mt-1">{selectedShipment.senderName}</p>
                    <p className="text-slate-400 mt-0.5">{selectedShipment.senderAddress}</p>
                  </div>
                  <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                    <span className="text-slate-500 font-semibold uppercase text-[10px]">Destination Consignee</span>
                    <p className="text-slate-200 font-bold mt-1">{selectedShipment.recipientName}</p>
                    <p className="text-slate-400 mt-0.5">{selectedShipment.recipientAddress}</p>
                  </div>
                </div>

                {/* Map Section for Customer */}
                <div className="space-y-2">
                  <span className="text-xs font-bold text-white uppercase tracking-wider block">Real-Time Routing Radar</span>
                  <LogisticsMap
                    selectedShipment={selectedShipment}
                    height="280px"
                  />
                </div>

                {/* Status Milestones & Audit Timeline */}
                <div className="p-4 bg-slate-950/40 rounded-xl border border-slate-800 space-y-3">
                  <span className="text-xs font-bold text-white uppercase tracking-wider block">
                    Verified Custody Milestones & Chain of Custody
                  </span>
                  <div className="space-y-3">
                    {(selectedShipment.history || [
                      { status: 'PENDING', notes: 'Order created in portal', recordedAt: selectedShipment.createdAt },
                      { status: selectedShipment.status, notes: 'Current verified checkpoint', recordedAt: selectedShipment.updatedAt }
                    ]).map((h: any, i: number) => (
                      <div key={i} className="flex items-start space-x-3 text-xs">
                        <div className="w-2.5 h-2.5 mt-1 rounded-full bg-emerald-400 flex-shrink-0"></div>
                        <div>
                          <p className="font-semibold text-slate-200">
                            {h.status} — <span className="text-slate-400 font-normal">{h.notes || h.location}</span>
                          </p>
                          <span className="text-[10px] text-slate-500">{new Date(h.recordedAt).toLocaleString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center text-slate-500 text-sm bg-slate-900/60 rounded-2xl border border-slate-800">
                Select a shipment order to inspect live telemetry and download verification certificates.
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
