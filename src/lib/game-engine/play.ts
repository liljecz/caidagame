import {
  getBaseCaidaPoints,
  getCaidaVisualTier,
  getNextConsecutiveValue,
  getTeamForSeat,
  LIMPIA_POINTS,
} from './constants';
import type {
  CaidaVisualTier,
  Card,
  CardId,
  CardValue,
  ForgottenCardEntry,
  LastPlayedCardInfo,
  PlayerCountMode,
  RoomSettings,
  SeatIndex,
  TeamId,
} from './types';

export interface LadderCalculation {
  /** Todas las cartas de la mesa que legalmente componen la escalera ascendente desde el valor jugado */
  readonly fullLadderTableCards: readonly Card[];
  /** Las cartas de la mesa que efectivamente recogió el jugador */
  readonly pickedTableCards: readonly Card[];
  /** Cartas de la escalera que el jugador olvidó recoger (solo en Modo Manual) */
  readonly forgottenLadderCards: readonly Card[];
}

/**
 * Calcula qué cartas de la mesa componen la escalera ascendente a partir de `startValue`,
 * respetando el salto oficial 7 -> 10 (sin 8 ni 9).
 */
export function computeTableLadder(
  tableCards: readonly Card[],
  startValue: CardValue
): Card[] {
  const hasBaseMatch = tableCards.some((c) => c.value === startValue);
  if (!hasBaseMatch) {
    return [];
  }

  const ladder: Card[] = [];
  let currentValue: CardValue | null = startValue;

  while (currentValue !== null) {
    const matching = tableCards.filter((c) => c.value === currentValue);
    if (matching.length === 0) {
      break;
    }
    ladder.push(...matching);
    currentValue = getNextConsecutiveValue(currentValue);
  }

  return ladder;
}

export interface ResolveCardPlayParams {
  readonly card: Card;
  readonly seat: SeatIndex;
  readonly playerId: string;
  readonly tableCards: readonly Card[];
  readonly lastPlayedCard: LastPlayedCardInfo | null;
  readonly settings: RoomSettings;
  readonly turnNumber: number;
  readonly mode?: PlayerCountMode;
  /**
   * En Modo Manual Tradicional, IDs de las cartas de la mesa que el jugador tocó para recoger.
   * - Si se omite (`undefined`), recoge la escalera completa disponible.
   * - Si selecciona algunas pero olvida el resto de la escalera, las no seleccionadas quedan en
   *   la mesa como `forgottenCards` robables por cualquier jugador atento.
   * - Si intenta seleccionar cartas que NO pertenecen a la escalera legal, esas cartas ilegales se ignoran.
   */
  readonly manualSelectedTableCardIds?: readonly CardId[];
}

export interface PlayResolutionResult {
  readonly remainingTableCards: readonly Card[];
  readonly capturedCards: readonly Card[];
  readonly didCapture: boolean;
  readonly wasCaida: boolean;
  readonly isCaidaCorrida: boolean;
  readonly caidaPoints: number;
  readonly wasLimpia: boolean;
  readonly limpiaPoints: number;
  readonly totalPointsEarned: number;
  readonly visualTier: CaidaVisualTier | null;
  readonly nextLastPlayedCard: LastPlayedCardInfo;
  readonly newlyForgottenCards: readonly ForgottenCardEntry[];
}

/**
 * Resuelve de forma pura el lanzamiento de una carta sobre el tapete.
 */
export function resolveCardPlay({
  card,
  seat,
  playerId,
  tableCards,
  lastPlayedCard,
  settings,
  turnNumber,
  mode = '4p',
  manualSelectedTableCardIds,
}: ResolveCardPlayParams): PlayResolutionResult {
  const team: TeamId = getTeamForSeat(seat, mode);
  const fullLadder = computeTableLadder(tableCards, card.value);

  // Caso especial de Contra-caída / Caída Corrida cuando el jugador inmediatamente anterior
  // acaba de hacer una caída con ese mismo valor (y por tanto limpió ese valor de la mesa).
  const isImmediateContraCaidaOnEmptyValue =
    fullLadder.length === 0 &&
    settings.enableCaidaCorrida &&
    lastPlayedCard !== null &&
    lastPlayedCard.wasCaida &&
    lastPlayedCard.card.value === card.value;

  if (fullLadder.length === 0 && !isImmediateContraCaidaOnEmptyValue) {
    // No recoge nada: la carta queda sobre el tapete
    const remainingTableCards = [...tableCards, card];
    return {
      remainingTableCards,
      capturedCards: [],
      didCapture: false,
      wasCaida: false,
      isCaidaCorrida: false,
      caidaPoints: 0,
      wasLimpia: false,
      limpiaPoints: 0,
      totalPointsEarned: 0,
      visualTier: null,
      nextLastPlayedCard: {
        card,
        seat,
        playerId,
        team,
        wasCapture: false,
        wasCaida: false,
        isOnTable: true,
        caidaStreak: 0,
      },
      newlyForgottenCards: [],
    };
  }

  if (isImmediateContraCaidaOnEmptyValue) {
    // El jugador anterior hizo caída con este número y este jugador responde con el mismo número ("Caída Corrida")
    const prevStreak = lastPlayedCard?.caidaStreak ?? 1;
    const nextStreak = prevStreak + 1;
    const basePoints = getBaseCaidaPoints(card.value);
    const caidaPoints = basePoints * 2;
    const remainingTableCards = [...tableCards, card];
    const visualTier = getCaidaVisualTier(caidaPoints, card.value, true);

    return {
      remainingTableCards,
      capturedCards: [],
      didCapture: false,
      wasCaida: true,
      isCaidaCorrida: true,
      caidaPoints,
      wasLimpia: false,
      limpiaPoints: 0,
      totalPointsEarned: caidaPoints,
      visualTier,
      nextLastPlayedCard: {
        card,
        seat,
        playerId,
        team,
        wasCapture: false,
        wasCaida: true,
        isOnTable: true,
        caidaStreak: nextStreak,
      },
      newlyForgottenCards: [],
    };
  }

  // Hay captura en mesa (coincidencia directa + escalera ascendente)
  let pickedTableCards: Card[] = fullLadder;
  let forgottenLadderCards: Card[] = [];

  if (
    settings.playStyle === 'manual' &&
    manualSelectedTableCardIds !== undefined
  ) {
    const selectedSet = new Set<CardId>(manualSelectedTableCardIds);
    // El jugador debe recoger al menos una carta si seleccionó explícitamente;
    // filtramos únicamente cartas que formen un prefijo válido o subconjunto de la escalera legal.
    const validSelected = fullLadder.filter((c) => selectedSet.has(c.id));

    if (validSelected.length === 0) {
      // El jugador tiró la carta a la mesa sin recoger ni siquiera la carta base que coincidía!
      // En la vida real venezolana, si tiras un 5 habiendo un 5 en mesa y no lo recoges, AMBAS quedan olvidadas/robables!
      const remainingTableCards = [...tableCards, card];
      const newlyForgottenCards: ForgottenCardEntry[] = [
        ...fullLadder,
        card,
      ].map((c) => ({
        card: c,
        leftBySeat: seat,
        leftByTeam: team,
        turnNumber,
      }));

      return {
        remainingTableCards,
        capturedCards: [],
        didCapture: false,
        wasCaida: false,
        isCaidaCorrida: false,
        caidaPoints: 0,
        wasLimpia: false,
        limpiaPoints: 0,
        totalPointsEarned: 0,
        visualTier: null,
        nextLastPlayedCard: {
          card,
          seat,
          playerId,
          team,
          wasCapture: false,
          wasCaida: false,
          isOnTable: true,
          caidaStreak: 0,
        },
        newlyForgottenCards,
      };
    }

    pickedTableCards = validSelected;
    const pickedIds = new Set(pickedTableCards.map((c) => c.id));
    forgottenLadderCards = fullLadder.filter((c) => !pickedIds.has(c.id));
  }

  const pickedIdSet = new Set(pickedTableCards.map((c) => c.id));
  const remainingTableCards = tableCards.filter((c) => !pickedIdSet.has(c.id));
  const capturedCards: Card[] = [card, ...pickedTableCards];

  // Verificar si es Caída: recoger exactamente la carta que acaba de lanzar el jugador inmediatamente anterior
  const capturedLastPlayedExactCard =
    lastPlayedCard !== null &&
    lastPlayedCard.isOnTable &&
    lastPlayedCard.card.value === card.value &&
    pickedIdSet.has(lastPlayedCard.card.id);

  const wasCaida = capturedLastPlayedExactCard;
  const isCaidaCorrida =
    wasCaida &&
    settings.enableCaidaCorrida &&
    Boolean(lastPlayedCard?.wasCaida);

  const prevStreak =
    wasCaida && lastPlayedCard?.wasCaida ? lastPlayedCard.caidaStreak : 0;
  const nextStreak = wasCaida ? prevStreak + 1 : 0;

  const baseCaida = wasCaida ? getBaseCaidaPoints(card.value) : 0;
  const caidaPoints = isCaidaCorrida ? baseCaida * 2 : baseCaida;

  // Verificar si es Limpia (mesa completamente vacía tras recoger)
  const wasLimpia = remainingTableCards.length === 0;
  const limpiaPoints = wasLimpia ? LIMPIA_POINTS : 0;

  const totalPointsEarned = caidaPoints + limpiaPoints;
  const visualTier = wasCaida
    ? getCaidaVisualTier(totalPointsEarned, card.value, isCaidaCorrida)
    : null;

  const newlyForgottenCards: ForgottenCardEntry[] = forgottenLadderCards.map(
    (c) => ({
      card: c,
      leftBySeat: seat,
      leftByTeam: team,
      turnNumber,
    })
  );

  return {
    remainingTableCards,
    capturedCards,
    didCapture: true,
    wasCaida,
    isCaidaCorrida,
    caidaPoints,
    wasLimpia,
    limpiaPoints,
    totalPointsEarned,
    visualTier,
    nextLastPlayedCard: {
      card,
      seat,
      playerId,
      team,
      wasCapture: true,
      wasCaida,
      isOnTable: false,
      caidaStreak: nextStreak,
    },
    newlyForgottenCards,
  };
}
