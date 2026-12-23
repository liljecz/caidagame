'use client';

import { memo } from 'react';
import { motion } from 'framer-motion';
import type { Card, CardValue, Suit } from '@/lib/game-engine';

interface SpanishCardProps {
  readonly card?: Card;
  readonly faceDown?: boolean;
  readonly size?: 'xs' | 'sm' | 'md' | 'lg';
  readonly selected?: boolean;
  readonly shadedForCapture?: boolean;
  readonly highlighted?: boolean;
  readonly stealable?: boolean;
  readonly disabled?: boolean;
  readonly entryFrom?: { readonly x?: number; readonly y?: number; readonly rotate?: number };
  readonly onClick?: () => void;
  readonly onMouseEnter?: () => void;
  readonly onMouseLeave?: () => void;
  readonly layoutId?: string;
}

const SIZE_CLASSES: Record<NonNullable<SpanishCardProps['size']>, string> = {
  xs: 'w-10 h-[64px] sm:w-11 sm:h-[70px]',
  sm: 'w-14 h-[90px] sm:w-16 sm:h-[102px]',
  md: 'w-[68px] h-[104px] sm:w-24 sm:h-[150px]',
  lg: 'w-[82px] h-[124px] sm:w-[110px] sm:h-[170px]',
};

const SUIT_META: Record<
  Suit,
  {
    readonly ink: string;
    readonly secondary: string;
    readonly label: string;
    /** Cortes tradicionales en "la pinta" del marco español: Oros=0, Copas=1, Espadas=2, Bastos=3 */
    readonly pintaBreaks: 0 | 1 | 2 | 3;
  }
> = {
  oros: { ink: '#B45309', secondary: '#F59E0B', label: 'Oros', pintaBreaks: 0 },
  copas: { ink: '#B91C1C', secondary: '#EF4444', label: 'Copas', pintaBreaks: 1 },
  espadas: { ink: '#1E40AF', secondary: '#3B82F6', label: 'Espadas', pintaBreaks: 2 },
  bastos: { ink: '#166534', secondary: '#22C55E', label: 'Bastos', pintaBreaks: 3 },
};

/**
 * Símbolo tradicional detallado para cada palo español (estilo Fournier clásico).
 */
function TraditionalSuitPip({
  suit,
  className = 'w-5 h-5',
  inverted = false,
}: {
  readonly suit: Suit;
  readonly className?: string;
  readonly inverted?: boolean;
}) {
  const rotClass = inverted ? 'rotate-180' : '';
  switch (suit) {
    case 'oros':
      return (
        <svg viewBox="0 0 36 36" className={`${className} ${rotClass}`} aria-hidden="true">
          <defs>
            <radialGradient id="oroGrad" cx="38%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="18" r="15" fill="url(#oroGrad)" stroke="#78350F" strokeWidth="2" />
          <circle cx="18" cy="18" r="11.2" fill="none" stroke="#92400E" strokeWidth="1.2" strokeDasharray="2.2 1.6" />
          {/* Sol radiante tradicional en el centro de la moneda */}
          <circle cx="18" cy="18" r="6" fill="#FDE047" stroke="#92400E" strokeWidth="1.2" />
          <path
            d="M18 8.2V11M18 25V27.8M8.2 18H11M25 18H27.8M11.1 11.1L13 13M23 23L24.9 24.9M24.9 11.1L23 13M13 23L11.1 24.9"
            stroke="#92400E"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="16.2" cy="17" r="0.9" fill="#78350F" />
          <circle cx="19.8" cy="17" r="0.9" fill="#78350F" />
          <path d="M16 20C17.2 21 18.8 21 20 20" stroke="#78350F" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'copas':
      return (
        <svg viewBox="0 0 36 36" className={`${className} ${rotClass}`} aria-hidden="true">
          {/* Cáliz rojo y oro clásico */}
          <path
            d="M8 7H28L26.5 14.5C25.6 19.2 22.1 21.8 18 21.8C13.9 21.8 10.4 19.2 9.5 14.5L8 7Z"
            fill="#DC2626"
            stroke="#450A0A"
            strokeWidth="1.8"
          />
          <ellipse cx="18" cy="7" rx="10" ry="2.4" fill="#FDE047" stroke="#7F1D1D" strokeWidth="1.4" />
          <path d="M11 11.5C14 13.2 22 13.2 25 11.5" stroke="#FACC15" strokeWidth="1.6" fill="none" />
          {/* Tallo y pie labrado */}
          <rect x="16" y="21.8" width="4" height="5.5" rx="1" fill="#F59E0B" stroke="#450A0A" strokeWidth="1.4" />
          <circle cx="18" cy="24.5" r="2.6" fill="#DC2626" stroke="#450A0A" strokeWidth="1.2" />
          <path d="M10.5 30.5C12.5 27.5 23.5 27.5 25.5 30.5H10.5Z" fill="#DC2626" stroke="#450A0A" strokeWidth="1.6" />
        </svg>
      );

    case 'espadas':
      return (
        <svg viewBox="0 0 36 36" className={`${className} ${rotClass}`} aria-hidden="true">
          {/* Hoja de acero toledano */}
          <path
            d="M18 2.5L21.2 9.5L20 24.5H16L14.8 9.5L18 2.5Z"
            fill="#93C5FD"
            stroke="#1E3A8A"
            strokeWidth="1.7"
          />
          <path d="M18 4.2V24" stroke="#EFF6FF" strokeWidth="1.2" />
          {/* Gavilanes curvos dorados tradicionales */}
          <path
            d="M9 24.5C12 22.8 15 24.5 18 24.5C21 24.5 24 22.8 27 24.5C25.5 26.8 22 26.5 18 26.5C14 26.5 10.5 26.8 9 24.5Z"
            fill="#F59E0B"
            stroke="#78350F"
            strokeWidth="1.4"
          />
          <rect x="16.4" y="26.5" width="3.2" height="5" rx="1" fill="#B91C1C" stroke="#450A0A" strokeWidth="1.2" />
          <circle cx="18" cy="32.5" r="2" fill="#FACC15" stroke="#78350F" strokeWidth="1.2" />
        </svg>
      );

    case 'bastos':
      return (
        <svg viewBox="0 0 36 36" className={`${className} ${rotClass}`} aria-hidden="true">
          {/* Garrote nudoso verde y madera */}
          <path
            d="M13.5 5.5C13.5 3.2 22.5 3.2 22.5 5.5L20.6 30.5C20.6 32.8 15.4 32.8 15.4 30.5L13.5 5.5Z"
            fill="#15803D"
            stroke="#14532D"
            strokeWidth="1.8"
          />
          {/* Vetas de madera / corteza */}
          <path d="M14.2 11.5H21.8M15 21.5H21" stroke="#BBF7D0" strokeWidth="1.2" opacity="0.65" />
          <ellipse cx="18" cy="6" rx="4.2" ry="1.8" fill="#D97706" stroke="#78350F" strokeWidth="1.2" />
          {/* Brotes de hojas laterales */}
          <path d="M14 10C10.5 7.5 8.5 8.5 9.5 11.2C10.5 12.8 12.8 12 14 10Z" fill="#22C55E" stroke="#14532D" strokeWidth="1.2" />
          <path d="M21.5 17C25 14.5 27 15.5 26 18.2C25 19.8 22.7 19 21.5 17Z" fill="#22C55E" stroke="#14532D" strokeWidth="1.2" />
          <circle cx="16.8" cy="14.8" r="1.3" fill="#B45309" />
          <circle cx="19" cy="25" r="1.2" fill="#B45309" />
        </svg>
      );
  }
}

/**
 * Ilustración tradicional para Ases (1): emblema monumental ornamentado.
 */
function TraditionalAceArt({ suit }: { readonly suit: Suit }) {
  return (
    <div className="relative flex items-center justify-center w-full h-full">
      {/* Laurel / Filigrana decorativa detrás del As */}
      <svg viewBox="0 0 80 96" className="absolute inset-0 w-full h-full opacity-85" aria-hidden="true">
        <path
          d="M18 72C10 56 12 34 26 22M62 72C70 56 68 34 54 22"
          stroke="#B45309"
          strokeWidth="1.6"
          fill="none"
          strokeDasharray="3 2"
        />
        <path d="M22 76H58" stroke="#92400E" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      <TraditionalSuitPip suit={suit} className="relative z-10 w-12 h-12 sm:w-16 sm:h-16 drop-shadow" />
    </div>
  );
}

/**
 * Ilustraciones tradicionales completas para las figuras de la corte española:
 * 10 = Sota (Paje de pie), 11 = Caballo (Jinete montado), 12 = Rey (Monarca coronado).
 */
function TraditionalCourtArt({
  value,
  suit,
}: {
  readonly value: 10 | 11 | 12;
  readonly suit: Suit;
}) {
  const meta = SUIT_META[suit];

  if (value === 10) {
    // SOTA: Paje tradicional de pie con birrete con pluma, jubón bicolor y calzas
    return (
      <div className="relative flex flex-col items-center justify-center w-full h-full">
        <svg viewBox="0 0 76 102" className="w-[88%] h-[88%]" aria-hidden="true">
          {/* Pluma y birrete */}
          <path d="M27 16C20 9 15 11 18 18" stroke={meta.secondary} strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M26 19C26 13 50 13 50 19Z" fill={meta.ink} stroke="#291509" strokeWidth="1.6" />
          {/* Rostro */}
          <circle cx="38" cy="25" r="7.2" fill="#FDE6C4" stroke="#291509" strokeWidth="1.5" />
          <path d="M31 23C31 19 45 19 45 23" fill="#78350F" />
          <circle cx="35.8" cy="24.5" r="0.9" fill="#1C1917" />
          <circle cx="40.2" cy="24.5" r="0.9" fill="#1C1917" />
          {/* Jubón medieval con cuello blanco */}
          <path d="M25 35L38 32L51 35L54 63H22L25 35Z" fill={meta.ink} stroke="#291509" strokeWidth="1.6" />
          <path d="M38 33V63" stroke="#FACC15" strokeWidth="2" />
          <path d="M32 33L38 38L44 33" fill="#FFFBEB" stroke="#291509" strokeWidth="1.1" />
          {/* Cinturón */}
          <rect x="23" y="52" width="30" height="4" fill="#F59E0B" stroke="#291509" strokeWidth="1.2" />
          {/* Calzas y botas */}
          <rect x="28" y="63" width="7.5" height="22" rx="2" fill="#FEF08A" stroke="#291509" strokeWidth="1.4" />
          <rect x="40.5" y="63" width="7.5" height="22" rx="2" fill="#FEF08A" stroke="#291509" strokeWidth="1.4" />
          <path d="M25 85H36V91H23Z" fill="#78350F" stroke="#291509" strokeWidth="1.3" />
          <path d="M40 85H51L53 91H40Z" fill="#78350F" stroke="#291509" strokeWidth="1.3" />
          {/* Brazo sosteniendo el palo */}
          <path d="M25 37L15 48L21 53" fill="none" stroke={meta.secondary} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="absolute top-1.5 right-1">
          <TraditionalSuitPip suit={suit} className="w-5 h-5 sm:w-6 sm:h-6" />
        </div>
      </div>
    );
  }

  if (value === 11) {
    // CABALLO: Jinete tradicional sobre corcel encabritado
    return (
      <div className="relative flex flex-col items-center justify-center w-full h-full">
        <svg viewBox="0 0 80 104" className="w-[92%] h-[90%]" aria-hidden="true">
          {/* Capa ondeante del jinete */}
          <path d="M35 28C22 28 14 37 12 48C21 47 29 44 36 39Z" fill={meta.secondary} stroke="#291509" strokeWidth="1.4" />
          {/* Jinete */}
          <path d="M34 14H48L46 19H36Z" fill={meta.ink} stroke="#291509" strokeWidth="1.4" />
          <circle cx="41" cy="23.5" r="6" fill="#FDE6C4" stroke="#291509" strokeWidth="1.4" />
          <path d="M33 30H49L51 50H32Z" fill={meta.ink} stroke="#291509" strokeWidth="1.5" />
          {/* Cuerpo y cabeza del caballo encabritado */}
          <path
            d="M20 68C18 55 28 47 44 47L56 34L66 39L62 49L55 48L57 65L25 69Z"
            fill="#D6B88D"
            stroke="#291509"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          {/* Crin y montura */}
          <path d="M46 46L55 35" stroke="#573B26" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="33" y="47" width="16" height="9" rx="2" fill="#F59E0B" stroke="#291509" strokeWidth="1.3" />
          {/* Patas del caballo */}
          <path d="M24 68L18 89M32 68L30 90M51 64L62 79M56 63L69 72" stroke="#855E3B" strokeWidth="3.6" strokeLinecap="round" />
          {/* Suelo clásico */}
          <ellipse cx="40" cy="92" rx="26" ry="3.5" fill="#15803D" opacity="0.35" />
        </svg>
        <div className="absolute top-1 left-1">
          <TraditionalSuitPip suit={suit} className="w-5 h-5 sm:w-6 sm:h-6" />
        </div>
      </div>
    );
  }

  // 12 = REY: Monarca barbado con corona de oro, manto de armiño y túnica real
  return (
    <div className="relative flex flex-col items-center justify-center w-full h-full">
      <svg viewBox="0 0 78 104" className="w-[90%] h-[90%]" aria-hidden="true">
        {/* Corona real de oro */}
        <path
          d="M26 18L29 8L35 14L39 6L43 14L49 8L52 18Z"
          fill="#FACC15"
          stroke="#451A03"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Rostro y barba blanca/castaña tradicional */}
        <circle cx="39" cy="25" r="7.5" fill="#FDE6C4" stroke="#291509" strokeWidth="1.5" />
        <circle cx="36.5" cy="23.5" r="0.9" fill="#1C1917" />
        <circle cx="41.5" cy="23.5" r="0.9" fill="#1C1917" />
        <path d="M32 27C32 34 46 34 46 27C43 28.5 35 28.5 32 27Z" fill="#E7E5E4" stroke="#57534E" strokeWidth="1.2" />
        {/* Manto real y armiño */}
        <path d="M18 37C24 32 54 32 60 37L64 87H14L18 37Z" fill={meta.ink} stroke="#291509" strokeWidth="1.7" />
        <path d="M27 36H51L53 87H25Z" fill="#FEF3C7" stroke="#291509" strokeWidth="1.4" />
        {/* Collar y broche real */}
        <path d="M25 35C32 43 46 43 53 35" fill="none" stroke="#F59E0B" strokeWidth="3" />
        <circle cx="39" cy="42" r="3" fill="#DC2626" stroke="#451A03" strokeWidth="1.2" />
        {/* Franjas ornamentales de la túnica */}
        <path d="M39 45V87" stroke={meta.secondary} strokeWidth="2.5" />
        <rect x="25" y="59" width="28" height="4.5" fill="#F59E0B" stroke="#291509" strokeWidth="1.2" />
        {/* Calzado real */}
        <path d="M27 87H36V92H25ZM42 87H51L53 92H42Z" fill="#991B1B" stroke="#291509" strokeWidth="1.2" />
      </svg>
      <div className="absolute top-1.5 right-1">
        <TraditionalSuitPip suit={suit} className="w-5 h-5 sm:w-6 sm:h-6" />
      </div>
    </div>
  );
}

/**
 * Distribución tradicional española de los palos para cartas numéricas del 2 al 7.
 */
function TraditionalPipGrid({
  value,
  suit,
}: {
  readonly value: 2 | 3 | 4 | 5 | 6 | 7;
  readonly suit: Suit;
}) {
  const pipSize =
    value <= 3
      ? 'w-6 h-6 sm:w-7 sm:h-7'
      : value <= 5
        ? 'w-5 h-5 sm:w-6 sm:h-6'
        : 'w-4 h-4 sm:w-5 sm:h-5';

  if (value === 2) {
    return (
      <div className="flex h-full flex-col items-center justify-around py-2">
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <TraditionalSuitPip suit={suit} className={pipSize} inverted />
      </div>
    );
  }

  if (value === 3) {
    return (
      <div className="flex h-full flex-col items-center justify-between py-1.5">
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <TraditionalSuitPip suit={suit} className={pipSize} inverted />
      </div>
    );
  }

  if (value === 4) {
    return (
      <div className="grid h-full w-full grid-cols-2 place-items-center px-1.5 py-2">
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <TraditionalSuitPip suit={suit} className={pipSize} inverted />
        <TraditionalSuitPip suit={suit} className={pipSize} inverted />
      </div>
    );
  }

  if (value === 5) {
    return (
      <div className="relative grid h-full w-full grid-cols-2 place-items-center px-1.5 py-1.5">
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <TraditionalSuitPip suit={suit} className={pipSize} />
        </div>
        <TraditionalSuitPip suit={suit} className={pipSize} inverted />
        <TraditionalSuitPip suit={suit} className={pipSize} inverted />
      </div>
    );
  }

  if (value === 6) {
    return (
      <div className="grid h-full w-full grid-cols-2 place-items-center px-1.5 py-1">
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <TraditionalSuitPip suit={suit} className={pipSize} />
        <TraditionalSuitPip suit={suit} className={pipSize} inverted />
        <TraditionalSuitPip suit={suit} className={pipSize} inverted />
      </div>
    );
  }

  // 7: Dos columnas de 3 + 1 central superior (disposición clásica Fournier)
  return (
    <div className="relative grid h-full w-full grid-cols-2 place-items-center px-1.5 py-1">
      <TraditionalSuitPip suit={suit} className={pipSize} />
      <TraditionalSuitPip suit={suit} className={pipSize} />
      <div className="pointer-events-none absolute top-[30%] left-1/2 -translate-x-1/2 -translate-y-1/2">
        <TraditionalSuitPip suit={suit} className={pipSize} />
      </div>
      <TraditionalSuitPip suit={suit} className={pipSize} />
      <TraditionalSuitPip suit={suit} className={pipSize} />
      <TraditionalSuitPip suit={suit} className={pipSize} inverted />
      <TraditionalSuitPip suit={suit} className={pipSize} inverted />
    </div>
  );
}

/**
 * Marco negro interior tradicional con "Las Pintas" (interrupciones arriba y abajo según el palo).
 */
function PintaFrame({ breaks }: { readonly breaks: 0 | 1 | 2 | 3 }) {
  return (
    <svg
      viewBox="0 0 100 154"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-1.5 h-[calc(100%-12px)] w-[calc(100%-12px)]"
      aria-hidden="true"
    >
      {/* Laterales continuos */}
      <line x1="2" y1="4" x2="2" y2="150" stroke="#291D12" strokeWidth="1.6" />
      <line x1="98" y1="4" x2="98" y2="150" stroke="#291D12" strokeWidth="1.6" />

      {/* Borde superior e inferior con las pintas reglamentarias */}
      {breaks === 0 ? (
        <>
          <line x1="2" y1="4" x2="98" y2="4" stroke="#291D12" strokeWidth="1.6" />
          <line x1="2" y1="150" x2="98" y2="150" stroke="#291D12" strokeWidth="1.6" />
        </>
      ) : null}
      {breaks === 1 ? (
        <>
          <line x1="2" y1="4" x2="44" y2="4" stroke="#291D12" strokeWidth="1.6" />
          <line x1="56" y1="4" x2="98" y2="4" stroke="#291D12" strokeWidth="1.6" />
          <line x1="2" y1="150" x2="44" y2="150" stroke="#291D12" strokeWidth="1.6" />
          <line x1="56" y1="150" x2="98" y2="150" stroke="#291D12" strokeWidth="1.6" />
        </>
      ) : null}
      {breaks === 2 ? (
        <>
          <line x1="2" y1="4" x2="33" y2="4" stroke="#291D12" strokeWidth="1.6" />
          <line x1="42" y1="4" x2="58" y2="4" stroke="#291D12" strokeWidth="1.6" />
          <line x1="67" y1="4" x2="98" y2="4" stroke="#291D12" strokeWidth="1.6" />
          <line x1="2" y1="150" x2="33" y2="150" stroke="#291D12" strokeWidth="1.6" />
          <line x1="42" y1="150" x2="58" y2="150" stroke="#291D12" strokeWidth="1.6" />
          <line x1="67" y1="150" x2="98" y2="150" stroke="#291D12" strokeWidth="1.6" />
        </>
      ) : null}
      {breaks === 3 ? (
        <>
          <line x1="2" y1="4" x2="25" y2="4" stroke="#291D12" strokeWidth="1.6" />
          <line x1="33" y1="4" x2="46" y2="4" stroke="#291D12" strokeWidth="1.6" />
          <line x1="54" y1="4" x2="67" y2="4" stroke="#291D12" strokeWidth="1.6" />
          <line x1="75" y1="4" x2="98" y2="4" stroke="#291D12" strokeWidth="1.6" />
          <line x1="2" y1="150" x2="25" y2="150" stroke="#291D12" strokeWidth="1.6" />
          <line x1="33" y1="150" x2="46" y2="150" stroke="#291D12" strokeWidth="1.6" />
          <line x1="54" y1="150" x2="67" y2="150" stroke="#291D12" strokeWidth="1.6" />
          <line x1="75" y1="150" x2="98" y2="150" stroke="#291D12" strokeWidth="1.6" />
        </>
      ) : null}
    </svg>
  );
}

function renderTraditionalBody(value: CardValue, suit: Suit) {
  if (value === 1) return <TraditionalAceArt suit={suit} />;
  if (value === 10 || value === 11 || value === 12) {
    return <TraditionalCourtArt value={value} suit={suit} />;
  }
  return <TraditionalPipGrid value={value} suit={suit} />;
}

export const SpanishCard = memo(function SpanishCard({
  card,
  faceDown = false,
  size = 'md',
  selected = false,
  shadedForCapture = false,
  highlighted = false,
  stealable = false,
  disabled = false,
  entryFrom,
  onClick,
  onMouseEnter,
  onMouseLeave,
  layoutId,
}: SpanishCardProps) {
  const interactive = Boolean(onClick) && !disabled;

  if (faceDown || !card) {
    return (
      <motion.div
        layoutId={layoutId}
        initial={
          entryFrom
            ? {
                opacity: 0,
                x: entryFrom.x ?? 0,
                y: entryFrom.y ?? -30,
                rotate: entryFrom.rotate ?? -12,
                scale: 0.75,
              }
            : false
        }
        animate={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        className={`relative select-none rounded-lg border border-stone-300 bg-[#FBF7EC] p-[3px] card-ivory-shadow ${SIZE_CLASSES[size]}`}
      >
        {/* Dorso tradicional español en celosía carmesí y oro */}
        <div className="h-full w-full rounded-[5px] border border-[#7F1D1D] bg-[#881317] p-1 flex items-center justify-center overflow-hidden relative">
          <svg viewBox="0 0 60 92" className="w-full h-full opacity-90" aria-hidden="true">
            <defs>
              <pattern id="naipeLattice" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M0 5L5 0L10 5L5 10Z" fill="none" stroke="#FDE68A" strokeWidth="0.7" opacity="0.55" />
                <circle cx="5" cy="5" r="1" fill="#F59E0B" opacity="0.7" />
              </pattern>
            </defs>
            <rect x="2" y="2" width="56" height="88" rx="3" fill="url(#naipeLattice)" stroke="#FDE68A" strokeWidth="1.2" />
            <ellipse cx="30" cy="46" rx="13" ry="18" fill="#7F1D1D" stroke="#FACC15" strokeWidth="1.3" />
            <path d="M30 34L33 43L41 46L33 49L30 58L27 49L19 46L27 43Z" fill="#FDE047" />
          </svg>
        </div>
      </motion.div>
    );
  }

  const meta = SUIT_META[card.suit];

  return (
    <motion.div
      layoutId={layoutId}
      initial={{
        opacity: 0,
        x: entryFrom?.x ?? 0,
        y: entryFrom?.y ?? -28,
        rotate: entryFrom?.rotate ?? -8,
        scale: 0.82,
      }}
      animate={{
        opacity: 1,
        x: 0,
        y: selected || shadedForCapture ? -10 : 0,
        rotate: 0,
        scale: selected || shadedForCapture ? 1.04 : 1,
      }}
      exit={{ opacity: 0, scale: 0.65, y: -32, transition: { duration: 0.28, ease: 'easeIn' } }}
      whileHover={interactive ? { y: selected ? -14 : -8, scale: 1.04 } : undefined}
      whileTap={interactive ? { scale: 0.95 } : undefined}
      transition={{ type: 'spring', stiffness: 340, damping: 26 }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="relative"
    >
      <button
        type="button"
        disabled={!interactive}
        onClick={interactive ? onClick : undefined}
        aria-label={`${card.value} de ${meta.label}`}
        className={`group relative flex flex-col justify-between overflow-hidden rounded-lg border bg-[linear-gradient(160deg,#FFFDF7_0%,#FBF3DC_60%,#F3E5C0_100%)] p-2 text-left card-ivory-shadow transition-all ${SIZE_CLASSES[size]} ${
          selected || shadedForCapture
            ? 'border-2 border-[#D9A438] ring-3 ring-[#D9A438]/80 shadow-lg shadow-black/50'
            : stealable
              ? 'border-2 border-rose-500 ring-3 ring-rose-400/85 animate-pulse'
              : highlighted
                ? 'border-2 border-emerald-400 ring-3 ring-emerald-300/75 shadow-emerald-400/40'
                : 'border-stone-400/90'
        } ${interactive ? 'cursor-pointer' : 'cursor-default'}`}
      >
        {/* Sombreado táctil para cartas marcadas/previsualizadas para recoger de la mesa */}
        {selected || shadedForCapture ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 bg-[#0A2619]/38 ring-inset ring-2 ring-[#D9A438]/70 transition-opacity"
          />
        ) : null}
        {/* Marco interior con Las Pintas tradicionales */}
        <PintaFrame breaks={meta.pintaBreaks} />

        {/* Índice superior izquierdo tradicional */}
        <div className="relative z-10 flex items-start justify-between px-0.5 leading-none">
          <span className="font-display text-xs sm:text-sm font-black text-[#1C140D]">
            {card.value}
          </span>
        </div>

        {/* Arte tradicional completo en el cuerpo del naipe */}
        <div className="relative z-10 flex flex-1 items-center justify-center overflow-hidden my-0.5">
          {renderTraditionalBody(card.value, card.suit)}
        </div>

        {/* Índice inferior derecho invertido */}
        <div className="relative z-10 flex items-start justify-between px-0.5 leading-none rotate-180">
          <span className="font-display text-xs sm:text-sm font-black text-[#1C140D]">
            {card.value}
          </span>
        </div>
      </button>

      {selected || shadedForCapture ? (
        <span className="pointer-events-none absolute -top-2.5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#F3D999] bg-[#191106] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#F3D999] shadow">
          Tomar
        </span>
      ) : null}

      {highlighted && !stealable && !selected && !shadedForCapture ? (
        <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-emerald-300/60 bg-emerald-700 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-emerald-50 shadow">
          Última
        </span>
      ) : null}

      {stealable ? (
        <span className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow">
          ¡Robable!
        </span>
      ) : null}
    </motion.div>
  );
});
