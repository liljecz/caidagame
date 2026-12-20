'use client';

import Link from 'next/link';
import { Home, RefreshCw } from 'lucide-react';

export default function RoomError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="tapete-surface flex min-h-screen items-center justify-center px-4">
      <div className="mahogany-frame max-w-md rounded-3xl border border-amber-400/30 bg-[#122D21]/95 p-6 text-center space-y-4">
        <h1 className="font-display text-2xl font-black text-amber-100">
          Se perdió un momento la conexión
        </h1>
        <p className="text-sm text-emerald-100/80">
          La partida sigue guardada en el servidor. Pulsa reconectar para volver a tu asiento.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-[#1E1305] cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Reconectar a la mesa
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/30 bg-black/30 px-4 py-2.5 text-sm font-bold text-amber-100"
          >
            <Home className="h-4 w-4" />
            Inicio
          </Link>
        </div>
      </div>
    </div>
  );
}
