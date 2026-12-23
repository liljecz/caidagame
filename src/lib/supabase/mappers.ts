import {
  createDefaultRoomSettings,
  getAvailableUnclaimedPoints,
  getPublicRoundCantos,
  type Card,
  type MatchState,
  type PlayerSeatInfo,
  type SeatIndex,
} from '@/lib/game-engine';
import type {
  Database,
  GameStateRow,
  ManualPublicState,
  MatchSecretsRow,
  PlayerHandRow,
  RoomPlayerRow,
  RoomRow,
} from './database.types';

export interface SerializedMatchPersistence {
  readonly gameState: Database['public']['Tables']['game_state']['Insert'];
  readonly playerHands: readonly Database['public']['Tables']['player_hands']['Insert'][];
  readonly matchSecrets: Database['public']['Tables']['match_secrets']['Insert'];
}

/**
 * Divide un `MatchState` completo del servidor en las 3 capas de seguridad de Supabase:
 * 1. `game_state`: público para miembros de la sala (cantos sanitizados, solo conteos del mazo/capturas).
 * 2. `player_hands`: estrictamente privado por `user_id` (`RLS: auth.uid() = user_id`).
 * 3. `match_secrets`: exclusivo del servidor (`SUPABASE_SERVICE_ROLE_KEY`).
 */
export function serializeMatchStateToRows(
  roomId: string,
  state: MatchState,
  players: readonly Pick<RoomPlayerRow, 'user_id' | 'seat'>[]
): SerializedMatchPersistence {
  const manualPublicState: ManualPublicState = {
    potRemainingPiedras: state.manual.potRemainingPiedras,
    forgottenCardIds: state.manual.forgottenTableCards.map((f) => f.card.id),
    echadoHasUnclaimedDuplicates: state.manual.echadoHasUnclaimedDuplicates,
    malDanAvailableForTeam: state.manual.malDanAvailableForTeam,
    unclaimedPointsByTeam: {
      A: getAvailableUnclaimedPoints(state.manual, 'A'),
      B: getAvailableUnclaimedPoints(state.manual, 'B'),
      C: getAvailableUnclaimedPoints(state.manual, 'C'),
    },
  };

  const gameState: Database['public']['Tables']['game_state']['Insert'] = {
    room_id: roomId,
    phase: state.phase,
    deal_number: state.dealNumber,
    turn_number: state.turnNumber,
    table_cards: state.tableCards,
    last_played_card: state.lastPlayedCard,
    current_turn_seat: state.currentTurnSeat,
    canto_turn_seat: state.cantoTurnSeat,
    dealer_seat: state.dealerSeat,
    scores: {
      A: state.scores.A ?? 0,
      B: state.scores.B ?? 0,
      C: state.scores.C ?? 0,
    },
    captured_counts: {
      A: state.capturedCards.A.length,
      B: state.capturedCards.B.length,
      C: (state.capturedCards.C ?? []).length,
    },
    last_capture_team: state.lastCaptureTeam,
    deck_remaining_count: state.deck.length,
    round_cantos: getPublicRoundCantos(state),
    round_cantos_settled: state.roundCantosSettled,
    manual_public_state: manualPublicState,
    winner_team: state.winnerTeam,
    last_event: state.lastEvent,
  };

  const playerHands: Database['public']['Tables']['player_hands']['Insert'][] =
    players.map((p) => ({
      room_id: roomId,
      user_id: p.user_id,
      seat: p.seat,
      cards: state.hands[p.seat] ?? [],
    }));

  const matchSecrets: Database['public']['Tables']['match_secrets']['Insert'] =
    {
      room_id: roomId,
      deck: state.deck,
      captured_cards: {
        A: state.capturedCards.A,
        B: state.capturedCards.B,
        C: state.capturedCards.C ?? [],
      },
      secret_round_cantos: state.roundCantos,
      manual_secret_state: state.manual,
    };

  return {
    gameState,
    playerHands,
    matchSecrets,
  };
}

export interface RehydrateMatchParams {
  readonly room: Pick<RoomRow, 'mode' | 'settings'>;
  readonly players: readonly Pick<RoomPlayerRow, 'user_id' | 'seat' | 'team'>[];
  readonly gameState: GameStateRow;
  readonly playerHands: readonly Pick<PlayerHandRow, 'seat' | 'cards'>[];
  readonly matchSecrets: MatchSecretsRow;
}

/**
 * Reconstruye en el servidor el `MatchState` exacto a partir de las filas de PostgreSQL
 * para aplicar la siguiente transición determinista del motor lógico.
 */
export function rehydrateMatchStateFromRows({
  room,
  players,
  gameState,
  playerHands,
  matchSecrets,
}: RehydrateMatchParams): MatchState {
  const handsBySeat: Record<SeatIndex, readonly Card[]> = {
    0: [],
    1: [],
    2: [],
    3: [],
  };

  for (const handRow of playerHands) {
    handsBySeat[handRow.seat] = handRow.cards;
  }

  const enginePlayers: PlayerSeatInfo[] = [...players]
    .sort((a, b) => a.seat - b.seat)
    .map((p) => ({
      seat: p.seat,
      playerId: p.user_id,
      team: p.team,
    }));

  const settings = {
    ...createDefaultRoomSettings(room.settings?.playStyle ?? 'automatic'),
    ...room.settings,
  };

  return {
    mode: room.mode,
    settings,
    players: enginePlayers,
    phase: gameState.phase,
    dealerSeat: gameState.dealer_seat,
    currentTurnSeat: gameState.current_turn_seat,
    turnNumber: gameState.turn_number,
    deck: matchSecrets.deck,
    tableCards: gameState.table_cards,
    hands: handsBySeat,
    capturedCards: {
      A: matchSecrets.captured_cards.A ?? [],
      B: matchSecrets.captured_cards.B ?? [],
      C: matchSecrets.captured_cards.C ?? [],
    },
    lastCaptureTeam: gameState.last_capture_team,
    lastPlayedCard: gameState.last_played_card,
    scores: {
      A: gameState.scores.A ?? 0,
      B: gameState.scores.B ?? 0,
      C: gameState.scores.C ?? 0,
    },
    dealNumber: gameState.deal_number,
    roundCantos: matchSecrets.secret_round_cantos,
    roundCantosSettled: gameState.round_cantos_settled,
    cantoTurnSeat: gameState.canto_turn_seat,
    winnerTeam: gameState.winner_team,
    manual: matchSecrets.manual_secret_state,
    lastEvent: gameState.last_event,
  };
}
