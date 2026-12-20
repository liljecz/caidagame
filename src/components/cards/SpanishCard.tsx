'use client';

import { memo } from 'react';
import { motion } from 'framer-motion';
import type { Card, CardValue, Suit } from '@/lib/game-engine';

interface SpanishCardProps {
  readonly card?: Card;
  readonly faceDown?: boolean;
  readonly size?: 'xs' | 'sm' | 'md' | 'lg';
  readonly selected?: boolean;
  readonly highlighted?: boolean;
  readonly stealable?: boolean;
  readonly disabled?: boolean;
  readonly onClick?: () => void;
  readonly layoutId?: string;
}

const SIZE_CLASSES: Record<NonNullable<SpanishCardProps['size']>, string> = {
  xs: 'w-12 h-[74px]',
  sm: 'w-16 h-[98px]',
  md: 'w-20 h-[122px] sm:w-24 sm:h-[146px]',
  lg: 'w-24 h-[146px] sm:w-28 sm:h-[170px]',
};

const SUIT_META: Record<
  Suit,
  { readonly color: string; readonly accent: string; readonly label: string }
> = {
  oros: { color: '#C68B14', accent: '#FACC15', label: 'Oros' },
  copas: { color: '#B91C1C', accent: '#EF4444', label: 'Copas' },
  espadas: { color: '#1D4ED8', accent: '#60A5FA', label: 'Espadas' },
  bastos: { color: '#15803D', accent: '#4ADE80', label: 'Bastos' },
};

const COURT_LABEL: Partial<Record<CardValue, string>> = {
  10: 'SOTA',
  11: 'CABALLO',
  12: 'REY',
};

function SuitGlyph({
  suit,
  className = 'w-5 h-5',
}: {
  readonly suit: Suit;
  readonly className?: string;
}) {
  switch (suit) {
    case 'oros':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#FACC15" stroke="#92400E" strokeWidth="2.2" />
          <circle cx="16" cy="16" r="8.5" fill="none" stroke="#B45309" strokeWidth="1.4" strokeDasharray="2.5 2" />
          <path d="M16 9.5L17.9 13.8L22.5 14.3L19 17.4L20 22L16 19.6L12 22L13 17.4L9.5 14.3L14.1 13.8Z" fill="#B45309" />
        </svg>
      );
    case 'copas':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M8 6H24V12C24 16.4 20.4 19.5 16 19.5C11.6 19.5 8 16.4 8 12V6Z"
            fill="#DC2626"
            stroke="#7F1D1D"
            strokeWidth="2"
          />
          <rect x="14" y="19" width="4" height="6" fill="#F59E0B" stroke="#7F1D1D" strokeWidth="1.4" />
          <path d="M10 26.5H22" stroke="#7F1D1D" strokeWidth="3" strokeLinecap="round" />
          <path d="M10.5 9.5H21.5" stroke="#FCA5A5" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'espadas':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M16 3L19.2 10L18.2 21H13.8L12.8 10L16 3Z"
            fill="#2563EB"
            stroke="#1E3A8A"
            strokeWidth="1.8"
          />
          <path d="M16 4.5V20.5" stroke="#BFDBFE" strokeWidth="1.2" />
          <rect x="9.5" y="20.5" width="13" height="2.8" rx="1.4" fill="#D97706" stroke="#78350F" strokeWidth="1.2" />
          <rect x="14.4" y="23.3" width="3.2" height="5.2" rx="1" fill="#78350F" />
        </svg>
      );
    case 'bastos':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M13 5C13 3.8 19 3.8 19 5L20.5 25.5C20.5 27.4 11.5 27.4 11.5 25.5L13 5Z"
            fill="#16A34A"
            stroke="#14532D"
            strokeWidth="2"
          />
          <circle cx="14.5" cy="11" r="1.4" fill="#86EFAC" />
          <circle cx="17.5" cy="16.5" r="1.6" fill="#86EFAC" />
          <circle cx="15" cy="22" r="1.4" fill="#86EFAC" />
          <path d="M12.5 8.5L9.5 6.5M19.5 13.5L22.5 11.5" stroke="#14532D" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}

function CenterArt({ value, suit }: { readonly value: CardValue; readonly suit: Suit }) {
  const courtLabel = COURT_LABEL[value];
  const meta = SUIT_META[suit];

  if (courtLabel) {
    return (
      <div className="flex flex-col items-center justify-center gap-0.5">
        <svg viewBox="0 0 40 24" className="w-7 h-4 sm:w-8 sm:h-5" aria-hidden="true">
          <path
            d="M4 20L8 7L15 13L20 4L25 13L32 7L36 20H4Z"
            fill={value === 12 ? '#F59E0B' : value === 11 ? '#94A3B8' : '#D97706'}
            stroke="#451A03"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
        <SuitGlyph suit={suit} className="w-7 h-7 sm:w-9 sm:h-9" />
        <span
          className="text-[8px] sm:text-[9px] font-extrabold tracking-widest uppercase"
          style={{ color: meta.color }}
        >
          {courtLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center">
      <SuitGlyph
        suit={suit}
        className={value === 1 ? 'w-10 h-10 sm:w-12 sm:h-12' : 'w-8 h-8 sm:w-10 sm:h-10'}
      />
    </div>
  );
}

export const SpanishCard = memo(function SpanishCard({
  card,
  faceDown = false,
  size = 'md',
  selected = false,
  highlighted = false,
  stealable = false,
  disabled = false,
  onClick,
  layoutId,
}: SpanishCardProps) {
  const interactive = Boolean(onClick) && !disabled;

  if (faceDown || !card) {
    return (
      <motion.div
        layoutId={layoutId}
        className={`relative select-none rounded-xl border border-amber-400/50 bg-[#1B3A2D] p-1 card-ivory-shadow ${SIZE_CLASSES[size]}`}
      >
        <div className="h-full w-full rounded-lg border border-amber-300/40 bg-[radial-gradient(circle_at_center,_#295944_0%,_#112A1F_100%)] flex items-center justify-center">
          <div className="h-3/4 w-3/4 rounded-md border border-dashed border-amber-400/45 flex items-center justify-center">
            <span className="font-display text-sm font-black text-amber-300/80">
              C
            </span>
          </div>
        </div>
      </motion.div>
    );
  }

  const meta = SUIT_META[card.suit];

  return (
    <motion.div
      layoutId={layoutId}
      layout
      initial={{ opacity: 0, y: -16, scale: 0.92 }}
      animate={{
        opacity: 1,
        y: selected ? -10 : 0,
        scale: selected ? 1.04 : 1,
      }}
      exit={{ opacity: 0, scale: 0.85, y: 12 }}
      whileHover={interactive ? { y: selected ? -12 : -6, scale: 1.03 } : undefined}
      whileTap={interactive ? { scale: 0.97 } : undefined}
      transition={{ type: 'spring', stiffness: 360, damping: 26 }}
      className="relative"
    >
      <button
        type="button"
        disabled={!interactive}
        onClick={interactive ? onClick : undefined}
        aria-label={`${card.value} de ${meta.label}`}
        className={`group relative flex flex-col justify-between overflow-hidden rounded-xl border-2 bg-[#FBF7EC] p-1.5 text-left card-ivory-shadow transition-shadow ${SIZE_CLASSES[size]} ${
          selected
            ? 'border-amber-400 ring-2 ring-amber-300/80 shadow-amber-500/30'
            : stealable
              ? 'border-rose-500 ring-2 ring-rose-400/80 animate-pulse'
              : highlighted
                ? 'border-emerald-400 ring-2 ring-emerald-300/70'
                : 'border-amber-900/25'
        } ${interactive ? 'cursor-pointer' : 'cursor-default'}`}
      >
        {/* Marco interior clásico de la baraja española (la "pinta") */}
        <div
          className="pointer-events-none absolute inset-1 rounded-lg border"
          style={{ borderColor: `${meta.color}40` }}
        />

        {/* Esquina superior izquierda */}
        <div className="relative z-10 flex items-center justify-between leading-none">
          <span
            className="font-display text-sm sm:text-base font-black tracking-tight"
            style={{ color: meta.color }}
          >
            {card.value}
          </span>
          <SuitGlyph suit={card.suit} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </div>

        {/* Figura central */}
        <div className="relative z-10 flex flex-1 items-center justify-center">
          <CenterArt value={card.value} suit={card.suit} />
        </div>

        {/* Esquina inferior derecha invertida */}
        <div className="relative z-10 flex items-center justify-between leading-none rotate-180">
          <span
            className="font-display text-sm sm:text-base font-black tracking-tight"
            style={{ color: meta.color }}
          >
            {card.value}
          </span>
          <SuitGlyph suit={card.suit} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </div>
      </button>

      {stealable ? (
        <span className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow">
          ¡Robable!
        </span>
      ) : null}
    </motion.div>
  );
});
