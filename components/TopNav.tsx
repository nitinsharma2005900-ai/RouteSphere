'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Navigation, Search, ShieldCheck, Layers, Truck,
  Package, Users, LogOut, Download, Bell, HelpCircle
} from 'lucide-react';
import GlobalSearchModal from './GlobalSearchModal';

interface TopNavProps {
  currentRole: 'ADMIN' | 'DISPATCHER' | 'DRIVER' | 'WAREHOUSE' | 'CUSTOMER';
  title?: string;
  subtitle?: string;
}

export default function TopNav({ currentRole, title, subtitle }: TopNavProps) {
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const handleLogout = () => {
    localStorage.removeItem('routesphere_token');
    localStorage.removeItem('routesphere_user');
    router.push('/login');
  };

  const roleColors: Record<string, { bg: string; text: string; border: string }> = {
    ADMIN: { bg: 'bg-emerald-950', text: 'text-emerald-300', border: 'border-emerald-800' },
    DISPATCHER: { bg: 'bg-teal-950', text: 'text-teal-300', border: 'border-teal-800' },
    DRIVER: { bg: 'bg-emerald-950', text: 'text-emerald-300', border: 'border-emerald-800' },
    WAREHOUSE: { bg: 'bg-emerald-950', text: 'text-emerald-300', border: 'border-emerald-800' },
    CUSTOMER: { bg: 'bg-teal-950', text: 'text-teal-300', border: 'border-teal-800' },
  };

  const badge = roleColors[currentRole] || roleColors.ADMIN;

  return (
    <>
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur-md px-6 py-3.5 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          {/* Left: Branding & Current Workspace Title */}
          <div className="flex items-center space-x-4">
            <Link href="/" className="flex items-center space-x-2.5 group">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center shadow-md shadow-emerald-950/50 group-hover:scale-105 transition-transform">
                <Navigation className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-base text-white tracking-tight">
                Route<span className="text-emerald-400">Sphere</span>
              </span>
            </Link>

            <div className="hidden md:block h-5 w-px bg-slate-800" />

            <div className="hidden sm:block">
              <div className="flex items-center space-x-2">
                <h1 className="text-sm font-bold text-white leading-tight">
                  {title || `${currentRole} Workspace`}
                </h1>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${badge.bg} ${badge.text} ${badge.border}`}>
                  {currentRole}
                </span>
              </div>
              {subtitle && <p className="text-[11px] text-slate-400 leading-none mt-0.5">{subtitle}</p>}
            </div>
          </div>

          {/* Center: Global Search Pill */}
          <div className="hidden lg:flex items-center">
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center space-x-3 px-3.5 py-1.5 rounded-xl border border-slate-800 bg-slate-900/90 hover:bg-slate-850 hover:border-slate-700 text-xs text-slate-400 transition-all w-64 shadow-inner"
            >
              <Search className="w-3.5 h-3.5 text-emerald-400" />
              <span className="flex-1 text-left">Search (Ctrl+K)...</span>
              <kbd className="px-1.5 py-0.5 text-[10px] bg-slate-800 text-slate-300 rounded border border-slate-700">⌘K</kbd>
            </button>
          </div>

          {/* Right: Role Navigation Quick Switches & Logout */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            <button
              onClick={() => setSearchOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-800 bg-slate-900 text-slate-400 hover:text-white"
              title="Search"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Quick Portal Switcher Dropdown / Pills */}
            <div className="hidden md:flex items-center space-x-1 bg-slate-900/80 p-1 border border-slate-800 rounded-xl text-xs">
              <Link
                href="/dashboard/admin"
                className={`px-2.5 py-1 rounded-lg transition-colors ${currentRole === 'ADMIN' ? 'bg-emerald-600 text-white font-semibold' : 'text-slate-400 hover:text-white'}`}
              >
                Admin
              </Link>
              <Link
                href="/dashboard/dispatcher"
                className={`px-2.5 py-1 rounded-lg transition-colors ${currentRole === 'DISPATCHER' ? 'bg-emerald-600 text-white font-semibold' : 'text-slate-400 hover:text-white'}`}
              >
                Dispatch
              </Link>
              <Link
                href="/dashboard/driver"
                className={`px-2.5 py-1 rounded-lg transition-colors ${currentRole === 'DRIVER' ? 'bg-emerald-600 text-white font-semibold' : 'text-slate-400 hover:text-white'}`}
              >
                Driver
              </Link>
              <Link
                href="/dashboard/warehouse"
                className={`px-2.5 py-1 rounded-lg transition-colors ${currentRole === 'WAREHOUSE' ? 'bg-emerald-600 text-white font-semibold' : 'text-slate-400 hover:text-white'}`}
              >
                Warehouse
              </Link>
              <Link
                href="/dashboard/customer"
                className={`px-2.5 py-1 rounded-lg transition-colors ${currentRole === 'CUSTOMER' ? 'bg-emerald-600 text-white font-semibold' : 'text-slate-400 hover:text-white'}`}
              >
                Customer
              </Link>
            </div>

            {/* Sign Out Button */}
            <button
              onClick={handleLogout}
              className="p-2 rounded-xl border border-slate-800 bg-slate-900/80 hover:bg-red-950/40 hover:border-red-800 text-slate-400 hover:text-red-300 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <GlobalSearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
