'use client';
import { apiFetch as fetch, downloadReport } from '@/lib/api';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Package, Truck, Layers, Users, X, ArrowRight, ShieldCheck, Download } from 'lucide-react';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole: string;
}

export default function GlobalSearchModal({ isOpen, onClose, currentRole }: GlobalSearchModalProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [shipments, setShipments] = useState<any[]>([]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      const token = localStorage.getItem('routesphere_token') || '';
      fetch('/api/shipments', {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(res => res.json())
        .then(data => {
          if (data && data.shipments) setShipments(data.shipments);
        })
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filtered = query.trim()
    ? shipments.filter(s =>
        s.trackingNumber.toLowerCase().includes(query.toLowerCase()) ||
        s.recipientName?.toLowerCase().includes(query.toLowerCase()) ||
        s.recipientAddress?.toLowerCase().includes(query.toLowerCase())
      ).slice(0, 6)
    : shipments.slice(0, 5);

  const handleSelectRole = (path: string) => {
    onClose();
    router.push(path);
  };

  return (
    <div className="fixed inset-0 z-[999] flex items-start justify-center pt-20 px-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Search Input Bar */}
        <div className="p-4 border-b border-slate-800 flex items-center space-x-3">
          <Search className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <input
            type="text"
            autoFocus
            aria-label="Search shipments"
            placeholder="Type tracking number, recipient, address, or jump to workspace..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-white placeholder-slate-500 text-sm focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Area */}
        <div className="p-4 max-h-96 overflow-y-auto space-y-4 text-xs">
          {/* Quick Nav Section */}
          {!query && (
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
                Quick Portal Navigation
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { label: 'Admin Command', path: '/dashboard/admin', icon: ShieldCheck },
                  { label: 'Dispatcher Hub', path: '/dashboard/dispatcher', icon: Layers },
                  { label: 'Driver Cockpit', path: '/dashboard/driver', icon: Truck },
                  { label: 'Warehouse Station', path: '/dashboard/warehouse', icon: Package },
                  { label: 'Customer Portal', path: '/dashboard/customer', icon: Users },
                ].filter(item=>item.path===`/dashboard/${currentRole.toLowerCase()}`).map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={idx}
                      onClick={() => handleSelectRole(item.path)}
                      className="p-2.5 rounded-xl border border-slate-800 bg-slate-950/60 hover:border-emerald-500/60 hover:bg-emerald-950/20 text-slate-300 hover:text-white flex items-center space-x-2 text-left transition-all"
                    >
                      <Icon className="w-4 h-4 text-emerald-400" />
                      <span className="font-medium truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filtered Shipments */}
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
              {query ? `Matching Shipments (${filtered.length})` : 'Recent Shipments'}
            </span>
            <div className="space-y-1.5">
              {filtered.map((s) => (
                <div
                  key={s.id}
                  onClick={() => {
                    onClose();
                    downloadReport(`/api/reports/shipment-summary/${s.id}/pdf`);
                  }}
                  title="Download shipment summary PDF"
                  role="button"
                  tabIndex={0}
                  onKeyDown={event=>{if(event.key==='Enter'){onClose();downloadReport(`/api/reports/shipment-summary/${s.id}/pdf`);}}}
                  className="p-3 rounded-xl border border-slate-800 bg-slate-950/40 hover:bg-slate-850 hover:border-emerald-500/50 flex items-center justify-between cursor-pointer transition-all"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-300 flex items-center justify-center font-bold">
                      <Package className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-white">{s.trackingNumber}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          {s.status}
                        </span>
                      </div>
                      <p className="text-slate-400 text-[11px] mt-0.5 truncate max-w-sm">
                        {s.recipientName} • {s.recipientAddress}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-emerald-400 font-semibold">{s.weightKg} kg</span>
                    <p className="text-[10px] text-slate-500 mt-0.5">{s.priority || 'STANDARD'}</p>
                  </div>
                </div>
              ))}

              {filtered.length === 0 && (
                <div className="p-6 text-center text-slate-500">
                  No shipments found matching &quot;{query}&quot;
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer shortcuts */}
        <div className="px-4 py-2.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center space-x-3">
            <span>Press <kbd className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded border border-slate-700">ESC</kbd> to close</span>
            <span><kbd className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded border border-slate-700">Ctrl+K</kbd> to toggle</span>
          </div>
          <span className="text-emerald-400 font-medium">RouteSphere Command</span>
        </div>
      </div>
    </div>
  );
}
