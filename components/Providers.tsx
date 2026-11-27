'use client';
import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
export default function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({defaultOptions:{queries:{retry:1,refetchOnWindowFocus:false}}}));
  const [message,setMessage] = useState('');
  useEffect(()=>{
    const listener = (event: Event) => setMessage((event as CustomEvent<string>).detail);
    window.addEventListener('routesphere:error',listener);
    return ()=>window.removeEventListener('routesphere:error',listener);
  },[]);
  return <QueryClientProvider client={client}>{children}{message && <div role="alert" className="fixed bottom-6 left-4 right-4 sm:left-auto sm:w-96 z-[2000] rounded-2xl border border-red-700 bg-red-950 p-4 text-sm text-red-100 shadow-2xl"><button aria-label="Dismiss error" className="float-right ml-4" onClick={()=>setMessage('')}>×</button>{message}</div>}</QueryClientProvider>;
}
