import {
  getPlayerCount,
  getTeamForSeat,
  PALITO_VALUE,
  TANDA_SIZE,
} from './constants';
import type {
  Card,
  CardId,
  ManualModeState,
  MatchState,
  PendingPointAward,
  PiedrasPalitosTeamBreakdown,
  PlayerCountMode,
  PointAwardReason,
  SeatIndex,
  TeamId,
} from './types';
import { evaluateWinnerTeam } from './scoring';

export function createInitialManualState(
  targetScore: number,
  mode: PlayerCountMode = '2p'
): ManualModeState {
  const teamMultiplier = mode === '3p' ? 3 : 2;
  return {
    unclaimedAwards: [],
    forgottenTableCards: [],
    echadoHasUnclaimedDuplicates: false,
    malDanAvailableForTeam: null,
    potRemainingPiedras: targetScore * teamMultiplier,
  };
}

/**
 * Convierte un puntaje numérico al sistema tradicional venezolano de "Piedras y Palitos":
 * - Dos tandas de 12 puntos: "malas" (0 a 12) y "buenas" (12 a 24).
 * - Dentro de la tanda actual: cada "palito" representa 5 puntos y cada "piedra" 1 punto.
 */
export function getPiedrasPalitosBreakdown(
  totalPoints: number
): PiedrasPalitosTeamBreakdown {
  const safeTotal = Math.max(0, totalPoints);
  const isBuenas = safeTotal > TANDA_SIZE;
  const stage = isBuenas ? 'buenas' : 'malas';
  const stagePoints = isBuenas ? safeTotal - TANDA_SIZE : safeTotal;
  const palitos = Math.floor(stagePoints / PALITO_VALUE);
  const piedras = stagePoints % PALITO_VALUE;

  return {
    totalPoints: safeTotal,
    stage,
    stagePoints,
    palitos,
    piedras,
  };
}

/**
 * Registra puntos ganados en la mesa para que el equipo deba tomarlos manualmente
 * con piedras y palitos antes de que expiren.
 */
export function enqueueManualPointAward(params: {
  readonly manual: ManualModeState;
  readonly team: TeamId;
  readonly points: number;
  readonly reason: PointAwardReason;
  readonly currentTurn: number;
  readonly expirationWindowTurns: number | null;
}): ManualModeState {
  const {
    manual,
    team,
    points,
    reason,
    currentTurn,
    expirationWindowTurns,
  } = params;

  if (points <= 0) {
    return manual;
  }

  const award: PendingPointAward = {
    id: `${reason}-${team}-t${currentTurn}-${manual.unclaimedAwards.length + 1}`,
    team,
    points,
    remainingPoints: points,
    reason,
    createdAtTurn: currentTurn,
    expiresAfterTurn:
      expirationWindowTurns === null
        ? null
        : currentTurn + expirationWindowTurns,
  };

  return {
    ...manual,
    unclaimedAwards: [...manual.unclaimedAwards, award],
  };
}

/**
 * Elimina créditos de piedras que los jugadores olvidaron cobrar en la mesa tras vencer su ventana.
 */
export function pruneExpiredManualAwards(
  manual: ManualModeState,
  currentTurn: number
): ManualModeState {
  const active = manual.unclaimedAwards.filter(
    (award) =>
      award.remainingPoints > 0 &&
      (award.expiresAfterTurn === null || currentTurn <= award.expiresAfterTurn)
  );

  if (active.length === manual.unclaimedAwards.length) {
    return manual;
  }

  return {
    ...manual,
    unclaimedAwards: active,
  };
}

export function getAvailableUnclaimedPoints(
  manual: ManualModeState,
  team: TeamId
): number {
  return manual.unclaimedAwards
    .filter((a) => a.team === team)
    .reduce((sum, a) => sum + a.remainingPoints, 0);
}

export type ClaimPiedrasResult =
  | {
      readonly ok: true;
      readonly state: MatchState;
      readonly claimedPoints: number;
      readonly breakdown: PiedrasPalitosTeamBreakdown;
    }
  | {
      readonly ok: false;
      readonly error: 'not_manual_mode' | 'invalid_amount' | 'overclaim';
      readonly availablePoints: number;
    };

/**
 * Acción del Modo Manual: un jugador toma piedras/palitos de la reserva central para anotarse puntos.
 * Si intenta agarrar más piedras de las que su equipo realmente ganó en mesa, se rechaza por "overclaim".
 */
export function claimPiedrasFromTable(
  state: MatchState,
  seat: SeatIndex,
  requestedPoints: number
): ClaimPiedrasResult {
  const team = getTeamForSeat(seat, state.mode);
  const available = getAvailableUnclaimedPoints(state.manual, team);

  if (state.settings.playStyle !== 'manual') {
    return { ok: false, error: 'not_manual_mode', availablePoints: available };
  }

  if (!Number.isInteger(requestedPoints) || requestedPoints <= 0) {
    return { ok: false, error: 'invalid_amount', availablePoints: available };
  }

  if (requestedPoints > available) {
    return { ok: false, error: 'overclaim', availablePoints: available };
  }

  let toConsume = requestedPoints;
  const updatedAwards: PendingPointAward[] = [];

  for (const award of state.manual.unclaimedAwards) {
    if (award.team !== team || toConsume === 0) {
      updatedAwards.push(award);
      continue;
    }

    if (award.remainingPoints <= toConsume) {
      toConsume -= award.remainingPoints;
      // Consumido por completo, no se re-agrega
    } else {
      updatedAwards.push({
        ...award,
        remainingPoints: award.remainingPoints - toConsume,
      });
      toConsume = 0;
    }
  }

  const nextTeamScore = state.scores[team] + requestedPoints;
  const nextScores: Record<TeamId, number> = {
    ...state.scores,
    [team]: nextTeamScore,
  };

  const isEndOfDeck = state.phase === 'round_end';
  const winnerTeam = evaluateWinnerTeam({
    scores: nextScores,
    settings: state.settings,
    isEndOfDeck,
    latestScoringTeam: team,
    mode: state.mode,
  });

  const nextState: MatchState = {
    ...state,
    scores: nextScores,
    phase: winnerTeam ? 'game_over' : state.phase,
    winnerTeam: winnerTeam ?? state.winnerTeam,
    manual: {
      ...state.manual,
      unclaimedAwards: updatedAwards,
      potRemainingPiedras: Math.max(
        0,
        state.manual.potRemainingPiedras - requestedPoints
      ),
    },
    lastEvent: winnerTeam
      ? {
          type: 'game_won',
          winnerTeam,
          reason: 'target_reached',
        }
      : {
          type: 'piedras_claimed',
          seat,
          team,
          pointsClaimed: requestedPoints,
        },
  };

  return {
    ok: true,
    state: nextState,
    claimedPoints: requestedPoints,
    breakdown: getPiedrasPalitosBreakdown(nextTeamScore),
  };
}

export interface StealForgottenCardsResult {
  readonly ok: boolean;
  readonly state: MatchState;
  readonly stolenCards: readonly Card[];
  readonly reason?: 'not_manual_mode' | 'no_forgotten_cards';
}

/**
 * Acción del Modo Manual: si el jugador que recogió dejó olvidada en la mesa alguna carta
 * de su escalera (o su propia coincidencia), otro jugador atento puede robarla para su montón.
 */
export function stealForgottenTableCards(
  state: MatchState,
  stealerSeat: SeatIndex,
  specificCardIds?: readonly CardId[]
): StealForgottenCardsResult {
  if (state.settings.playStyle !== 'manual') {
    return {
      ok: false,
      state,
      stolenCards: [],
      reason: 'not_manual_mode',
    };
  }

  const tableIdSet = new Set(state.tableCards.map((c) => c.id));
  const filterSet = specificCardIds ? new Set(specificCardIds) : null;

  const stealableEntries = state.manual.forgottenTableCards.filter(
    (entry) =>
      tableIdSet.has(entry.card.id) &&
      (filterSet === null || filterSet.has(entry.card.id))
  );

  if (stealableEntries.length === 0) {
    return {
      ok: false,
      state,
      stolenCards: [],
      reason: 'no_forgotten_cards',
    };
  }

  const stealerTeam = getTeamForSeat(stealerSeat, state.mode);
  const stolenCards = stealableEntries.map((e) => e.card);
  const stolenIds = new Set(stolenCards.map((c) => c.id));

  const remainingTableCards = state.tableCards.filter(
    (c) => !stolenIds.has(c.id)
  );
  const remainingForgotten = state.manual.forgottenTableCards.filter(
    (e) => !stolenIds.has(e.card.id)
  );

  const nextCaptured: Record<TeamId, readonly Card[]> = {
    ...state.capturedCards,
    [stealerTeam]: [...state.capturedCards[stealerTeam], ...stolenCards],
  };

  const nextState: MatchState = {
    ...state,
    tableCards: remainingTableCards,
    capturedCards: nextCaptured,
    lastCaptureTeam: stealerTeam,
    manual: {
      ...state.manual,
      forgottenTableCards: remainingForgotten,
    },
    lastEvent: {
      type: 'forgotten_cards_stolen',
      stealerSeat,
      stealerTeam,
      stolenCards,
    },
  };

  return {
    ok: true,
    state: nextState,
    stolenCards,
  };
}

/**
 * Ventana por defecto (en turnos jugados) para cobrar piedras en mesa antes de perderlas por olvido.
 * Equivale a una vuelta completa de jugadores.
 */
export function getDefaultAwardExpirationTurns(state: MatchState): number {
  return getPlayerCount(state.mode);
}
