'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Play, RotateCcw } from 'lucide-react';
import {
  computeTableLadder,
  createCard,
  type Card,
  type CardValue,
} from '@/lib/game-engine';
import { SpanishCard } from '@/components/cards/SpanishCard';
import { FullscreenButton } from '@/components/ui/FullscreenButton';
import {
  playCaidaSound,
  playCardSnapSound,
  playCantoSound,
  playPiedraClickSound,
} from '@/lib/audio/sounds';

const LESSON_TITLES = [
  '1. Escalera 7 → 10',
  '2. Caída y Limpia',
  '3. Echado y Cantos',
  '4. Piedras y Robo',
  '5. Modos 2, 3 y 4',
] as const;

const L1_INITIAL_TABLE: readonly Card[] = [
  createCard('bastos', 2),
  createCard('oros', 6),
  createCard('copas', 7),
  createCard('espadas', 10),
  createCard('oros', 11),
];

const L1_HAND: readonly Card[] = [
  createCard('copas', 4),
  createCard('espadas', 6),
  createCard('bastos', 12),
];

const L2_TABLE_CARD = createCard('espadas', 12);
const L2_HAND: readonly Card[] = [
  createCard('copas', 3),
  createCard('oros', 12),
  createCard('bastos', 5),
];

const L3_REGISTRO_HAND: readonly Card[] = [
  createCard('oros', 1),
  createCard('oros', 11),
  createCard('espadas', 12),
];

export function TutorialClient() {
  const [step, setStep] = useState<number>(0);

  // Estado interactivo Lección 1 (Escalera 7 -> 10)
  const [l1Hover, setL1Hover] = useState<CardValue | null>(null);
  const [l1Done, setL1Done] = useState(false);
  const [l1Msg, setL1Msg] = useState<string | null>(null);

  // Estado interactivo Lección 2 (Caída + Limpia)
  const [l2Done, setL2Done] = useState(false);
  const [l2Msg, setL2Msg] = useState<string | null>(null);

  // Estado interactivo Lección 3 (Cantos)
  const [l3Declared, setL3Declared] = useState(false);

  // Estado interactivo Lección 4 (Modo Tradicional: Piedras y Robo)
  const [l4ClaimedPiedras, setL4ClaimedPiedras] = useState(false);
  const [l4Stolen, setL4Stolen] = useState(false);

  const l1ShadedIds = new Set(
    l1Hover !== null && !l1Done
      ? computeTableLadder(L1_INITIAL_TABLE, l1Hover).map((c) => c.id)
      : []
  );

  function handleL1Play(card: Card) {
    if (l1Done) return;
    playCardSnapSound();
    if (card.value === 6) {
      setL1Done(true);
      setL1Hover(null);
      setL1Msg(
        '¡Exacto! Jugaste el 6 y barriste en escalera 6 → 7 → 10 → 11 (4 cartas de la mesa + la tuya). En baraja española de 40 cartas no existen el 8 ni el 9, así que del 7 salta directo a la Sota (10).'
      );
    } else {
      setL1Msg(
        `El ${card.value} no coincide con ninguna carta en la mesa, así que quedaría suelto en el tapete. Prueba tocar el 6 de Espadas.`
      );
    }
  }

  function handleL2Play(card: Card) {
    if (l2Done) return;
    if (card.value === 12) {
      playCaidaSound(8);
      setL2Done(true);
      setL2Msg(
        '¡CAÍDA Y MESA LIMPIA! Como recogiste exactamente el Rey (12) que acababa de lanzar el rival anterior, ganas +4 pts por Caída de Rey, más +4 pts por dejar la mesa vacía = ¡+8 tantos en una sola jugada!'
      );
    } else {
      playCardSnapSound();
      setL2Msg(
        'Para hacerle Caída al rival debes lanzar una carta del mismo valor que la que él acaba de tirar ("Última"). Lanza tu 12 de Oros.'
      );
    }
  }

  return (
    <main className="tapete-surface min-h-screen px-4 py-6 sm:py-9">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        {/* Cabecera */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#254636] bg-[#0E2319] px-3.5 py-2 text-xs font-semibold text-[#DCE8E1] hover:bg-[#153425]"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al inicio
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/reglas"
              className="inline-flex min-h-10 items-center rounded-xl border border-[#254636] bg-[#0E2319] px-3 py-2 text-xs font-semibold text-[#B7CEC1] hover:text-[#F7F1E3]"
            >
              Reglamento escrito
            </Link>
            <FullscreenButton />
          </div>
        </header>

        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F7F1E3]">
            Aprende a jugar Caída Venezolana
          </h1>
          <p className="mt-1 text-sm text-[#95B3A3]">
            Practica cada jugada sobre el tapete en menos de 2 minutos.
          </p>
        </div>

        {/* Navegador de lecciones */}
        <nav
          aria-label="Lecciones del tutorial"
          className="flex flex-wrap gap-1.5 rounded-2xl border border-[#254636] bg-[#0E2319] p-1.5"
        >
          {LESSON_TITLES.map((title, idx) => (
            <button
              key={title}
              type="button"
              onClick={() => setStep(idx)}
              className={`min-h-10 flex-1 min-w-[120px] rounded-xl px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                step === idx
                  ? 'bg-[#D9A438] text-[#191106] font-bold'
                  : 'text-[#95B3A3] hover:bg-[#143023] hover:text-[#F7F1E3]'
              }`}
            >
              {title}
            </button>
          ))}
        </nav>

        {/* Tarjeta de lección activa */}
        <section className="mahogany-frame rounded-2xl border border-[#254636] bg-[#0E2319] p-5 space-y-5">
          {step === 0 ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#F7F1E3]">
                    Lección 1: Recoger en Escalera y el Salto 7 → 10
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#B7CEC1]">
                    Cuando lanzas una carta igual a una de la mesa, te llevas esa carta y{' '}
                    <strong>todas las consecutivas hacia arriba</strong>. Como no hay 8 ni 9, la escalera sube:{' '}
                    <code className="text-[#F3D999]">1-2-3-4-5-6-7-10-11-12</code>.
                  </p>
                </div>
                {l1Done ? (
                  <button
                    type="button"
                    onClick={() => {
                      setL1Done(false);
                      setL1Msg(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2E5441] bg-[#143023] px-2.5 py-1.5 text-xs font-semibold text-[#DCE8E1] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Repetir
                  </button>
                ) : null}
              </div>

              {/* Mini Tapete */}
              <div className="rounded-2xl border border-[#2E5441] bg-[#092116] p-4 space-y-3">
                <p className="text-center text-[11px] font-semibold uppercase tracking-wider text-[#8EAC9C]">
                  Cartas en la mesa {l1Hover === 6 && !l1Done ? '· (Sombreadas las que vas a tomar)' : ''}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 min-h-[115px]">
                  <AnimatePresence>
                    {(l1Done ? [L1_INITIAL_TABLE[0]!] : L1_INITIAL_TABLE).map((c) => (
                      <SpanishCard
                        key={c.id}
                        card={c}
                        size="sm"
                        shadedForCapture={l1ShadedIds.has(c.id)}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </div>

              {/* Tu mano */}
              <div className="space-y-2">
                <p className="text-center text-xs font-semibold text-[#F3D999]">
                  Pasa el cursor o toca el <strong>6 de Espadas</strong> en tu mano para barrer la escalera:
                </p>
                <div className="flex items-center justify-center gap-3">
                  {L1_HAND.filter((c) => !(l1Done && c.value === 6)).map((c) => (
                    <SpanishCard
                      key={c.id}
                      card={c}
                      size="md"
                      disabled={l1Done}
                      onMouseEnter={() => setL1Hover(c.value)}
                      onMouseLeave={() => setL1Hover(null)}
                      onClick={() => handleL1Play(c)}
                    />
                  ))}
                </div>
              </div>

              {l1Msg ? (
                <div className="rounded-xl border border-[#D9A438]/50 bg-[#173626] p-3.5 text-xs leading-relaxed text-[#F7F1E3]">
                  {l1Msg}
                </div>
              ) : null}
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#F7F1E3]">
                    Lección 2: ¡Caída! y Mesa Limpia
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#B7CEC1]">
                    Si recoges <strong>exactamente la carta que acaba de soltar el jugador anterior</strong> (marcada como{' '}
                    <span className="text-emerald-300 font-semibold">Última</span>), es <strong>¡Caída!</strong>. Si además dejas el tapete sin cartas, sumas <strong>+4 tantos de Limpia</strong>.
                  </p>
                </div>
                {l2Done ? (
                  <button
                    type="button"
                    onClick={() => {
                      setL2Done(false);
                      setL2Msg(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2E5441] bg-[#143023] px-2.5 py-1.5 text-xs font-semibold text-[#DCE8E1] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Repetir
                  </button>
                ) : null}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-xl border border-emerald-500/35 bg-[#091C13] p-2">
                  <p className="font-bold text-emerald-300">Cartas 1 al 7</p>
                  <p className="text-[#F7F1E3] font-semibold">+1 pto</p>
                </div>
                <div className="rounded-xl border border-amber-400/35 bg-[#091C13] p-2">
                  <p className="font-bold text-amber-300">Sota (10)</p>
                  <p className="text-[#F7F1E3] font-semibold">+2 pts</p>
                </div>
                <div className="rounded-xl border border-orange-400/35 bg-[#091C13] p-2">
                  <p className="font-bold text-orange-300">Caballo (11)</p>
                  <p className="text-[#F7F1E3] font-semibold">+3 pts</p>
                </div>
                <div className="rounded-xl border border-rose-400/35 bg-[#091C13] p-2">
                  <p className="font-bold text-rose-300">Rey (12)</p>
                  <p className="text-[#F7F1E3] font-semibold">+4 pts</p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#2E5441] bg-[#092116] p-4 space-y-2">
                <p className="text-center text-xs text-[#95B3A3]">
                  El rival acaba de lanzar el <strong>12 de Espadas</strong> y está solo en la mesa:
                </p>
                <div className="flex items-center justify-center min-h-[120px]">
                  {!l2Done ? (
                    <SpanishCard card={L2_TABLE_CARD} size="sm" highlighted />
                  ) : (
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="rounded-xl border border-[#D9A438] bg-[#241D0E] px-5 py-3 text-center"
                    >
                      <p className="font-display text-lg font-bold text-[#F3D999]">
                        ¡CAÍDA DE REY (+4) + LIMPIA (+4) = +8 PTS!
                      </p>
                    </motion.div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-center text-xs font-semibold text-[#F3D999]">
                  Toca tu <strong>12 de Oros</strong> para caerle al Rey:
                </p>
                <div className="flex items-center justify-center gap-3">
                  {L2_HAND.filter((c) => !(l2Done && c.value === 12)).map((c) => (
                    <SpanishCard
                      key={c.id}
                      card={c}
                      size="md"
                      disabled={l2Done}
                      onClick={() => handleL2Play(c)}
                    />
                  ))}
                </div>
              </div>

              {l2Msg ? (
                <div className="rounded-xl border border-[#D9A438]/50 bg-[#173626] p-3.5 text-xs leading-relaxed text-[#F7F1E3]">
                  {l2Msg}
                </div>
              ) : null}
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F7F1E3]">
                  Lección 3: El Echado y los Cantos de Mano
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#B7CEC1]">
                  Al empezar un mazo, el jugador &ldquo;mano&rdquo; elige si el repartidor echa las 4 cartas iniciales{' '}
                  <strong>Del 1 al 4</strong> o <strong>Del 4 al 1</strong> (cada coincidencia suma su valor en puntos). Luego,{' '}
                  <strong>antes de lanzar la 1ra carta de cada reparto de 3</strong>, se declaran los cantos:
                </p>
              </div>

              <div className="rounded-2xl border border-[#2E5441] bg-[#092116] p-4 flex flex-col items-center gap-3">
                <p className="text-xs font-semibold text-[#95B3A3]">
                  Ejemplo: te repartieron <strong>1 (As), 11 (Caballo) y 12 (Rey)</strong>:
                </p>
                <div className="flex items-center justify-center gap-2.5">
                  {L3_REGISTRO_HAND.map((c) => (
                    <SpanishCard key={c.id} card={c} size="sm" />
                  ))}
                </div>
                {!l3Declared ? (
                  <button
                    type="button"
                    onClick={() => {
                      playCantoSound();
                      setL3Declared(true);
                    }}
                    className="btn-brass min-h-11 rounded-xl px-5 py-2.5 text-xs font-bold cursor-pointer"
                  >
                    Cantar ¡Registro! (+8 pts)
                  </button>
                ) : (
                  <p className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9A438]/60 bg-[#173626] px-4 py-2 text-xs font-bold text-[#F3D999]">
                    <CheckCircle2 className="h-4 w-4" />
                    ¡Registro cantado! Si dos jugadores cantan, solo cobra el canto de mayor jerarquía.
                  </p>
                )}
              </div>

              {/* Tabla resumida de cantos */}
              <div className="overflow-hidden rounded-xl border border-[#254636] bg-[#081710] text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-[#1E3B2D] bg-[#0D2318] text-[#B7CEC1]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Canto</th>
                      <th className="px-3 py-2 font-semibold">3 cartas en mano</th>
                      <th className="px-3 py-2 text-right font-semibold">Puntos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#172F23] text-[#DCE8E1]">
                    <tr>
                      <td className="px-3 py-1.5 font-semibold">Ronda (1–7 / 10 / 11 / 12)</td>
                      <td className="px-3 py-1.5 text-[#95B3A3]">2 cartas iguales</td>
                      <td className="px-3 py-1.5 text-right font-bold text-[#F3D999]">1 / 2 / 3 / 4</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5 font-semibold">Trivilín (o Mariquera)</td>
                      <td className="px-3 py-1.5 text-[#95B3A3]">3 cartas iguales (mata partida en Tradicional)</td>
                      <td className="px-3 py-1.5 text-right font-bold text-[#F3D999]">5 pts / Gana</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5 font-semibold">Patrulla</td>
                      <td className="px-3 py-1.5 text-[#95B3A3]">3 en escalera (ej. 6-7-10)</td>
                      <td className="px-3 py-1.5 text-right font-bold text-[#F3D999]">6 pts</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5 font-semibold">Vigía</td>
                      <td className="px-3 py-1.5 text-[#95B3A3]">2 iguales + 1 consecutiva (ej. 5-5-6)</td>
                      <td className="px-3 py-1.5 text-right font-bold text-[#F3D999]">7 pts</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5 font-semibold">Registro</td>
                      <td className="px-3 py-1.5 text-[#95B3A3]">1 (As), 11 (Caballo) y 12 (Rey)</td>
                      <td className="px-3 py-1.5 text-right font-bold text-[#F3D999]">8 pts</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F7F1E3]">
                  Lección 4: Modo Tradicional (Piedras, Palitos y Robo)
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#B7CEC1]">
                  El juego incluye dos estilos: <strong>Dinámico</strong> (suma puntos y escaleras automáticamente) y{' '}
                  <strong>Tradicional</strong> (como en una mesa venezolana real: tú tomas tus piedras del pozo y puedes robar cartas que tu rival olvidó recoger).
                </p>
              </div>

              {/* Simulación guiada de Piedras y Palitos */}
              <div className="rounded-2xl border border-[#2E5441] bg-[#092116] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#F7F1E3]">
                  1. ¿Cómo funcionan las Piedras y Palitos?
                </p>
                <p className="text-xs text-[#95B3A3]">
                  Cada tanto vale <strong>1 piedra</strong>. Al juntar 5 piedras se cambian por <strong>1 palito (5 pts)</strong>. Los primeros 12 tantos son &ldquo;Malas&rdquo; y los siguientes 12 son &ldquo;Buenas&rdquo; hasta llegar a 24. Ahora el panel te muestra un botón directo con tus piedras ganadas:
                </p>
                {!l4ClaimedPiedras ? (
                  <button
                    type="button"
                    onClick={() => {
                      playPiedraClickSound();
                      setL4ClaimedPiedras(true);
                    }}
                    className="btn-brass min-h-11 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer"
                  >
                    Probar: Tomar mis +4 piedras
                  </button>
                ) : (
                  <p className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9A438]/60 bg-[#173626] px-3.5 py-2 text-xs font-bold text-[#F3D999]">
                    <CheckCircle2 className="h-4 w-4" />
                    ¡+4 piedras sumadas a tu bandeja! Así de sencillo es cobrar en Modo Tradicional.
                  </p>
                )}
              </div>

              {/* Simulación de carta olvidada */}
              <div className="rounded-2xl border border-[#2E5441] bg-[#092116] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#F7F1E3]">
                  2. Robo de carta olvidada
                </p>
                <p className="text-xs text-[#95B3A3]">
                  En Modo Tradicional debes tocar las cartas de la escalera antes de tirar tu carta. Si tu rival recoge un 5 pero olvida tocar el 6 que seguía en escalera, el 6 queda marcado como <strong>¡Robable!</strong>:
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  {!l4Stolen ? (
                    <>
                      <SpanishCard
                        card={createCard('copas', 6)}
                        size="xs"
                        stealable
                      />
                      <button
                        type="button"
                        onClick={() => {
                          playCardSnapSound();
                          setL4Stolen(true);
                        }}
                        className="min-h-10 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
                      >
                        ¡Robar carta olvidada!
                      </button>
                    </>
                  ) : (
                    <p className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-[#173626] px-3.5 py-2 text-xs font-bold text-emerald-200">
                      <CheckCircle2 className="h-4 w-4" />
                      ¡Carta robada para tu montón de carteo final!
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F7F1E3]">
                  Lección 5: Mesas de 2, 3 y 4 Jugadores y Carteo Final
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#B7CEC1]">
                  Cuando se agotan las 40 cartas del mazo, el último jugador en haber recogido se lleva las cartas sobrantes del tapete y se cuentan las cartas acumuladas:
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-[#254636] bg-[#091811] p-3.5 space-y-1.5">
                  <p className="font-bold text-[#F3D999]">1 vs 1 (2 jugadores)</p>
                  <p className="text-[#95B3A3]">
                    6 repartos por mazo. Cada carta por encima de <strong>20 cartas</strong> vale +1 pto (ej. 24 cartas = +4 pts).
                  </p>
                </div>
                <div className="rounded-xl border border-[#254636] bg-[#091811] p-3.5 space-y-1.5">
                  <p className="font-bold text-[#F3D999]">3 Jugadores (Individual)</p>
                  <p className="text-[#95B3A3]">
                    4 repartos exactos. El Repartidor suma desde <strong>14 cartas</strong> y los otros dos desde <strong>13 cartas</strong> (14+13+13 = 40).
                  </p>
                </div>
                <div className="rounded-xl border border-[#254636] bg-[#091811] p-3.5 space-y-1.5">
                  <p className="font-bold text-[#F3D999]">Parejas (2 vs 2)</p>
                  <p className="text-[#95B3A3]">
                    Compañeros cruzados suman juntos. Cada carta del equipo por encima de <strong>20 cartas</strong> vale +1 pto.
                  </p>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-3">
                <Link
                  href="/solo?difficulty=easy&mode=2p&style=automatic&nickname=Aprendiz"
                  className="btn-brass min-h-12 flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Practicar partida contra Sifrino
                </Link>
                <Link
                  href="/"
                  className="min-h-12 inline-flex items-center justify-center rounded-xl border border-[#355E49] bg-[#143023] px-5 py-3 text-sm font-semibold text-[#F7F1E3] hover:bg-[#1B3E2E]"
                >
                  Ir al menú principal
                </Link>
              </div>
            </div>
          ) : null}

          {/* Controles Anterior / Siguiente */}
          <div className="flex items-center justify-between border-t border-[#1E3B2D] pt-4">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="min-h-10 rounded-xl border border-[#2E5441] bg-[#091811] px-4 py-2 text-xs font-semibold text-[#DCE8E1] disabled:opacity-40 cursor-pointer"
            >
              Anterior
            </button>
            <span className="text-xs text-[#8EAC9C]">
              Paso {step + 1} de {LESSON_TITLES.length}
            </span>
            {step < LESSON_TITLES.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(LESSON_TITLES.length - 1, s + 1))}
                className="btn-brass min-h-10 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Siguiente lección
              </button>
            ) : (
              <Link
                href="/solo?difficulty=easy&mode=2p&style=automatic&nickname=Aprendiz"
                className="btn-brass min-h-10 inline-flex items-center rounded-xl px-4 py-2 text-xs font-bold"
              >
                Jugar ahora
              </Link>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
