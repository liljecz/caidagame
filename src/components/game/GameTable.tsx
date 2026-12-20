'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Clock,
  Crown,
  Hand,
  Home,
  Layers,
  Megaphone,
  RefreshCw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  detectBestCanto,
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

interface GameTableProps {
  readonly room: RoomRow;
  readonly players: readonly RoomPlayerRow[];
  readonly gameState: GameStateRow;
  readonly myHand: readonly Card[];
  readonly currentUserId: string;
  readonly onSendReaction: (reaction: BroadcastReactionType) => void;
  readonly onRefresh: () => Promise<void>;
}

const SPOKEN_LABELS: Record<SpokenCantoFamily, string> = {
  ronda: 'Ronda',
  flor: 'Flor',
  tricia: 'Trivilín',
  patrulla: 'Patrulla',
  vigia: 'Vigía',
  registro: 'Registro',
  mariquera: '¡Mariquera!',
};

const REACTIONS: readonly { readonly id: BroadcastReactionType; readonly emoji: string; readonly label: string }[] = [
  { id: 'fuego', emoji: '🔥', label: 'Candela' },
  { id: 'arepa', emoji: '🫓', label: 'Arepa' },
  { id: 'zapato', emoji: '👟', label: 'Zapato' },
  { id: 'risa', emoji: '😂', label: 'Risa' },
  { id: 'aplauso', emoji: '👏', label: 'Buena' },
];

export function GameTable({
  room,
  players,
  gameState,
  myHand,
  currentUserId,
  onSendReaction,
  onRefresh,
}: GameTableProps) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [selectedTableIds, setSelectedTableIds] = useState<CardId[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const me = players.find((p) => p.user_id === currentUserId);
  const mySeat: SeatIndex = me?.seat ?? 0;
  const myTeam = me?.team ?? 'A';
  const isHost = room.host_id === currentUserId;
  const isManual = room.settings.playStyle === 'manual';

  // Limpia selección manual cuando cambia el turno o la mesa
  useEffect(() => {
    setSelectedTableIds([]);
  }, [gameState.turn_number, gameState.phase]);

  // Temporizador visual de turno
  useEffect(() => {
    const limit = room.settings.turnTimeoutSeconds;
    if (!limit || gameState.phase === 'round_end' || gameState.phase === 'game_over') {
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
  }, [gameState.turn_started_at, gameState.phase, room.settings.turnTimeoutSeconds]);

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

  const otherPlayers = useMemo(
    () => players.filter((p) => p.seat !== mySeat),
    [players, mySeat]
  );

  const forgottenIdSet = useMemo(
    () => new Set<CardId>(gameState.manual_public_state?.forgottenCardIds ?? []),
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

  async function postGameAction(url: string, payload: Record<string, unknown>) {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Acción no permitida.');
      }
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error de red.');
    } finally {
      setBusy(false);
    }
  }

  async function handleEchado(direction: EchadoDirection) {
    playCardSnapSound();
    await postGameAction('/api/game/echado', {
      roomId: room.id,
      direction,
    });
  }

  async function handleCanto(
    action: 'pass' | 'declare',
    declaredType?: DeclarableCantoInput
  ) {
    if (action === 'declare') playCantoSound();
    await postGameAction('/api/game/canto', {
      roomId: room.id,
      action,
      declaredType: declaredType ?? null,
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

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-between px-3 py-3 sm:px-5 sm:py-4 gap-3">
      {/* 1. MARCADOR FLOTANTE SUPERIOR */}
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-[#0C261B]/90 px-3.5 py-2.5 shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-3">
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

          <span className="font-display text-sm font-black text-amber-400/60">VS</span>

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
          <span className="inline-flex items-center gap-1 rounded-xl bg-black/30 px-2.5 py-1.5 text-emerald-100">
            <Layers className="h-3.5 w-3.5 text-amber-300" />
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
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* 2. RIVALES / COMPAÑERO Y ANUNCIOS PÚBLICOS DE CANTOS (PARA CONTEO DE CARTAS) */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {otherPlayers.map((p) => {
          const isTurn = activeSeat === p.seat && gameState.phase !== 'round_end' && gameState.phase !== 'game_over';
          const cantoAnn = gameState.round_cantos.find((c) => c.seat === p.seat);

          return (
            <div
              key={p.id}
              className={`flex items-center justify-between rounded-2xl border px-3 py-2 transition ${
                isTurn
                  ? 'border-amber-400 bg-amber-400/15 ring-1 ring-amber-400/60'
                  : 'border-emerald-200/15 bg-black/25'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      p.team === 'A' ? 'bg-amber-400' : 'bg-sky-400'
                    }`}
                  />
                  <span className="truncate text-sm font-bold text-amber-50">
                    {p.nickname}
                  </span>
                  {gameState.dealer_seat === p.seat ? (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-amber-300">
                      Reparte
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  {cantoAnn ? (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                        cantoAnn.action === 'declare' && cantoAnn.spokenFamily
                          ? 'bg-amber-400/25 text-amber-200'
                          : 'bg-white/10 text-emerald-200/65'
                      }`}
                    >
                      {cantoAnn.action === 'declare' && cantoAnn.spokenFamily
                        ? `Cantó ${SPOKEN_LABELS[cantoAnn.spokenFamily]}`
                        : 'Pasó canto'}
                    </span>
                  ) : (
                    <span className="text-[10px] text-emerald-200/50">
                      Equipo {p.team}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex -space-x-6 scale-75 origin-right">
                <SpanishCard faceDown size="xs" />
                <SpanishCard faceDown size="xs" />
              </div>
            </div>
          );
        })}
      </section>

      {/* 3. TAPETE CENTRAL DE LA MESA */}
      <section className="relative flex flex-1 flex-col items-center justify-center rounded-3xl border border-amber-400/20 bg-black/20 p-4 sm:p-6 min-h-[230px]">
        {/* Indicador de estado / turno */}
        <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full border border-amber-400/30 bg-[#0B2318]/90 px-3.5 py-1 text-xs font-bold text-amber-200">
            {gameState.phase === 'echado'
              ? isMyEchadoTurn
                ? '¡Tu turno! Canta el Echado inicial'
                : `Esperando echado de ${activePlayer?.nickname ?? 'Mano'}...`
              : gameState.phase === 'cantos'
                ? isMyCantoTurn
                  ? `Reparto #${gameState.deal_number} · ¡Tu turno para cantar o pasar!`
                  : `Reparto #${gameState.deal_number} · Cantando ${activePlayer?.nickname ?? ''}...`
                : gameState.phase === 'playing'
                  ? isMyPlayTurn
                    ? '¡Es tu turno! Lanza una carta'
                    : `Turno de ${activePlayer?.nickname ?? ''}...`
                  : gameState.phase === 'round_end'
                    ? 'Fin del mazo — Conteo de cartas completado'
                    : `¡Partida terminada! Ganó el Equipo ${gameState.winner_team}`}
          </span>
        </div>

        {/* Acciones especiales Modo Manual en mesa (Robar carta olvidada / Mal dan) */}
        {isManual && (forgottenIdSet.size > 0 || canClaimMalDan) ? (
          <div className="mb-3 flex flex-wrap justify-center gap-2">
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
            <div className="flex flex-col items-center gap-3">
              <p className="text-sm text-emerald-100/85">
                ¿Cómo echamos las 4 cartas iniciales?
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
            <div className="flex gap-2 opacity-60">
              <SpanishCard faceDown size="sm" />
              <SpanishCard faceDown size="sm" />
              <SpanishCard faceDown size="sm" />
              <SpanishCard faceDown size="sm" />
            </div>
          )
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
            <AnimatePresence mode="popLayout">
              {gameState.table_cards.length === 0 ? (
                <motion.p
                  key="mesa-limpia"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="rounded-2xl border border-dashed border-amber-300/25 px-6 py-8 text-sm font-semibold text-emerald-200/55"
                >
                  Tapete vacío (Mesa limpia)
                </motion.p>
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
                      layoutId={`card-${card.id}`}
                      card={card}
                      size="md"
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
          <p className="mt-3 text-[11px] font-medium text-amber-200/80 text-center">
            Modo Tradicional: toca primero las cartas de la mesa que quieras recoger (escalera 7→10) y luego toca la carta de tu mano.
          </p>
        ) : null}

        {/* Panel Fin de Mazo o Victoria */}
        {gameState.phase === 'round_end' ? (
          <div className="mt-5 flex flex-col items-center gap-3 rounded-2xl border border-amber-400/35 bg-[#0D2B1E]/95 p-4 text-center">
            <p className="font-display text-lg font-bold text-amber-200">
              Conteo del mazo: Equipo A ({gameState.captured_counts.A}) vs Equipo B ({gameState.captured_counts.B})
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
          <div className="mt-5 flex flex-col items-center gap-3 rounded-2xl border-2 border-amber-400 bg-[#152E21]/95 px-6 py-5 text-center shadow-2xl">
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
      </section>

      {/* 4. CONTROLES DE CANTOS (SIEMPRE AL INICIO DE CADA REPARTO DE 3 CARTAS) */}
      {isMyCantoTurn ? (
        <section className="rounded-2xl border-2 border-amber-400/60 bg-[#133223]/95 p-3.5 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <Megaphone className="h-4 w-4" />
              Cantos del Reparto #{gameState.deal_number}
            </span>
            <span className="text-[11px] text-emerald-100/75">
              {isManual
                ? 'Canto a ciegas (sin pistas)'
                : 'Se anuncia antes de la 1ra carta'}
            </span>
          </div>

          {!isManual ? (
            <div className="flex flex-wrap gap-2.5">
              {myAutoCanto ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCanto('declare')}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 px-4 py-3 text-sm font-black text-[#1E1305] shadow-lg shadow-amber-500/30 hover:brightness-105 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  ¡Cantar {SPOKEN_LABELS[getSpokenFamilyForCantoType(myAutoCanto.type)]}!
                </button>
              ) : null}
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCanto('pass')}
                className="flex-1 rounded-xl border border-emerald-200/25 bg-black/30 px-4 py-3 text-sm font-bold text-emerald-100 hover:bg-white/10 cursor-pointer"
              >
                {myAutoCanto ? 'Pasar (no cantar)' : 'No tengo canto (Pasar)'}
              </button>
            </div>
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
                Pasar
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

      {/* 6. MI MANO PRIVADA + REACCIONES RÁPIDAS */}
      <footer className="rounded-3xl border border-amber-400/25 bg-[#0C261B]/92 p-3.5 sm:p-4 backdrop-blur-md space-y-3">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-bold text-amber-100">
            <span>{me?.nickname ?? 'Jugador'}</span>
            {gameState.dealer_seat === mySeat ? (
              <span className="inline-flex items-center gap-1 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                <Crown className="h-3 w-3" /> Repartidor
              </span>
            ) : null}
          </div>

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

        <div className="flex items-center justify-center gap-3 sm:gap-4 min-h-[130px]">
          <AnimatePresence mode="popLayout">
            {myHand.length === 0 ? (
              <p className="text-xs italic text-emerald-200/50">
                Sin cartas en mano
              </p>
            ) : (
              myHand.map((card) => (
                <SpanishCard
                  key={card.id}
                  layoutId={`card-${card.id}`}
                  card={card}
                  size="lg"
                  disabled={!isMyPlayTurn || busy}
                  onClick={() => handlePlayCard(card.id)}
                />
              ))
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
