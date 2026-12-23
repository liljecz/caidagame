import {
  ECHADO_SIZE,
  getNextSeat,
  getTeamForSeat,
} from './constants';
import { shuffleDeck, type RandomFn } from './deck';
import type {
  Card,
  CardValue,
  EchadoDirection,
  EchadoMatchDetail,
  EchadoResult,
  PlayerCountMode,
  RoomSettings,
  SeatIndex,
} from './types';

export interface ExecuteEchadoOptions {
  readonly deck: readonly Card[];
  readonly direction: EchadoDirection;
  readonly dealerSeat: SeatIndex;
  readonly mode: PlayerCountMode;
  readonly settings: RoomSettings;
  /**
   * Si es true (usado en Modo Manual Tradicional antes de cantar "Mal dan"),
   * coloca las 4 primeras cartas crudas sin reemplazar duplicados automáticamente,
   * marcando `hasDuplicateValues: true` para que un jugador pueda reclamar "Mal dan".
   */
  readonly preserveRawDuplicates?: boolean;
  readonly rng?: RandomFn;
}

const ASCENDING_POSITIONS: readonly (1 | 2 | 3 | 4)[] = [1, 2, 3, 4];
const DESCENDING_POSITIONS: readonly (1 | 2 | 3 | 4)[] = [4, 3, 2, 1];

/**
 * Ejecuta el "Echado" inicial de 4 cartas en la mesa.
 * - En modo estándar/automático: si sale una carta con valor repetido entre las 4 iniciales,
 *   se devuelve al mazo restante (re-barajándola) y se extrae otra hasta tener 4 valores únicos.
 * - Calcula puntos por coincidencias según la dirección cantada ("1-4" o "4-1")
 *   por el jugador a la derecha del repartidor ("mano").
 * - Si ninguna coincide (0 puntos) y `enableMalDanBonus` está activo, marca `isMalEchada` (+1 pt).
 */
export function executeEchado({
  deck,
  direction,
  dealerSeat,
  mode,
  settings,
  preserveRawDuplicates = false,
  rng = Math.random,
}: ExecuteEchadoOptions): EchadoResult {
  if (deck.length < ECHADO_SIZE) {
    throw new Error(
      `El mazo necesita al menos ${ECHADO_SIZE} cartas para el echado inicial.`
    );
  }

  const tableCards: Card[] = [];
  let remainingDeck: Card[] = [];

  if (preserveRawDuplicates) {
    tableCards.push(...deck.slice(0, ECHADO_SIZE));
    remainingDeck = [...deck.slice(ECHADO_SIZE)];
  } else {
    const seenValues = new Set<CardValue>();
    const rejectedDuplicates: Card[] = [];
    let cursor = 0;

    while (tableCards.length < ECHADO_SIZE && cursor < deck.length) {
      const candidate = deck[cursor]!;
      cursor += 1;
      if (seenValues.has(candidate.value)) {
        rejectedDuplicates.push(candidate);
      } else {
        seenValues.add(candidate.value);
        tableCards.push(candidate);
      }
    }

    if (tableCards.length < ECHADO_SIZE) {
      throw new Error(
        'No fue posible obtener 4 cartas con valores distintos para el echado.'
      );
    }

    const untouchedRest = deck.slice(cursor);
    remainingDeck =
      rejectedDuplicates.length > 0
        ? shuffleDeck([...untouchedRest, ...rejectedDuplicates], rng)
        : [...untouchedRest];
  }

  const uniqueCount = new Set(tableCards.map((c) => c.value)).size;
  const hasDuplicateValues = uniqueCount < tableCards.length;

  const expectedSequence =
    direction === '1-4' ? ASCENDING_POSITIONS : DESCENDING_POSITIONS;

  const matches: EchadoMatchDetail[] = tableCards.map((card, index) => {
    const position = (index + 1) as 1 | 2 | 3 | 4;
    const expectedValue = expectedSequence[index]!;
    const matched = card.value === expectedValue;
    return {
      position,
      expectedValue,
      card,
      matched,
      points: matched ? expectedValue : 0,
    };
  });

  const matchedPoints = matches.reduce((acc, item) => acc + item.points, 0);
  const isMalEchada = matchedPoints === 0;
  const malDanBonusPoints =
    isMalEchada && settings.enableMalDanBonus ? 1 : 0;

  const manoSeat = getNextSeat(dealerSeat, mode);
  const awardedTeam = getTeamForSeat(manoSeat, mode);

  return {
    direction,
    tableCards,
    remainingDeck,
    matches,
    matchedPoints,
    isMalEchada,
    malDanBonusPoints,
    hasDuplicateValues,
    awardedTeam,
    totalPointsEarned: matchedPoints + malDanBonusPoints,
  };
}
