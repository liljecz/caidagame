'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Clock,
  Hand,
  Home,
  Layers,
  LogOut,
  Megaphone,
  Power,
  RefreshCw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  detectBestCanto,
  getPlayerCount,
  getSpokenFamilyForCantoType,
  type Card,
  type CardId,
  type DeclarableCantoInput,
  type EchadoDirection,
  type SeatIndex,
  type SpokenCantoFamily,
} from '@/lib/game-engine';
import type {
  BroadcastReactionType,
  GameStateRow,
  RoomPlayerRow,
  RoomRow,
} from '@/lib/supabase';
import {
  isSoundMuted,
  playCardSnapSound,
  playCantoSound,
  playPiedraClickSound,
  setSoundMuted,
} from '@/lib/audio/sounds';
import { SpanishCard } from '@/components/cards/SpanishCard';
import { PiedrasPalitosPanel } from '@/components/game/PiedrasPalitosPanel';
import { TableCharacter } from '@/components/game/TableCharacter';
import {
  DealingOverlay,
  type ActiveDealAnimation,
  type SeatPositionSlot,
} from '@/components/game/DealingOverlay';
import {
  CaidaImpactOverlay,
  type ActiveCaidaImpact,
} from '@/components/game/CaidaImpactOverlay';

interface GameTableProps {
  readonly room: RoomRow;
  readonly players: readonly RoomPlayerRow[];
  readonly gameState: GameStateRow;
  readonly myHand: readonly Card[];
  readonly currentUserId: string;
  readonly onSendReaction: (reaction: BroadcastReactionType) => void;
  readonly onRefresh: () => Promise<void>;
  readonly onLeaveRoom: () => Promise<void>;
  readonly onCloseRoom: () => Promise<void>;
  readonly customPostAction?: (
    url: string,
    payload: Record<string, unknown>
  ) => Promise<void>;
}

const SPOKEN_LABELS: Record<SpokenCantoFamily, string> = {
  ronda: '¡Ronda!',
  flor: '¡Flor!',
  tricia: '¡Trivilín!',
  patrulla: '¡Patrulla!',
  vigia: '¡Vigía!',
  registro: '¡Registro!',
  mariquera: '¡Mariquera!',
};

const REACTIONS: readonly {
  readonly id: BroadcastReactionType;
  readonly emoji: string;
  readonly label: string;
}[] = [
  { id: 'fuego', emoji: '🔥', label: 'Candela' },
  { id: 'arepa', emoji: '🫓', label: 'Arepa' },
  { id: 'zapato', emoji: '👟', label: 'Zapato' },
  { id: 'risa', emoji: '😂', label: 'Risa' },
  { id: 'aplauso', emoji: '👏', label: 'Buena' },
];

const ENTRY_VECTOR_BY_SLOT: Record<
  SeatPositionSlot,
  { readonly x: number; readonly y: number; readonly rotate: number }
> = {
  bottom: { x: 0, y: 120, rotate: -6 },
  top: { x: 0, y: -120, rotate: 8 },
  left: { x: -150, y: -15, rotate: -14 },
  right: { x: 150, y: -15, rotate: 14 },
};

/**
 * Ubica espacialmente cualquier asiento respecto al jugador local alrededor de la mesa:
 * - En 2p: yo = bottom, rival = top.
 * - En 4p: yo = bottom, derecha ((my+1)%4) = right, compañero ((my+2)%4) = top, izquierda ((my+3)%4) = left.
 */
function getSlotForSeat(
  targetSeat: SeatIndex,
  mySeat: SeatIndex,
  playerCount: 2 | 4
): SeatPositionSlot {
  if (targetSeat === mySeat) return 'bottom';
  if (playerCount === 2) return 'top';

  const rel = (targetSeat - mySeat + 4) % 4;
  if (rel === 1) return 'right';
  if (rel === 2) return 'top';
  return 'left';
}

/**
 * Calcula cuántas cartas quedan exactamente en la mano de cada asiento durante el reparto actual
 * usando únicamente información pública de turnos y el tamaño de mi propia mano.
 */
function estimateSeatHandCount(params: {
  readonly targetSeat: SeatIndex;
  readonly mySeat: SeatIndex;
  readonly myHandLength: number;
  readonly gameState: GameStateRow;
  readonly playerCount: 2 | 4;
}): number {
  const { targetSeat, mySeat, myHandLength, gameState, playerCount } = params;
  if (targetSeat === mySeat) return myHandLength;
  if (
    gameState.phase === 'echado' ||
    gameState.phase === 'round_end' ||
    gameState.phase === 'game_over'
  ) {
    return 0;
  }
  if (gameState.phase === 'cantos') {
    return 3;
  }

  const manoSeat = ((gameState.dealer_seat + 1) % playerCount) as SeatIndex;
  const dist = (s: SeatIndex) => (s - manoSeat + playerCount) % playerCount;
  const curDist = dist(gameState.current_turn_seat);
  const myDist = dist(mySeat);
  const iAlreadyPlayedThisTrick = myDist < curDist;
  const trickIdx = iAlreadyPlayedThisTrick
    ? Math.max(0, 2 - myHandLength)
    : Math.max(0, 3 - myHandLength);

  const targetPlayedThisTrick = dist(targetSeat) < curDist ? 1 : 0;
  return Math.max(0, Math.min(3, 3 - trickIdx - targetPlayedThisTrick));
}

export function GameTable({
  room,
  players,
  gameState,
  myHand,
  currentUserId,
  onSendReaction,
  onRefresh,
  onLeaveRoom,
  onCloseRoom,
  customPostAction,
}: GameTableProps) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [selectedTableIds, setSelectedTableIds] = useState<CardId[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [victoryModalDismissed, setVictoryModalDismissed] = useState(false);

  const [activeDeal, setActiveDeal] = useState<ActiveDealAnimation | null>(null);
  const [caidaImpact, setCaidaImpact] = useState<ActiveCaidaImpact | null>(null);
  const [isTableShaking, setIsTableShaking] = useState(false);
  const [celebratingSeat, setCelebratingSeat] = useState<SeatIndex | null>(null);

  const prevDealNumberRef = useRef<number>(gameState.deal_number);
  const prevTurnNumberRef = useRef<number>(gameState.turn_number);
  const dealTimerRef = useRef<number | null>(null);
  const caidaTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dealTimerRef.current !== null) {
        window.clearTimeout(dealTimerRef.current);
      }
      if (caidaTimerRef.current !== null) {
        window.clearTimeout(caidaTimerRef.current);
      }
    };
  }, []);

  const me = players.find((p) => p.user_id === currentUserId);
  const mySeat: SeatIndex = me?.seat ?? 0;
  const myTeam = me?.team ?? 'A';
  const isHost = room.host_id === currentUserId;
  const isManual = room.settings.playStyle === 'manual';
  const playerCount = getPlayerCount(room.mode);

  // Limpia selección manual y cualquier impacto residual al iniciar un nuevo mazo ('echado')
  useEffect(() => {
    setSelectedTableIds([]);
    if (gameState.phase === 'echado') {
      setVictoryModalDismissed(false);
      if (caidaTimerRef.current !== null) {
        window.clearTimeout(caidaTimerRef.current);
        caidaTimerRef.current = null;
      }
      setCaidaImpact(null);
      setCelebratingSeat(null);
    }
  }, [gameState.turn_number, gameState.phase]);

  // Dispara animación de reparto de cartas en mesa y a los jugadores cuando avanza deal_number
  useEffect(() => {
    if (
      gameState.deal_number > 0 &&
      gameState.deal_number !== prevDealNumberRef.current
    ) {
      const wasInitialEchado =
        prevDealNumberRef.current === 0 && gameState.deal_number === 1;
      prevDealNumberRef.current = gameState.deal_number;

      const dealerSlot = getSlotForSeat(
        gameState.dealer_seat,
        mySeat,
        playerCount
      );
      const orderedSlots: SeatPositionSlot[] = [];
      for (let offset = 1; offset <= playerCount; offset += 1) {
        const s = ((gameState.dealer_seat + offset) % playerCount) as SeatIndex;
        orderedSlots.push(getSlotForSeat(s, mySeat, playerCount));
      }

      const anim: ActiveDealAnimation = {
        id: `deal-${gameState.deal_number}-${Date.now()}`,
        includeTableEchado: wasInitialEchado,
        dealerSlot,
        targetSlots: orderedSlots,
      };
      setActiveDeal(anim);

      if (dealTimerRef.current !== null) {
        window.clearTimeout(dealTimerRef.current);
      }
      const durationMs = wasInitialEchado ? 1400 : 1100;
      dealTimerRef.current = window.setTimeout(() => {
        setActiveDeal((curr) => (curr?.id === anim.id ? null : curr));
        dealTimerRef.current = null;
      }, durationMs);
    }
    prevDealNumberRef.current = gameState.deal_number;
  }, [gameState.deal_number, gameState.dealer_seat, mySeat, playerCount]);

  // Dispara animación explosiva y sacudida del tapete cuando ocurre una ¡CAÍDA!
  useEffect(() => {
    if (gameState.turn_number !== prevTurnNumberRef.current) {
      prevTurnNumberRef.current = gameState.turn_number;
      const ev = gameState.last_event;
      if (ev && ev.type === 'card_played' && ev.wasCaida) {
        const impact: ActiveCaidaImpact = {
          id: `caida-${gameState.turn_number}-${Date.now()}`,
          card: ev.card,
          points: ev.points,
          tier: ev.visualTier ?? 'emerald',
          isCaidaCorrida: ev.isCaidaCorrida,
          wasLimpia: ev.wasLimpia,
        };
        setCaidaImpact(impact);
        setIsTableShaking(true);
        setCelebratingSeat(ev.seat);

        if (caidaTimerRef.current !== null) {
          window.clearTimeout(caidaTimerRef.current);
        }
        caidaTimerRef.current = window.setTimeout(() => {
          setCaidaImpact((curr) => (curr?.id === impact.id ? null : curr));
          setIsTableShaking(false);
          setCelebratingSeat(null);
          caidaTimerRef.current = null;
        }, 1350);
      }
    }
  }, [gameState.turn_number, gameState.last_event]);

  // Temporizador visual de turno
  useEffect(() => {
    const limit = room.settings.turnTimeoutSeconds;
    if (
      !limit ||
      gameState.phase === 'round_end' ||
      gameState.phase === 'game_over'
    ) {
      setSecondsLeft(null);
      return;
    }

    const updateTimer = () => {
      const started = new Date(gameState.turn_started_at).getTime();
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setSecondsLeft(Math.max(0, limit - elapsed));
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [
    gameState.turn_started_at,
    gameState.phase,
    room.settings.turnTimeoutSeconds,
  ]);

  // Detector de canto SOLO en Modo Automático y SOLO sobre la mano propia
  const myAutoCanto = useMemo(() => {
    if (isManual || gameState.phase !== 'cantos' || myHand.length !== 3) {
      return null;
    }
    return detectBestCanto(myHand, room.settings);
  }, [isManual, gameState.phase, myHand, room.settings]);

  const isMyEchadoTurn =
    gameState.phase === 'echado' && gameState.current_turn_seat === mySeat;
  const isMyCantoTurn =
    gameState.phase === 'cantos' && gameState.canto_turn_seat === mySeat;
  const isMyPlayTurn =
    gameState.phase === 'playing' && gameState.current_turn_seat === mySeat;

  const postGameAction = useCallback(
    async (url: string, payload: Record<string, unknown>) => {
      setBusy(true);
      setErrorMsg(null);
      try {
        if (customPostAction) {
          await customPostAction(url, payload);
          return;
        }
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error ?? 'Acción no permitida.');
        }
        // En multijugador, Supabase Realtime (postgres_changes) ya sincroniza game_state y player_hands
        // sin necesidad de 4 consultas redundantes tras cada jugada.
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Error de red.');
      } finally {
        setBusy(false);
      }
    },
    [customPostAction, onRefresh]
  );

  const handleCanto = useCallback(
    async (action: 'pass' | 'declare', declaredType?: DeclarableCantoInput) => {
      if (action === 'declare') playCantoSound();
      await postGameAction('/api/game/canto', {
        roomId: room.id,
        action,
        declaredType: declaredType ?? null,
      });
    },
    [postGameAction, room.id]
  );

  // En Modo Automático: si NO tienes canto en mano, avanza dinámicamente sin hacerte perder tiempo
  useEffect(() => {
    if (
      !isManual &&
      isMyCantoTurn &&
      myHand.length === 3 &&
      myAutoCanto === null &&
      !busy &&
      activeDeal === null
    ) {
      const timer = window.setTimeout(() => {
        void handleCanto('pass');
      }, 550);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isManual, isMyCantoTurn, myHand.length, myAutoCanto, busy, activeDeal, handleCanto]);

  const forgottenIdSet = useMemo(
    () =>
      new Set<CardId>(gameState.manual_public_state?.forgottenCardIds ?? []),
    [gameState.manual_public_state?.forgottenCardIds]
  );

  const canClaimMalDan =
    isManual &&
    (Boolean(gameState.manual_public_state?.echadoHasUnclaimedDuplicates) ||
      gameState.manual_public_state?.malDanAvailableForTeam === myTeam);

  function toggleMute() {
    const next = !isSoundMuted();
    setSoundMuted(next);
    setMuted(next);
  }

  function toggleManualTableCard(cardId: CardId) {
    if (!isManual || !isMyPlayTurn) return;
    setSelectedTableIds((prev) =>
      prev.includes(cardId)
        ? prev.filter((id) => id !== cardId)
        : [...prev, cardId]
    );
  }

  async function handleEchado(direction: EchadoDirection) {
    playCardSnapSound();
    await postGameAction('/api/game/echado', {
      roomId: room.id,
      direction,
    });
  }

  async function handlePlayCard(cardId: CardId) {
    if (!isMyPlayTurn || busy) return;
    playCardSnapSound();
    await postGameAction('/api/game/play', {
      roomId: room.id,
      cardId,
      ...(isManual && selectedTableIds.length > 0
        ? { manualSelectedTableCardIds: selectedTableIds }
        : {}),
    });
  }

  async function handleClaimPiedras(points: number) {
    playPiedraClickSound();
    await postGameAction('/api/game/manual', {
      roomId: room.id,
      action: 'claim_piedras',
      points,
    });
  }

  async function handleStealForgotten() {
    playCardSnapSound();
    await postGameAction('/api/game/manual', {
      roomId: room.id,
      action: 'steal_forgotten',
    });
  }

  async function handleClaimMalDan() {
    playCantoSound();
    await postGameAction('/api/game/manual', {
      roomId: room.id,
      action: 'claim_mal_dan',
    });
  }

  async function handleNextDeck() {
    await postGameAction('/api/game/start', { roomId: room.id });
  }

  const activeSeat =
    gameState.phase === 'cantos'
      ? gameState.canto_turn_seat
      : gameState.current_turn_seat;
  const activePlayer = players.find((p) => p.seat === activeSeat);

  function getSpokenBubbleForSeat(seat: SeatIndex): string | null {
    const ann = gameState.round_cantos.find((c) => c.seat === seat);
    if (!ann) return null;
    if (ann.action === 'declare' && ann.spokenFamily) {
      return SPOKEN_LABELS[ann.spokenFamily];
    }
    if (gameState.phase === 'cantos') {
      return 'Paso';
    }
    return null;
  }

  // Jugadores posicionados alrededor de la mesa (left, top, right)
  const seatBySlot = useMemo(() => {
    const map: Partial<Record<SeatPositionSlot, RoomPlayerRow>> = {};
    for (const p of players) {
      const slot = getSlotForSeat(p.seat, mySeat, playerCount);
      map[slot] = p;
    }
    return map;
  }, [players, mySeat, playerCount]);

  // Dirección de entrada de la última carta lanzada a la mesa
  const lastPlayedSlot: SeatPositionSlot = gameState.last_played_card
    ? getSlotForSeat(gameState.last_played_card.seat, mySeat, playerCount)
    : getSlotForSeat(gameState.dealer_seat, mySeat, playerCount);

  const manualBlindCantoButtons: readonly {
    readonly id: DeclarableCantoInput;
    readonly label: string;
    readonly highlight?: boolean;
  }[] = [
    { id: 'ronda', label: 'Ronda' },
    { id: 'tricia', label: 'Trivilín' },
    { id: 'patrulla', label: 'Patrulla' },
    { id: 'vigia', label: 'Vigía' },
    { id: 'registro', label: 'Registro' },
    ...(room.settings.enableFlor ? [{ id: 'flor' as const, label: 'Flor' }] : []),
    ...(room.settings.enableMariquera
      ? [{ id: 'mariquera' as const, label: '¡Mariquera!', highlight: true }]
      : []),
  ];

  function renderRemoteSeat(slot: 'left' | 'top' | 'right') {
    const p = seatBySlot[slot];
    if (!p) return null;
    const isTurn =
      activeSeat === p.seat &&
      gameState.phase !== 'round_end' &&
      gameState.phase !== 'game_over';
    const isDealer = gameState.dealer_seat === p.seat;
    const cardsInHand = estimateSeatHandCount({
      targetSeat: p.seat,
      mySeat,
      myHandLength: myHand.length,
      gameState,
      playerCount,
    });

    return (
      <div
        className={`rounded-2xl border px-3 py-2 backdrop-blur-sm transition ${
          isTurn
            ? 'border-amber-400 bg-amber-400/15 shadow-lg shadow-amber-500/15'
            : 'border-emerald-200/15 bg-[#092016]/80'
        }`}
      >
        <TableCharacter
          seat={p.seat}
          nickname={p.nickname}
          team={p.team}
          isDealer={isDealer}
          isDealingNow={
            isDealer && (activeDeal !== null || gameState.phase === 'echado')
          }
          isActiveTurn={isTurn}
          cardCount={cardsInHand}
          spokenAnnouncement={getSpokenBubbleForSeat(p.seat)}
          celebratingCaida={celebratingSeat === p.seat}
          compact
        />
      </div>
    );
  }

  const showVictoryModal =
    gameState.phase === 'game_over' && !victoryModalDismissed;
  const didMyTeamWin =
    gameState.winner_team !== null && gameState.winner_team === myTeam;
  const winningPlayers = players.filter(
    (p) => p.team === gameState.winner_team
  );
  const wonByMariquera =
    gameState.last_event?.type === 'game_won' &&
    gameState.last_event.reason === 'mariquera';

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-between px-3 py-2.5 sm:px-5 sm:py-4 gap-2.5">
      {/* MODAL EMERGENTE DE VICTORIA ANTES DE CERRAR LA SALA */}
      <AnimatePresence>
        {showVictoryModal ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.78, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              className={`mahogany-frame w-full max-w-md rounded-3xl border-2 p-6 text-center shadow-2xl space-y-4 ${
                didMyTeamWin
                  ? 'border-amber-300 bg-[radial-gradient(circle_at_top,#1B5E3F_0%,#0C261B_100%)]'
                  : 'border-amber-400/50 bg-[radial-gradient(circle_at_top,#262018_0%,#0E2219_100%)]'
              }`}
            >
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-300/60 bg-amber-400/20 shadow-lg shadow-amber-400/20">
                <Trophy className="h-9 w-9 text-amber-300" />
              </div>

              <div>
                <span className="inline-block rounded-full bg-amber-400/20 px-3 py-0.5 text-[11px] font-black uppercase tracking-widest text-amber-300">
                  {wonByMariquera
                    ? '¡Mariquera! Mata Partida'
                    : didMyTeamWin
                      ? '¡Partida Ganada!'
                      : 'Partida Finalizada'}
                </span>
                <h2 className="mt-2 font-display text-3xl font-black text-amber-50">
                  ¡Ganó el Equipo {gameState.winner_team}!
                </h2>
                {winningPlayers.length > 0 ? (
                  <p className="mt-1 text-xs font-semibold text-emerald-200/80">
                    {winningPlayers.map((p) => p.nickname).join(' & ')}
                  </p>
                ) : null}
              </div>

              {/* Marcador final */}
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-amber-400/25 bg-black/30 p-3">
                <div
                  className={`rounded-xl py-2 ${
                    gameState.winner_team === 'A'
                      ? 'bg-amber-400/20 ring-1 ring-amber-400/60'
                      : ''
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase text-amber-300">
                    Equipo A {myTeam === 'A' ? '(Tú)' : ''}
                  </p>
                  <p className="font-display text-2xl font-black text-amber-50">
                    {gameState.scores.A}
                  </p>
                </div>
                <div
                  className={`rounded-xl py-2 ${
                    gameState.winner_team === 'B'
                      ? 'bg-sky-400/20 ring-1 ring-sky-400/60'
                      : ''
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase text-sky-300">
                    Equipo B {myTeam === 'B' ? '(Tú)' : ''}
                  </p>
                  <p className="font-display text-2xl font-black text-amber-50">
                    {gameState.scores.B}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    void (isHost ? onCloseRoom() : onLeaveRoom())
                  }
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 px-4 py-3 text-sm font-black text-[#1E1305] shadow-lg hover:brightness-105 cursor-pointer"
                >
                  {isHost ? (
                    <>
                      <Power className="h-4 w-4" />
                      Cerrar sala y salir
                    </>
                  ) : (
                    <>
                      <Home className="h-4 w-4" />
                      Salir al inicio
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setVictoryModalDismissed(true)}
                  className="rounded-2xl border border-amber-200/25 bg-white/5 px-4 py-3 text-xs font-bold text-amber-100 hover:bg-white/10 cursor-pointer"
                >
                  Ver mesa
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {/* 1. MARCADOR FLOTANTE SUPERIOR */}
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-[#0C261B]/92 px-3.5 py-2 shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div
            className={`rounded-xl px-3 py-1 text-center ${
              myTeam === 'A'
                ? 'bg-amber-400/20 border border-amber-400/50'
                : 'bg-black/30 border border-white/10'
            }`}
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              Equipo A {myTeam === 'A' ? '(Tú)' : ''}
            </p>
            <p className="font-display text-xl font-black leading-none text-amber-50">
              {gameState.scores.A}
              <span className="text-xs font-semibold text-amber-200/60">
                /{room.settings.targetScore}
              </span>
            </p>
            <p className="text-[10px] text-emerald-200/70">
              {gameState.captured_counts.A} cartas
            </p>
          </div>

          <span className="font-display text-xs font-black text-amber-400/60">
            VS
          </span>

          <div
            className={`rounded-xl px-3 py-1 text-center ${
              myTeam === 'B'
                ? 'bg-sky-400/20 border border-sky-400/50'
                : 'bg-black/30 border border-white/10'
            }`}
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
              Equipo B {myTeam === 'B' ? '(Tú)' : ''}
            </p>
            <p className="font-display text-xl font-black leading-none text-amber-50">
              {gameState.scores.B}
              <span className="text-xs font-semibold text-amber-200/60">
                /{room.settings.targetScore}
              </span>
            </p>
            <p className="text-[10px] text-emerald-200/70">
              {gameState.captured_counts.B} cartas
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/25 bg-[#19110A]/80 px-2.5 py-1.5 text-amber-100">
            <Layers className="h-3.5 w-3.5 text-amber-400" />
            Mazo: {gameState.deck_remaining_count}
          </span>
          {secondsLeft !== null ? (
            <span
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 ${
                secondsLeft <= 7
                  ? 'bg-rose-600/35 text-rose-200 animate-pulse'
                  : 'bg-black/30 text-amber-200'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {secondsLeft}s
            </span>
          ) : null}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
            className="rounded-xl border border-amber-400/20 bg-black/25 p-2 text-amber-200 hover:bg-white/10 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          {isHost ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onCloseRoom()}
              title="Salir y cerrar la sala para todos"
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-950/55 px-2.5 py-2 text-[11px] font-bold text-rose-200 hover:bg-rose-900/60 disabled:opacity-50 cursor-pointer"
            >
              <Power className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cerrar sala</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onLeaveRoom()}
              title="Salir de la sala"
              className="inline-flex items-center gap-1 rounded-xl border border-amber-200/20 bg-white/5 px-2.5 py-2 text-[11px] font-bold text-amber-100/85 hover:bg-white/10 disabled:opacity-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. ARCO DE PERSONAJES EN LA MESA (Izquierda · Frente · Derecha) */}
      <section className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
        {playerCount === 4 ? renderRemoteSeat('left') : <div className="hidden sm:block" />}
        <div className="flex justify-center">{renderRemoteSeat('top')}</div>
        {playerCount === 4 ? renderRemoteSeat('right') : <div className="hidden sm:block" />}
      </section>

      {/* 3. TAPETE OVALADO DE CAOBA Y PAÑO ESMERALDA (CON ANIMACIÓN DE REPARTO Y CAÍDAS) */}
      <motion.section
        animate={
          isTableShaking
            ? {
                x: [0, -8, 8, -5, 5, 0],
                y: [0, 4, -4, 2, -2, 0],
              }
            : { x: 0, y: 0 }
        }
        transition={{ duration: 0.36 }}
        className="mahogany-frame relative flex flex-1 flex-col items-center justify-center overflow-hidden rounded-[40px] border-[6px] border-[#3A1F13] bg-[radial-gradient(ellipse_at_center,#17583B_0%,#0E3B27_65%,#082518_100%)] p-4 sm:p-6 min-h-[250px]"
      >
        {/* Filete interior dorado de mesa de club venezolano */}
        <div className="pointer-events-none absolute inset-2.5 rounded-[32px] border border-amber-400/25" />

        {/* Coreografía de cartas volando desde el Repartidor */}
        <DealingOverlay deal={activeDeal} />

        {/* Explosión visual en el centro del tapete cuando hay ¡CAÍDA! */}
        <CaidaImpactOverlay impact={caidaImpact} />

        {/* Mazo físico apilado a un costado del tapete */}
        {gameState.deck_remaining_count > 0 ? (
          <div
            title={`${gameState.deck_remaining_count} cartas en el mazo del Repartidor`}
            className="pointer-events-none absolute left-4 top-4 hidden sm:flex flex-col items-center"
          >
            <div className="relative">
              <div className="absolute -top-1 -left-1">
                <SpanishCard faceDown size="xs" />
              </div>
              <SpanishCard faceDown size="xs" />
            </div>
            <span className="mt-1 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
              {gameState.deck_remaining_count}
            </span>
          </div>
        ) : null}

        {/* Indicador de estado / turno */}
        <div className="relative z-10 mb-4 flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full border border-amber-400/35 bg-[#081F15]/90 px-4 py-1 text-xs font-extrabold text-amber-200 shadow">
            {gameState.phase === 'echado'
              ? isMyEchadoTurn
                ? '¡Eres mano! Elige cómo echar la mesa'
                : `${activePlayer?.nickname ?? 'Mano'} está cantando el echado...`
              : gameState.phase === 'cantos'
                ? isMyCantoTurn
                  ? `Reparto #${gameState.deal_number} · ¡Declara tu canto!`
                  : `Reparto #${gameState.deal_number} · Turno de canto de ${activePlayer?.nickname ?? ''}...`
                : gameState.phase === 'playing'
                  ? isMyPlayTurn
                    ? '¡Tu turno! Toca una carta de tu mano para lanzarla'
                    : `Jugando ${activePlayer?.nickname ?? ''}...`
                  : gameState.phase === 'round_end'
                    ? 'Fin del mazo — Conteo de cartas completado'
                    : `¡Partida terminada! Ganó el Equipo ${gameState.winner_team}`}
          </span>
        </div>

        {/* Acciones especiales Modo Manual en mesa (Robar carta olvidada / Mal dan) */}
        {isManual && (forgottenIdSet.size > 0 || canClaimMalDan) ? (
          <div className="relative z-20 mb-3 flex flex-wrap justify-center gap-2">
            {forgottenIdSet.size > 0 ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleStealForgotten}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-lg shadow-rose-600/35 hover:bg-rose-500 cursor-pointer animate-bounce"
              >
                <Hand className="h-4 w-4" />
                ¡Robar carta olvidada de la mesa!
              </button>
            ) : null}
            {canClaimMalDan ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleClaimMalDan}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-[#1E1305] shadow-lg hover:bg-amber-400 cursor-pointer"
              >
                <AlertTriangle className="h-4 w-4" />
                ¡Cantar Mal Dan!
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Cartas sobre el tapete */}
        {gameState.phase === 'echado' ? (
          isMyEchadoTurn ? (
            <div className="relative z-10 flex flex-col items-center gap-3">
              <p className="text-sm font-semibold text-emerald-100/90">
                El Repartidor tiene el mazo listo. ¿Cómo las echa?
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleEchado('1-4')}
                  className="rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 px-6 py-3.5 font-display text-lg font-black text-[#1E1305] shadow-lg hover:brightness-105 cursor-pointer"
                >
                  Del 1 al 4
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleEchado('4-1')}
                  className="rounded-2xl border-2 border-amber-400/70 bg-amber-400/15 px-6 py-3.5 font-display text-lg font-black text-amber-100 hover:bg-amber-400/25 cursor-pointer"
                >
                  Del 4 al 1
                </button>
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex items-center gap-2 opacity-80">
              <SpanishCard faceDown size="sm" />
              <SpanishCard faceDown size="sm" />
              <SpanishCard faceDown size="sm" />
              <SpanishCard faceDown size="sm" />
            </div>
          )
        ) : (
          <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
            <AnimatePresence>
              {gameState.table_cards.length === 0 ? (
                <motion.div
                  key="mesa-limpia"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="rounded-2xl border border-dashed border-amber-300/35 bg-black/15 px-6 py-7 text-sm font-bold text-amber-200/70"
                >
                  ✨ Tapete limpio ✨
                </motion.div>
              ) : (
                gameState.table_cards.map((card) => {
                  const isLastPlayed =
                    gameState.last_played_card?.isOnTable &&
                    gameState.last_played_card.card.id === card.id;
                  const isStealable = forgottenIdSet.has(card.id);
                  const isSelectedManual = selectedTableIds.includes(card.id);

                  return (
                    <SpanishCard
                      key={card.id}
                      card={card}
                      size="md"
                      entryFrom={
                        isLastPlayed
                          ? ENTRY_VECTOR_BY_SLOT[lastPlayedSlot]
                          : ENTRY_VECTOR_BY_SLOT[
                              getSlotForSeat(
                                gameState.dealer_seat,
                                mySeat,
                                playerCount
                              )
                            ]
                      }
                      highlighted={Boolean(isLastPlayed)}
                      stealable={isStealable}
                      selected={isSelectedManual}
                      onClick={
                        isManual && isMyPlayTurn
                          ? () => toggleManualTableCard(card.id)
                          : undefined
                      }
                    />
                  );
                })
              )}
            </AnimatePresence>
          </div>
        )}

        {isManual && isMyPlayTurn && gameState.table_cards.length > 0 ? (
          <p className="relative z-10 mt-3 text-[11px] font-medium text-amber-200/85 text-center">
            Modo Tradicional: toca primero las cartas de la mesa que quieras recoger (escalera 7→10) y luego toca la carta de tu mano.
          </p>
        ) : null}

        {/* Panel Fin de Mazo o Victoria */}
        {gameState.phase === 'round_end' ? (
          <div className="relative z-20 mt-5 flex flex-col items-center gap-3 rounded-2xl border border-amber-400/40 bg-[#0D2B1E]/95 p-4 text-center shadow-xl">
            <p className="font-display text-lg font-bold text-amber-200">
              Carteo final: Equipo A ({gameState.captured_counts.A}) vs Equipo B ({gameState.captured_counts.B})
            </p>
            {isHost ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleNextDeck}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-[#1E1305] hover:bg-amber-300 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Repartir siguiente mazo
              </button>
            ) : (
              <p className="text-xs text-emerald-100/75">
                Esperando a que el anfitrión reparta el siguiente mazo...
              </p>
            )}
          </div>
        ) : null}

        {gameState.phase === 'game_over' ? (
          <div className="relative z-20 mt-5 flex flex-col items-center gap-3 rounded-2xl border-2 border-amber-400 bg-[#152E21]/95 px-6 py-5 text-center shadow-2xl">
            <Trophy className="h-10 w-10 text-amber-400" />
            <h2 className="font-display text-2xl font-black text-amber-100">
              ¡Victoria del Equipo {gameState.winner_team}!
            </h2>
            <p className="text-sm text-emerald-100/80">
              Marcador final: A {gameState.scores.A} — B {gameState.scores.B}
            </p>
            <Link
              href="/"
              className="mt-1 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-[#1E1305]"
            >
              <Home className="h-4 w-4" />
              Volver al inicio
            </Link>
          </div>
        ) : null}
      </motion.section>

      {/* 4. CONTROLES DE CANTOS (EN AUTOMÁTICO: SIN OPCIÓN DE SALTARSE CANTO CUANDO LO TIENES) */}
      {isMyCantoTurn ? (
        <section className="rounded-2xl border-2 border-amber-400/65 bg-[#133223]/95 p-3.5 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <Megaphone className="h-4 w-4" />
              Cantos del Reparto #{gameState.deal_number}
            </span>
            <span className="text-[11px] text-emerald-100/75">
              {isManual
                ? 'Canto a ciegas (sin pistas)'
                : 'Declaración obligatoria al inicio del reparto'}
            </span>
          </div>

          {!isManual ? (
            myAutoCanto ? (
              <motion.button
                type="button"
                disabled={busy}
                onClick={() => handleCanto('declare')}
                animate={{ scale: [1, 1.02, 1] }}
                transition={{ duration: 1.2, repeat: Infinity }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-500 px-5 py-3.5 text-base font-black text-[#1E1305] shadow-lg shadow-amber-500/35 hover:brightness-105 cursor-pointer"
              >
                <Sparkles className="h-5 w-5" />
                ¡Cantar {SPOKEN_LABELS[getSpokenFamilyForCantoType(myAutoCanto.type)]}
              </motion.button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCanto('pass')}
                className="w-full rounded-xl border border-emerald-200/25 bg-black/30 px-4 py-2.5 text-xs font-bold text-emerald-100/80 hover:bg-white/10 cursor-pointer"
              >
                Sin canto en mano — Pasando...
              </button>
            )
          ) : (
            <div className="flex flex-wrap gap-2">
              {manualBlindCantoButtons.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleCanto('declare', btn.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                    btn.highlight
                      ? 'bg-gradient-to-r from-rose-600 to-amber-500 text-white shadow'
                      : 'border border-amber-400/40 bg-amber-400/15 text-amber-100 hover:bg-amber-400/30'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCanto('pass')}
                className="rounded-xl border border-emerald-200/25 bg-black/35 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-white/10 cursor-pointer"
              >
                Sin canto (Pasar)
              </button>
            </div>
          )}
        </section>
      ) : null}

      {/* 5. BANDEJA DE PIEDRAS Y PALITOS (MODO MANUAL TRADICIONAL) */}
      {isManual ? (
        <PiedrasPalitosPanel
          myTeam={myTeam}
          scores={gameState.scores}
          manualState={gameState.manual_public_state}
          busy={busy}
          onClaimPiedras={handleClaimPiedras}
        />
      ) : null}

      {/* 6. MI PERSONAJE + MI MANO DE CARTAS TRADICIONALES + REACCIONES */}
      <footer className="rounded-3xl border border-amber-400/25 bg-[#0C261B]/95 p-3.5 sm:p-4 backdrop-blur-md space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TableCharacter
            seat={mySeat}
            nickname={me?.nickname ?? 'Jugador'}
            team={myTeam}
            isMe
            isDealer={gameState.dealer_seat === mySeat}
            isDealingNow={
              gameState.dealer_seat === mySeat &&
              (activeDeal !== null || gameState.phase === 'echado')
            }
            isActiveTurn={isMyEchadoTurn || isMyCantoTurn || isMyPlayTurn}
            spokenAnnouncement={getSpokenBubbleForSeat(mySeat)}
            celebratingCaida={celebratingSeat === mySeat}
            compact
          />

          {/* Barra rápida de reacciones Broadcast */}
          <div className="flex items-center gap-1">
            {REACTIONS.map((r) => (
              <button
                key={r.id}
                type="button"
                title={r.label}
                onClick={() => onSendReaction(r.id)}
                className="rounded-lg bg-white/5 px-2 py-1 text-base transition hover:scale-110 hover:bg-white/15 cursor-pointer"
              >
                {r.emoji}
              </button>
            ))}
          </div>
        </div>

        {/* Mano privada en ligero abanico tradicional */}
        <div className="flex items-center justify-center gap-3 sm:gap-5 min-h-[155px] pt-1">
          <AnimatePresence>
            {myHand.length === 0 ? (
              <p className="text-xs italic text-emerald-200/50">
                Esperando siguiente reparto del Repartidor...
              </p>
            ) : (
              myHand.map((card, idx) => {
                const fanAngle =
                  myHand.length === 3
                    ? (idx - 1) * 4
                    : myHand.length === 2
                      ? (idx - 0.5) * 4
                      : 0;

                return (
                  <div
                    key={card.id}
                    style={{ transform: `rotate(${fanAngle}deg)` }}
                  >
                    <SpanishCard
                      card={card}
                      size="lg"
                      entryFrom={
                        ENTRY_VECTOR_BY_SLOT[
                          getSlotForSeat(
                            gameState.dealer_seat,
                            mySeat,
                            playerCount
                          )
                        ]
                      }
                      disabled={!isMyPlayTurn || busy}
                      onClick={() => handlePlayCard(card.id)}
                    />
                  </div>
                );
              })
            )}
          </AnimatePresence>
        </div>

        {errorMsg ? (
          <p className="rounded-xl border border-rose-500/40 bg-rose-950/70 px-3 py-2 text-center text-xs font-semibold text-rose-200">
            {errorMsg}
          </p>
        ) : null}
      </footer>
    </div>
  );
}
