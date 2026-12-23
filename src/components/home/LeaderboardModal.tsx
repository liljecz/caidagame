'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Trophy, X } from 'lucide-react';
import { BOT_DIFFICULTIES, BOT_PROFILES } from '@/lib/game-engine';
import type { PlayerStatsRow } from '@/lib/supabase';
import {
  readLocalPlayerStats,
  type LocalPlayerStats,
} from '@/lib/stats/local-stats';

interface LeaderboardModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly isOnline: boolean;
}

export function LeaderboardModal({
  open,
  onClose,
  isOnline,
}: LeaderboardModalProps) {
  const [view, setView] = useState<'online' | 'local'>(
    isOnline ? 'online' : 'local'
  );
  const [rows, setRows] = useState<readonly PlayerStatsRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [localStats, setLocalStats] = useState<LocalPlayerStats>(() =>
    readLocalPlayerStats()
  );

  async function fetchRanking() {
    if (!isOnline) return;
    setLoading(true);
    try {
      const res = await fetch('/api/leaderboard', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.leaderboard)) {
        setRows(data.leaderboard as PlayerStatsRow[]);
      }
    } catch {
      // Mantener filas previas si falla la red
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    setLocalStats(readLocalPlayerStats());
    if (isOnline) {
      void fetchRanking();
    } else {
      setView('local');
    }
  }, [open, isOnline]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="mahogany-frame flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl border border-[#254636] bg-[#0E2319] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[#D9A438]" />
            <h2 className="font-display text-xl font-bold text-[#F7F1E3]">
              Tabla de puntajes
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar tabla de puntajes"
            className="rounded-lg p-1.5 text-[#95B3A3] hover:bg-[#143023] hover:text-[#F7F1E3] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Pestañas Online vs Mi Récord Local */}
        <div className="grid grid-cols-2 rounded-xl border border-[#1E3B2D] bg-[#081710] p-1">
          <button
            type="button"
            onClick={() => setView('online')}
            className={`min-h-10 rounded-lg text-xs font-semibold transition cursor-pointer ${
              view === 'online'
                ? 'bg-[#193C2B] text-[#F7F1E3]'
                : 'text-[#8EAC9C]'
            }`}
          >
            Ranking Online
          </button>
          <button
            type="button"
            onClick={() => setView('local')}
            className={`min-h-10 rounded-lg text-xs font-semibold transition cursor-pointer ${
              view === 'local'
                ? 'bg-[#193C2B] text-[#F7F1E3]'
                : 'text-[#8EAC9C]'
            }`}
          >
            Mi récord (Bots)
          </button>
        </div>

        {view === 'online' ? (
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            <div className="flex items-center justify-between text-xs text-[#95B3A3]">
              <span>Mejores jugadores en partidas online finalizadas</span>
              <button
                type="button"
                disabled={loading || !isOnline}
                onClick={() => void fetchRanking()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#254636] bg-[#091811] px-2.5 py-1 text-[11px] font-semibold text-[#DCE8E1] hover:bg-[#143023] disabled:opacity-45 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`}
                />
                Actualizar
              </button>
            </div>

            {!isOnline ? (
              <p className="rounded-xl border border-[#254636] bg-[#091811] p-4 text-center text-xs text-[#95B3A3]">
                Conéctate a internet para consultar el ranking global online.
              </p>
            ) : rows.length === 0 ? (
              <p className="rounded-xl border border-[#254636] bg-[#091811] p-5 text-center text-xs leading-relaxed text-[#95B3A3]">
                {loading
                  ? 'Cargando tabla de posiciones...'
                  : 'Aún no hay partidas online registradas en la tabla. ¡Juega y gana la primera mesa a 24 tantos para inaugurar el #1!'}
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#254636] bg-[#081710]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#1E3B2D] bg-[#0C2117] text-[#95B3A3]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">#</th>
                      <th className="px-3 py-2 font-semibold">Jugador</th>
                      <th className="px-3 py-2 text-right font-semibold">Ganadas</th>
                      <th className="px-3 py-2 text-right font-semibold">Tantos</th>
                      <th className="px-3 py-2 text-right font-semibold">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#152D20] text-[#F7F1E3]">
                    {rows.map((r, idx) => (
                      <tr
                        key={r.user_id}
                        className={idx === 0 ? 'bg-[#173626]/70' : ''}
                      >
                        <td className="px-3 py-2 font-bold text-[#D9A438]">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 font-semibold">
                          {r.nickname}
                          <span className="ml-1.5 text-[10px] text-[#8EAC9C]">
                            ({r.matches_played} jug.)
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-300">
                          {r.matches_won}
                        </td>
                        <td className="px-3 py-2 text-right text-[#B7CEC1]">
                          {r.total_points_scored}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-[#F3D999]">
                          {r.rating}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
              <div className="rounded-xl border border-[#254636] bg-[#091811] p-3">
                <p className="text-[11px] text-[#95B3A3]">Partidas</p>
                <p className="font-display text-2xl font-bold text-[#F7F1E3]">
                  {localStats.gamesPlayed}
                </p>
              </div>
              <div className="rounded-xl border border-[#254636] bg-[#091811] p-3">
                <p className="text-[11px] text-[#95B3A3]">Victorias</p>
                <p className="font-display text-2xl font-bold text-emerald-300">
                  {localStats.wins}
                </p>
              </div>
              <div className="rounded-xl border border-[#254636] bg-[#091811] p-3">
                <p className="text-[11px] text-[#95B3A3]">Mejor racha</p>
                <p className="font-display text-2xl font-bold text-[#D9A438]">
                  {localStats.bestStreak}
                </p>
              </div>
              <div className="rounded-xl border border-[#254636] bg-[#091811] p-3">
                <p className="text-[11px] text-[#95B3A3]">Tantos</p>
                <p className="font-display text-2xl font-bold text-[#F7F1E3]">
                  {localStats.totalPoints}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#254636] bg-[#091811] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#B7CEC1]">
                Victorias por nivel de Bot
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {BOT_DIFFICULTIES.map((diff) => (
                  <div
                    key={diff}
                    className="flex items-center justify-between rounded-lg border border-[#1E3B2D] bg-[#0D2117] px-3 py-2"
                  >
                    <span className="font-medium text-[#DCE8E1]">
                      {BOT_PROFILES[diff].name}
                    </span>
                    <span className="font-bold text-[#D9A438] tabular-nums">
                      {localStats.winsByDifficulty[diff] ?? 0}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
