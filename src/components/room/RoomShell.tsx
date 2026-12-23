'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Home, Loader2 } from 'lucide-react';
import type { Card, GameEvent } from '@/lib/game-engine';
import type {
  BroadcastReactionType,
  GameStateRow,
  PlayerHandRow,
  RoomBroadcastPayload,
  RoomPlayerRow,
  RoomRow,
} from '@/lib/supabase';
import {
  createSupabaseBrowserClient,
  ensureAnonymousSession,
} from '@/lib/supabase/client';
import {
  playCaidaSound,
  playCantoSound,
  playLimpiaSound,
  playPiedraClickSound,
} from '@/lib/audio/sounds';
import { RoomLobby } from '@/components/room/RoomLobby';
import { GameTable } from '@/components/game/GameTable';
import { EventBanner, type ActiveBanner } from '@/components/game/EventBanner';

interface RoomShellProps {
  readonly code: string;
}

const NICKNAME_STORAGE_KEY = 'caida_nickname_v1';

const REACTION_EMOJI: Record<BroadcastReactionType, string> = {
  fuego: '🔥',
  arepa: '🫓',
  zapato: '👟',
  risa: '😂',
  aplauso: '👏',
  mal_dan: '🚨',
};

interface FloatingReaction {
  readonly id: string;
  readonly nickname: string;
  readonly emoji: string;
}

function buildBannerFromEvent(event: GameEvent): ActiveBanner | null {
  switch (event.type) {
    case 'card_played': {
      if (event.wasCaida && event.wasLimpia) {
        return {
          id: `ev-${Date.now()}`,
          title: `¡CAÍDA Y LIMPIA! +${event.points}`,
          subtitle: `Equipo ${event.team} barrió la mesa`,
          tier: event.visualTier ?? 'crimson-fire',
        };
      }
      if (event.wasCaida) {
        return {
          id: `ev-${Date.now()}`,
          title: event.isCaidaCorrida
            ? `¡CAÍDA CORRIDA! +${event.points}`
            : `¡CAÍDA! +${event.points}`,
          subtitle: `Carta ${event.card.value} · Equipo ${event.team}`,
          tier: event.visualTier ?? 'emerald',
        };
      }
      if (event.wasLimpia) {
        return {
          id: `ev-${Date.now()}`,
          title: `¡MESA LIMPIA! +${event.points}`,
          subtitle: `Equipo ${event.team}`,
          tier: 'gold',
        };
      }
      return null;
    }
    case 'canto_resolved': {
      if (!event.cantoType || event.points <= 0) return null;
      return {
        id: `ev-${Date.now()}`,
        title: `¡${event.cantoType.toUpperCase().replace('_', ' ')}! +${event.points}`,
        subtitle: `Equipo ${event.winnerTeam}`,
        tier: 'violet',
      };
    }
    case 'cantos_announced': {
      const singers = event.announcements.filter(
        (a) => a.action === 'declare' && a.spokenFamily
      );
      if (singers.length === 0) return null;
      return {
        id: `ev-${Date.now()}`,
        title: 'Cantos anunciados',
        subtitle: singers
          .map((s) => `Asiento ${s.seat + 1}: ${s.spokenFamily?.toUpperCase()}`)
          .join(' · '),
        tier: 'neutral',
      };
    }
    case 'echado_completed': {
      return {
        id: `ev-${Date.now()}`,
        title: event.isMalEchada
          ? 'Mal Echada (+1)'
          : `Echado ${event.direction} (+${event.points})`,
        subtitle: `Equipo ${event.team}`,
        tier: event.points >= 4 ? 'gold' : 'neutral',
      };
    }
    case 'forgotten_cards_stolen': {
      return {
        id: `ev-${Date.now()}`,
        title: '¡CARTA ROBADA!',
        subtitle: `Equipo ${event.stealerTeam} recogió una carta olvidada`,
        tier: 'crimson-fire',
      };
    }
    case 'mal_dan_claimed': {
      return {
        id: `ev-${Date.now()}`,
        title: '¡MAL DAN!',
        subtitle: `Equipo ${event.claimerTeam} reclamó +${event.points}`,
        tier: 'gold',
      };
    }
    case 'game_won': {
      return {
        id: `ev-${Date.now()}`,
        title:
          event.reason === 'mariquera'
            ? '¡MARIQUERA! MATA PARTIDA'
            : `¡GANÓ EQUIPO ${event.winnerTeam}!`,
        subtitle: '24 puntos alcanzados',
        tier: 'crimson-fire',
      };
    }
    default:
      return null;
  }
}

export function RoomShell({ code }: RoomShellProps) {
  const router = useRouter();
  const normalizedCode = code.toUpperCase();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomRow | null>(null);
  const [players, setPlayers] = useState<RoomPlayerRow[]>([]);
  const [gameState, setGameState] = useState<GameStateRow | null>(null);
  const [myHand, setMyHand] = useState<readonly Card[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState<ActiveBanner | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [closedReason, setClosedReason] = useState<
    'host_closed' | 'inactivity_timeout' | null
  >(null);

  const [joinNickname, setJoinNickname] = useState('');
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const channelRef = useRef<ReturnType<
    ReturnType<typeof createSupabaseBrowserClient>['channel']
  > | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const gamePhaseRef = useRef<GameStateRow['phase'] | undefined>(gameState?.phase);

  useEffect(() => {
    gamePhaseRef.current = gameState?.phase;
  }, [gameState?.phase]);

  const triggerBanner = useCallback((next: ActiveBanner | null) => {
    if (!next) return;
    setBanner(next);
    if (bannerTimerRef.current) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner(null);
    }, 3200);
  }, []);

  const triggerSoundForEvent = useCallback((event: GameEvent) => {
    if (event.type === 'card_played') {
      if (event.wasCaida) playCaidaSound(event.points);
      else if (event.wasLimpia) playLimpiaSound();
    } else if (
      event.type === 'canto_resolved' ||
      event.type === 'cantos_announced' ||
      event.type === 'mal_dan_claimed'
    ) {
      playCantoSound();
    } else if (event.type === 'piedras_claimed') {
      playPiedraClickSound();
    } else if (event.type === 'game_won') {
      playCaidaSound(8);
    }
  }, []);

  const loadRoomSnapshot = useCallback(
    async (uid: string) => {
      const supabase = createSupabaseBrowserClient();

      const { data: roomData, error: roomErr } = await supabase
        .from('rooms')
        .select('*')
        .eq('code', normalizedCode)
        .maybeSingle();

      if (roomErr) {
        setErrorMsg(roomErr.message);
        return;
      }
      if (!roomData) {
        setRoom(null);
        setErrorMsg(`No encontramos ninguna mesa con el código ${normalizedCode}.`);
        return;
      }

      const loadedRoom = roomData as RoomRow;
      setRoom(loadedRoom);

      const [playersRes, gameRes, handRes] = await Promise.all([
        supabase
          .from('room_players')
          .select('*')
          .eq('room_id', loadedRoom.id)
          .order('seat', { ascending: true }),
        supabase
          .from('game_state')
          .select('*')
          .eq('room_id', loadedRoom.id)
          .maybeSingle(),
        supabase
          .from('player_hands')
          .select('*')
          .eq('room_id', loadedRoom.id)
          .eq('user_id', uid)
          .maybeSingle(),
      ]);

      if (playersRes.data) setPlayers(playersRes.data as RoomPlayerRow[]);
      if (gameRes.data) setGameState(gameRes.data as GameStateRow);
      if (handRes.data) {
        setMyHand((handRes.data as PlayerHandRow).cards ?? []);
      }
    },
    [normalizedCode]
  );

  // Autenticación anónima inicial + carga de estado
  useEffect(() => {
    let cancelled = false;

    try {
      const saved = window.localStorage.getItem(NICKNAME_STORAGE_KEY);
      if (saved) setJoinNickname(saved);
    } catch {
      // ignore
    }

    async function bootstrap() {
      try {
        const user = await ensureAnonymousSession();
        if (cancelled) return;
        setUserId(user.id);
        await loadRoomSnapshot(user.id);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Error conectando con Supabase.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadRoomSnapshot]);

  // Suscripciones Supabase Realtime (Presence + Postgres Changes + Broadcast)
  useEffect(() => {
    if (!room || !userId || closedReason) return;
    const supabase = createSupabaseBrowserClient();

    const channel = supabase.channel(`room:${room.code}`, {
      config: { presence: { key: userId } },
    });
    channelRef.current = channel;

    channel
      .on('presence', { event: 'sync' }, () => {
        const presenceState = channel.presenceState();
        setOnlineUserIds(new Set(Object.keys(presenceState)));
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'rooms',
          filter: `id=eq.${room.id}`,
        },
        (payload) => {
          if (payload.new && 'id' in payload.new) {
            const nextRoom = payload.new as RoomRow;
            setRoom(nextRoom);
            if (
              nextRoom.status === 'finished' &&
              gamePhaseRef.current !== 'game_over'
            ) {
              setClosedReason((prev) => prev ?? 'host_closed');
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'room_players',
          filter: `room_id=eq.${room.id}`,
        },
        () => {
          void loadRoomSnapshot(userId);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'game_state',
          filter: `room_id=eq.${room.id}`,
        },
        (payload) => {
          if (payload.new && 'room_id' in payload.new) {
            setGameState(payload.new as GameStateRow);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'player_hands',
          filter: `room_id=eq.${room.id}`,
        },
        (payload) => {
          if (
            payload.new &&
            'user_id' in payload.new &&
            (payload.new as PlayerHandRow).user_id === userId
          ) {
            setMyHand((payload.new as PlayerHandRow).cards ?? []);
          }
        }
      )
      .on('broadcast', { event: 'game_event' }, ({ payload }) => {
        const data = payload as RoomBroadcastPayload;
        if (data?.kind === 'game_event') {
          triggerSoundForEvent(data.event);
          triggerBanner(buildBannerFromEvent(data.event));
        }
      })
      .on('broadcast', { event: 'room_closed' }, ({ payload }) => {
        const data = payload as RoomBroadcastPayload;
        if (data?.kind === 'room_closed') {
          setClosedReason(data.reason);
        }
      })
      .on('broadcast', { event: 'reaction' }, ({ payload }) => {
        const data = payload as RoomBroadcastPayload;
        if (data?.kind === 'reaction') {
          const item: FloatingReaction = {
            id: `${Date.now()}-${Math.random()}`,
            nickname: data.nickname,
            emoji: REACTION_EMOJI[data.reaction] ?? '🔥',
          };
          setReactions((prev) => [...prev.slice(-4), item]);
          window.setTimeout(() => {
            setReactions((prev) => prev.filter((r) => r.id !== item.id));
          }, 2600);
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ user_id: userId, online_at: new Date().toISOString() });
        }
      });

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [room?.id, room?.code, userId, closedReason, loadRoomSnapshot, triggerBanner, triggerSoundForEvent]);

  // Cronómetro interno de 10 minutos sin actividad para cerrar la sala y liberar recursos
  useEffect(() => {
    if (!room || !userId || closedReason) return;
    if (room.status === 'finished' && gameState?.phase !== 'game_over') {
      setClosedReason('host_closed');
      return;
    }

    const INACTIVITY_MS = 10 * 60 * 1000;
    const lastServerActivity = Math.max(
      new Date(room.updated_at).getTime(),
      gameState?.updated_at ? new Date(gameState.updated_at).getTime() : 0
    );
    const remainingMs = Math.max(
      1000,
      INACTIVITY_MS - Math.max(0, Date.now() - lastServerActivity)
    );

    const timer = window.setTimeout(async () => {
      try {
        await fetch('/api/rooms/leave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId: room.id,
            action: 'timeout_close',
          }),
        });
      } catch {
        // Ignorar errores de red al expirar
      } finally {
        setClosedReason('inactivity_timeout');
      }
    }, remainingMs);

    return () => window.clearTimeout(timer);
  }, [room?.id, room?.status, room?.updated_at, gameState?.updated_at, gameState?.phase, userId, closedReason]);

  const handleLeaveRoom = useCallback(async () => {
    if (!room) return;
    try {
      await fetch('/api/rooms/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: room.id, action: 'leave' }),
      });
    } finally {
      if (channelRef.current) {
        const supabase = createSupabaseBrowserClient();
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      router.push('/');
    }
  }, [room, router]);

  const handleCloseRoom = useCallback(async () => {
    if (!room) return;
    try {
      await fetch('/api/rooms/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: room.id, action: 'close' }),
      });
    } finally {
      if (channelRef.current) {
        const supabase = createSupabaseBrowserClient();
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      router.push('/');
    }
  }, [room, router]);

  const handleSendReaction = useCallback(
    (reaction: BroadcastReactionType) => {
      const me = players.find((p) => p.user_id === userId);
      const myName = me?.nickname ?? 'Tú';

      // Mostrar inmediatamente la reacción propia en pantalla (Broadcast tiene self=false por defecto)
      const localItem: FloatingReaction = {
        id: `${Date.now()}-${Math.random()}`,
        nickname: myName,
        emoji: REACTION_EMOJI[reaction] ?? '🔥',
      };
      setReactions((prev) => [...prev.slice(-4), localItem]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== localItem.id));
      }, 2600);

      if (!channelRef.current || !me) return;
      const payload: RoomBroadcastPayload = {
        kind: 'reaction',
        seat: me.seat,
        nickname: me.nickname,
        reaction,
        timestamp: new Date().toISOString(),
      };
      void channelRef.current.send({
        type: 'broadcast',
        event: 'reaction',
        payload,
      });
    },
    [players, userId]
  );

  async function handleJoinByInvite(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = joinNickname.trim();
    if (!cleanName) {
      setErrorMsg('Escribe tu apodo para sentarte en la mesa.');
      return;
    }

    setJoining(true);
    setErrorMsg(null);
    try {
      window.localStorage.setItem(NICKNAME_STORAGE_KEY, cleanName);
      const user = await ensureAnonymousSession(cleanName);
      setUserId(user.id);

      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: normalizedCode, nickname: cleanName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'No se pudo entrar a la sala.');
      await loadRoomSnapshot(user.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error uniéndose.');
    } finally {
      setJoining(false);
    }
  }

  if (loading) {
    return (
      <div className="tapete-surface flex min-h-screen items-center justify-center text-amber-200">
        <div className="flex items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
          <span className="font-semibold">Conectando a la mesa {normalizedCode}...</span>
        </div>
      </div>
    );
  }

  if (!room || !userId) {
    return (
      <div className="tapete-surface flex min-h-screen items-center justify-center px-4">
        <div className="max-w-md rounded-3xl border border-rose-400/30 bg-[#122D21]/95 p-6 text-center space-y-3">
          <h1 className="font-display text-2xl font-black text-amber-100">
            Mesa no disponible
          </h1>
          <p className="text-sm text-rose-200">
            {errorMsg ?? 'No se encontró la sala solicitada.'}
          </p>
        </div>
      </div>
    );
  }

  const isSeated = players.some((p) => p.user_id === userId);

  // Pantalla de acceso instantáneo por link de invitación (/sala/[code])
  if (!isSeated) {
    return (
      <main className="tapete-surface flex min-h-screen items-center justify-center px-4">
        <form
          onSubmit={handleJoinByInvite}
          className="mahogany-frame w-full max-w-md rounded-3xl border border-amber-400/30 bg-[#122D21]/95 p-6 space-y-5"
        >
          <div className="text-center">
            <span className="rounded-full bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-300">
              Invitación directa · Mesa {room.code}
            </span>
            <h1 className="mt-3 font-display text-3xl font-black text-amber-50">
              ¡Siéntate a jugar!
            </h1>
            <p className="mt-1 text-xs text-emerald-100/75">
              {room.mode === '2p'
                ? '1 vs 1'
                : room.mode === '3p'
                  ? '3 Jugadores'
                  : '2 vs 2 Parejas'}{' '}
              ·{' '}
              {room.settings.playStyle === 'manual'
                ? 'Modo Tradicional (Piedras y Palitos)'
                : 'Modo Dinámico Automático'}
            </p>
          </div>

          <input
            type="text"
            maxLength={24}
            value={joinNickname}
            onChange={(e) => setJoinNickname(e.target.value)}
            placeholder="Tu apodo..."
            className="w-full rounded-xl border border-amber-400/25 bg-[#082016] px-4 py-3 text-base text-amber-50 focus:border-amber-400 focus:outline-none"
          />

          <button
            type="submit"
            disabled={joining}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 py-3.5 text-sm font-extrabold text-[#1E1305] cursor-pointer disabled:opacity-60"
          >
            {joining ? 'Sentándote...' : 'Entrar a la mesa'}
            <ArrowRight className="h-4 w-4" />
          </button>

          {errorMsg ? (
            <p className="rounded-xl bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
              {errorMsg}
            </p>
          ) : null}
        </form>
      </main>
    );
  }

  if (closedReason) {
    return (
      <div className="tapete-surface flex min-h-screen items-center justify-center px-4">
        <div className="mahogany-frame max-w-md rounded-3xl border border-amber-400/30 bg-[#122D21]/95 p-6 text-center space-y-4">
          <h1 className="font-display text-2xl font-black text-amber-100">
            {closedReason === 'inactivity_timeout'
              ? 'Sala cerrada por inactividad'
              : 'Mesa cerrada por el anfitrión'}
          </h1>
          <p className="text-sm text-emerald-100/80">
            {closedReason === 'inactivity_timeout'
              ? 'Pasaron 10 minutos sin actividad en la mesa, así que se cerró para ahorrar recursos.'
              : 'El anfitrión cerró esta sala y la conexión fue finalizada.'}
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-[#1E1305]"
          >
            <Home className="h-4 w-4" />
            Volver al inicio
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="tapete-surface relative min-h-screen overflow-x-hidden">
      <EventBanner banner={banner} />

      {/* Reacciones flotantes vía Broadcast */}
      <div className="pointer-events-none fixed bottom-28 right-4 z-40 flex flex-col items-end gap-1.5">
        <AnimatePresence>
          {reactions.map((r) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16 }}
              className="rounded-full border border-amber-400/30 bg-black/70 px-3 py-1 text-xs font-bold text-amber-100 shadow-lg backdrop-blur"
            >
              <span className="mr-1.5 text-base">{r.emoji}</span>
              {r.nickname}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {room.status === 'waiting' || !gameState ? (
        <RoomLobby
          room={room}
          players={players}
          currentUserId={userId}
          onlineUserIds={onlineUserIds}
          onRefresh={() => loadRoomSnapshot(userId)}
          onLeaveRoom={handleLeaveRoom}
          onCloseRoom={handleCloseRoom}
        />
      ) : (
        <GameTable
          room={room}
          players={players}
          gameState={gameState}
          myHand={myHand}
          currentUserId={userId}
          onSendReaction={handleSendReaction}
          onRefresh={() => loadRoomSnapshot(userId)}
          onLeaveRoom={handleLeaveRoom}
          onCloseRoom={handleCloseRoom}
        />
      )}
    </div>
  );
}
