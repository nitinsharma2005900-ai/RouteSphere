'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
const paths: Record<string,string>={ADMIN:'admin',DISPATCHER:'dispatcher',DRIVER:'driver',WAREHOUSE_OPERATOR:'warehouse',CUSTOMER:'customer'};
export default function DashboardLayout({children}:{children:React.ReactNode}){
  const router=useRouter();const pathname=usePathname();
  const {data:user,isError,isPending}=useQuery({queryKey:['session',pathname],queryFn:async()=> (await apiFetch('/api/auth/me')).json(),retry:false,staleTime:0});
  const target=user?`/dashboard/${paths[user.role]}`:null;
  useEffect(()=>{if(isError)router.replace('/login');else if(target && pathname!==target)router.replace(target);},[isError,target,pathname,router]);
  if(isPending || isError || pathname!==target)return <main className="min-h-screen grid place-items-center text-emerald-300" role="status">Verifying workspace access…</main>;
  return children;
}
