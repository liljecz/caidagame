import {
  CARD_VALUES,
  type CaidaVisualTier,
  type CardValue,
  type PlayerCountMode,
  type PlayStyleMode,
  type RoomSettings,
  type SeatIndex,
  type TeamId,
} from './types';

export const DEFAULT_TARGET_SCORE = 24;
export const LIMPIA_POINTS = 4;
export const HAND_SIZE = 3;
export const ECHADO_SIZE = 4;
export const TOTAL_DECK_SIZE = 40;
export const CARTEO_THRESHOLD = 20;
export const TANDA_SIZE = 12;
export const PALITO_VALUE = 5;

export function createDefaultRoomSettings(
  playStyle: PlayStyleMode = 'automatic'
): RoomSettings {
  return {
    playStyle,
    targetScore: DEFAULT_TARGET_SCORE,
    instantWinAtTarget: true,
    enableFlor: false,
    florPoints: 3,
    florBeatsTricia: false,
    enableMariquera: playStyle === 'manual',
    enableCaidaCorrida: true,
    enableMalDanBonus: true,
    concealCantoRankUntilDealEnd: true,
    turnTimeoutSeconds: 30,
  };
}

/**
 * Índice de un valor dentro de la secuencia consecutiva de Caída:
 * 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 10 -> 11 -> 12
 */
export function getCardSequenceIndex(value: CardValue): number {
  return CARD_VALUES.indexOf(value);
}

/**
 * Devuelve el siguiente valor consecutivo en la escalera (salta de 7 a 10).
 * Si es 12 (Rey), devuelve null porque la escalera termina en 12.
 */
export function getNextConsecutiveValue(value: CardValue): CardValue | null {
  const index = getCardSequenceIndex(value);
  if (index < 0 || index >= CARD_VALUES.length - 1) {
    return null;
  }
  return CARD_VALUES[index + 1] ?? null;
}

/**
 * Comprueba si dos valores son inmediatamente consecutivos hacia arriba o hacia abajo (ej. 7 y 10).
 */
export function areValuesAdjacent(a: CardValue, b: CardValue): boolean {
  return Math.abs(getCardSequenceIndex(a) - getCardSequenceIndex(b)) === 1;
}

/**
 * Puntos base por caer sobre una carta específica.
 * 1-7: 1 pt | 10 (Sota): 2 pts | 11 (Caballo): 3 pts | 12 (Rey): 4 pts
 */
export function getBaseCaidaPoints(value: CardValue): number {
  switch (value) {
    case 1:
    case 2:
    case 3:
    case 4:
    case 5:
    case 6:
    case 7:
      return 1;
    case 10:
      return 2;
    case 11:
      return 3;
    case 12:
      return 4;
    default: {
      const _exhaustive: never = value;
      throw new Error(`Valor de carta inválido: ${_exhaustive}`);
    }
  }
}

/**
 * Determina el color dinámico de la animación de caída en función del puntaje obtenido.
 */
export function getCaidaVisualTier(
  totalPlayPoints: number,
  cardValue: CardValue,
  isCaidaCorrida = false
): CaidaVisualTier {
  if (isCaidaCorrida || totalPlayPoints >= 5) {
    return 'crimson-fire';
  }
  switch (cardValue) {
    case 1:
    case 2:
    case 3:
    case 4:
    case 5:
    case 6:
    case 7:
      return 'emerald';
    case 10:
      return 'cyan';
    case 11:
      return 'violet';
    case 12:
      return 'gold';
    default: {
      const _exhaustive: never = cardValue;
      throw new Error(`Valor de carta inválido: ${_exhaustive}`);
    }
  }
}

export function getPlayerCount(mode: PlayerCountMode): 2 | 3 | 4 {
  if (mode === '2p') return 2;
  if (mode === '3p') return 3;
  return 4;
}

/**
 * En 2p: asiento 0 = A, asiento 1 = B.
 * En 3p (individual): asiento 0 = A, asiento 1 = B, asiento 2 = C.
 * En 4p (parejas cruzadas): asientos 0 y 2 = A, asientos 1 y 3 = B.
 */
export function getTeamForSeat(
  seat: SeatIndex,
  mode: PlayerCountMode = '4p'
): TeamId {
  if (mode === '3p') {
    if (seat === 0) return 'A';
    if (seat === 1) return 'B';
    return 'C';
  }
  return seat % 2 === 0 ? 'A' : 'B';
}

export function getActiveTeams(mode: PlayerCountMode): readonly TeamId[] {
  return mode === '3p' ? (['A', 'B', 'C'] as const) : (['A', 'B'] as const);
}

export function getNextSeat(seat: SeatIndex, mode: PlayerCountMode): SeatIndex {
  const count = getPlayerCount(mode);
  return ((seat + 1) % count) as SeatIndex;
}

/**
 * Distancia en orden de mano empezando desde el jugador "mano" (a la derecha del repartidor).
 * Distancia 0 = es mano (máxima prioridad en desempates); distancia mayor = menor prioridad.
 */
export function getHandOrderDistance(
  seat: SeatIndex,
  dealerSeat: SeatIndex,
  mode: PlayerCountMode
): number {
  const count = getPlayerCount(mode);
  const manoSeat = getNextSeat(dealerSeat, mode);
  return (seat - manoSeat + count) % count;
}
