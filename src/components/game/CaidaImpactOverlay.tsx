'use client';

import { AnimatePresence, motion } from 'framer-motion';
import type { CaidaVisualTier, Card } from '@/lib/game-engine';
import { SpanishCard } from '@/components/cards/SpanishCard';

export interface ActiveCaidaImpact {
  readonly id: string;
  readonly card: Card;
  readonly points: number;
  readonly tier: CaidaVisualTier;
  readonly isCaidaCorrida: boolean;
  readonly wasLimpia: boolean;
}

const TIER_PALETTE: Record<
  CaidaVisualTier,
  {
    readonly ring: string;
    readonly glow: string;
    readonly spark: string;
    readonly badgeBg: string;
  }
> = {
  emerald: {
    ring: 'border-emerald-400',
    glow: 'bg-emerald-400/30',
    spark: '#34D399',
    badgeBg: 'from-emerald-600 to-teal-500 text-white border-emerald-200',
  },
  cyan: {
    ring: 'border-cyan-300',
    glow: 'bg-cyan-400/35',
    spark: '#22D3EE',
    badgeBg: 'from-sky-600 to-cyan-400 text-white border-cyan-100',
  },
  violet: {
    ring: 'border-fuchsia-300',
    glow: 'bg-purple-500/35',
    spark: '#E879F9',
    badgeBg: 'from-purple-700 to-fuchsia-500 text-white border-fuchsia-200',
  },
  gold: {
    ring: 'border-yellow-300',
    glow: 'bg-amber-400/45',
    spark: '#FDE047',
    badgeBg: 'from-amber-500 via-yellow-300 to-amber-500 text-[#231503] border-yellow-100',
  },
  'crimson-fire': {
    ring: 'border-rose-400',
    glow: 'bg-gradient-to-r from-rose-500/45 via-amber-400/45 to-blue-500/45',
    spark: '#FB7185',
    badgeBg: 'from-rose-600 via-amber-500 to-blue-600 text-white border-yellow-200',
  },
};

const SPARK_ANGLES = [
  0, 26, 52, 78, 104, 130, 156, 182, 208, 234, 260, 286, 312, 338,
] as const;

/**
 * Animación central de golpe de naipe ("¡CAÍDA!") con ondas de choque y chispas
 * coloreadas dinámicamente según el valor de la carta caída.
 */
export function CaidaImpactOverlay({
  impact,
}: {
  readonly impact: ActiveCaidaImpact | null;
}) {
  return (
    <AnimatePresence>
      {impact ? (
        <motion.div
          key={impact.id}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden"
        >
          {/* Destello radial sobre el tapete */}
          <motion.div
            initial={{ opacity: 0.9, scale: 0.3 }}
            animate={{ opacity: 0, scale: 2.6 }}
            transition={{ duration: 0.85, ease: 'easeOut' }}
            className={`absolute h-44 w-44 rounded-full blur-xl ${TIER_PALETTE[impact.tier].glow}`}
          />

          {/* Primera onda expansiva */}
          <motion.div
            initial={{ opacity: 1, scale: 0.25 }}
            animate={{ opacity: 0, scale: 2.4 }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
            className={`absolute h-40 w-40 rounded-full border-4 ${TIER_PALETTE[impact.tier].ring}`}
          />

          {/* Segunda onda expansiva para Sota/Caballo/Rey/Corrida */}
          {impact.points >= 2 ? (
            <motion.div
              initial={{ opacity: 0.95, scale: 0.2 }}
              animate={{ opacity: 0, scale: 2.9 }}
              transition={{ duration: 0.9, delay: 0.1, ease: 'easeOut' }}
              className={`absolute h-44 w-44 rounded-full border-2 ${TIER_PALETTE[impact.tier].ring}`}
            />
          ) : null}

          {/* Chispas radiales */}
          {SPARK_ANGLES.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const dist = impact.points >= 4 ? 155 : 115;
            const tx = Math.cos(rad) * dist;
            const ty = Math.sin(rad) * dist;

            return (
              <motion.span
                key={deg}
                initial={{ opacity: 1, x: 0, y: 0, scale: 1.2 }}
                animate={{ opacity: 0, x: tx, y: ty, scale: 0.2 }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
                style={{ backgroundColor: TIER_PALETTE[impact.tier].spark }}
                className="absolute h-2.5 w-2.5 rounded-full shadow"
              />
            );
          })}

          {/* Colisión de las dos cartas del mismo número (golpe sobre la mesa) */}
          <div className="relative flex items-center justify-center">
            <motion.div
              initial={{ rotate: -10, scale: 0.95 }}
              animate={{ rotate: -14, scale: [1, 0.92, 1] }}
              transition={{ duration: 0.35 }}
              className="opacity-90"
            >
              <SpanishCard card={impact.card} size="md" />
            </motion.div>

            <motion.div
              initial={{ y: -130, x: 35, scale: 1.55, rotate: 24, opacity: 0 }}
              animate={{ y: 4, x: 10, scale: 1.05, rotate: 11, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 520, damping: 20 }}
              className="absolute"
            >
              <SpanishCard card={impact.card} size="md" selected />
            </motion.div>

            {/* Sello explosivo con el puntaje y color de la caída */}
            <motion.div
              initial={{ scale: 0, rotate: -18 }}
              animate={{ scale: [0, 1.22, 1], rotate: -6 }}
              transition={{ delay: 0.12, type: 'spring', stiffness: 450, damping: 18 }}
              className={`absolute -bottom-8 whitespace-nowrap rounded-2xl border-2 bg-gradient-to-r px-4 py-1 font-display text-lg sm:text-xl font-black shadow-2xl ${TIER_PALETTE[impact.tier].badgeBg}`}
            >
              {impact.wasLimpia
                ? `¡CAÍDA Y LIMPIA! +${impact.points}`
                : impact.isCaidaCorrida
                  ? `¡CAÍDA CORRIDA! +${impact.points}`
                  : `¡CAÍDA! +${impact.points}`}
            </motion.div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
