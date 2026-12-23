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
  Power,
  RefreshCw,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computeTableLadder,
  detectBestCanto,
  getActiveTeams,
  getPlayerCount,
  getSpokenFamilyForCantoType,
  getTeamForSeat,
  type Card,
  type CardId,
  type CardValue,
  type DeclarableCantoInput,
  type EchadoDirection,
  type SeatIndex,
  type SpokenCantoFamily,
  type Suit,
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
import { FullscreenButton, tryEnterFullscreen } from '@/components/ui/FullscreenButton';
import {
  DealingOverlay,
  type ActiveDealAnimation,
  type SeatPositionSlot,
} from '@/components/game/DealingOverlay';
import {
  CaidaImpactOverlay,
  type ActiveCaidaImpact,
} from '@/components/game/CaidaImpactOverlay';
import { MatchResultModal } from '@/components/game/MatchResultModal';

interface GameTableProps {
  readonly room: RoomRow;
  readonly players: readonly RoomPlayerRow[];
  readonly gameState: GameStateRow;
  readonly myHand: readonly Card[];
  readonly currentUserId: string;
  readonly selectingSeat?: SeatIndex | null;
  readonly onSendReaction: (reaction: BroadcastReactionType) => void;
  readonly onRefresh: () => Promise<void>;
  readonly onLeaveRoom: () => Promise<void>;
  readonly onCloseRoom: () => Promise<void>;
  readonly onRematch?: () => void;
  readonly customPostAction?: (
    url: string,
    payload: Record<string, unknown>
  ) => Promise<void>;
}

interface RivalCardSpotlight {
  readonly id: string;
  readonly card: Card;
  readonly nickname: string;
  readonly originSlot: SeatPositionSlot;
  readonly capturedCount: number;
}

interface ActiveCaptureSweep {
  readonly id: string;
  readonly cards: readonly Card[];
  readonly targetSlot: SeatPositionSlot;
}

const SUIT_LABELS: Record<Suit, string> = {
  oros: 'Oros',
  copas: 'Copas',
  espadas: 'Espadas',
  bastos: 'Bastos',
};

const SWEEP_TARGET_BY_SLOT: Record<
  SeatPositionSlot,
  { readonly x: number; readonly y: number }
> = {
  bottom: { x: 0, y: 175 },
  top: { x: 0, y: -165 },
  left: { x: -210, y: -25 },
  right: { x: 210, y: -25 },
};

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
 * - En 3p: yo = bottom, derecha ((my+1)%3) = right, izquierda ((my+2)%3) = left.
 * - En 4p: yo = bottom, derecha ((my+1)%4) = right, compañero ((my+2)%4) = top, izquierda ((my+3)%4) = left.
 */
function getSlotForSeat(
  targetSeat: SeatIndex,
  mySeat: SeatIndex,
  playerCount: 2 | 3 | 4
): SeatPositionSlot {
  if (targetSeat === mySeat) return 'bottom';
  if (playerCount === 2) return 'top';
  if (playerCount === 3) {
    const rel3 = (targetSeat - mySeat + 3) % 3;
    return rel3 === 1 ? 'right' : 'left';
  }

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
  readonly playerCount: 2 | 3 | 4;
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
  selectingSeat = null,
  onSendReaction,
  onRefresh,
  onLeaveRoom,
  onCloseRoom,
  onRematch,
  customPostAction,
}: GameTableProps) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [selectedTableIds, setSelectedTableIds] = useState<CardId[]>([]);
  const [hoveredHandValue, setHoveredHandValue] = useState<CardValue | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [victoryModalDismissed, setVictoryModalDismissed] = useState(false);
  const [myReactionBubble, setMyReactionBubble] = useState<string | null>(null);
  const [activeReactionId, setActiveReactionId] =
    useState<BroadcastReactionType | null>(null);

  const [activeDeal, setActiveDeal] = useState<ActiveDealAnimation | null>(null);
  const [caidaImpact, setCaidaImpact] = useState<ActiveCaidaImpact | null>(null);
  const [rivalSpotlight, setRivalSpotlight] = useState<RivalCardSpotlight | null>(null);
  const [captureSweep, setCaptureSweep] = useState<ActiveCaptureSweep | null>(null);
  const [isTableShaking, setIsTableShaking] = useState(false);
  const [celebratingSeat, setCelebratingSeat] = useState<SeatIndex | null>(null);

  const prevDealNumberRef = useRef<number>(gameState.deal_number);
  const prevTurnNumberRef = useRef<number>(gameState.turn_number);
  const dealTimerRef = useRef<number | null>(null);
  const caidaTimerRef = useRef<number | null>(null);
  const spotlightTimerRef = useRef<number | null>(null);
  const sweepTimerRef = useRef<number | null>(null);
  const reactionBubbleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dealTimerRef.current !== null) {
        window.clearTimeout(dealTimerRef.current);
      }
      if (caidaTimerRef.current !== null) {
        window.clearTimeout(caidaTimerRef.current);
      }
      if (spotlightTimerRef.current !== null) {
        window.clearTimeout(spotlightTimerRef.current);
      }
      if (sweepTimerRef.current !== null) {
        window.clearTimeout(sweepTimerRef.current);
      }
      if (reactionBubbleTimerRef.current !== null) {
        window.clearTimeout(reactionBubbleTimerRef.current);
      }
    };
  }, []);

  const me = players.find((p) => p.user_id === currentUserId);
  const mySeat: SeatIndex = me?.seat ?? 0;
  const myTeam = me?.team ?? 'A';
  const isHost = room.host_id === currentUserId;
  const isManual = room.settings.playStyle === 'manual';
  const playerCount = getPlayerCount(room.mode);
  const activeTeams = useMemo(() => getActiveTeams(room.mode), [room.mode]);
  const teamWord = room.mode === '4p' ? 'Equipo' : 'Jugador';

  // Limpia selección manual y cualquier impacto residual al iniciar un nuevo mazo ('echado')
  useEffect(() => {
    setSelectedTableIds([]);
    setHoveredHandValue(null);
    if (gameState.phase === 'echado') {
      setVictoryModalDismissed(false);
      if (caidaTimerRef.current !== null) {
        window.clearTimeout(caidaTimerRef.current);
        caidaTimerRef.current = null;
      }
      setCaidaImpact(null);
      setRivalSpotlight(null);
      setCaptureSweep(null);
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
      const durationMs = wasInitialEchado ? 2800 : 2200;
      dealTimerRef.current = window.setTimeout(() => {
        setActiveDeal((curr) => (curr?.id === anim.id ? null : curr));
        dealTimerRef.current = null;
      }, durationMs);
    }
    prevDealNumberRef.current = gameState.deal_number;
  }, [gameState.deal_number, gameState.dealer_seat, mySeat, playerCount]);

  // Dispara foco de carta elegida por el bot/rival, barrido de cartas tomadas y explosión de ¡CAÍDA!
  useEffect(() => {
    if (gameState.turn_number !== prevTurnNumberRef.current) {
      prevTurnNumberRef.current = gameState.turn_number;
      const ev = gameState.last_event;

      if (ev && ev.type === 'card_played') {
        // 1. Mostrar claramente qué carta eligió el bot o rival
        if (ev.seat !== mySeat) {
          const actor = players.find((p) => p.seat === ev.seat);
          const spot: RivalCardSpotlight = {
            id: `spot-${gameState.turn_number}-${Date.now()}`,
            card: ev.card,
            nickname: actor?.nickname ?? `Asiento ${ev.seat + 1}`,
            originSlot: getSlotForSeat(ev.seat, mySeat, playerCount),
            capturedCount: ev.capturedCards.length,
          };
          setRivalSpotlight(spot);
          if (spotlightTimerRef.current !== null) {
            window.clearTimeout(spotlightTimerRef.current);
          }
          spotlightTimerRef.current = window.setTimeout(() => {
            setRivalSpotlight((curr) => (curr?.id === spot.id ? null : curr));
            spotlightTimerRef.current = null;
          }, 1250);
        }

        // 2. Animación de barrido/retirada cuando se quitan cartas recogidas de la mesa
        if (ev.capturedCards.length > 0) {
          const sweep: ActiveCaptureSweep = {
            id: `sweep-${gameState.turn_number}-${Date.now()}`,
            cards: ev.capturedCards,
            targetSlot: getSlotForSeat(ev.seat, mySeat, playerCount),
          };
          setCaptureSweep(sweep);
          if (sweepTimerRef.current !== null) {
            window.clearTimeout(sweepTimerRef.current);
          }
          sweepTimerRef.current = window.setTimeout(() => {
            setCaptureSweep((curr) => (curr?.id === sweep.id ? null : curr));
            sweepTimerRef.current = null;
          }, 920);
        }

        // 3. Impacto de Caída
        if (ev.wasCaida) {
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
          }, 1450);
        }
      } else if (
        ev &&
        ev.type === 'forgotten_cards_stolen' &&
        ev.stolenCards.length > 0
      ) {
        const sweep: ActiveCaptureSweep = {
          id: `steal-${gameState.turn_number}-${Date.now()}`,
          cards: ev.stolenCards,
          targetSlot: getSlotForSeat(ev.stealerSeat, mySeat, playerCount),
        };
        setCaptureSweep(sweep);
        if (sweepTimerRef.current !== null) {
          window.clearTimeout(sweepTimerRef.current);
        }
        sweepTimerRef.current = window.setTimeout(() => {
          setCaptureSweep((curr) => (curr?.id === sweep.id ? null : curr));
          sweepTimerRef.current = null;
        }, 920);
      }
    }
  }, [gameState.turn_number, gameState.last_event, mySeat, playerCount, players]);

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

  // En Modo Automático: si NO tienes canto en mano, resuelve en silencio sin distraer ni confundir con "Pasar"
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
      }, 140);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isManual, isMyCantoTurn, myHand.length, myAutoCanto, busy, activeDeal, handleCanto]);

  const forgottenIdSet = useMemo(
    () =>
      new Set<CardId>(gameState.manual_public_state?.forgottenCardIds ?? []),
    [gameState.manual_public_state?.forgottenCardIds]
  );

  // Cartas de la mesa que se sombrean por estar seleccionadas/previsualizadas para tomar
  const shadedCaptureIdSet = useMemo(() => {
    if (isManual) {
      return new Set<CardId>(selectedTableIds);
    }
    if (!isMyPlayTurn || hoveredHandValue === null) {
      return new Set<CardId>();
    }
    const ladder = computeTableLadder(gameState.table_cards, hoveredHandValue);
    return new Set<CardId>(ladder.map((c) => c.id));
  }, [isManual, selectedTableIds, isMyPlayTurn, hoveredHandValue, gameState.table_cards]);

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
    void tryEnterFullscreen();
    playCardSnapSound();
    await postGameAction('/api/game/echado', {
      roomId: room.id,
      direction,
    });
  }

  async function handlePlayCard(cardId: CardId) {
    if (!isMyPlayTurn || busy) return;
    setHoveredHandValue(null);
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
    if (seat === mySeat && myReactionBubble) {
      return myReactionBubble;
    }
    const ann = gameState.round_cantos.find((c) => c.seat === seat);
    if (!ann) return null;
    // En la Caída real quien no tiene canto simplemente no dice nada (nunca grita "Paso")
    if (ann.action === 'declare' && ann.spokenFamily) {
      return SPOKEN_LABELS[ann.spokenFamily];
    }
    return null;
  }

  function handleTapReaction(id: BroadcastReactionType, emoji: string, label: string) {
    setActiveReactionId(id);
    setMyReactionBubble(`${emoji} ${label}`);
    if (reactionBubbleTimerRef.current !== null) {
      window.clearTimeout(reactionBubbleTimerRef.current);
    }
    reactionBubbleTimerRef.current = window.setTimeout(() => {
      setMyReactionBubble(null);
      setActiveReactionId(null);
      reactionBubbleTimerRef.current = null;
    }, 1900);
    onSendReaction(id);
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
        className={`rounded-2xl border px-2.5 py-1.5 sm:px-3 sm:py-2 backdrop-blur-sm transition ${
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
          selectingCardNow={selectingSeat === p.seat}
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
  const dealerTeam = getTeamForSeat(gameState.dealer_seat, room.mode);

  return (
    <div className="mx-auto flex min-h-[100dvh] sm:min-h-screen w-full max-w-5xl flex-col justify-between px-2.5 py-2 sm:px-5 sm:py-3.5 gap-1.5 sm:gap-2.5">
      {/* MODAL DECORADO DE VICTORIA CRIOLLA Y DERROTA LLANERA */}
      <MatchResultModal
        open={showVictoryModal}
        room={room}
        players={players}
        gameState={gameState}
        myTeam={myTeam}
        activeTeams={activeTeams}
        teamWord={teamWord}
        isHost={isHost}
        onRematch={onRematch}
        onDismiss={() => setVictoryModalDismissed(true)}
        onExit={() => void (isHost ? onCloseRoom() : onLeaveRoom())}
      />

      {/* 1. MARCADOR SUPERIOR COMPACTO (1 SOLA FILA EN MÓVIL) */}
      <header className="flex items-center justify-between gap-1.5 rounded-2xl border border-[#254636] bg-[#0E2319] px-2.5 py-1.5 sm:px-3.5 sm:py-2 shadow-md">
        <div className="flex items-center gap-1.5 sm:gap-2 tabular-nums min-w-0">
          {activeTeams.map((t, idx) => {
            const isMine = myTeam === t;
            const boxBorder =
              t === 'A'
                ? isMine
                  ? 'bg-[#173626] border border-[#D9A438]/60'
                  : 'bg-[#091811] border border-[#1E3B2D]'
                : t === 'B'
                  ? isMine
                    ? 'bg-[#132C38] border border-sky-400/50'
                    : 'bg-[#091811] border border-[#1E3B2D]'
                  : isMine
                    ? 'bg-[#143628] border border-emerald-400/60'
                    : 'bg-[#091811] border border-[#1E3B2D]';
            const titleColor =
              t === 'A'
                ? 'text-[#D9A438]'
                : t === 'B'
                  ? 'text-sky-300'
                  : 'text-emerald-300';

            return (
              <div key={t} className="flex items-center gap-1 sm:gap-2">
                {idx > 0 ? (
                  <span className="text-[10px] sm:text-xs font-semibold text-[#668575]">
                    vs
                  </span>
                ) : null}
                <div
                  className={`rounded-xl px-2 py-0.5 sm:px-2.5 sm:py-1 text-center ${boxBorder}`}
                >
                  <p className={`text-[9px] sm:text-[10px] font-semibold leading-tight ${titleColor}`}>
                    <span className="hidden sm:inline">{teamWord} </span>
                    {t}
                    {isMine ? ' (Tú)' : ''}
                  </p>
                  <p className="font-display text-base sm:text-xl font-bold leading-none text-[#F7F1E3]">
                    {gameState.scores[t] ?? 0}
                    <span className="text-[10px] sm:text-xs font-normal text-[#8EAC9C]">
                      /{room.settings.targetScore}
                    </span>
                  </p>
                  <p className="text-[9px] sm:text-[10px] leading-tight text-[#8EAC9C]">
                    {gameState.captured_counts[t] ?? 0}c
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1 sm:gap-2 text-xs font-bold shrink-0">
          <span
            title={`Quedan ${gameState.deck_remaining_count} cartas por repartir en este mazo`}
            className="inline-flex items-center gap-1 rounded-xl border border-amber-400/25 bg-[#19110A]/80 px-2 py-1.5 text-[11px] sm:text-xs text-amber-100 tabular-nums"
          >
            <Layers className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">Mazo:</span>
            {gameState.deck_remaining_count}
          </span>
          {secondsLeft !== null ? (
            <span
              className={`inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] ${
                secondsLeft <= 7
                  ? 'bg-rose-600/35 text-rose-200 animate-pulse'
                  : 'bg-black/30 text-amber-200'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {secondsLeft}s
            </span>
          ) : null}
          {onRematch ? (
            <button
              type="button"
              onClick={onRematch}
              title="Reiniciar partida"
              aria-label="Reiniciar partida"
              className="rounded-xl border border-[#2E5441] bg-[#091811] p-2 text-[#DCE8E1] hover:bg-[#143023] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-[#D9A438]" />
            </button>
          ) : null}
          <FullscreenButton />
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
              title="Salir y cerrar la sala"
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-950/55 p-2 sm:px-2.5 text-[11px] font-bold text-rose-200 hover:bg-rose-900/60 disabled:opacity-50 cursor-pointer"
            >
              <Power className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden md:inline">Salir</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onLeaveRoom()}
              title="Salir de la sala"
              className="inline-flex items-center gap-1 rounded-xl border border-amber-200/20 bg-white/5 p-2 sm:px-2.5 text-[11px] font-bold text-amber-100/85 hover:bg-white/10 disabled:opacity-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden md:inline">Salir</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. ARCO DE PERSONAJES EN LA MESA (Izquierda · Frente · Derecha) */}
      <section className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
        {playerCount >= 3 ? renderRemoteSeat('left') : <div className="hidden sm:block" />}
        <div className="flex justify-center">
          {playerCount !== 3 ? renderRemoteSeat('top') : null}
        </div>
        {playerCount >= 3 ? renderRemoteSeat('right') : <div className="hidden sm:block" />}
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
        className="mahogany-frame relative flex flex-1 flex-col items-center justify-center overflow-hidden rounded-[26px] sm:rounded-[40px] border-4 sm:border-[6px] border-[#3A1F13] bg-[radial-gradient(ellipse_at_center,#17583B_0%,#0E3B27_65%,#082518_100%)] p-2.5 sm:p-6 min-h-[168px] sm:min-h-[250px]"
      >
        {/* Filete interior dorado de mesa de club venezolano */}
        <div className="pointer-events-none absolute inset-2 sm:inset-2.5 rounded-[20px] sm:rounded-[32px] border border-amber-400/25" />

        {/* Coreografía de cartas volando desde el Repartidor */}
        <DealingOverlay deal={activeDeal} />

        {/* Explosión visual en el centro del tapete cuando hay ¡CAÍDA! */}
        <CaidaImpactOverlay impact={caidaImpact} />

        {/* Animación clara de la carta que acaba de elegir el bot o rival */}
        <AnimatePresence>
          {rivalSpotlight ? (
            <motion.div
              key={rivalSpotlight.id}
              initial={{
                opacity: 0,
                x: ENTRY_VECTOR_BY_SLOT[rivalSpotlight.originSlot].x,
                y: ENTRY_VECTOR_BY_SLOT[rivalSpotlight.originSlot].y,
                scale: 0.72,
              }}
              animate={{ opacity: 1, x: 0, y: -62, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85, y: -30 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2 flex items-center gap-2.5 rounded-2xl border border-[#D9A438]/75 bg-[#091A12]/95 px-3 py-2 shadow-2xl"
            >
              <SpanishCard card={rivalSpotlight.card} size="xs" />
              <div className="text-left">
                <p className="text-[11px] font-semibold text-[#95B3A3]">
                  {rivalSpotlight.nickname} jugó:
                </p>
                <p className="font-display text-sm font-bold text-[#F7F1E3]">
                  {rivalSpotlight.card.value} de {SUIT_LABELS[rivalSpotlight.card.suit]}
                </p>
                {rivalSpotlight.capturedCount > 0 ? (
                  <p className="text-[11px] font-bold text-[#D9A438]">
                    Recogió {rivalSpotlight.capturedCount}{' '}
                    {rivalSpotlight.capturedCount === 1 ? 'carta' : 'cartas'}
                  </p>
                ) : null}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Animación de retirada de cartas sombreadas cuando se recogen de la mesa */}
        <AnimatePresence>
          {captureSweep ? (
            <motion.div
              key={captureSweep.id}
              initial={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              animate={{
                opacity: [1, 1, 0],
                x: [0, 0, SWEEP_TARGET_BY_SLOT[captureSweep.targetSlot].x],
                y: [0, -8, SWEEP_TARGET_BY_SLOT[captureSweep.targetSlot].y],
                scale: [1, 1.03, 0.45],
              }}
              transition={{
                duration: 0.88,
                times: [0, 0.28, 1],
                ease: [0.32, 0, 0.24, 1],
              }}
              className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center"
            >
              <div className="flex items-center -space-x-6">
                {captureSweep.cards.map((c, idx) => (
                  <div
                    key={`sweep-card-${c.id}`}
                    style={{ transform: `rotate(${(idx - 1) * 6}deg)` }}
                  >
                    <SpanishCard card={c} size="sm" shadedForCapture />
                  </div>
                ))}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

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
        <div className="relative z-10 mb-2 sm:mb-4 flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full border border-amber-400/35 bg-[#081F15]/90 px-3.5 py-1 text-[11px] sm:text-xs font-extrabold text-amber-200 shadow text-center">
            {gameState.phase === 'echado'
              ? isMyEchadoTurn
                ? '¡Eres mano! Elige cómo echar las 4 en mesa'
                : `${activePlayer?.nickname ?? 'Mano'} está eligiendo el echado...`
              : gameState.phase === 'cantos'
                ? isMyCantoTurn
                  ? !isManual
                    ? myAutoCanto
                      ? `¡Tienes canto en tu mano! Tócalo abajo antes de jugar`
                      : 'Iniciando mano...'
                    : `Mano #${gameState.deal_number} · ¿Tienes canto en tus 3 cartas?`
                  : `Revisando cantos de inicio de mano...`
                : gameState.phase === 'playing'
                  ? isMyPlayTurn
                    ? '¡Tu turno! Toca una carta de tu mano para lanzarla'
                    : `Turno de ${activePlayer?.nickname ?? ''}...`
                  : gameState.phase === 'round_end'
                    ? `Se acabó el mazo — La partida sigue hasta ${room.settings.targetScore} tantos`
                    : `¡Partida terminada! Ganó ${teamWord} ${gameState.winner_team}`}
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

        {/* Cartas sobre el tapete o resumen de Fin de Mazo / Fin de Partida */}
        {gameState.phase === 'echado' ? (
          isMyEchadoTurn ? (
            <div className="relative z-10 flex flex-col items-center gap-2.5">
              <p className="text-xs sm:text-sm font-semibold text-emerald-100/90 text-center">
                El Repartidor tiene el mazo listo. ¿Cómo las echa?
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleEchado('1-4')}
                  className="btn-brass min-h-11 rounded-xl px-5 py-2.5 font-display text-base sm:text-lg font-bold cursor-pointer"
                >
                  Del 1 al 4
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleEchado('4-1')}
                  className="min-h-11 rounded-xl border border-[#D9A438]/60 bg-[#143023] px-5 py-2.5 font-display text-base sm:text-lg font-bold text-[#F7F1E3] hover:bg-[#1B3E2E] cursor-pointer"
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
        ) : gameState.phase === 'round_end' ? (
          <div className="relative z-20 flex w-full max-w-md flex-col items-center gap-2.5 rounded-2xl border border-[#D9A438]/50 bg-[#0C261A]/95 p-3.5 sm:p-4 text-center shadow-xl">
            <p className="font-display text-base sm:text-lg font-bold text-[#F3D999]">
              Conteo de cartas de este mazo
            </p>
            <div
              className={`grid w-full gap-2 text-xs tabular-nums ${
                activeTeams.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {activeTeams.map((t) => {
                const cardsCount = gameState.captured_counts[t] ?? 0;
                const threshold =
                  room.mode === '3p' ? (t === dealerTeam ? 14 : 13) : 20;
                const carteoPts = Math.max(0, cardsCount - threshold);
                return (
                  <div
                    key={t}
                    className="rounded-xl border border-[#254636] bg-[#081710] px-2.5 py-2"
                  >
                    <p className="font-bold text-[#DCE8E1]">
                      {teamWord} {t} {myTeam === t ? '(Tú)' : ''}
                    </p>
                    <p className="text-[#95B3A3]">{cardsCount} cartas</p>
                    <p
                      className={`font-bold ${
                        carteoPts > 0 ? 'text-[#D9A438]' : 'text-[#668575]'
                      }`}
                    >
                      {carteoPts > 0
                        ? `+${carteoPts} ${carteoPts === 1 ? 'pto' : 'pts'} (sobre ${threshold})`
                        : '+0 pts'}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] leading-snug text-[#B7CEC1]">
              Nadie alcanzó {room.settings.targetScore} tantos todavía. Reparte el siguiente mazo para continuar la partida.
            </p>
            {isHost ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleNextDeck}
                className="btn-brass min-h-11 w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold cursor-pointer"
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
        ) : gameState.phase === 'game_over' ? (
          <div className="relative z-20 flex flex-col items-center gap-2.5 rounded-2xl border border-[#D9A438] bg-[#10291D]/95 px-5 py-4 text-center shadow-2xl">
            <Trophy className="h-8 w-8 text-[#D9A438]" />
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F7F1E3]">
              ¡Ganó {teamWord} {gameState.winner_team}!
            </h2>
            <p className="text-xs sm:text-sm text-[#B7CEC1] tabular-nums">
              Marcador final:{' '}
              {activeTeams
                .map((t) => `${t}: ${gameState.scores[t] ?? 0}`)
                .join(' — ')}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setVictoryModalDismissed(false)}
                className="btn-brass min-h-10 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Ver resultado
              </button>
              <Link
                href="/"
                className="min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-[#2E5441] bg-[#143023] px-4 py-2 text-xs font-semibold text-[#F7F1E3]"
              >
                <Home className="h-3.5 w-3.5" />
                Inicio
              </Link>
            </div>
          </div>
        ) : (
          <div className="relative z-10 flex flex-wrap items-center justify-center gap-1.5 sm:gap-3.5">
            <AnimatePresence>
              {gameState.table_cards.length === 0 ? (
                <motion.div
                  key="mesa-limpia"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="rounded-xl border border-dashed border-[#345B47] bg-[#0A2016]/60 px-5 py-5 text-xs sm:text-sm font-medium text-[#95B3A3]"
                >
                  Tapete limpio
                </motion.div>
              ) : (
                gameState.table_cards.map((card) => {
                  const isLastPlayed =
                    gameState.last_played_card?.isOnTable &&
                    gameState.last_played_card.card.id === card.id;
                  const isStealable = forgottenIdSet.has(card.id);
                  const isSelectedManual = selectedTableIds.includes(card.id);
                  const isShadedForCapture = shadedCaptureIdSet.has(card.id);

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
                      shadedForCapture={isShadedForCapture}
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
          <p className="relative z-10 mt-2 text-[10px] sm:text-[11px] font-medium text-amber-200/85 text-center">
            Modo Tradicional: toca primero las cartas de la mesa a recoger (escalera 7→10) y luego toca tu carta.
          </p>
        ) : null}
      </motion.section>

      {/* 4. CONTROLES DE CANTOS (EN AUTOMÁTICO SOLO APARECE CUANDO REALMENTE TIENES CANTO EN MANO) */}
      {isMyCantoTurn && (isManual || myAutoCanto !== null) ? (
        <section className="rounded-2xl border border-[#D9A438]/70 bg-[#0E2319] p-2.5 sm:p-3.5 shadow-lg space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#F3D999]">
              {!isManual
                ? '¡Tienes canto en tus 3 cartas!'
                : `Inicio de mano #${gameState.deal_number} · ¿Tienes canto?`}
            </span>
            <span className="text-[10px] sm:text-[11px] text-[#95B3A3]">
              Se declara antes de la 1ra carta
            </span>
          </div>

          {!isManual && myAutoCanto ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCanto('declare')}
              className="btn-brass min-h-11 w-full rounded-xl px-4 py-2.5 text-sm sm:text-base font-bold cursor-pointer"
            >
              Cantar {SPOKEN_LABELS[getSpokenFamilyForCantoType(myAutoCanto.type)]} (+
              {myAutoCanto.points} {myAutoCanto.points === 1 ? 'pto' : 'pts'})
            </button>
          ) : (
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              {manualBlindCantoButtons.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleCanto('declare', btn.id)}
                  className={`min-h-9 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                    btn.highlight
                      ? 'bg-rose-600 text-white shadow'
                      : 'border border-[#D9A438]/45 bg-[#173626] text-[#F3D999] hover:bg-[#1E4631]'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCanto('pass')}
                className="min-h-9 rounded-xl border border-[#2E5441] bg-[#091811] px-3 py-1.5 text-xs font-bold text-[#DCE8E1] hover:bg-[#143023] cursor-pointer"
              >
                No tengo canto (Jugar)
              </button>
            </div>
          )}
        </section>
      ) : null}

      {/* 5. BANDEJA DE PIEDRAS Y PALITOS (MODO MANUAL TRADICIONAL) */}
      {isManual ? (
        <PiedrasPalitosPanel
          mode={room.mode}
          myTeam={myTeam}
          scores={gameState.scores}
          manualState={gameState.manual_public_state}
          busy={busy}
          onClaimPiedras={handleClaimPiedras}
        />
      ) : null}

      {/* 6. MI PERSONAJE + MI MANO DE CARTAS TRADICIONALES + REACCIONES */}
      <footer className="rounded-2xl border border-[#254636] bg-[#0E2319] p-2.5 sm:p-4 space-y-2 sm:space-y-3">
        <div className="flex items-center justify-between gap-1.5">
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

          {/* Barra rápida de reacciones con respuesta táctil inmediata */}
          <div className="flex items-center gap-1 shrink-0">
            {REACTIONS.map((r) => {
              const isTapped = activeReactionId === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  title={`Enviar reacción: ${r.label}`}
                  aria-label={`Reacción ${r.label}`}
                  onClick={() => handleTapReaction(r.id, r.emoji, r.label)}
                  className={`min-h-9 min-w-9 rounded-xl border px-2 py-1 text-base transition active:scale-90 cursor-pointer ${
                    isTapped
                      ? 'border-[#D9A438] bg-[#241D0E] scale-110'
                      : 'border-[#254636] bg-[#091811] hover:border-[#3A6850] hover:bg-[#143023]'
                  }`}
                >
                  {r.emoji}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mano privada en ligero abanico tradicional (siempre visible sin hacer scroll) */}
        <div className="flex items-center justify-center gap-2.5 sm:gap-5 min-h-[126px] sm:min-h-[168px] pt-0.5">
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
                      onMouseEnter={
                        !isManual && isMyPlayTurn
                          ? () => setHoveredHandValue(card.value)
                          : undefined
                      }
                      onMouseLeave={
                        !isManual
                          ? () =>
                              setHoveredHandValue((curr) =>
                                curr === card.value ? null : curr
                              )
                          : undefined
                      }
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
