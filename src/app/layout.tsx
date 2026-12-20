import type { Metadata, Viewport } from 'next';
import { ServiceWorkerRegister } from '@/components/pwa/ServiceWorkerRegister';
import './globals.css';

export const metadata: Metadata = {
  title: 'Caída Venezolana Online',
  description:
    'Juego multijugador en tiempo real de Caída Venezolana — Modo Dinámico Automático y Modo Tradicional con Piedras y Palitos.',
  applicationName: 'Caída VE',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Caída VE',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#082419',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-[#082419] font-sans text-amber-50 antialiased selection:bg-amber-400/30 selection:text-amber-100">
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
