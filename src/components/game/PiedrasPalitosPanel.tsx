'use client';

import {
  getActiveTeams,
  getPiedrasPalitosBreakdown,
  type PlayerCountMode,
  type TeamId,
} from '@/lib/game-engine';
import type { ManualPublicState } from '@/lib/supabase';

interface PiedrasPalitosPanelProps {
  readonly mode?: PlayerCountMode;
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
          ? 'border-[#D9A438]/60 bg-[#173626]'
          : 'border-[#1E3B2D] bg-[#091811]'
      }`}
    >
      <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
        <span className={isMine ? 'text-[#F3D999]' : 'text-[#B7CEC1]'}>
          {label} {isMine ? '(Tú)' : ''}
        </span>
        <span className="tabular-nums text-[#D9A438]">
          {breakdown.stage === 'buenas' ? 'Buenas' : 'Malas'} · {points}/24
        </span>
      </div>

      {/* Palitos (5 pts) y piedras (1 pt) */}
      <div className="mt-1.5 flex min-h-[20px] flex-wrap items-center gap-1.5">
        {breakdown.palitos === 0 && breakdown.piedras === 0 ? (
          <span className="text-[11px] text-[#668575]">
            0 piedras (en malas)
          </span>
        ) : null}
        {Array.from({ length: breakdown.palitos }).map((_, idx) => (
          <span
            key={`palito-${idx}`}
            title="Palito = 5 piedras"
            className="inline-block h-4 w-1.5 rounded-full bg-[#D9A438]"
          />
        ))}
        {Array.from({ length: breakdown.piedras }).map((_, idx) => (
          <span
            key={`piedra-${idx}`}
            title="Piedra = 1 tanto"
            className="inline-block h-3 w-3 rounded-full border border-stone-400 bg-stone-200"
          />
        ))}
      </div>
    </div>
  );
}

export function PiedrasPalitosPanel({
  mode = '2p',
  myTeam,
  scores,
  manualState,
  busy,
  onClaimPiedras,
}: PiedrasPalitosPanelProps) {
  const myAvailable = manualState.unclaimedPointsByTeam[myTeam] ?? 0;
  const activeTeams = getActiveTeams(mode);
  const teamPrefix = mode === '4p' ? 'Equipo' : 'Jugador';

  return (
    <section className="rounded-2xl border border-[#254636] bg-[#0E2319] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-bold text-[#F7F1E3]">
            Piedras y Palitos (Pozo central: {manualState.potRemainingPiedras})
          </span>
          <p className="text-[11px] text-[#95B3A3]">
            1 piedra = 1 pto · 1 palito = 5 pts · Si no tomas tus piedras antes de acabar el mazo, se pierden.
          </p>
        </div>

        {myAvailable > 0 ? (
          <span className="rounded-lg border border-[#D9A438] bg-[#241D0E] px-2.5 py-1 text-xs font-bold text-[#F3D999]">
            +{myAvailable} {myAvailable === 1 ? 'piedra lista' : 'piedras listas'} para tomar
          </span>
        ) : (
          <span className="rounded-lg border border-[#1E3B2D] bg-[#091811] px-2.5 py-1 text-[11px] font-medium text-[#8EAC9C]">
            Al día (0 pendientes)
          </span>
        )}
      </div>

      {/* Acción guiada de 1 toque cuando el jugador ganó puntos */}
      {myAvailable > 0 ? (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 rounded-xl border border-[#D9A438]/70 bg-[#1B160B] p-2.5">
          <p className="text-xs font-semibold text-[#F7F1E3]">
            Ganaste <strong className="text-[#D9A438]">+{myAvailable}</strong>{' '}
            {myAvailable === 1 ? 'tanto' : 'tantos'} en mesa. Tómalos del pozo:
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onClaimPiedras(myAvailable)}
              className="btn-brass min-h-10 flex-1 sm:flex-initial rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
            >
              Tomar mis +{myAvailable} {myAvailable === 1 ? 'piedra' : 'piedras'}
            </button>
            {myAvailable > 1 ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onClaimPiedras(1)}
                className="min-h-10 rounded-xl border border-[#355E49] bg-[#143023] px-3 py-2 text-xs font-semibold text-[#F7F1E3] hover:bg-[#1B3E2E] cursor-pointer"
              >
                Tomar de 1 en 1
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div
        className={`grid gap-2 ${
          activeTeams.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'
        }`}
      >
        {activeTeams.map((t) => (
          <StoneTray
            key={t}
            label={`${teamPrefix} ${t}`}
            points={scores[t] ?? 0}
            isMine={myTeam === t}
          />
        ))}
      </div>
    </section>
  );
}
