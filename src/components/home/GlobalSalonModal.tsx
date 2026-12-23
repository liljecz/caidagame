'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Check, Copy, RefreshCw, Share2, Users, X } from 'lucide-react';
import type { PlayerCountMode, PlayStyleMode } from '@/lib/game-engine';
import {
  createSupabaseBrowserClient,
  ensureAnonymousSession,
} from '@/lib/supabase/client';
import type { OpenPublicRoomSummary } from '@/app/api/rooms/open/route';
import { tryEnterFullscreen } from '@/components/ui/FullscreenButton';

interface SalonPresencePeer {
  readonly userId: string;
  readonly nickname: string;
  readonly mode: PlayerCountMode;
  readonly playStyle: PlayStyleMode;
  readonly onlineAt: string;
}

interface DirectRoomInvite {
  readonly id: string;
  readonly toUserId: string;
  readonly fromUserId: string;
  readonly fromNickname: string;
  readonly roomCode: string;
  readonly mode: PlayerCountMode;
  readonly playStyle: PlayStyleMode;
}

interface GlobalSalonModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly nickname: string;
  readonly mode: PlayerCountMode;
  readonly playStyle: PlayStyleMode;
  readonly onRequireNickname: (fallbackMessage: string) => boolean;
}

function formatModeBadge(mode: PlayerCountMode): string {
  if (mode === '2p') return '1 vs 1';
  if (mode === '3p') return '3 Jugadores';
  return 'Parejas 2v2';
}

export function GlobalSalonModal({
  open,
  onClose,
  nickname,
  mode,
  playStyle,
  onRequireNickname,
}: GlobalSalonModalProps) {
  const router = useRouter();
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [peers, setPeers] = useState<readonly SalonPresencePeer[]>([]);
  const [openRooms, setOpenRooms] = useState<readonly OpenPublicRoomSummary[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<DirectRoomInvite | null>(
    null
  );
  const [myCreatedCode, setMyCreatedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [sentToUserId, setSentToUserId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const myUserIdRef = useRef<string | null>(null);

  const loadOpenRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms/open', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.rooms)) {
        setOpenRooms(data.rooms as OpenPublicRoomSummary[]);
      }
    } catch {
      // Silenciar errores transitorios de red
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  // Conexión en vivo a `salon:global` (Supabase Presence + Broadcast de invitaciones)
  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;
    const cleanName = nickname.trim() || 'Jugador';

    async function connectSalon() {
      try {
        const user = await ensureAnonymousSession(cleanName);
        if (cancelled) return;
        myUserIdRef.current = user.id;
        setMyUserId(user.id);

        const supabase = createSupabaseBrowserClient();
        const channel = supabase.channel('salon:global', {
          config: {
            presence: { key: user.id },
            broadcast: { self: false },
          },
        });
        channelRef.current = channel;

        channel
          .on('presence', { event: 'sync' }, () => {
            const state = channel.presenceState<SalonPresencePeer>();
            const list: SalonPresencePeer[] = [];
            for (const entries of Object.values(state)) {
              const first = entries[0];
              if (first && first.userId) {
                list.push(first);
              }
            }
            setPeers(list);
          })
          .on('broadcast', { event: 'direct_invite' }, ({ payload }) => {
            const inv = payload as DirectRoomInvite | undefined;
            if (inv && inv.toUserId === myUserIdRef.current) {
              setIncomingInvite(inv);
            }
          })
          .subscribe(async (status) => {
            if (status === 'SUBSCRIBED') {
              await channel.track({
                userId: user.id,
                nickname: cleanName,
                mode,
                playStyle,
                onlineAt: new Date().toISOString(),
              });
            }
          });
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No se pudo conectar al Salón Global.'
          );
        }
      }
    }

    void connectSalon();
    void loadOpenRooms();
    const pollId = window.setInterval(() => {
      void loadOpenRooms();
    }, 10000);

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      if (channelRef.current) {
        const supabase = createSupabaseBrowserClient();
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [open, nickname, mode, playStyle, loadOpenRooms]);

  async function ensureHostRoomCode(): Promise<string> {
    if (myCreatedCode) return myCreatedCode;
    const cleanName = nickname.trim() || 'Jugador';
    await ensureAnonymousSession(cleanName);

    const res = await fetch('/api/rooms/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: cleanName,
        mode,
        isPublic: true,
        settings: {
          playStyle,
          enableMariquera: playStyle === 'manual',
        },
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.room?.code) {
      throw new Error(data.error ?? 'No se pudo preparar la mesa.');
    }
    const code = String(data.room.code);
    setMyCreatedCode(code);
    return code;
  }

  async function handleInvitePeer(peer: SalonPresencePeer) {
    if (!onRequireNickname('Escribe tu apodo antes de invitar jugadores.')) {
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const code = await ensureHostRoomCode();
      const invitePayload: DirectRoomInvite = {
        id: `inv-${Date.now()}`,
        toUserId: peer.userId,
        fromUserId: myUserId ?? 'host',
        fromNickname: nickname.trim() || 'Jugador',
        roomCode: code,
        mode,
        playStyle,
      };
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'direct_invite',
          payload: invitePayload,
        });
      }
      setSentToUserId(peer.userId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error enviando invitación.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePrepareFriendCode() {
    if (!onRequireNickname('Escribe tu apodo para generar tu código de mesa.')) {
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const code = await ensureHostRoomCode();
      const url = `${window.location.origin}/sala/${code}`;
      await navigator.clipboard.writeText(url);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error generando código.');
    } finally {
      setBusy(false);
    }
  }

  async function handleShareFriendWhatsApp() {
    if (!onRequireNickname('Escribe tu apodo para compartir tu mesa.')) {
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const code = await ensureHostRoomCode();
      const url = `${window.location.origin}/sala/${code}`;
      const text = encodeURIComponent(
        `¡Vente a jugar Caída Venezolana! Código de invitación: ${code} — Entra aquí: ${url}`
      );
      window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error compartiendo mesa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinRoomCode(code: string) {
    if (!onRequireNickname('Escribe tu apodo antes de unirte a la mesa.')) {
      return;
    }
    void tryEnterFullscreen();
    setBusy(true);
    setErrorMsg(null);
    try {
      const cleanName = nickname.trim() || 'Jugador';
      await ensureAnonymousSession(cleanName);
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          nickname: cleanName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'No se pudo entrar a la mesa.');
      }
      onClose();
      router.push(`/sala/${code}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error uniéndose.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  const otherPeers = peers.filter((p) => p.userId !== myUserId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="mahogany-frame flex max-h-[90vh] w-full max-w-xl flex-col rounded-2xl border border-[#254636] bg-[#0E2319] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#D9A438]" />
            <div>
              <h2 className="font-display text-xl font-bold text-[#F7F1E3]">
                Salón Global
              </h2>
              <p className="text-xs text-[#95B3A3]">
                {peers.length}{' '}
                {peers.length === 1 ? 'jugador conectado' : 'jugadores conectados'} ahora mismo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Salón Global"
            className="rounded-lg p-1.5 text-[#95B3A3] hover:bg-[#143023] hover:text-[#F7F1E3] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Notificación en vivo cuando otro jugador te envía una invitación */}
        {incomingInvite ? (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 rounded-xl border border-[#D9A438] bg-[#241D0E] p-3">
            <div className="text-xs">
              <p className="font-bold text-[#F3D999]">
                ¡{incomingInvite.fromNickname} te invitó a su mesa!
              </p>
              <p className="text-[#DCE8E1]">
                Código <strong className="font-mono">{incomingInvite.roomCode}</strong> ·{' '}
                {formatModeBadge(incomingInvite.mode)} ·{' '}
                {incomingInvite.playStyle === 'manual' ? 'Tradicional' : 'Dinámico'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleJoinRoomCode(incomingInvite.roomCode)}
                className="btn-brass min-h-10 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                Aceptar y entrar
              </button>
              <button
                type="button"
                onClick={() => setIncomingInvite(null)}
                className="min-h-10 rounded-xl border border-[#355E49] bg-[#143023] px-2.5 py-2 text-xs text-[#DCE8E1] cursor-pointer"
              >
                Ignorar
              </button>
            </div>
          </div>
        ) : null}

        {/* Barra de mi mesa preparada si ya invité a alguien o generé código */}
        {myCreatedCode ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/50 bg-[#143324] px-3.5 py-2.5 text-xs">
            <span className="text-[#F7F1E3]">
              Tu mesa está lista: código{' '}
              <strong className="font-mono text-sm tracking-wider text-[#D9A438]">
                {myCreatedCode}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                router.push(`/sala/${myCreatedCode}`);
              }}
              className="btn-brass min-h-9 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer"
            >
              Ir a mi mesa
            </button>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* 1. Invitar amigos por código / WhatsApp */}
          <div className="rounded-xl border border-[#254636] bg-[#091811] p-3.5 space-y-2.5">
            <p className="text-xs font-semibold text-[#F7F1E3]">
              Invitar amigos con código ({formatModeBadge(mode)})
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePrepareFriendCode()}
                className="min-h-10 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2E5441] bg-[#143023] px-3 py-2 text-xs font-semibold text-[#F7F1E3] hover:bg-[#1B3E2E] cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedCode
                  ? 'Enlace y código copiados'
                  : myCreatedCode
                    ? `Copiar invitación (${myCreatedCode})`
                    : 'Generar y copiar invitación'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleShareFriendWhatsApp()}
                className="min-h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2E5441] bg-[#143023] px-3.5 py-2 text-xs font-semibold text-[#F7F1E3] hover:bg-[#1B3E2E] cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                WhatsApp
              </button>
            </div>
          </div>

          {/* 2. Jugadores conectados en el Salón Global */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#B7CEC1]">
              Jugadores conectados en el Salón ({otherPeers.length})
            </p>
            {otherPeers.length === 0 ? (
              <p className="rounded-xl border border-[#1E3B2D] bg-[#091811] p-3.5 text-xs text-[#8EAC9C]">
                No hay otros jugadores con el Salón abierto en este instante. Puedes abrir una mesa pública abajo o usar &ldquo;Buscar partida online&rdquo;.
              </p>
            ) : (
              <div className="space-y-1.5">
                {otherPeers.map((peer) => (
                  <div
                    key={peer.userId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#254636] bg-[#091811] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#F7F1E3]">
                        {peer.nickname}
                      </p>
                      <p className="text-[11px] text-[#8EAC9C]">
                        Busca: {formatModeBadge(peer.mode)} ·{' '}
                        {peer.playStyle === 'manual' ? 'Tradicional' : 'Dinámico'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleInvitePeer(peer)}
                      className="min-h-9 shrink-0 rounded-lg border border-[#D9A438]/60 bg-[#173626] px-3 py-1.5 text-xs font-bold text-[#F3D999] hover:bg-[#1F4732] cursor-pointer"
                    >
                      {sentToUserId === peer.userId ? 'Invitado ✓' : 'Invitar'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Mesas públicas abiertas esperando jugadores */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#B7CEC1]">
                Mesas abiertas esperando jugadores ({openRooms.length})
              </p>
              <button
                type="button"
                disabled={loadingRooms}
                onClick={() => void loadOpenRooms()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#254636] bg-[#091811] px-2.5 py-1 text-[11px] font-semibold text-[#DCE8E1] hover:bg-[#143023] cursor-pointer"
              >
                <RefreshCw
                  className={`h-3 w-3 ${loadingRooms ? 'animate-spin' : ''}`}
                />
                Actualizar
              </button>
            </div>

            {openRooms.length === 0 ? (
              <p className="rounded-xl border border-[#1E3B2D] bg-[#091811] p-3.5 text-xs text-[#8EAC9C]">
                No hay mesas públicas en espera ahora mismo.
              </p>
            ) : (
              <div className="space-y-1.5">
                {openRooms.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#254636] bg-[#091811] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#F7F1E3]">
                        Mesa de {r.hostNickname}{' '}
                        <span className="font-mono text-xs text-[#D9A438]">
                          ({r.code})
                        </span>
                      </p>
                      <p className="text-[11px] text-[#8EAC9C]">
                        {formatModeBadge(r.mode)} ·{' '}
                        {r.playStyle === 'manual' ? 'Tradicional' : 'Dinámico'} ·{' '}
                        {r.currentPlayers}/{r.maxPlayers} jugadores
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleJoinRoomCode(r.code)}
                      className="btn-brass min-h-9 shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Unirse
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {errorMsg ? (
          <p className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2 text-xs text-rose-200">
            {errorMsg}
          </p>
        ) : null}
      </div>
    </div>
  );
}
