'use client';

import { getPiedrasPalitosBreakdown, type TeamId } from '@/lib/game-engine';
import type { ManualPublicState } from '@/lib/supabase';

interface PiedrasPalitosPanelProps {
  readonly myTeam: TeamId;
  readonly scores: Readonly<Record<TeamId, number>>;
  readonly manualState: ManualPublicState;
  readonly busy: boolean;
  readonly onClaimPiedras: (points: number) => void;
}

function StoneTray({
  label,
  points,
  isMine,
}: {
  readonly label: string;
  readonly points: number;
  readonly isMine: boolean;
}) {
  const breakdown = getPiedrasPalitosBreakdown(points);

  return (
    <div
      className={`rounded-xl border px-3 py-2 ${
        isMine
          ? 'border-amber-400/40 bg-amber-400/10'
          : 'border-emerald-200/15 bg-black/25'
      }`}
    >
      <div className="flex items-center justify-between text-[11px] font-bold">
        <span className={isMine ? 'text-amber-200' : 'text-emerald-200/80'}>
          {label}
        </span>
        <span className="uppercase tracking-wider text-amber-300/90">
          {breakdown.stage === 'buenas' ? 'Buenas' : 'Malas'} ({points}/24)
        </span>
      </div>

      {/* Representación visual de palitos (5 pts) y piedras (1 pt) */}
      <div className="mt-1.5 flex min-h-[20px] flex-wrap items-center gap-1.5">
        {breakdown.palitos === 0 && breakdown.piedras === 0 ? (
          <span className="text-[11px] italic text-emerald-200/40">
            Zapato (0)
          </span>
        ) : null}
        {Array.from({ length: breakdown.palitos }).map((_, idx) => (
          <span
            key={`palito-${idx}`}
            title="Palito (5 pts)"
            className="inline-block h-4 w-1.5 rounded-full bg-gradient-to-b from-amber-300 to-amber-600 shadow"
          />
        ))}
        {Array.from({ length: breakdown.piedras }).map((_, idx) => (
          <span
            key={`piedra-${idx}`}
            title="Piedra (1 pt)"
            className="inline-block h-3 w-3 rounded-full bg-gradient-to-br from-stone-200 to-stone-500 shadow"
          />
        ))}
      </div>
    </div>
  );
}

export function PiedrasPalitosPanel({
  myTeam,
  scores,
  manualState,
  busy,
  onClaimPiedras,
}: PiedrasPalitosPanelProps) {
  const myAvailable = manualState.unclaimedPointsByTeam[myTeam] ?? 0;

  return (
    <div className="rounded-2xl border border-amber-400/30 bg-[#19120B]/85 p-3 backdrop-blur-md space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
          Piedras y Palitos · Pozo: {manualState.potRemainingPiedras}
        </span>
        {myAvailable > 0 ? (
          <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
            Tienes piedras por tomar
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <StoneTray label="Equipo A" points={scores.A} isMine={myTeam === 'A'} />
        <StoneTray label="Equipo B" points={scores.B} isMine={myTeam === 'B'} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onClaimPiedras(1)}
          className="flex-1 rounded-xl border border-stone-300/30 bg-stone-200/15 px-3 py-1.5 text-xs font-extrabold text-stone-100 hover:bg-stone-200/25 disabled:opacity-45 cursor-pointer"
        >
          +1 Piedra
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onClaimPiedras(2)}
          className="rounded-xl border border-stone-300/30 bg-stone-200/15 px-3 py-1.5 text-xs font-extrabold text-stone-100 hover:bg-stone-200/25 disabled:opacity-45 cursor-pointer"
        >
          +2
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onClaimPiedras(4)}
          className="rounded-xl border border-amber-400/35 bg-amber-500/20 px-3 py-1.5 text-xs font-extrabold text-amber-100 hover:bg-amber-500/30 disabled:opacity-45 cursor-pointer"
        >
          +4
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onClaimPiedras(5)}
          className="flex-1 rounded-xl border border-amber-400/45 bg-amber-500/25 px-3 py-1.5 text-xs font-extrabold text-amber-100 hover:bg-amber-500/35 disabled:opacity-45 cursor-pointer"
        >
          +5 Palito
        </button>
      </div>
    </div>
  );
}
