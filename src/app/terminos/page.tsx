import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function TerminosPage() {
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
            Términos de Uso
          </h1>
          <p className="mt-2 text-sm text-emerald-100/80">
            Condiciones de uso de Caída Venezolana Online (&ldquo;Caída VE&rdquo;).
          </p>
        </header>

        <section className="space-y-4 text-sm leading-relaxed text-emerald-50/85">
          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              1. Naturaleza del juego (Solo entretenimiento)
            </h2>
            <p className="mt-1">
              Esta aplicación recrea de forma gratuita el juego tradicional venezolano de mesa <strong>La Caída</strong>. No es un casino, no promueve juegos de azar con dinero real, no permite apuestas ni ofrece premios o recompensas económicas.
            </p>
          </div>

          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              2. Conducta en salas multijugador
            </h2>
            <p className="mt-1">
              Los jugadores se comprometen a utilizar apodos respetuosos al crear o unirse a salas. El anfitrión tiene el control para cerrar la sala en cualquier momento y las mesas inactivas se cierran automáticamente tras 10 minutos.
            </p>
          </div>

          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              3. Jerga tradicional venezolana
            </h2>
            <p className="mt-1">
              Términos como <em>Echado</em>, <em>Piedras y Palitos</em>, <em>Mal Dan</em>, <em>Patrulla</em>, <em>Vigía</em>, <em>Registro</em> y <em>Mariquera</em> pertenecen estrictamente al folclore y vocabulario clásico de las reglas populares del juego de mesa en Venezuela, utilizados únicamente como nombres de jugadas dentro de la partida.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
