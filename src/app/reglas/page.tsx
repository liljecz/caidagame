import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function ReglasPage() {
  return (
    <main className="tapete-surface min-h-screen px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl mahogany-frame rounded-3xl border border-amber-400/25 bg-[#122D21]/95 p-6 sm:p-8 space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-black/25 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al juego
        </Link>

        <header>
          <h1 className="font-display text-3xl font-black text-amber-100">
            Cómo jugar La Caída
          </h1>
          <p className="mt-2 text-sm text-emerald-100/80">
            Baraja española de 40 cartas (1 al 7, Sota 10, Caballo 11 y Rey 12; sin 8 ni 9). Meta: llegar a 24 puntos.
          </p>
        </header>

        <section className="space-y-4 text-sm leading-relaxed text-emerald-50/85">
          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              1. El Echado inicial
            </h2>
            <p className="mt-1">
              El jugador a la derecha del repartidor elige echar las 4 cartas iniciales <strong>&ldquo;del 1 al 4&rdquo;</strong> o <strong>&ldquo;del 4 al 1&rdquo;</strong>. Por cada carta que coincida con su posición, suma ese valor. Si no coincide ninguna, hay <em>Mal Echada</em> (+1 pt).
            </p>
          </div>

          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              2. Cantos al inicio de cada reparto
            </h2>
            <p className="mt-1">
              Antes de jugar la primera carta de cada mano de 3, se declaran los cantos: <strong>Ronda</strong> (1–4 pts), <strong>Tricia</strong> (5 pts), <strong>Patrulla</strong> (6 pts), <strong>Vigía</strong> (7 pts), <strong>Registro</strong> (1-11-12 = 8 pts) y <strong>Mariquera</strong> (mata-partida opcional).
            </p>
          </div>

          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              3. Caídas, Escaleras y Limpias
            </h2>
            <p className="mt-1">
              Si lanzas una carta igual a una en mesa, la recoges junto con toda la escalera consecutiva hacia arriba (saltando directo del 7 al 10). Si recoges exactamente la carta que acaba de botar el jugador anterior, haces <strong>¡Caída!</strong> (+1 del 1 al 7, +2 Sota, +3 Caballo, +4 Rey). Dejar la mesa vacía suma <strong>+4 pts de Limpia</strong>.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
