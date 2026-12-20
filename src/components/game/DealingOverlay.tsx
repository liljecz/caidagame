'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SpanishCard } from '@/components/cards/SpanishCard';
import { playDealCardSound } from '@/lib/audio/sounds';

export type SeatPositionSlot = 'bottom' | 'top' | 'left' | 'right';

export interface ActiveDealAnimation {
  readonly id: string;
  readonly includeTableEchado: boolean;
  readonly dealerSlot: SeatPositionSlot;
  readonly targetSlots: readonly SeatPositionSlot[];
}

const SLOT_COORDS: Record<SeatPositionSlot, { readonly x: number; readonly y: number }> = {
  top: { x: 0, y: -170 },
  bottom: { x: 0, y: 185 },
  left: { x: -210, y: -20 },
  right: { x: 210, y: -20 },
};

const ECHADO_TABLE_OFFSETS = [
  { x: -115, y: 0, rotate: -4 },
  { x: -38, y: 0, rotate: -1 },
  { x: 38, y: 0, rotate: 2 },
  { x: 115, y: 0, rotate: 5 },
] as const;

/**
 * Coreografía visual del Repartidor lanzando las 4 cartas a la mesa (si es Echado)
 * y repartiendo 3 cartas voladoras a cada jugador sentado alrededor del tapete.
 */
export function DealingOverlay({
  deal,
}: {
  readonly deal: ActiveDealAnimation | null;
}) {
  useEffect(() => {
    if (!deal) return;
    const totalCards =
      (deal.includeTableEchado ? 4 : 0) + deal.targetSlots.length * 3;
    for (let i = 0; i < totalCards; i += 1) {
      playDealCardSound(i * 65);
    }
  }, [deal]);

  return (
    <AnimatePresence>
      {deal ? (
        <motion.div
          key={deal.id}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden"
        >
          {/* Insignia del Crupier / Repartidor en acción */}
          <motion.div
            initial={{ opacity: 0, scale: 0.75, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="absolute top-3 z-40 rounded-full border border-amber-300/70 bg-[#1B1007]/90 px-4 py-1 text-xs font-black uppercase tracking-wider text-amber-300 shadow-lg"
          >
            {deal.includeTableEchado
              ? 'El Repartidor echa la mesa y reparte...'
              : 'Repartiendo 3 cartas a cada jugador...'}
          </motion.div>

          {/* 1. Cartas volando del Repartidor al centro de la mesa (Echado de 4 cartas) */}
          {deal.includeTableEchado
            ? ECHADO_TABLE_OFFSETS.map((target, idx) => {
                const origin = SLOT_COORDS[deal.dealerSlot];
                return (
                  <motion.div
                    key={`echado-fly-${idx}`}
                    initial={{
                      opacity: 0,
                      x: origin.x,
                      y: origin.y,
                      scale: 0.55,
                      rotate: -35,
                    }}
                    animate={{
                      opacity: [0, 1, 1, 0],
                      x: [origin.x, target.x, target.x],
                      y: [origin.y, target.y, target.y],
                      scale: [0.55, 0.95, 1],
                      rotate: [-35, target.rotate, 0],
                    }}
                    transition={{
                      duration: 0.62,
                      delay: idx * 0.09,
                      ease: 'easeOut',
                    }}
                    className="absolute"
                  >
                    <SpanishCard faceDown size="sm" />
                  </motion.div>
                );
              })
            : null}

          {/* 2. Tres cartas volando desde el mazo del Repartidor hacia cada jugador */}
          {deal.targetSlots.flatMap((slot, pIdx) =>
            [0, 1, 2].map((cardNum) => {
              const origin = SLOT_COORDS[deal.dealerSlot];
              const dest = SLOT_COORDS[slot];
              const baseDelay = deal.includeTableEchado ? 0.38 : 0.04;
              const stepIndex = cardNum * deal.targetSlots.length + pIdx;

              return (
                <motion.div
                  key={`deal-fly-${slot}-${cardNum}`}
                  initial={{
                    opacity: 0,
                    x: origin.x,
                    y: origin.y,
                    scale: 0.5,
                    rotate: 0,
                  }}
                  animate={{
                    opacity: [0, 1, 1, 0],
                    x: [origin.x, dest.x + (cardNum - 1) * 18],
                    y: [origin.y, dest.y],
                    scale: [0.5, 0.88, 0.82],
                    rotate: [0, (cardNum - 1) * 14 + 180],
                  }}
                  transition={{
                    duration: 0.55,
                    delay: baseDelay + stepIndex * 0.065,
                    ease: 'easeInOut',
                  }}
                  className="absolute"
                >
                  <SpanishCard faceDown size="xs" />
                </motion.div>
              );
            })
          )}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
