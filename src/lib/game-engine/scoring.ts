import { CARTEO_THRESHOLD } from './constants';
import type { Card, RoomSettings, TeamId } from './types';

export interface DeckEndScoringResult {
  readonly finalCapturedCards: Record<TeamId, readonly Card[]>;
  readonly counts: Record<TeamId, number>;
  readonly bonusPoints: Record<TeamId, number>;
  readonly sweeperTeam: TeamId | null;
}

/**
 * Ejecuta el cierre y conteo de cartas al agotarse el mazo y las manos:
 * 1. El último equipo que haya recogido (`lastCaptureTeam`) se lleva las cartas sobrantes en mesa.
 * 2. Por cada carta acumulada por encima de 20, ese equipo suma 1 punto.
 * 3. Si empatan 20 vs 20, nadie suma.
 */
export function calculateDeckEndScoring(params: {
  readonly tableCards: readonly Card[];
  readonly capturedCards: Readonly<Record<TeamId, readonly Card[]>>;
  readonly lastCaptureTeam: TeamId | null;
  readonly fallbackSweeperTeam?: TeamId;
}): DeckEndScoringResult {
  const {
    tableCards,
    capturedCards,
    lastCaptureTeam,
    fallbackSweeperTeam = 'A',
  } = params;

  const sweeperTeam: TeamId | null =
    tableCards.length === 0
      ? lastCaptureTeam
      : (lastCaptureTeam ?? fallbackSweeperTeam);

  const finalA =
    sweeperTeam === 'A' && tableCards.length > 0
      ? [...capturedCards.A, ...tableCards]
      : [...capturedCards.A];

  const finalB =
    sweeperTeam === 'B' && tableCards.length > 0
      ? [...capturedCards.B, ...tableCards]
      : [...capturedCards.B];

  const countA = finalA.length;
  const countB = finalB.length;

  const bonusA = Math.max(0, countA - CARTEO_THRESHOLD);
  const bonusB = Math.max(0, countB - CARTEO_THRESHOLD);

  return {
    finalCapturedCards: {
      A: finalA,
      B: finalB,
    },
    counts: {
      A: countA,
      B: countB,
    },
    bonusPoints: {
      A: bonusA,
      B: bonusB,
    },
    sweeperTeam,
  };
}

/**
 * Verifica si algún equipo alcanzó la puntuación meta (ej. 24 puntos).
 * Respeta la regla de sala `instantWinAtTarget` (victoria inmediata en medio de la mano vs al terminar el mazo).
 */
export function evaluateWinnerTeam(params: {
  readonly scores: Readonly<Record<TeamId, number>>;
  readonly settings: RoomSettings;
  readonly isEndOfDeck: boolean;
  readonly latestScoringTeam?: TeamId | null;
}): TeamId | null {
  const { scores, settings, isEndOfDeck, latestScoringTeam = null } = params;

  if (!settings.instantWinAtTarget && !isEndOfDeck) {
    return null;
  }

  const aReached = scores.A >= settings.targetScore;
  const bReached = scores.B >= settings.targetScore;

  if (!aReached && !bReached) {
    return null;
  }
  if (aReached && !bReached) {
    return 'A';
  }
  if (bReached && !aReached) {
    return 'B';
  }

  if (scores.A > scores.B) {
    return 'A';
  }
  if (scores.B > scores.A) {
    return 'B';
  }

  return latestScoringTeam ?? 'A';
}
