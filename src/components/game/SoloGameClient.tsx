'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RotateCcw } from 'lucide-react';
import {
  applyCantoDeclaration,
  applyClaimMalDan,
  applyEchado,
  applyManualClaimPiedras,
  applyPlayCard,
  applyStealForgottenCards,
  BOT_PROFILES,
  createDefaultRoomSettings,
  createInitialMatch,
  decideBotCanto,
  decideBotEchado,
  decideBotPlay,
  getAvailableUnclaimedPoints,
  getBotSeatNickname,
  getPlayerCount,
  getTeamForSeat,
  startNextDeckRound,
  type BotDifficulty,
  type CardId,
  type DeclarableCantoInput,
  type EchadoDirection,
  type GameEvent,
  type MatchState,
  type PlayerCountMode,
  type PlayStyleMode,
  type SeatIndex,
} from '@/lib/game-engine';
import {
  serializeMatchStateToRows,
  type GameStateRow,
  type RoomPlayerRow,
  type RoomRow,
} from '@/lib/supabase';
import {
  playCaidaSound,
  playCantoSound,
  playLimpiaSound,
  playPiedraClickSound,
} from '@/lib/audio/sounds';
import { GameTable } from '@/components/game/GameTable';
import { EventBanner, type ActiveBanner } from '@/components/game/EventBanner';

interface SoloGameClientProps {
  readonly nickname: string;
  readonly difficulty: BotDifficulty;
  readonly mode: PlayerCountMode;
  readonly playStyle: PlayStyleMode;
}

const SOLO_ROOM_ID = '00000000-0000-4000-8000-000000000001';
const HUMAN_USER_ID = 'local-human-player';

function buildSoloBanner(event: GameEvent): ActiveBanner | null {
  switch (event.type) {
    case 'card_played': {
      if (event.wasCaida && event.wasLimpia) {
        return {
          id: `solo-${Date.now()}-${Math.random()}`,
          title: `¡CAÍDA Y LIMPIA! +${event.points}`,
          subtitle: `Equipo ${event.team} barrió la mesa`,
          tier: event.visualTier ?? 'crimson-fire',
        };
      }
      if (event.wasCaida) {
        return {
          id: `solo-${Date.now()}-${Math.random()}`,
          title: event.isCaidaCorrida
            ? `¡CAÍDA CORRIDA! +${event.points}`
            : `¡CAÍDA! +${event.points}`,
          subtitle: `Carta ${event.card.value} · Equipo ${event.team}`,
          tier: event.visualTier ?? 'emerald',
        };
      }
      if (event.wasLimpia) {
        return {
          id: `solo-${Date.now()}-${Math.random()}`,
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
        id: `solo-${Date.now()}-${Math.random()}`,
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
        id: `solo-${Date.now()}-${Math.random()}`,
        title: 'Cantos anunciados',
        subtitle: singers
          .map((s) => `Asiento ${s.seat + 1}: ${s.spokenFamily?.toUpperCase()}`)
          .join(' · '),
        tier: 'neutral',
      };
    }
    case 'echado_completed': {
      return {
        id: `solo-${Date.now()}-${Math.random()}`,
        title: event.isMalEchada
          ? 'Mal Echada (+1)'
          : `Echado ${event.direction} (+${event.points})`,
        subtitle: `Equipo ${event.team}`,
        tier: event.points >= 4 ? 'gold' : 'neutral',
      };
    }
    case 'forgotten_cards_stolen': {
      return {
        id: `solo-${Date.now()}-${Math.random()}`,
        title: '¡CARTA ROBADA!',
        subtitle: `Equipo ${event.stealerTeam} recogió una carta olvidada`,
        tier: 'crimson-fire',
      };
    }
    case 'mal_dan_claimed': {
      return {
        id: `solo-${Date.now()}-${Math.random()}`,
        title: '¡MAL DAN!',
        subtitle: `Equipo ${event.claimerTeam} reclamó +${event.points}`,
        tier: 'gold',
      };
    }
    case 'game_won': {
      return {
        id: `solo-${Date.now()}-${Math.random()}`,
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

function buildInitialSoloMatch(
  mode: PlayerCountMode,
  playStyle: PlayStyleMode
): MatchState {
  const count = getPlayerCount(mode);
  const players = Array.from({ length: count }).map((_, idx) => {
    const seat = idx as SeatIndex;
    return {
      seat,
      playerId: seat === 0 ? HUMAN_USER_ID : `bot-seat-${seat}`,
      team: getTeamForSeat(seat),
    };
  });

  return createInitialMatch({
    mode,
    dealerSeat: 0,
    settings: {
      ...createDefaultRoomSettings(playStyle),
      enableMariquera: playStyle === 'manual',
      turnTimeoutSeconds: null,
    },
    players,
  });
}

export function SoloGameClient({
  nickname,
  difficulty,
  mode,
  playStyle,
}: SoloGameClientProps) {
  const router = useRouter();
  const [matchState, setMatchState] = useState<MatchState>(() =>
    buildInitialSoloMatch(mode, playStyle)
  );
  const [turnTimestamp, setTurnTimestamp] = useState<string>(() =>
    new Date().toISOString()
  );
  const [banner, setBanner] = useState<ActiveBanner | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const profile = BOT_PROFILES[difficulty];
  const playerCount = getPlayerCount(mode);

  const triggerEventFeedback = useCallback((event: GameEvent | null) => {
    if (!event) return;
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

    const nextBanner = buildSoloBanner(event);
    if (nextBanner) {
      setBanner(nextBanner);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = window.setTimeout(() => setBanner(null), 3000);
    }
  }, []);

  const commitState = useCallback(
    (next: MatchState) => {
      setMatchState(next);
      setTurnTimestamp(new Date().toISOString());
      triggerEventFeedback(next.lastEvent);
    },
    [triggerEventFeedback]
  );

  // Turnos automáticos de los Bots (asientos 1..3)
  useEffect(() => {
    if (
      matchState.phase === 'round_end' ||
      matchState.phase === 'game_over'
    ) {
      return;
    }

    const activeSeat =
      matchState.phase === 'cantos'
        ? matchState.cantoTurnSeat
        : matchState.currentTurnSeat;

    if (activeSeat === 0) return;

    const delayMs = difficulty === 'easy' ? 620 : 820;
    const timer = window.setTimeout(() => {
      let working = matchState;

      // En Modo Manual, los bots atentos (medio/difícil/ultra) cobran sus piedras y roban cartas olvidadas
      if (working.settings.playStyle === 'manual') {
        const botTeam = getTeamForSeat(activeSeat);
        const unclaimed = getAvailableUnclaimedPoints(working.manual, botTeam);
        if (unclaimed > 0 && difficulty !== 'easy') {
          const claimRes = applyManualClaimPiedras(working, activeSeat, unclaimed);
          if (claimRes.ok) {
            working = claimRes.state;
          }
        }
        if (
          working.manual.forgottenTableCards.length > 0 &&
          (difficulty === 'hard' || difficulty === 'ultra')
        ) {
          const stealRes = applyStealForgottenCards(working, activeSeat);
          if (stealRes.ok) {
            working = stealRes.state;
          }
        }
      }

      if (working.phase === 'echado') {
        const dir = decideBotEchado(difficulty);
        commitState(
          applyEchado(working, {
            direction: dir,
            preserveRawDuplicatesInManual:
              working.settings.playStyle === 'manual',
          })
        );
        return;
      }

      if (working.phase === 'cantos') {
        const canto = decideBotCanto(working, activeSeat, difficulty);
        commitState(
          applyCantoDeclaration(working, {
            seat: activeSeat,
            action: canto.action,
            declaredType: canto.declaredType,
          })
        );
        return;
      }

      if (working.phase === 'playing') {
        const play = decideBotPlay(working, activeSeat, difficulty);
        commitState(
          applyPlayCard(working, {
            seat: activeSeat,
            cardId: play.cardId,
            manualSelectedTableCardIds: play.manualSelectedTableCardIds,
          })
        );
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [matchState, difficulty, commitState]);

  const players: RoomPlayerRow[] = useMemo(() => {
    const now = new Date().toISOString();
    return Array.from({ length: playerCount }).map((_, idx) => {
      const seat = idx as SeatIndex;
      return {
        id: `solo-player-${seat}`,
        room_id: SOLO_ROOM_ID,
        user_id: seat === 0 ? HUMAN_USER_ID : `bot-seat-${seat}`,
        nickname:
          seat === 0 ? nickname : getBotSeatNickname(difficulty, seat, mode),
        seat,
        team: getTeamForSeat(seat),
        is_ready: true,
        connected: true,
        joined_at: now,
      };
    });
  }, [playerCount, nickname, difficulty, mode]);

  const roomRow: RoomRow = useMemo(() => {
    const now = new Date().toISOString();
    return {
      id: SOLO_ROOM_ID,
      code: 'BOTS',
      host_id: HUMAN_USER_ID,
      mode,
      status: matchState.phase === 'game_over' ? 'finished' : 'playing',
      settings: matchState.settings,
      created_at: now,
      updated_at: now,
    };
  }, [mode, matchState.phase, matchState.settings]);

  const gameStateRow: GameStateRow = useMemo(() => {
    const serialized = serializeMatchStateToRows(
      SOLO_ROOM_ID,
      matchState,
      players
    );
    return {
      ...serialized.gameState,
      turn_started_at: turnTimestamp,
      updated_at: turnTimestamp,
    };
  }, [matchState, players, turnTimestamp]);

  const customPostAction = useCallback(
    async (url: string, payload: Record<string, unknown>) => {
      if (url === '/api/game/echado') {
        commitState(
          applyEchado(matchState, {
            direction: payload.direction as EchadoDirection,
            preserveRawDuplicatesInManual:
              matchState.settings.playStyle === 'manual',
          })
        );
        return;
      }

      if (url === '/api/game/canto') {
        commitState(
          applyCantoDeclaration(matchState, {
            seat: 0,
            action: payload.action as 'pass' | 'declare',
            declaredType:
              (payload.declaredType as DeclarableCantoInput | null) ?? null,
          })
        );
        return;
      }

      if (url === '/api/game/play') {
        commitState(
          applyPlayCard(matchState, {
            seat: 0,
            cardId: payload.cardId as CardId,
            manualSelectedTableCardIds: payload.manualSelectedTableCardIds as
              | readonly CardId[]
              | undefined,
          })
        );
        return;
      }

      if (url === '/api/game/start') {
        commitState(startNextDeckRound(matchState));
        return;
      }

      if (url === '/api/game/manual') {
        const action = payload.action as string;
        if (action === 'claim_piedras') {
          const res = applyManualClaimPiedras(
            matchState,
            0,
            Number(payload.points)
          );
          if (!res.ok) {
            throw new Error(
              res.error === 'overclaim'
                ? `Solo tienes ${res.availablePoints} piedras disponibles por cobrar.`
                : 'Cantidad de piedras inválida.'
            );
          }
          commitState(res.state);
          return;
        }
        if (action === 'steal_forgotten') {
          const res = applyStealForgottenCards(matchState, 0);
          if (!res.ok) {
            throw new Error('No hay cartas olvidadas disponibles para robar.');
          }
          commitState(res.state);
          return;
        }
        if (action === 'claim_mal_dan') {
          commitState(applyClaimMalDan(matchState, 0));
          return;
        }
      }
    },
    [matchState, commitState]
  );

  function handleResetMatch() {
    setBanner(null);
    setMatchState(buildInitialSoloMatch(mode, playStyle));
    setTurnTimestamp(new Date().toISOString());
  }

  return (
    <div className="tapete-surface relative min-h-screen overflow-x-hidden">
      <EventBanner banner={banner} />

      {/* Barra superior informativa de modo Bots + Revancha */}
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-3 pt-2.5 sm:px-5 text-xs">
        <span className="rounded-full border border-amber-400/35 bg-black/35 px-3 py-1 font-bold text-amber-200">
          Modo Práctica · Rival: <strong className="text-amber-300">{profile.name}</strong> ({profile.badge})
        </span>
        <button
          type="button"
          onClick={handleResetMatch}
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/15 px-3 py-1 font-bold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reiniciar mesa
        </button>
      </div>

      <GameTable
        room={roomRow}
        players={players}
        gameState={gameStateRow}
        myHand={matchState.hands[0]}
        currentUserId={HUMAN_USER_ID}
        onSendReaction={() => {}}
        onRefresh={async () => {}}
        onLeaveRoom={async () => router.push('/')}
        onCloseRoom={async () => router.push('/')}
        customPostAction={customPostAction}
      />
    </div>
  );
}
