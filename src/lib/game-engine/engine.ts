import {
  createPlayerCantoDeclaration,
  resolveRoundCantos,
  toPublicCantoAnnouncements,
} from './cantos';
import {
  createDefaultRoomSettings,
  getActiveTeams,
  getNextSeat,
  getPlayerCount,
  getTeamForSeat,
} from './constants';
import {
  createSpanishDeck,
  dealHands,
  shuffleDeck,
  type RandomFn,
} from './deck';
import { executeEchado } from './echado';
import {
  claimPiedrasFromTable,
  createInitialManualState,
  enqueueManualPointAward,
  getDefaultAwardExpirationTurns,
  pruneExpiredManualAwards,
  stealForgottenTableCards,
} from './manual';
import { resolveCardPlay } from './play';
import { calculateDeckEndScoring, evaluateWinnerTeam } from './scoring';
import type {
  Card,
  CardId,
  DeclarableCantoInput,
  EchadoDirection,
  ManualModeState,
  MatchState,
  PlayerCountMode,
  PlayerSeatInfo,
  PointAwardReason,
  PublicCantoAnnouncement,
  RoomSettings,
  SeatIndex,
  TeamId,
} from './types';

export interface CreateMatchOptions {
  readonly mode: PlayerCountMode;
  readonly dealerSeat?: SeatIndex;
  readonly settings?: Partial<RoomSettings>;
  readonly players?: readonly PlayerSeatInfo[];
  readonly customDeck?: readonly Card[];
  readonly rng?: RandomFn;
}

function buildDefaultPlayers(mode: PlayerCountMode): PlayerSeatInfo[] {
  const count = getPlayerCount(mode);
  const list: PlayerSeatInfo[] = [];
  for (let i = 0; i < count; i += 1) {
    const seat = i as SeatIndex;
    list.push({
      seat,
      playerId: `player-${seat}`,
      team: getTeamForSeat(seat, mode),
    });
  }
  return list;
}

function awardPointsToMatch(params: {
  readonly scores: Readonly<Record<TeamId, number>>;
  readonly manual: ManualModeState;
  readonly settings: RoomSettings;
  readonly team: TeamId;
  readonly points: number;
  readonly reason: PointAwardReason;
  readonly currentTurn: number;
  readonly expirationTurns: number | null;
}): {
  readonly scores: Record<TeamId, number>;
  readonly manual: ManualModeState;
} {
  const {
    scores,
    manual,
    settings,
    team,
    points,
    reason,
    currentTurn,
    expirationTurns,
  } = params;

  if (points <= 0) {
    return { scores: { ...scores }, manual };
  }

  if (settings.playStyle === 'manual') {
    return {
      scores: { ...scores },
      manual: enqueueManualPointAward({
        manual,
        team,
        points,
        reason,
        currentTurn,
        expirationWindowTurns: expirationTurns,
      }),
    };
  }

  return {
    scores: {
      ...scores,
      [team]: scores[team] + points,
    },
    manual,
  };
}

/**
 * Inicializa una nueva partida en fase `echado`.
 */
export function createInitialMatch({
  mode,
  dealerSeat = 0,
  settings: partialSettings,
  players,
  customDeck,
  rng = Math.random,
}: CreateMatchOptions): MatchState {
  const baseStyle = partialSettings?.playStyle ?? 'automatic';
  const settings: RoomSettings = {
    ...createDefaultRoomSettings(baseStyle),
    ...partialSettings,
  };

  const deck = customDeck
    ? [...customDeck]
    : shuffleDeck(createSpanishDeck(), rng);
  const manoSeat = getNextSeat(dealerSeat, mode);

  return {
    mode,
    settings,
    players: players ? [...players] : buildDefaultPlayers(mode),
    phase: 'echado',
    dealerSeat,
    currentTurnSeat: manoSeat,
    turnNumber: 0,
    deck,
    tableCards: [],
    hands: { 0: [], 1: [], 2: [], 3: [] },
    capturedCards: { A: [], B: [], C: [] },
    lastCaptureTeam: null,
    lastPlayedCard: null,
    scores: { A: 0, B: 0, C: 0 },
    dealNumber: 0,
    roundCantos: [],
    roundCantosSettled: false,
    cantoTurnSeat: manoSeat,
    winnerTeam: null,
    manual: createInitialManualState(settings.targetScore, mode),
    lastEvent: null,
  };
}

export interface ApplyEchadoParams {
  readonly direction: EchadoDirection;
  /** En Modo Manual, si es true deja posibles cartas repetidas en mesa hasta que alguien reclame "¡Mal dan!" */
  readonly preserveRawDuplicatesInManual?: boolean;
  readonly rng?: RandomFn;
}

/**
 * Ejecuta el Echado inicial ("1-4" o "4-1") y reparte las primeras 3 cartas a cada jugador.
 */
export function applyEchado(
  state: MatchState,
  {
    direction,
    preserveRawDuplicatesInManual = false,
    rng = Math.random,
  }: ApplyEchadoParams
): MatchState {
  if (state.phase !== 'echado') {
    throw new Error(
      `No se puede ejecutar el echado en la fase "${state.phase}".`
    );
  }

  const preserveRaw =
    state.settings.playStyle === 'manual' && preserveRawDuplicatesInManual;

  const echado = executeEchado({
    deck: state.deck,
    direction,
    dealerSeat: state.dealerSeat,
    mode: state.mode,
    settings: state.settings,
    preserveRawDuplicates: preserveRaw,
    rng,
  });

  const dealt = dealHands(echado.remainingDeck, state.dealerSeat, state.mode);
  const manoSeat = getNextSeat(state.dealerSeat, state.mode);

  let nextScores: Record<TeamId, number> = { ...state.scores };
  let nextManual: ManualModeState = {
    ...state.manual,
    echadoHasUnclaimedDuplicates: echado.hasDuplicateValues,
    malDanAvailableForTeam: null,
  };

  if (state.settings.playStyle === 'manual') {
    // En Modo Manual:
    // - Los puntos de cartas acertadas en el echado van a piedras por cobrar.
    // - Si hubo "Mal echada" (0 aciertos), el punto de "Mal dan" debe ser reclamado explícitamente con `applyClaimMalDan`.
    if (echado.matchedPoints > 0) {
      nextManual = enqueueManualPointAward({
        manual: nextManual,
        team: echado.awardedTeam,
        points: echado.matchedPoints,
        reason: 'echado',
        currentTurn: state.turnNumber,
        expirationWindowTurns: getDefaultAwardExpirationTurns(state),
      });
    }
    if (echado.isMalEchada && state.settings.enableMalDanBonus) {
      nextManual = {
        ...nextManual,
        malDanAvailableForTeam: echado.awardedTeam,
      };
    }
  } else {
    const awarded = awardPointsToMatch({
      scores: nextScores,
      manual: nextManual,
      settings: state.settings,
      team: echado.awardedTeam,
      points: echado.totalPointsEarned,
      reason: echado.isMalEchada ? 'mal_dan' : 'echado',
      currentTurn: state.turnNumber,
      expirationTurns: null,
    });
    nextScores = awarded.scores;
    nextManual = awarded.manual;
  }

  const winnerTeam = evaluateWinnerTeam({
    scores: nextScores,
    settings: state.settings,
    isEndOfDeck: false,
    latestScoringTeam: echado.totalPointsEarned > 0 ? echado.awardedTeam : null,
    mode: state.mode,
  });

  return {
    ...state,
    phase: winnerTeam ? 'game_over' : 'cantos',
    winnerTeam,
    deck: dealt.remainingDeck,
    tableCards: echado.tableCards,
    hands: dealt.hands,
    scores: nextScores,
    manual: nextManual,
    dealNumber: 1,
    roundCantos: [],
    roundCantosSettled: false,
    cantoTurnSeat: manoSeat,
    currentTurnSeat: manoSeat,
    lastEvent: winnerTeam
      ? {
          type: 'game_won',
          winnerTeam,
          reason: 'target_reached',
        }
      : {
          type: 'echado_completed',
          direction,
          points:
            state.settings.playStyle === 'manual'
              ? echado.matchedPoints
              : echado.totalPointsEarned,
          team: echado.awardedTeam,
          isMalEchada: echado.isMalEchada,
        },
  };
}

/**
 * Reclamo de "¡Mal dan!" en Modo Manual Tradicional:
 * 1. Si el echado crudo dejó cartas repetidas en mesa, re-hace la mesa sin repetidas y otorga +1 piedra reclamable.
 * 2. Si fue "Mal echada" (0 coincidencias en el echado), habilita la piedra de castigo (+1 pt) al equipo mano.
 */
export function applyClaimMalDan(
  state: MatchState,
  claimerSeat: SeatIndex,
  rng: RandomFn = Math.random
): MatchState {
  if (state.settings.playStyle !== 'manual') {
    throw new Error('El reclamo manual de "Mal dan" solo aplica en Modo Manual.');
  }

  const claimerTeam = getTeamForSeat(claimerSeat, state.mode);

  // Caso 1: Cartas duplicadas en las 4 cartas iniciales del echado antes de jugar la primera carta
  if (
    state.manual.echadoHasUnclaimedDuplicates &&
    (state.phase === 'cantos' || state.phase === 'playing') &&
    state.turnNumber === 0
  ) {
    // Reconstruimos el mazo juntando mesa + manos + mazo restante y sacamos 4 cartas sin duplicados
    const allHandsCards = [
      ...state.hands[0],
      ...state.hands[1],
      ...state.hands[2],
      ...state.hands[3],
    ];
    const fullPool = shuffleDeck(
      [...state.tableCards, ...allHandsCards, ...state.deck],
      rng
    );

    const fixedEchado = executeEchado({
      deck: fullPool,
      direction: '1-4',
      dealerSeat: state.dealerSeat,
      mode: state.mode,
      settings: state.settings,
      preserveRawDuplicates: false,
      rng,
    });
    const redealt = dealHands(
      fixedEchado.remainingDeck,
      state.dealerSeat,
      state.mode
    );
    const manoSeat = getNextSeat(state.dealerSeat, state.mode);

    const updatedManual = enqueueManualPointAward({
      manual: {
        ...state.manual,
        echadoHasUnclaimedDuplicates: false,
      },
      team: claimerTeam,
      points: 1,
      reason: 'mal_dan',
      currentTurn: state.turnNumber,
      expirationWindowTurns: getDefaultAwardExpirationTurns(state),
    });

    return {
      ...state,
      phase: 'cantos',
      deck: redealt.remainingDeck,
      tableCards: fixedEchado.tableCards,
      hands: redealt.hands,
      dealNumber: 1,
      roundCantos: [],
      roundCantosSettled: false,
      cantoTurnSeat: manoSeat,
      currentTurnSeat: manoSeat,
      manual: updatedManual,
      lastEvent: {
        type: 'mal_dan_claimed',
        claimerSeat,
        claimerTeam,
        kind: 'duplicate_echado',
        points: 1,
      },
    };
  }

  // Caso 2: Mal echada (0 aciertos en la cuenta inicial del echado)
  if (state.manual.malDanAvailableForTeam !== null) {
    if (claimerTeam !== state.manual.malDanAvailableForTeam) {
      throw new Error(
        'Solo el equipo mano puede reclamar la piedra por Mal Echada.'
      );
    }

    const updatedManual = enqueueManualPointAward({
      manual: {
        ...state.manual,
        malDanAvailableForTeam: null,
      },
      team: claimerTeam,
      points: 1,
      reason: 'mal_dan',
      currentTurn: state.turnNumber,
      expirationWindowTurns: getDefaultAwardExpirationTurns(state),
    });

    return {
      ...state,
      manual: updatedManual,
      lastEvent: {
        type: 'mal_dan_claimed',
        claimerSeat,
        claimerTeam,
        kind: 'mal_echada',
        points: 1,
      },
    };
  }

  throw new Error('No hay condición válida de "Mal dan" para reclamar.');
}

export interface ApplyCantoInput {
  readonly seat: SeatIndex;
  readonly action: 'pass' | 'declare';
  readonly declaredType?: DeclarableCantoInput | null;
}

/**
 * Devuelve la vista pública segura de los cantos del reparto actual para enviar a `game_state`.
 * Mientras las 3 cartas de ese reparto no se hayan terminado de jugar (`roundCantosSettled === false`),
 * oculta el número exacto y puntos (ej. solo expone `'ronda'` o `'patrulla'`), protegiendo el conteo de cartas.
 */
export function getPublicRoundCantos(
  state: MatchState
): PublicCantoAnnouncement[] {
  const shouldReveal =
    state.roundCantosSettled ||
    !state.settings.concealCantoRankUntilDealEnd ||
    state.phase === 'round_end' ||
    state.phase === 'game_over';
  return toPublicCantoAnnouncements(state.roundCantos, shouldReveal);
}

/**
 * Registra el canto (o "paso") de un jugador obligatoriamente AL INICIO del reparto de 3 cartas.
 *Una vez que todos declaran, pasa a `playing` anunciando públicamente qué familia cantó cada quien.
 */
export function applyCantoDeclaration(
  state: MatchState,
  { seat, action, declaredType }: ApplyCantoInput
): MatchState {
  if (state.phase !== 'cantos') {
    throw new Error(
      `Los cantos solo pueden declararse al inicio del reparto de 3 cartas (fase actual: "${state.phase}").`
    );
  }

  if (seat !== state.cantoTurnSeat) {
    throw new Error(
      `No es el turno de canto del asiento ${seat}; corresponde al asiento ${state.cantoTurnSeat}.`
    );
  }

  const hand = state.hands[seat];
  const declaration = createPlayerCantoDeclaration({
    seat,
    hand,
    action,
    declaredType,
    settings: state.settings,
    mode: state.mode,
  });

  const nextDeclarations = [...state.roundCantos, declaration];
  const playerCount = getPlayerCount(state.mode);

  if (nextDeclarations.length < playerCount) {
    return {
      ...state,
      roundCantos: nextDeclarations,
      cantoTurnSeat: getNextSeat(seat, state.mode),
    };
  }

  // Todos declararon al inicio del reparto de 3 cartas
  const resolution = resolveRoundCantos(
    nextDeclarations,
    state.dealerSeat,
    state.mode
  );
  const manoSeat = getNextSeat(state.dealerSeat, state.mode);

  // Mariquera mata-partida cierra en el acto mostrando las 3 cartas iguales
  if (resolution.winner && resolution.killsMatch) {
    const winTeam = resolution.winner.team;
    const nextScores: Record<TeamId, number> = {
      ...state.scores,
      [winTeam]: Math.max(state.scores[winTeam], state.settings.targetScore),
    };
    return {
      ...state,
      phase: 'game_over',
      winnerTeam: winTeam,
      roundCantos: resolution.declarations,
      roundCantosSettled: true,
      scores: nextScores,
      lastEvent: {
        type: 'game_won',
        winnerTeam: winTeam,
        reason: 'mariquera',
      },
    };
  }

  // Modo con protección para contadores de cartas (default):
  // Todos escuchan quién cantó Ronda/Patrulla/Vigía al inicio del reparto, pero los puntos exactos
  // se liquidan al lanzar la 3ra carta del reparto para no revelar números ocultos antes de jugarlas.
  if (state.settings.concealCantoRankUntilDealEnd) {
    const hasAnyDeclaration = resolution.declarations.some(
      (d) => d.action === 'declare'
    );
    return {
      ...state,
      phase: 'playing',
      roundCantos: resolution.declarations,
      roundCantosSettled: !hasAnyDeclaration,
      currentTurnSeat: manoSeat,
      lastEvent: {
        type: 'cantos_announced',
        announcements: toPublicCantoAnnouncements(
          resolution.declarations,
          false
        ),
      },
    };
  }

  // Liquidación inmediata (si la sala desactivó explícitamente concealCantoRankUntilDealEnd)
  let nextScores: Record<TeamId, number> = { ...state.scores };
  let nextManual = state.manual;

  if (resolution.winner && resolution.pointsAwarded > 0) {
    const awarded = awardPointsToMatch({
      scores: nextScores,
      manual: nextManual,
      settings: state.settings,
      team: resolution.winner.team,
      points: resolution.pointsAwarded,
      reason: 'canto',
      currentTurn: state.turnNumber,
      expirationTurns: getDefaultAwardExpirationTurns(state),
    });
    nextScores = awarded.scores;
    nextManual = awarded.manual;
  }

  const winnerTeam = evaluateWinnerTeam({
    scores: nextScores,
    settings: state.settings,
    isEndOfDeck: false,
    latestScoringTeam: resolution.winner?.team ?? null,
    mode: state.mode,
  });

  return {
    ...state,
    phase: winnerTeam ? 'game_over' : 'playing',
    winnerTeam,
    roundCantos: resolution.declarations,
    roundCantosSettled: true,
    currentTurnSeat: manoSeat,
    scores: nextScores,
    manual: nextManual,
    lastEvent: winnerTeam
      ? {
          type: 'game_won',
          winnerTeam,
          reason: 'target_reached',
        }
      : {
          type: 'canto_resolved',
          winnerSeat: resolution.winner?.seat ?? null,
          winnerTeam: resolution.winner?.team ?? null,
          cantoType: resolution.winner?.evaluatedCanto?.type ?? null,
          points: resolution.pointsAwarded,
          killsMatch: false,
        },
  };
}

export interface ApplyPlayCardInput {
  readonly seat: SeatIndex;
  readonly cardId: CardId;
  readonly manualSelectedTableCardIds?: readonly CardId[];
}

function areAllHandsEmpty(
  hands: Readonly<Record<SeatIndex, readonly Card[]>>,
  mode: PlayerCountMode
): boolean {
  const count = getPlayerCount(mode);
  for (let i = 0; i < count; i += 1) {
    if (hands[i as SeatIndex].length > 0) {
      return false;
    }
  }
  return true;
}

/**
 * Ejecuta la jugada de una carta por parte del jugador en turno, validando pertenencia,
 * escaleras 7->10, caídas, limpias, reparto de nuevas manos o conteo final de mazo.
 */
export function applyPlayCard(
  state: MatchState,
  { seat, cardId, manualSelectedTableCardIds }: ApplyPlayCardInput
): MatchState {
  if (state.phase !== 'playing') {
    throw new Error(
      `No se puede lanzar una carta durante la fase "${state.phase}".`
    );
  }

  if (seat !== state.currentTurnSeat) {
    throw new Error(
      `No es el turno del asiento ${seat}; corresponde al asiento ${state.currentTurnSeat}.`
    );
  }

  const playerHand = state.hands[seat];
  const cardIndex = playerHand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) {
    throw new Error(
      `El asiento ${seat} no posee la carta "${cardId}" en su mano.`
    );
  }

  const playedCard = playerHand[cardIndex]!;
  const playerInfo = state.players.find((p) => p.seat === seat);
  const playerId = playerInfo?.playerId ?? `player-${seat}`;
  const team = getTeamForSeat(seat, state.mode);
  const nextTurnNumber = state.turnNumber + 1;

  // Expirar piedras olvidadas de vueltas anteriores y cerrar ventana de mal dan inicial
  let workingManual: ManualModeState = {
    ...pruneExpiredManualAwards(state.manual, nextTurnNumber),
    echadoHasUnclaimedDuplicates: false,
    malDanAvailableForTeam: null,
  };

  const playResult = resolveCardPlay({
    card: playedCard,
    seat,
    playerId,
    tableCards: state.tableCards,
    lastPlayedCard: state.lastPlayedCard,
    settings: state.settings,
    turnNumber: nextTurnNumber,
    mode: state.mode,
    manualSelectedTableCardIds,
  });

  // Actualizar cartas olvidadas: conservar las que sigan en mesa y agregar nuevas olvidadas
  const remainingTableIds = new Set(
    playResult.remainingTableCards.map((c) => c.id)
  );
  const activeForgotten = workingManual.forgottenTableCards.filter((f) =>
    remainingTableIds.has(f.card.id)
  );
  workingManual = {
    ...workingManual,
    forgottenTableCards: [
      ...activeForgotten,
      ...playResult.newlyForgottenCards,
    ],
  };

  // Actualizar mano del jugador y cartas capturadas del equipo
  const nextSeatHand = playerHand.filter((c) => c.id !== cardId);
  const nextHands: Record<SeatIndex, readonly Card[]> = {
    ...state.hands,
    [seat]: nextSeatHand,
  };

  const nextCapturedCards: Record<TeamId, readonly Card[]> = {
    ...state.capturedCards,
    [team]: [...state.capturedCards[team], ...playResult.capturedCards],
  };

  const nextLastCaptureTeam = playResult.didCapture
    ? team
    : state.lastCaptureTeam;

  // Otorgar puntos de la jugada (Caída / Limpia / Caída y Limpia)
  let nextScores: Record<TeamId, number> = { ...state.scores };
  if (playResult.totalPointsEarned > 0) {
    const reason: PointAwardReason =
      playResult.wasCaida && playResult.wasLimpia
        ? 'caida_y_limpia'
        : playResult.wasCaida
          ? 'caida'
          : 'limpia';

    const awarded = awardPointsToMatch({
      scores: nextScores,
      manual: workingManual,
      settings: state.settings,
      team,
      points: playResult.totalPointsEarned,
      reason,
      currentTurn: nextTurnNumber,
      expirationTurns: getDefaultAwardExpirationTurns(state),
    });
    nextScores = awarded.scores;
    workingManual = awarded.manual;
  }

  const playEvent = {
    type: 'card_played' as const,
    seat,
    team,
    card: playedCard,
    capturedCards: playResult.capturedCards,
    wasCaida: playResult.wasCaida,
    isCaidaCorrida: playResult.isCaidaCorrida,
    wasLimpia: playResult.wasLimpia,
    points: playResult.totalPointsEarned,
    visualTier: playResult.visualTier,
  };

  // Verificar victoria inmediata en medio de la mano
  const midHandWinner = evaluateWinnerTeam({
    scores: nextScores,
    settings: state.settings,
    isEndOfDeck: false,
    latestScoringTeam: playResult.totalPointsEarned > 0 ? team : null,
    mode: state.mode,
  });

  if (midHandWinner) {
    return {
      ...state,
      phase: 'game_over',
      winnerTeam: midHandWinner,
      turnNumber: nextTurnNumber,
      tableCards: playResult.remainingTableCards,
      hands: nextHands,
      capturedCards: nextCapturedCards,
      lastCaptureTeam: nextLastCaptureTeam,
      lastPlayedCard: playResult.nextLastPlayedCard,
      scores: nextScores,
      manual: workingManual,
      lastEvent: {
        type: 'game_won',
        winnerTeam: midHandWinner,
        reason: 'target_reached',
      },
    };
  }

  // Si aún quedan cartas en las manos actuales, pasa al siguiente asiento
  if (!areAllHandsEmpty(nextHands, state.mode)) {
    return {
      ...state,
      turnNumber: nextTurnNumber,
      currentTurnSeat: getNextSeat(seat, state.mode),
      tableCards: playResult.remainingTableCards,
      hands: nextHands,
      capturedCards: nextCapturedCards,
      lastCaptureTeam: nextLastCaptureTeam,
      lastPlayedCard: playResult.nextLastPlayedCard,
      scores: nextScores,
      manual: workingManual,
      lastEvent: playEvent,
    };
  }

  // Todas las manos de este reparto de 3 cartas quedaron vacías:
  // Si había cantos pendientes de liquidación (ocultos durante las 3 cartas para no arruinar el conteo),
  // se liquidan ahora que las 3 cartas de cada jugador ya fueron jugadas en la mesa.
  let settledCantoWinnerTeam: TeamId | null = null;
  if (!state.roundCantosSettled && state.roundCantos.length > 0) {
    const cantoResolution = resolveRoundCantos(
      state.roundCantos,
      state.dealerSeat,
      state.mode
    );
    if (cantoResolution.winner && cantoResolution.pointsAwarded > 0) {
      settledCantoWinnerTeam = cantoResolution.winner.team;
      const awarded = awardPointsToMatch({
        scores: nextScores,
        manual: workingManual,
        settings: state.settings,
        team: cantoResolution.winner.team,
        points: cantoResolution.pointsAwarded,
        reason: 'canto',
        currentTurn: nextTurnNumber,
        expirationTurns: getDefaultAwardExpirationTurns(state),
      });
      nextScores = awarded.scores;
      workingManual = awarded.manual;
    }
  }

  const postDealCantoWinner = evaluateWinnerTeam({
    scores: nextScores,
    settings: state.settings,
    isEndOfDeck: false,
    latestScoringTeam: settledCantoWinnerTeam ?? team,
    mode: state.mode,
  });

  if (postDealCantoWinner) {
    return {
      ...state,
      phase: 'game_over',
      winnerTeam: postDealCantoWinner,
      turnNumber: nextTurnNumber,
      tableCards: playResult.remainingTableCards,
      hands: nextHands,
      capturedCards: nextCapturedCards,
      lastCaptureTeam: nextLastCaptureTeam,
      lastPlayedCard: playResult.nextLastPlayedCard,
      roundCantosSettled: true,
      scores: nextScores,
      manual: workingManual,
      lastEvent: {
        type: 'game_won',
        winnerTeam: postDealCantoWinner,
        reason: 'target_reached',
      },
    };
  }

  // ¿Quedan cartas en el mazo para un nuevo reparto de 3? -> entra obligatoriamente en fase 'cantos'
  if (state.deck.length > 0) {
    const dealt = dealHands(state.deck, state.dealerSeat, state.mode);
    const manoSeat = getNextSeat(state.dealerSeat, state.mode);

    return {
      ...state,
      phase: 'cantos',
      turnNumber: nextTurnNumber,
      dealNumber: state.dealNumber + 1,
      deck: dealt.remainingDeck,
      tableCards: playResult.remainingTableCards,
      hands: dealt.hands,
      capturedCards: nextCapturedCards,
      lastCaptureTeam: nextLastCaptureTeam,
      // Un nuevo reparto con pausa de cantos reinicia la referencia inmediata de caída
      lastPlayedCard: null,
      roundCantos: [],
      roundCantosSettled: false,
      cantoTurnSeat: manoSeat,
      currentTurnSeat: manoSeat,
      scores: nextScores,
      manual: workingManual,
      lastEvent: playEvent,
    };
  }

  // El mazo se agotó por completo: ejecutar conteo final de cartas (> 20 en 2p/4p, > 14/13/13 en 3p)
  const endScoring = calculateDeckEndScoring({
    tableCards: playResult.remainingTableCards,
    capturedCards: nextCapturedCards,
    lastCaptureTeam: nextLastCaptureTeam,
    fallbackSweeperTeam: getTeamForSeat(state.dealerSeat, state.mode),
    mode: state.mode,
    dealerSeat: state.dealerSeat,
  });

  // Limpiamos cartas olvidadas en mesa porque el último en recoger barrió los sobrantes
  workingManual = {
    ...workingManual,
    forgottenTableCards: [],
  };

  for (const t of getActiveTeams(state.mode)) {
    const bonus = endScoring.bonusPoints[t];
    if (bonus > 0) {
      const awarded = awardPointsToMatch({
        scores: nextScores,
        manual: workingManual,
        settings: state.settings,
        team: t,
        points: bonus,
        reason: 'carteo',
        currentTurn: nextTurnNumber,
        expirationTurns: null,
      });
      nextScores = awarded.scores;
      workingManual = awarded.manual;
    }
  }

  const endWinner = evaluateWinnerTeam({
    scores: nextScores,
    settings: state.settings,
    isEndOfDeck: true,
    latestScoringTeam: team,
    mode: state.mode,
  });

  return {
    ...state,
    phase: endWinner ? 'game_over' : 'round_end',
    winnerTeam: endWinner,
    turnNumber: nextTurnNumber,
    tableCards: [],
    hands: nextHands,
    capturedCards: endScoring.finalCapturedCards,
    lastCaptureTeam: endScoring.sweeperTeam,
    lastPlayedCard: playResult.nextLastPlayedCard,
    roundCantosSettled: true,
    scores: nextScores,
    manual: workingManual,
    lastEvent: endWinner
      ? {
          type: 'game_won',
          winnerTeam: endWinner,
          reason: 'round_end_lead',
        }
      : {
          type: 'deck_counted',
          counts: endScoring.counts,
          bonusPoints: endScoring.bonusPoints,
          lastCaptureTeam: endScoring.sweeperTeam,
        },
  };
}

/**
 * Inicia un nuevo mazo cuando el anterior terminó en `round_end` sin ganador de 24 puntos,
 * rotando el repartidor al asiento de la derecha.
 */
export function startNextDeckRound(
  state: MatchState,
  options?: { readonly customDeck?: readonly Card[]; readonly rng?: RandomFn }
): MatchState {
  if (state.phase !== 'round_end') {
    throw new Error(
      `Solo se puede iniciar un nuevo mazo desde "round_end" (actual: "${state.phase}").`
    );
  }

  const nextDealer = getNextSeat(state.dealerSeat, state.mode);
  const nextMano = getNextSeat(nextDealer, state.mode);
  const rng = options?.rng ?? Math.random;
  const deck = options?.customDeck
    ? [...options.customDeck]
    : shuffleDeck(createSpanishDeck(), rng);

  return {
    ...state,
    phase: 'echado',
    dealerSeat: nextDealer,
    currentTurnSeat: nextMano,
    cantoTurnSeat: nextMano,
    deck,
    tableCards: [],
    hands: { 0: [], 1: [], 2: [], 3: [] },
    capturedCards: { A: [], B: [], C: [] },
    lastCaptureTeam: null,
    lastPlayedCard: null,
    dealNumber: 0,
    roundCantos: [],
    roundCantosSettled: false,
    manual: {
      ...state.manual,
      unclaimedAwards: [],
      forgottenTableCards: [],
      echadoHasUnclaimedDuplicates: false,
      malDanAvailableForTeam: null,
    },
    lastEvent: null,
  };
}

export { claimPiedrasFromTable as applyManualClaimPiedras, stealForgottenTableCards as applyStealForgottenCards };
