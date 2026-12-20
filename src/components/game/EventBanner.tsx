'use client';

import { AnimatePresence, motion } from 'framer-motion';
import type { CaidaVisualTier } from '@/lib/game-engine';

export interface ActiveBanner {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly tier: CaidaVisualTier | 'neutral';
}

const TIER_STYLES: Record<ActiveBanner['tier'], string> = {
  emerald:
    'border-emerald-300/70 bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 text-white shadow-emerald-500/40',
  cyan:
    'border-cyan-300/80 bg-gradient-to-r from-sky-600 via-cyan-500 to-blue-600 text-white shadow-cyan-500/50',
  violet:
    'border-purple-300/80 bg-gradient-to-r from-purple-700 via-fuchsia-600 to-violet-600 text-white shadow-purple-500/50',
  gold:
    'border-yellow-200 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-[#231503] shadow-amber-400/60',
  'crimson-fire':
    'border-amber-200 bg-gradient-to-r from-rose-600 via-amber-500 to-blue-600 text-white shadow-rose-500/60',
  neutral:
    'border-amber-400/40 bg-[#122D21]/95 text-amber-100 shadow-black/50',
};

export function EventBanner({
  banner,
}: {
  readonly banner: ActiveBanner | null;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4">
      <AnimatePresence mode="wait">
        {banner ? (
          <motion.div
            key={banner.id}
            initial={{ opacity: 0, scale: 0.72, y: -24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: -18 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className={`rounded-2xl border-2 px-6 py-3 text-center shadow-2xl ${TIER_STYLES[banner.tier]}`}
          >
            <p className="font-display text-2xl sm:text-3xl font-black tracking-tight drop-shadow-sm">
              {banner.title}
            </p>
            {banner.subtitle ? (
              <p className="mt-0.5 text-xs sm:text-sm font-bold opacity-95">
                {banner.subtitle}
              </p>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
