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
 * Coreografía pausada y natural del Repartidor echando las 4 cartas a la mesa
 * y repartiendo una por una las 3 cartas a cada jugador alrededor del tapete.
 */
export function DealingOverlay({
  deal,
}: {
  readonly deal: ActiveDealAnimation | null;
}) {
  useEffect(() => {
    if (!deal) return;
    if (deal.includeTableEchado) {
      for (let i = 0; i < 4; i += 1) {
        playDealCardSound(i * 220);
      }
    }
    const baseMs = deal.includeTableEchado ? 1050 : 120;
    const handCards = deal.targetSlots.length * 3;
    for (let step = 0; step < handCards; step += 1) {
      playDealCardSound(baseMs + step * 145);
    }
  }, [deal]);

  return (
    <AnimatePresence>
      {deal ? (
        <motion.div
          key={deal.id}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden"
        >
          {/* Insignia del Repartidor en acción */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="absolute top-3 z-40 rounded-full border border-[#D9A438]/70 bg-[#130D06]/95 px-4 py-1 text-xs font-bold tracking-wide text-[#F3D999] shadow-lg"
          >
            {deal.includeTableEchado
              ? 'El Repartidor echa las 4 en mesa y reparte...'
              : 'Repartiendo 3 cartas a cada jugador...'}
          </motion.div>

          {/* 1. Cartas volando pausadamente del Repartidor al centro de la mesa (Echado) */}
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
                      scale: 0.6,
                      rotate: -28,
                    }}
                    animate={{
                      opacity: [0, 1, 1, 0],
                      x: [origin.x, target.x, target.x],
                      y: [origin.y, target.y, target.y],
                      scale: [0.6, 0.96, 1],
                      rotate: [-28, target.rotate, 0],
                    }}
                    transition={{
                      duration: 0.92,
                      delay: idx * 0.22,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="absolute"
                  >
                    <SpanishCard faceDown size="sm" />
                  </motion.div>
                );
              })
            : null}

          {/* 2. Tres cartas volando con cadencia natural hacia cada jugador */}
          {deal.targetSlots.flatMap((slot, pIdx) =>
            [0, 1, 2].map((cardNum) => {
              const origin = SLOT_COORDS[deal.dealerSlot];
              const dest = SLOT_COORDS[slot];
              const baseDelay = deal.includeTableEchado ? 1.05 : 0.12;
              const stepIndex = cardNum * deal.targetSlots.length + pIdx;

              return (
                <motion.div
                  key={`deal-fly-${slot}-${cardNum}`}
                  initial={{
                    opacity: 0,
                    x: origin.x,
                    y: origin.y,
                    scale: 0.55,
                    rotate: 0,
                  }}
                  animate={{
                    opacity: [0, 1, 1, 0],
                    x: [origin.x, dest.x + (cardNum - 1) * 18],
                    y: [origin.y, dest.y],
                    scale: [0.55, 0.9, 0.85],
                    rotate: [0, (cardNum - 1) * 12 + 180],
                  }}
                  transition={{
                    duration: 0.86,
                    delay: baseDelay + stepIndex * 0.145,
                    ease: [0.25, 0.9, 0.35, 1],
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
