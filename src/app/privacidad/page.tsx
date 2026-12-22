import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { ClearLocalDataButton } from '@/components/legal/ClearLocalDataButton';

export default function PrivacidadPage() {
  return (
    <main className="tapete-surface min-h-screen px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl mahogany-frame rounded-3xl border border-amber-400/25 bg-[#122D21]/95 p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-black/25 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al juego
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            Última actualización: 2026
          </span>
        </div>

        <header>
          <h1 className="font-display text-3xl font-black text-amber-100">
            Política de Privacidad
          </h1>
          <p className="mt-2 text-sm text-emerald-100/80">
            Caída Venezolana Online (&ldquo;Caída VE&rdquo;) respeta tu privacidad y solo procesa la información mínima indispensable para el funcionamiento de las partidas.
          </p>
        </header>

        <section className="space-y-4 text-sm leading-relaxed text-emerald-50/85">
          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              1. Datos que recopilamos y su uso
            </h2>
            <ul className="mt-1.5 list-disc pl-5 space-y-1">
              <li>
                <strong>Apodo en mesa:</strong> se guarda localmente en tu dispositivo (<code>localStorage</code>) y se muestra a los demás participantes dentro de la sala a la que te unas.
              </li>
              <li>
                <strong>Identificador de sesión anónima (solo modo online):</strong> al crear o unirte a una mesa multijugador, Supabase Auth genera un identificador anónimo temporal para proteger tu mano privada de cartas mediante Row Level Security (RLS).
              </li>
              <li>
                <strong>Modo sin internet (Bots):</strong> funciona 100% de forma local en tu dispositivo y no envía ningún dato a servidores externos.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              2. Datos que NO recopilamos
            </h2>
            <p className="mt-1">
              No solicitamos ni almacenamos nombres reales, correos electrónicos, números de teléfono, ubicación GPS, contactos, fotos ni identificadores publicitarios. La aplicación no contiene anuncios ni vende datos a terceros.
            </p>
          </div>

          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              3. Retención y eliminación de datos
            </h2>
            <p className="mt-1">
              Las salas multijugador se cierran automáticamente tras 10 minutos de inactividad. Puedes eliminar tu apodo guardado y cerrar tu sesión anónima en cualquier momento desde el siguiente botón:
            </p>
            <div className="mt-3">
              <ClearLocalDataButton />
            </div>
          </div>

          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              4. Juego sin apuestas ni dinero real
            </h2>
            <p className="mt-1">
              Caída Venezolana Online es un juego de cartas tradicional exclusivamente de entretenimiento gratuito. No existen apuestas con dinero real, compras dentro de la aplicación ni premios monetarios.
            </p>
          </div>

          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              5. Seguridad y menores de edad
            </h2>
            <p className="mt-1">
              Toda la comunicación con el servidor multijugador viaja cifrada mediante HTTPS/WSS. La aplicación es apta para todo público y no recopila información personal de menores.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
