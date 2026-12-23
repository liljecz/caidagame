import { CARTEO_THRESHOLD, getActiveTeams, getTeamForSeat } from './constants';
import type {
  Card,
  PlayerCountMode,
  RoomSettings,
  SeatIndex,
  TeamId,
} from './types';

export interface DeckEndScoringResult {
  readonly finalCapturedCards: Record<TeamId, readonly Card[]>;
  readonly counts: Record<TeamId, number>;
  readonly bonusPoints: Record<TeamId, number>;
  readonly sweeperTeam: TeamId | null;
}

/**
 * Ejecuta el cierre y conteo de cartas al agotarse el mazo y las manos:
 * 1. El último equipo/jugador que haya recogido (`lastCaptureTeam`) se lleva las cartas sobrantes en mesa.
 * 2. En 2p y 4p: por cada carta acumulada por encima de 20, ese equipo suma 1 punto (20 vs 20 = 0).
 * 3. En 3p (individual): regla oficial venezolana 14/13/13 (40 cartas):
 *    - El repartidor (`dealerSeat`) cuenta hasta 14 cartas (suma 1 pt por cada carta > 14).
 *    - Los otros dos jugadores cuentan hasta 13 cartas (suman 1 pt por cada carta > 13).
 */
export function calculateDeckEndScoring(params: {
  readonly tableCards: readonly Card[];
  readonly capturedCards: Readonly<Record<TeamId, readonly Card[]>>;
  readonly lastCaptureTeam: TeamId | null;
  readonly fallbackSweeperTeam?: TeamId;
  readonly mode?: PlayerCountMode;
  readonly dealerSeat?: SeatIndex;
}): DeckEndScoringResult {
  const {
    tableCards,
    capturedCards,
    lastCaptureTeam,
    fallbackSweeperTeam = 'A',
    mode = '2p',
    dealerSeat = 0,
  } = params;

  const sweeperTeam: TeamId | null =
    tableCards.length === 0
      ? lastCaptureTeam
      : (lastCaptureTeam ?? fallbackSweeperTeam);

  const baseA = capturedCards.A ?? [];
  const baseB = capturedCards.B ?? [];
  const baseC = capturedCards.C ?? [];

  const finalA =
    sweeperTeam === 'A' && tableCards.length > 0
      ? [...baseA, ...tableCards]
      : [...baseA];

  const finalB =
    sweeperTeam === 'B' && tableCards.length > 0
      ? [...baseB, ...tableCards]
      : [...baseB];

  const finalC =
    sweeperTeam === 'C' && tableCards.length > 0
      ? [...baseC, ...tableCards]
      : [...baseC];

  const countA = finalA.length;
  const countB = finalB.length;
  const countC = finalC.length;

  let thresholdA = CARTEO_THRESHOLD;
  let thresholdB = CARTEO_THRESHOLD;
  let thresholdC = CARTEO_THRESHOLD;

  if (mode === '3p') {
    const dealerTeam = getTeamForSeat(dealerSeat, '3p');
    thresholdA = dealerTeam === 'A' ? 14 : 13;
    thresholdB = dealerTeam === 'B' ? 14 : 13;
    thresholdC = dealerTeam === 'C' ? 14 : 13;
  }

  const bonusA = Math.max(0, countA - thresholdA);
  const bonusB = Math.max(0, countB - thresholdB);
  const bonusC = mode === '3p' ? Math.max(0, countC - thresholdC) : 0;

  return {
    finalCapturedCards: {
      A: finalA,
      B: finalB,
      C: finalC,
    },
    counts: {
      A: countA,
      B: countB,
      C: countC,
    },
    bonusPoints: {
      A: bonusA,
      B: bonusB,
      C: bonusC,
    },
    sweeperTeam,
  };
}

/**
 * Verifica si algún equipo/jugador activo alcanzó la puntuación meta (ej. 24 puntos).
 */
export function evaluateWinnerTeam(params: {
  readonly scores: Readonly<Record<TeamId, number>>;
  readonly settings: RoomSettings;
  readonly isEndOfDeck: boolean;
  readonly latestScoringTeam?: TeamId | null;
  readonly mode?: PlayerCountMode;
}): TeamId | null {
  const {
    scores,
    settings,
    isEndOfDeck,
    latestScoringTeam = null,
    mode = '2p',
  } = params;

  if (!settings.instantWinAtTarget && !isEndOfDeck) {
    return null;
  }

  const activeTeams = getActiveTeams(mode);
  const qualified = activeTeams.filter(
    (t) => (scores[t] ?? 0) >= settings.targetScore
  );

  if (qualified.length === 0) {
    return null;
  }
  if (qualified.length === 1) {
    return qualified[0]!;
  }

  let bestScore = -1;
  for (const t of qualified) {
    const s = scores[t] ?? 0;
    if (s > bestScore) bestScore = s;
  }

  const topTied = qualified.filter((t) => (scores[t] ?? 0) === bestScore);
  if (topTied.length === 1) {
    return topTied[0]!;
  }

  if (latestScoringTeam && topTied.includes(latestScoringTeam)) {
    return latestScoringTeam;
  }

  return topTied[0]!;
}
