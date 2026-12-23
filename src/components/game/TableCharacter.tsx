'use client';

import { memo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { SeatIndex, TeamId } from '@/lib/game-engine';
import { SpanishCard } from '@/components/cards/SpanishCard';

interface TableCharacterProps {
  readonly seat: SeatIndex;
  readonly nickname: string;
  readonly team: TeamId;
  readonly isMe?: boolean;
  readonly isDealer?: boolean;
  readonly isDealingNow?: boolean;
  readonly isActiveTurn?: boolean;
  readonly selectingCardNow?: boolean;
  readonly cardCount?: number;
  readonly spokenAnnouncement?: string | null;
  readonly celebratingCaida?: boolean;
  readonly compact?: boolean;
}

/**
 * Ilustración SVG de 4 personajes venezolanos distintos alrededor de la mesa (según asiento 0..3).
 */
function CharacterPortraitSvg({
  seat,
  isDealingNow,
}: {
  readonly seat: SeatIndex;
  readonly isDealingNow: boolean;
}) {
  switch (seat) {
    case 0:
      // Asiento 0: "Don Chucho" — Sombrero llanero, bigote clásico y guayabera crema
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="30" fill="#1E3A2F" />
          {/* Guayabera */}
          <path d="M14 58C16 46 48 46 50 58Z" fill="#FEF3C7" stroke="#78350F" strokeWidth="1.5" />
          <line x1="26" y1="48" x2="26" y2="58" stroke="#D97706" strokeWidth="1.2" />
          <line x1="38" y1="48" x2="38" y2="58" stroke="#D97706" strokeWidth="1.2" />
          {/* Rostro */}
          <circle cx="32" cy="34" r="11.5" fill="#F3C69F" stroke="#5C3A21" strokeWidth="1.4" />
          <circle cx="28" cy="32.5" r="1.4" fill="#1C1917" />
          <circle cx="36" cy="32.5" r="1.4" fill="#1C1917" />
          {/* Bigote */}
          <path d="M25 37.5C28 35.2 36 35.2 39 37.5C36 39 28 39 25 37.5Z" fill="#44403C" />
          {/* Sombrero llanero */}
          <ellipse cx="32" cy="23" rx="21" ry="4.5" fill="#D97706" stroke="#451A03" strokeWidth="1.5" />
          <path d="M20 22C21 12 43 12 44 22Z" fill="#F59E0B" stroke="#451A03" strokeWidth="1.5" />
          <rect x="20.5" y="19.5" width="23" height="2.8" fill="#78350F" />
          {isDealingNow ? (
            <circle cx="50" cy="46" r="5.5" fill="#F3C69F" stroke="#451A03" strokeWidth="1.3" />
          ) : null}
        </svg>
      );

    case 1:
      // Asiento 1: "La Catira" — Cabello dorado, bandana roja/coral y argollas de oro
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="30" fill="#172554" />
          {/* Cabello trasero */}
          <path d="M17 26C14 38 17 50 22 54H42C47 50 50 38 47 26Z" fill="#FACC15" stroke="#854D0E" strokeWidth="1.3" />
          {/* Blusa */}
          <path d="M15 58C18 46 46 46 49 58Z" fill="#E11D48" stroke="#4C0519" strokeWidth="1.5" />
          {/* Argollas doradas */}
          <circle cx="19.5" cy="36.5" r="3" fill="none" stroke="#FDE047" strokeWidth="1.8" />
          <circle cx="44.5" cy="36.5" r="3" fill="none" stroke="#FDE047" strokeWidth="1.8" />
          {/* Rostro */}
          <circle cx="32" cy="33.5" r="11" fill="#FDE2C4" stroke="#78350F" strokeWidth="1.4" />
          <circle cx="28.2" cy="32" r="1.4" fill="#1C1917" />
          <circle cx="35.8" cy="32" r="1.4" fill="#1C1917" />
          <path d="M28.5 37.5C30.8 39.8 33.2 39.8 35.5 37.5" fill="none" stroke="#BE123C" strokeWidth="1.8" strokeLinecap="round" />
          {/* Bandana y flequillo */}
          <path d="M20 26C23 18 41 18 44 26C38 23.5 26 23.5 20 26Z" fill="#F43F5E" stroke="#881337" strokeWidth="1.4" />
        </svg>
      );

    case 2:
      // Asiento 2: "El Pana" — Gorra hacia atrás, lentes oscuros con reflejo dorado y chaqueta
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="30" fill="#14532D" />
          {/* Chaqueta */}
          <path d="M14 58C17 45 47 45 50 58Z" fill="#10B981" stroke="#064E3B" strokeWidth="1.5" />
          <path d="M27 47L32 56L37 47" fill="#FEF08A" />
          {/* Rostro */}
          <circle cx="32" cy="34" r="11" fill="#D99B6C" stroke="#451A03" strokeWidth="1.4" />
          {/* Lentes oscuros */}
          <rect x="23" y="29.5" width="8" height="5.2" rx="1.6" fill="#0F172A" stroke="#FACC15" strokeWidth="1.1" />
          <rect x="33" y="29.5" width="8" height="5.2" rx="1.6" fill="#0F172A" stroke="#FACC15" strokeWidth="1.1" />
          <line x1="31" y1="31.5" x2="33" y2="31.5" stroke="#FACC15" strokeWidth="1.2" />
          <path d="M28.5 38.5C30.8 40.3 33.8 40.3 36 38.2" fill="none" stroke="#451A03" strokeWidth="1.6" strokeLinecap="round" />
          {/* Gorra hacia atrás */}
          <path d="M20 26C20 16 44 16 44 26Z" fill="#F59E0B" stroke="#78350F" strokeWidth="1.5" />
          <path d="M42 24H51C51 26.8 46 27.5 42 26.5Z" fill="#B45309" stroke="#451A03" strokeWidth="1.2" />
        </svg>
      );

    case 3:
      // Asiento 3: "Doña Carmen" — Moño alto con flor de cayena roja, lentes y collar de perlas
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="30" fill="#3B0764" />
          {/* Moño alto + Flor de Cayena */}
          <circle cx="32" cy="14" r="7" fill="#292524" stroke="#0C0A09" strokeWidth="1.3" />
          <circle cx="40" cy="17" r="4.2" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1" />
          <circle cx="40" cy="17" r="1.4" fill="#FDE047" />
          {/* Vestido y perlas */}
          <path d="M15 58C18 46 46 46 49 58Z" fill="#7E22CE" stroke="#3B0764" strokeWidth="1.5" />
          <circle cx="26" cy="48.5" r="1.6" fill="#FAF5FF" />
          <circle cx="30" cy="50" r="1.6" fill="#FAF5FF" />
          <circle cx="34" cy="50" r="1.6" fill="#FAF5FF" />
          <circle cx="38" cy="48.5" r="1.6" fill="#FAF5FF" />
          {/* Rostro */}
          <circle cx="32" cy="34" r="11" fill="#ECC19C" stroke="#5C3A21" strokeWidth="1.4" />
          <path d="M21 30C22 20 42 20 43 30C38 25.5 26 25.5 21 30Z" fill="#292524" />
          <circle cx="28" cy="33" r="3.4" fill="none" stroke="#FDE047" strokeWidth="1.1" />
          <circle cx="36" cy="33" r="3.4" fill="none" stroke="#FDE047" strokeWidth="1.1" />
          <circle cx="28" cy="33" r="1.2" fill="#1C1917" />
          <circle cx="36" cy="33" r="1.2" fill="#1C1917" />
          <path d="M29 38.8C31 40.2 33 40.2 35 38.8" fill="none" stroke="#9F1239" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
  }
}

export const TableCharacter = memo(function TableCharacter({
  seat,
  nickname,
  team,
  isMe = false,
  isDealer = false,
  isDealingNow = false,
  isActiveTurn = false,
  selectingCardNow = false,
  cardCount = 0,
  spokenAnnouncement = null,
  celebratingCaida = false,
  compact = false,
}: TableCharacterProps) {
  const teamBorderClass =
    team === 'A'
      ? 'border-amber-400/70'
      : team === 'B'
        ? 'border-sky-400/70'
        : 'border-emerald-400/70';
  const teamDotClass =
    team === 'A'
      ? 'bg-amber-400'
      : team === 'B'
        ? 'bg-sky-400'
        : 'bg-emerald-400';
  const teamBadgeClass =
    team === 'A'
      ? 'bg-amber-400/20 text-amber-200'
      : team === 'B'
        ? 'bg-sky-400/20 text-sky-200'
        : 'bg-emerald-400/20 text-emerald-200';
  return (
    <div className="relative flex items-center gap-2.5 select-none">
      {/* Globo de diálogo animado cuando el personaje canta o anuncia acción */}
      <AnimatePresence>
        {spokenAnnouncement ? (
          <motion.div
            key={spokenAnnouncement}
            initial={{ opacity: 0, scale: 0.6, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            className="pointer-events-none absolute -top-8 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-amber-400 bg-[#FFFDF7] px-3 py-0.5 text-[11px] font-black uppercase tracking-wide text-[#1E1305] shadow-lg"
          >
            {spokenAnnouncement}
            <span className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-amber-400 bg-[#FFFDF7]" />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Avatar del personaje */}
      <motion.div
        animate={
          celebratingCaida
            ? { y: [0, -10, 0, -6, 0], scale: [1, 1.12, 1] }
            : isDealingNow
              ? { rotate: [0, -5, 6, -4, 0], scale: [1, 1.05, 1] }
              : isActiveTurn
                ? { y: [0, -3, 0] }
                : { y: 0, scale: 1 }
        }
        transition={{
          duration: celebratingCaida ? 0.65 : isDealingNow ? 0.55 : 1.8,
          repeat: isActiveTurn || isDealingNow ? Infinity : 0,
          ease: 'easeInOut',
        }}
        className="relative shrink-0"
      >
        <div
          className={`${compact ? 'h-10 w-10 sm:h-12 sm:w-12' : 'h-13 w-13 sm:h-16 sm:w-16'} overflow-hidden rounded-full border-2 shadow-lg transition ${
            isActiveTurn
              ? 'border-amber-300 ring-4 ring-amber-400/45 shadow-amber-400/40'
              : teamBorderClass
          }`}
        >
          <CharacterPortraitSvg seat={seat} isDealingNow={isDealingNow} />
        </div>

        {/* Mano animada del Repartidor barajando/lanzando naipes */}
        {isDealer ? (
          <motion.div
            animate={
              isDealingNow
                ? { x: [0, 10, -2, 12, 0], rotate: [0, 18, -6, 20, 0] }
                : { rotate: -8 }
            }
            transition={{
              duration: 0.45,
              repeat: isDealingNow ? Infinity : 0,
            }}
            title="Repartidor de este mazo"
            className="absolute -right-2 -bottom-1 flex h-6 w-5 items-center justify-center rounded border border-amber-300 bg-[#881317] text-[8px] font-black text-amber-200 shadow-md"
          >
            M
          </motion.div>
        ) : null}
      </motion.div>

      {/* Etiqueta de nombre, rol de Repartidor y abanico de cartas ocultas (si no soy yo) */}
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-block h-2 w-2 shrink-0 rounded-full ${teamDotClass}`}
          />
          <span className="truncate text-xs sm:text-sm font-extrabold text-amber-50 max-w-[165px] sm:max-w-[210px]">
            {nickname}
            {isMe ? ' (Tú)' : ''}
          </span>
        </div>

        <div className="mt-0.5 flex items-center gap-1">
          <span
            className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${teamBadgeClass}`}
          >
            {team}
          </span>
          {isDealer ? (
            <span className="rounded bg-gradient-to-r from-amber-500 to-yellow-400 px-1.5 py-0.5 text-[9px] font-black uppercase text-[#1E1305]">
              {isDealingNow ? 'Repartiendo...' : 'Repartidor'}
            </span>
          ) : null}
        </div>
      </div>

      {/* Abanico de cartas en mano para los demás jugadores (con carta sobresaliendo cuando está eligiendo) */}
      {!isMe && cardCount > 0 ? (
        <div className="ml-1 flex items-center -space-x-7 scale-[0.65] origin-left">
          {Array.from({ length: cardCount }).map((_, idx) => {
            const isPickedCard = selectingCardNow && idx === cardCount - 1;
            return (
              <motion.div
                key={`fan-${seat}-${idx}`}
                animate={
                  isPickedCard
                    ? { y: -18, x: 6, scale: 1.14, rotate: 4 }
                    : { y: 0, x: 0, scale: 1, rotate: (idx - 1) * 10 }
                }
                transition={{ type: 'spring', stiffness: 320, damping: 20 }}
              >
                <SpanishCard faceDown size="xs" />
              </motion.div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
});
