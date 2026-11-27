'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Navigation, Lock, Mail, ArrowRight, Shield, CheckCircle } from 'lucide-react';

const DEMO_USERS = [
  { role: 'ADMIN', name: 'Elena Rostova (Fleet Admin)', email: 'admin@routesphere.io', desc: 'Full control tower, fleet analytics, maintenance' },
  { role: 'DISPATCHER', name: 'Marcus Vance (Dispatcher)', email: 'dispatcher@routesphere.io', desc: 'VRP route optimization, live vehicle dispatch' },
  { role: 'DRIVER', name: 'David Miller (Driver)', email: 'driver@routesphere.io', desc: 'Driver cockpit, active stops, GPS broadcasting, POD' },
  { role: 'WAREHOUSE', name: 'Sarah Chen (Warehouse Op)', email: 'warehouse@routesphere.io', desc: 'Cross-docking, package loading & bay verification' },
  { role: 'CUSTOMER', name: 'Apex Global Logistics (Customer)', email: 'customer@routesphere.io', desc: 'Customer tracking portal, PDF POD certificates' },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@routesphere.io');
  const [password, setPassword] = useState('RouteSphere@2026');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('http://localhost:5010/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (res.ok) {
        const data = await res.json();
        localStorage.setItem('routesphere_token', data.token);
        localStorage.setItem('routesphere_user', JSON.stringify(data.user));

        // Route to respective role workspace
        const role = data.user.role.toLowerCase();
        if (role === 'admin') router.push('/dashboard/admin');
        else if (role === 'dispatcher') router.push('/dashboard/dispatcher');
        else if (role === 'driver') router.push('/dashboard/driver');
        else if (role === 'warehouse_operator') router.push('/dashboard/warehouse');
        else router.push('/dashboard/customer');
      } else {
        const err = await res.json();
        setError(err.error || 'Invalid authentication credentials');
      }
    } catch (err) {
      // In standalone client demo mode if express isn't reachable yet
      const selected = DEMO_USERS.find(u => u.email === email) || DEMO_USERS[0];
      localStorage.setItem('routesphere_token', 'demo-jwt-token-routesphere-2026');
      localStorage.setItem('routesphere_user', JSON.stringify({
        id: 'DEMO-USER-01',
        name: selected.name,
        email: selected.email,
        role: selected.role
      }));
      router.push(`/dashboard/${selected.role.toLowerCase() === 'warehouse' ? 'warehouse' : selected.role.toLowerCase()}`);
    } finally {
      setLoading(false);
    }
  };

  const selectDemoUser = (user: typeof DEMO_USERS[0]) => {
    setEmail(user.email);
    setPassword('RouteSphere@2026');
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center py-12 px-6 lg:px-8 relative">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_60%_at_50%_0%,rgba(16,185,129,0.12),transparent)]"></div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 mx-auto flex items-center justify-center shadow-xl shadow-emerald-950/60 mb-4">
          <Navigation className="w-6 h-6 text-white" />
        </div>
        <h2 className="text-3xl font-extrabold text-white tracking-tight">RouteSphere Command Login</h2>
        <p className="mt-2 text-sm text-slate-400">Enterprise RBAC Authentication & Mission Control</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-slate-900/90 border border-slate-800 py-8 px-6 shadow-2xl rounded-2xl sm:px-10">
          {error && (
            <div className="mb-4 p-3 bg-red-950/80 border border-red-800 text-red-300 text-xs rounded-xl">
              {error}
            </div>
          )}

          <form className="space-y-4" onSubmit={handleLogin}>
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-medium text-sm transition-all shadow-lg shadow-emerald-950/40 flex items-center justify-center space-x-2"
            >
              <span>{loading ? 'Authenticating...' : 'Sign In to Workspace'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Quick Demo Role Auto-Selector */}
          <div className="mt-8 pt-6 border-t border-slate-800">
            <span className="text-xs font-semibold text-slate-400 block mb-3 uppercase tracking-wider text-center">
              Instant Demo Access (5 Roles)
            </span>
            <div className="space-y-2">
              {DEMO_USERS.map((user) => (
                <button
                  key={user.role}
                  type="button"
                  onClick={() => selectDemoUser(user)}
                  className={`w-full text-left p-2.5 rounded-xl border text-xs transition-all flex items-center justify-between ${
                    email === user.email
                      ? 'border-emerald-500 bg-emerald-950/40 text-emerald-300'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <div>
                    <p className="font-semibold">{user.name}</p>
                    <p className="text-[10px] text-slate-500">{user.desc}</p>
                  </div>
                  {email === user.email && <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 ml-2" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
