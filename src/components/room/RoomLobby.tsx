'use client';

import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  LogOut,
  Play,
  Power,
  Settings2,
  Share2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  getPlayerCount,
  getTeamForSeat,
  type RoomSettings,
  type SeatIndex,
} from '@/lib/game-engine';
import type { RoomPlayerRow, RoomRow } from '@/lib/supabase';
import { TableCharacter } from '@/components/game/TableCharacter';
import { FullscreenButton, tryEnterFullscreen } from '@/components/ui/FullscreenButton';

interface RoomLobbyProps {
  readonly room: RoomRow;
  readonly players: readonly RoomPlayerRow[];
  readonly currentUserId: string;
  readonly onlineUserIds: ReadonlySet<string>;
  readonly onRefresh: () => Promise<void>;
  readonly onLeaveRoom: () => Promise<void>;
  readonly onCloseRoom: () => Promise<void>;
}

export function RoomLobby({
  room,
  players,
  currentUserId,
  onlineUserIds,
  onRefresh,
  onLeaveRoom,
  onCloseRoom,
}: RoomLobbyProps) {
  const [copied, setCopied] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isHost = room.host_id === currentUserId;
  const me = players.find((p) => p.user_id === currentUserId);
  const maxPlayers = getPlayerCount(room.mode);
  const allSeated = players.length >= maxPlayers;
  const allReady = allSeated && players.every((p) => p.is_ready);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/sala/${room.code}`
      : `/sala/${room.code}`;

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('No se pudo copiar el enlace automáticamente.');
    }
  }

  function handleShareWhatsApp() {
    const text = encodeURIComponent(
      `¡Vente a jugar Caída Venezolana! Entra directo a mi mesa (${room.code}): ${inviteUrl}`
    );
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  }

  async function handleToggleReady() {
    if (!me) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/rooms/ready', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: room.id,
          isReady: !me.is_ready,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error cambiando estado.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateSettings(patch: Partial<RoomSettings>) {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/rooms/ready', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: room.id,
          settings: patch,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error guardando reglas.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStartGame() {
    void tryEnterFullscreen();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/game/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: room.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'No se pudo iniciar.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error iniciando.');
    } finally {
      setBusy(false);
    }
  }

  const seats: SeatIndex[] =
    maxPlayers === 2 ? [0, 1] : maxPlayers === 3 ? [0, 1, 2] : [0, 1, 2, 3];
  const modeTitle =
    room.mode === '2p'
      ? 'Mano a mano (1 vs 1)'
      : room.mode === '3p'
        ? 'Tres jugadores (1 vs 1 vs 1)'
        : 'Parejas (2 vs 2)';

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-4 py-8">
      <div className="mahogany-frame rounded-2xl border border-[#254636] bg-[#0E2319] p-5 sm:p-6 space-y-5">
        {/* Cabecera de Sala */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#95B3A3]">
              {modeTitle} ·{' '}
              {room.settings.playStyle === 'manual'
                ? 'Reglamento tradicional'
                : 'Reglamento dinámico'}
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#F7F1E3]">
              Mesa <span className="font-mono tracking-widest text-[#D9A438]">{room.code}</span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <FullscreenButton />
            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-[#2E5441] bg-[#143023] px-3 py-2 text-xs font-semibold text-[#F7F1E3] hover:bg-[#1B3E2E] cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar enlace'}
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-[#2E5441] bg-[#143023] px-3 py-2 text-xs font-semibold text-[#F7F1E3] hover:bg-[#1B3E2E] cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              WhatsApp
            </button>
            {isHost ? (
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-[#2E5441] bg-[#0A1A12] px-3 py-2 text-xs font-semibold text-[#DCE8E1] hover:bg-[#143023] cursor-pointer"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Reglas
              </button>
            ) : null}
          </div>
        </div>

        {/* Asientos en Tiempo Real (Presence) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {seats.map((seat) => {
            const occupant = players.find((p) => p.seat === seat);
            const isOnline = occupant ? onlineUserIds.has(occupant.user_id) : false;
            const seatTeam = occupant?.team ?? getTeamForSeat(seat, room.mode);
            const teamLabel =
              room.mode === '4p' ? `Equipo ${seatTeam}` : `Jugador ${seatTeam}`;
            const teamColor =
              seatTeam === 'A'
                ? 'text-amber-300'
                : seatTeam === 'B'
                  ? 'text-sky-300'
                  : 'text-emerald-300';

            return (
              <div
                key={seat}
                className={`rounded-2xl border p-4 transition ${
                  occupant
                    ? occupant.is_ready
                      ? 'border-emerald-400/45 bg-emerald-950/50'
                      : 'border-amber-400/30 bg-[#0B2319]/80'
                    : 'border-dashed border-emerald-200/20 bg-[#081C14]/50'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider">
                  <span className={teamColor}>
                    Asiento {seat + 1} · {teamLabel}
                  </span>
                  {occupant ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                      {isOnline ? (
                        <>
                          <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                          <span className="text-emerald-300">En línea</span>
                        </>
                      ) : (
                        <>
                          <WifiOff className="h-3.5 w-3.5 text-amber-400/70" />
                          <span className="text-amber-300/70">Conectando</span>
                        </>
                      )}
                    </span>
                  ) : null}
                </div>

                {occupant ? (
                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <TableCharacter
                        seat={seat}
                        nickname={occupant.nickname}
                        team={occupant.team}
                        isMe={occupant.user_id === currentUserId}
                        isDealer={seat === 0}
                        compact
                      />
                      {occupant.user_id === room.host_id ? (
                        <Crown className="h-4 w-4 text-amber-400 shrink-0" />
                      ) : null}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        occupant.is_ready
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : 'bg-amber-500/15 text-amber-200/80'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {occupant.is_ready ? 'Listo' : 'Esperando'}
                    </span>
                  </div>
                ) : (
                  <p className="mt-2.5 text-sm italic text-emerald-200/45">
                    Esperando jugador...
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Resumen rápido de reglas activas */}
        <div className="flex flex-wrap gap-2 text-xs text-emerald-100/80">
          <span className="rounded-lg bg-black/25 px-2.5 py-1">
            Meta: <strong>{room.settings.targetScore} pts</strong>
          </span>
          <span className="rounded-lg bg-black/25 px-2.5 py-1">
            Victoria inmediata: <strong>{room.settings.instantWinAtTarget ? 'Sí' : 'Al fin de mazo'}</strong>
          </span>
          <span className="rounded-lg bg-black/25 px-2.5 py-1">
            Flor: <strong>{room.settings.enableFlor ? 'Activa' : 'No'}</strong>
          </span>
          <span className="rounded-lg bg-black/25 px-2.5 py-1">
            Mariquera mata-partida: <strong>{room.settings.enableMariquera ? 'Sí' : 'No'}</strong>
          </span>
          <span className="rounded-lg bg-black/25 px-2.5 py-1">
            Caída corrida: <strong>{room.settings.enableCaidaCorrida ? 'Doble' : 'Normal'}</strong>
          </span>
        </div>

        {/* Botones de acción */}
        <div className="flex flex-col sm:flex-row gap-3">
          {me ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleReady}
              className={`flex-1 rounded-2xl border px-4 py-3 text-sm font-extrabold transition cursor-pointer ${
                me.is_ready
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                  : 'border-amber-400/50 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25'
              }`}
            >
              {me.is_ready ? 'Listo ✓ (Cancelar)' : 'Marcar como Listo'}
            </button>
          ) : null}

          {isHost ? (
            <button
              type="button"
              disabled={busy || !allReady}
              onClick={handleStartGame}
              className="btn-brass flex-1 min-h-12 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold disabled:opacity-45 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              {allReady
                ? 'Repartir cartas'
                : `Esperando jugadores (${players.length}/${maxPlayers})`}
            </button>
          ) : (
            <div className="flex-1 flex items-center justify-center rounded-2xl border border-emerald-200/15 bg-black/20 px-4 py-3 text-xs font-semibold text-emerald-100/75">
              Esperando a que el anfitrión inicie la partida...
            </div>
          )}
        </div>

        {/* Salir o Cerrar sala + aviso de inactividad */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-400/15">
          <span className="text-[11px] text-emerald-200/55">
            La sala se cierra automáticamente tras 10 min sin actividad.
          </span>

          {isHost ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onCloseRoom()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/60 disabled:opacity-50 cursor-pointer"
            >
              <Power className="h-3.5 w-3.5" />
              Salir y cerrar sala
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onLeaveRoom()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/20 bg-white/5 px-3.5 py-2 text-xs font-bold text-amber-100/85 hover:bg-white/10 disabled:opacity-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir de la sala
            </button>
          )}
        </div>

        {errorMsg ? (
          <p className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-2 text-sm text-rose-200">
            {errorMsg}
          </p>
        ) : null}
      </div>

      {/* Modal de Reglas de la Sala (solo Anfitrión) */}
      {showSettings && isHost ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-amber-400/30 bg-[#10291E] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-amber-100">
                Reglas de la Sala
              </h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="rounded-lg p-1 text-emerald-200/70 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <label className="flex items-center justify-between rounded-xl bg-black/25 px-3.5 py-2.5">
                <span>Modo Tradicional (Piedras y Palitos)</span>
                <input
                  type="checkbox"
                  checked={room.settings.playStyle === 'manual'}
                  onChange={(e) =>
                    handleUpdateSettings({
                      playStyle: e.target.checked ? 'manual' : 'automatic',
                      enableMariquera: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-amber-400"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl bg-black/25 px-3.5 py-2.5">
                <span>Canto "Mariquera" mata partida (3 iguales)</span>
                <input
                  type="checkbox"
                  checked={room.settings.enableMariquera}
                  onChange={(e) =>
                    handleUpdateSettings({ enableMariquera: e.target.checked })
                  }
                  className="h-4 w-4 accent-amber-400"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl bg-black/25 px-3.5 py-2.5">
                <span>Activar Flor (3 del mismo palo = 3 pts)</span>
                <input
                  type="checkbox"
                  checked={room.settings.enableFlor}
                  onChange={(e) =>
                    handleUpdateSettings({ enableFlor: e.target.checked })
                  }
                  className="h-4 w-4 accent-amber-400"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl bg-black/25 px-3.5 py-2.5">
                <span>Victoria inmediata al llegar a 24 pts</span>
                <input
                  type="checkbox"
                  checked={room.settings.instantWinAtTarget}
                  onChange={(e) =>
                    handleUpdateSettings({
                      instantWinAtTarget: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-amber-400"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl bg-black/25 px-3.5 py-2.5">
                <span>Caída Corrida (doble puntaje)</span>
                <input
                  type="checkbox"
                  checked={room.settings.enableCaidaCorrida}
                  onChange={(e) =>
                    handleUpdateSettings({
                      enableCaidaCorrida: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-amber-400"
                />
              </label>

              <div className="flex items-center justify-between rounded-xl bg-black/25 px-3.5 py-2.5">
                <span>Temporizador de turno</span>
                <select
                  value={room.settings.turnTimeoutSeconds ?? 0}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    void handleUpdateSettings({
                      turnTimeoutSeconds: val === 0 ? null : val,
                    });
                  }}
                  className="rounded-lg border border-amber-400/30 bg-[#082016] px-2.5 py-1 text-xs font-bold text-amber-100"
                >
                  <option value={20}>20s</option>
                  <option value={30}>30s</option>
                  <option value={45}>45s</option>
                  <option value={0}>Sin límite</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-extrabold text-[#1E1305] cursor-pointer"
            >
              Listo
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
