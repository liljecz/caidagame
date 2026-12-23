'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Home, Power, RotateCcw } from 'lucide-react';
import type { SeatIndex, TeamId } from '@/lib/game-engine';
import type { GameStateRow, RoomPlayerRow, RoomRow } from '@/lib/supabase';
import { TableCharacter } from '@/components/game/TableCharacter';

interface MatchResultModalProps {
  readonly open: boolean;
  readonly room: RoomRow;
  readonly players: readonly RoomPlayerRow[];
  readonly gameState: GameStateRow;
  readonly myTeam: TeamId;
  readonly activeTeams: readonly TeamId[];
  readonly teamWord: string;
  readonly isHost: boolean;
  readonly onRematch?: () => void;
  readonly onDismiss: () => void;
  readonly onExit: () => void;
}

/**
 * Emblema criollo de Victoria: Corona de laurel en latón + As de Oros radiante.
 */
function CriolloVictoryCrestSvg() {
  return (
    <svg
      viewBox="0 0 128 96"
      className="mx-auto h-22 w-28 drop-shadow-md"
      aria-hidden="true"
    >
      {/* Ramas de laurel laterales */}
      <path
        d="M34 78C18 66 14 44 24 24M24 66C18 62 15 56 17 50M21 52C16 47 15 40 19 35M23 38C20 33 21 26 26 23"
        fill="none"
        stroke="#D9A438"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M94 78C110 66 114 44 104 24M104 66C110 62 113 56 111 50M107 52C112 47 113 40 109 35M105 38C108 33 107 26 102 23"
        fill="none"
        stroke="#D9A438"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Naipe inclinado izquierdo (Rey) y derecho (Caballo) */}
      <rect
        x="33"
        y="22"
        width="28"
        height="42"
        rx="4"
        transform="rotate(-14 47 43)"
        fill="#FBF3DC"
        stroke="#78350F"
        strokeWidth="1.8"
      />
      <rect
        x="67"
        y="22"
        width="28"
        height="42"
        rx="4"
        transform="rotate(14 81 43)"
        fill="#FBF3DC"
        stroke="#78350F"
        strokeWidth="1.8"
      />
      {/* Naipe central: As de Oros */}
      <rect
        x="46"
        y="14"
        width="36"
        height="54"
        rx="5"
        fill="#FFFDF7"
        stroke="#92400E"
        strokeWidth="2"
      />
      <circle
        cx="64"
        cy="41"
        r="13"
        fill="#F59E0B"
        stroke="#78350F"
        strokeWidth="1.8"
      />
      <circle
        cx="64"
        cy="41"
        r="8.5"
        fill="#FDE047"
        stroke="#92400E"
        strokeWidth="1.1"
        strokeDasharray="2 1.5"
      />
      <path
        d="M64 34L66 39L71 41L66 43L64 48L62 43L57 41L62 39Z"
        fill="#92400E"
      />
      {/* Cinta inferior de campeón */}
      <path
        d="M28 74H100L95 86H33L28 74Z"
        fill="#D9A438"
        stroke="#451A03"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="44" cy="80" r="2" fill="#451A03" />
      <circle cx="64" cy="80" r="2.4" fill="#451A03" />
      <circle cx="84" cy="80" r="2" fill="#451A03" />
    </svg>
  );
}

/**
 * Ilustración criolla de Derrota Llanera: Sombrero pelo e' guama ladeado, cuatro llanero y naipes caídos.
 */
function LlaneroDefeatCrestSvg() {
  return (
    <svg
      viewBox="0 0 136 96"
      className="mx-auto h-22 w-30 drop-shadow-md"
      aria-hidden="true"
    >
      {/* Sombra sobre la madera del caney */}
      <ellipse cx="68" cy="78" rx="48" ry="8" fill="#120A05" opacity="0.65" />

      {/* Naipe caído boca abajo a la izquierda */}
      <g transform="rotate(-24 38 66)">
        <rect
          x="22"
          y="50"
          width="28"
          height="19"
          rx="3"
          fill="#881317"
          stroke="#FDE68A"
          strokeWidth="1.3"
        />
      </g>

      {/* Silueta de Cuatro venezolano recostado a la derecha */}
      <g transform="rotate(22 96 48)">
        <rect
          x="93"
          y="14"
          width="5"
          height="26"
          rx="1.5"
          fill="#5C3419"
          stroke="#291509"
          strokeWidth="1.3"
        />
        <path
          d="M87 40C84 44 85 51 88 54C84 58 84 68 95.5 68C107 68 107 58 103 54C106 51 107 44 104 40Z"
          fill="#B45309"
          stroke="#291509"
          strokeWidth="1.5"
        />
        <circle
          cx="95.5"
          cy="54"
          r="3.8"
          fill="#291509"
          stroke="#FDE68A"
          strokeWidth="1"
        />
      </g>

      {/* Sombrero llanero ladeado en el centro */}
      <g transform="rotate(-7 64 56)">
        {/* Ala ancha del sombrero */}
        <ellipse
          cx="64"
          cy="64"
          rx="38"
          ry="10"
          fill="#C27832"
          stroke="#3B1D0A"
          strokeWidth="2"
        />
        {/* Copa pelo e' guama */}
        <path
          d="M42 62C44 37 84 37 86 62Z"
          fill="#D98B3C"
          stroke="#3B1D0A"
          strokeWidth="2"
        />
        {/* Hendidura superior de la copa */}
        <path
          d="M50 43C58 47 70 47 78 43"
          fill="none"
          stroke="#7C4316"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Cinta de cuero con hebilla */}
        <path
          d="M42.5 58C55 62 73 62 85.5 58L86 62.5C73 66.5 55 66.5 42 62.5Z"
          fill="#4A2511"
        />
        <rect
          x="60"
          y="58.5"
          width="7"
          height="5"
          rx="1"
          fill="none"
          stroke="#F3D999"
          strokeWidth="1.3"
        />
        {/* Espiga / pajita de sabana */}
        <path
          d="M82 59L100 47"
          stroke="#EAB308"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

function getVictoryCopy(params: {
  readonly wonByMariquera: boolean;
  readonly maxRivalScore: number;
}): {
  readonly badge: string;
  readonly headline: string;
  readonly flavor: string;
} {
  if (params.wonByMariquera) {
    return {
      badge: '¡MARIQUERA MATA-PARTIDA!',
      headline: '¡Mesa liquidada de un solo golpe!',
      flavor:
        'Tres cartas iguales cantadas en ley. Nadie tuvo chance ni de acomodar las piedras.',
    };
  }
  if (params.maxRivalScore === 0) {
    return {
      badge: '¡AREPA Y ZAPATERO!',
      headline: '¡Victoria invicta en cero!',
      flavor:
        '¡24 a 0! Los dejaste comiendo arepa fría sin tocar ni una piedrita del pozo.',
    };
  }
  if (params.maxRivalScore < 12) {
    return {
      badge: '¡ZAPATO CRIOLLO!',
      headline: '¡Los dejaste en las malas!',
      flavor:
        'Les pasaste el rastrillo en buena ley, camarita. Ni a las buenas pudieron asomarse.',
    };
  }
  return {
    badge: '¡VICTORIA EN LA MESA!',
    headline: '¡Partida ganada a puro pulso!',
    flavor:
      'Buen conteo de cartas, caídas oportunas y 24 tantos bien cobrados sobre el tapete.',
  };
}

function getLlaneroDefeatCopy(params: {
  readonly wonByMariquera: boolean;
  readonly myScore: number;
  readonly winnerLabel: string;
}): {
  readonly badge: string;
  readonly headline: string;
  readonly dicho: string;
} {
  if (params.wonByMariquera) {
    return {
      badge: '¡TE MADRUGARON CON MARIQUERA!',
      headline: `Se la llevó ${params.winnerLabel}`,
      dicho:
        '«¡Ay mi madre! Salieron tres iguales del mazo y te trancaron el corral antes de ensillar.»',
    };
  }
  if (params.myScore === 0) {
    return {
      badge: '¡TE METIERON UNA AREPA!',
      headline: '¡Zapatero liso en cero, pariente!',
      dicho:
        '«Te fuiste en blanco como garza en estero, sin agarrar ni una piedrita pa’ contar el cuento.»',
    };
  }
  if (params.myScore < 12) {
    return {
      badge: '¡ZAPATO EN LAS MALAS!',
      headline: '¡Te dejaron en el chinchorro!',
      dicho:
        '«Ni a las buenas llegaste, camarita. Sacúdete el polvo de las alpargatas y pide el desquite.»',
    };
  }
  if (params.myScore >= 20) {
    return {
      badge: '¡POR UN PELITO DE RANA CALVA!',
      headline: `Te madrugó ${params.winnerLabel}`,
      dicho:
        '«Ya tenías el ganado en la puerta del corral y te abrieron la tranquera en la última mano, pariente.»',
    };
  }
  return {
    badge: '¡SE TE FUE LA PARTIDA!',
    headline: `Ganó ${params.winnerLabel}`,
    dicho:
      '«Cachicamo no sube palo ni que le pongan horqueta… Pero baraja nueva trae suerte nueva, ¡pide la revancha!»',
  };
}

export function MatchResultModal({
  open,
  room,
  players,
  gameState,
  myTeam,
  activeTeams,
  teamWord,
  isHost,
  onRematch,
  onDismiss,
  onExit,
}: MatchResultModalProps) {
  const didWin =
    gameState.winner_team !== null && gameState.winner_team === myTeam;
  const wonByMariquera =
    gameState.last_event?.type === 'game_won' &&
    gameState.last_event.reason === 'mariquera';

  const myScore = gameState.scores[myTeam] ?? 0;
  const rivalScores = activeTeams
    .filter((t) => t !== myTeam)
    .map((t) => gameState.scores[t] ?? 0);
  const maxRivalScore = rivalScores.length > 0 ? Math.max(...rivalScores) : 0;

  const winningPlayers = players.filter(
    (p) => p.team === gameState.winner_team
  );
  const winnerNames =
    winningPlayers.length > 0
      ? winningPlayers.map((p) => p.nickname).join(' & ')
      : `${teamWord} ${gameState.winner_team ?? 'A'}`;

  const victoryCopy = getVictoryCopy({ wonByMariquera, maxRivalScore });
  const defeatCopy = getLlaneroDefeatCopy({
    wonByMariquera,
    myScore,
    winnerLabel: winnerNames,
  });

  const leadWinner = winningPlayers[0];

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3.5 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.84, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 340, damping: 25 }}
            className={`mahogany-frame relative w-full max-w-md overflow-hidden rounded-3xl border-2 p-5 sm:p-6 text-center shadow-2xl space-y-4 ${
              didWin
                ? 'border-[#D9A438] bg-[#0D261B]'
                : 'border-[#B86435] bg-[#1D120B]'
            }`}
          >
            {/* Filete interior decorativo */}
            <div
              className={`pointer-events-none absolute inset-2 rounded-[20px] border ${
                didWin ? 'border-[#D9A438]/30' : 'border-[#D98A4E]/25'
              }`}
            />

            {/* Destellos dorados sutiles en Victoria */}
            {didWin ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-2 flex justify-around opacity-70"
              >
                {[0, 1, 2, 3, 4].map((i) => (
                  <motion.span
                    key={i}
                    initial={{ opacity: 0.2, y: 8, scale: 0.8 }}
                    animate={{
                      opacity: [0.25, 0.95, 0.25],
                      y: [8, -4, 8],
                      scale: [0.85, 1.15, 0.85],
                    }}
                    transition={{
                      duration: 2.2,
                      delay: i * 0.25,
                      repeat: Infinity,
                    }}
                    className="inline-block h-2 w-2 rotate-45 bg-[#F3D999]"
                  />
                ))}
              </div>
            ) : null}

            {/* Emblema SVG artesanal según Victoria o Derrota Llanera */}
            <div className="relative z-10 pt-1">
              {didWin ? <CriolloVictoryCrestSvg /> : <LlaneroDefeatCrestSvg />}
            </div>

            {/* Titular y frase / dicho llanero */}
            <div className="relative z-10 space-y-1.5">
              <span
                className={`inline-block rounded-full px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${
                  didWin
                    ? 'border border-[#D9A438]/60 bg-[#241D0E] text-[#F3D999]'
                    : 'border border-[#C87542]/50 bg-[#2E1A0F] text-[#F5C59B]'
                }`}
              >
                {didWin ? victoryCopy.badge : defeatCopy.badge}
              </span>

              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F7F1E3]">
                {didWin ? victoryCopy.headline : defeatCopy.headline}
              </h2>

              <p
                className={`mx-auto max-w-sm text-xs leading-relaxed ${
                  didWin ? 'text-[#B7CEC1]' : 'italic text-[#E2C2A8]'
                }`}
              >
                {didWin ? victoryCopy.flavor : defeatCopy.dicho}
              </p>
            </div>

            {/* Retrato del ganador */}
            {leadWinner ? (
              <div className="relative z-10 flex justify-center">
                <div
                  className={`inline-flex items-center rounded-2xl border px-3.5 py-2 ${
                    didWin
                      ? 'border-[#2E5441] bg-[#081A12]'
                      : 'border-[#54321E] bg-[#140C07]'
                  }`}
                >
                  <TableCharacter
                    seat={leadWinner.seat as SeatIndex}
                    nickname={winnerNames}
                    team={leadWinner.team}
                    isMe={leadWinner.team === myTeam && room.mode !== '4p'}
                    celebratingCaida={didWin}
                    compact
                  />
                </div>
              </div>
            ) : null}

            {/* Tabla de marcador final y cartas recogidas */}
            <div
              className={`relative z-10 grid gap-2 rounded-2xl border p-3 tabular-nums ${
                activeTeams.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
              } ${
                didWin
                  ? 'border-[#254636] bg-[#081810]'
                  : 'border-[#4A2C1A] bg-[#130B06]'
              }`}
            >
              {activeTeams.map((t) => {
                const isWinner = gameState.winner_team === t;
                const labelColor =
                  t === 'A'
                    ? 'text-[#D9A438]'
                    : t === 'B'
                      ? 'text-sky-300'
                      : 'text-emerald-300';
                return (
                  <div
                    key={t}
                    className={`rounded-xl px-2 py-2 ${
                      isWinner
                        ? didWin
                          ? 'border border-[#D9A438]/70 bg-[#173626]'
                          : 'border border-[#C87542]/70 bg-[#2B190E]'
                        : 'bg-black/20'
                    }`}
                  >
                    <p className={`text-[10px] font-bold uppercase ${labelColor}`}>
                      {teamWord} {t} {myTeam === t ? '(Tú)' : ''}
                    </p>
                    <p className="font-display text-2xl font-bold text-[#F7F1E3]">
                      {gameState.scores[t] ?? 0}
                      <span className="text-xs font-normal text-[#8EAC9C]">
                        /{room.settings.targetScore}
                      </span>
                    </p>
                    <p className="text-[10px] text-[#95B3A3]">
                      {gameState.captured_counts[t] ?? 0} cartas
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Acciones: Revancha directa (si aplica), Ver mesa o Salir */}
            <div className="relative z-10 flex flex-col gap-2 pt-1">
              {onRematch ? (
                <button
                  type="button"
                  onClick={onRematch}
                  className="btn-brass min-h-11 w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  {didWin ? 'Jugar revancha' : 'Pedir el desquite (Revancha)'}
                </button>
              ) : null}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onExit}
                  className={`flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer ${
                    onRematch
                      ? didWin
                        ? 'border border-[#2E5441] bg-[#143023] text-[#F7F1E3] hover:bg-[#1B3E2E]'
                        : 'border border-[#5A3620] bg-[#2B190E] text-[#F7F1E3] hover:bg-[#3A2214]'
                      : 'btn-brass text-sm'
                  }`}
                >
                  {isHost && !onRematch ? (
                    <>
                      <Power className="h-4 w-4" />
                      Cerrar sala y salir
                    </>
                  ) : (
                    <>
                      <Home className="h-4 w-4" />
                      Salir al inicio
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onDismiss}
                  className={`min-h-11 rounded-xl border px-4 py-2.5 text-xs font-semibold cursor-pointer ${
                    didWin
                      ? 'border-[#2E5441] bg-[#0A1D14] text-[#DCE8E1] hover:bg-[#143023]'
                      : 'border-[#4A2C1A] bg-[#140C07] text-[#E2C2A8] hover:bg-[#24150D]'
                  }`}
                >
                  Ver mesa
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
