import './globals.css';
import Providers from '@/components/Providers';

export const metadata = {
  title: 'RouteSphere — Advanced Logistics Command Platform',
  description: 'Enterprise Fleet, Shipment, Dispatch & Real-Time Delivery Tracking Platform',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-emerald-500 selection:text-white">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
