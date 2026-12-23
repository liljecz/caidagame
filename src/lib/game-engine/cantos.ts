import {
  areValuesAdjacent,
  getCardSequenceIndex,
  getHandOrderDistance,
  getTeamForSeat,
  HAND_SIZE,
} from './constants';
import type {
  CantoResolutionResult,
  CantoType,
  Card,
  CardValue,
  DeclarableCantoInput,
  DetectedCanto,
  PlayerCantoDeclaration,
  PlayerCountMode,
  PublicCantoAnnouncement,
  RoomSettings,
  SeatIndex,
  SpokenCantoFamily,
} from './types';

export function getSpokenFamilyForCantoType(
  type: CantoType
): SpokenCantoFamily {
  switch (type) {
    case 'ronda_simple':
    case 'ronda_10':
    case 'ronda_11':
    case 'ronda_12':
      return 'ronda';
    case 'flor':
      return 'flor';
    case 'tricia':
      return 'tricia';
    case 'patrulla':
      return 'patrulla';
    case 'vigia':
      return 'vigia';
    case 'registro':
      return 'registro';
    case 'mariquera':
      return 'mariquera';
    default: {
      const _exhaustive: never = type;
      throw new Error(`Tipo de canto desconocido: ${_exhaustive}`);
    }
  }
}

function sortCardsBySequence(cards: readonly Card[]): Card[] {
  return [...cards].sort(
    (a, b) => getCardSequenceIndex(a.value) - getCardSequenceIndex(b.value)
  );
}

/**
 * Devuelve TODOS los cantos válidos que una mano de 3 cartas satisface según la configuración de la sala,
 * ordenados de mayor a menor jerarquía.
 * Esto permite:
 * 1. En Modo Automático: tomar el mejor canto (`detectBestCanto`).
 * 2. En Modo Manual ("a ciegas"): verificar si el canto específico que el jugador dijo tener es verdadero
 *    (incluso si cantó algo menor por no haber visto un canto mejor en su propia mano).
 */
export function detectAllValidCantos(
  hand: readonly Card[],
  settings: RoomSettings
): DetectedCanto[] {
  if (hand.length !== HAND_SIZE) {
    return [];
  }

  const sorted = sortCardsBySequence(hand);
  const c0 = sorted[0]!;
  const c1 = sorted[1]!;
  const c2 = sorted[2]!;

  const v0 = c0.value;
  const v1 = c1.value;
  const v2 = c2.value;

  const idx0 = getCardSequenceIndex(v0);
  const idx1 = getCardSequenceIndex(v1);
  const idx2 = getCardSequenceIndex(v2);

  const detected: DetectedCanto[] = [];

  const isThreeOfAKind = v0 === v1 && v1 === v2;

  // 1. Mariquera (Canto mata-partida tradicional: 3 cartas iguales cuando está habilitado)
  if (isThreeOfAKind && settings.enableMariquera) {
    detected.push({
      type: 'mariquera',
      points: settings.targetScore,
      hierarchyRank: 100,
      highCardValue: v2,
      secondaryCardValue: v1,
      killsMatch: true,
      label: `¡Mariquera de ${v0}!`,
    });
  }

  // 2. Registro: 1 (As), 11 (Caballo) y 12 (Rey)
  if (v0 === 1 && v1 === 11 && v2 === 12) {
    detected.push({
      type: 'registro',
      points: 8,
      hierarchyRank: 8,
      highCardValue: 12,
      secondaryCardValue: 11,
      killsMatch: false,
      label: 'Registro',
    });
  }

  // 3. Vigía: 2 cartas iguales + 1 consecutiva arriba o abajo (respetando salto 7 <-> 10)
  if (!isThreeOfAKind && (v0 === v1 || v1 === v2)) {
    const pairValue: CardValue = v0 === v1 ? v0 : v1;
    const kickerValue: CardValue = v0 === v1 ? v2 : v0;
    if (areValuesAdjacent(pairValue, kickerValue)) {
      detected.push({
        type: 'vigia',
        points: 7,
        hierarchyRank: 7,
        highCardValue: pairValue,
        secondaryCardValue: kickerValue,
        killsMatch: false,
        label: `Vigía de ${pairValue}`,
      });
    }
  }

  // 4. Patrulla: 3 cartas en escalera consecutiva (ej. 5-6-7, 6-7-10, 7-10-11, 10-11-12)
  if (idx1 === idx0 + 1 && idx2 === idx1 + 1) {
    detected.push({
      type: 'patrulla',
      points: 6,
      hierarchyRank: 6,
      highCardValue: v2,
      secondaryCardValue: v1,
      killsMatch: false,
      label: `Patrulla al ${v2}`,
    });
  }

  // 5. Tricia / Trivilín: 3 cartas iguales (5 pts)
  if (isThreeOfAKind) {
    detected.push({
      type: 'tricia',
      points: 5,
      hierarchyRank: 5,
      highCardValue: v2,
      secondaryCardValue: v1,
      killsMatch: false,
      label: `Tricia de ${v0}`,
    });
  }

  // 6. Flor (opcional): 3 cartas del mismo palo
  if (
    settings.enableFlor &&
    c0.suit === c1.suit &&
    c1.suit === c2.suit
  ) {
    detected.push({
      type: 'flor',
      points: settings.florPoints,
      hierarchyRank: settings.florBeatsTricia ? 5.5 : 3.5,
      highCardValue: v2,
      secondaryCardValue: v1,
      killsMatch: false,
      label: `Flor de ${c0.suit}`,
    });
  }

  // 7. Rondas (2 cartas iguales; también válidas si un jugador en modo manual sub-canta una Vigía o Tricia)
  if (v0 === v1 || v1 === v2 || v0 === v2) {
    const pairValue: CardValue = v0 === v1 ? v0 : v1;
    const kickerValue: CardValue = v0 === v1 ? v2 : v0;

    if (pairValue === 12) {
      detected.push({
        type: 'ronda_12',
        points: 4,
        hierarchyRank: 4,
        highCardValue: 12,
        secondaryCardValue: kickerValue,
        killsMatch: false,
        label: 'Ronda de Rey (12)',
      });
    } else if (pairValue === 11) {
      detected.push({
        type: 'ronda_11',
        points: 3,
        hierarchyRank: 3,
        highCardValue: 11,
        secondaryCardValue: kickerValue,
        killsMatch: false,
        label: 'Ronda de Caballo (11)',
      });
    } else if (pairValue === 10) {
      detected.push({
        type: 'ronda_10',
        points: 2,
        hierarchyRank: 2,
        highCardValue: 10,
        secondaryCardValue: kickerValue,
        killsMatch: false,
        label: 'Ronda de Sota (10)',
      });
    } else {
      detected.push({
        type: 'ronda_simple',
        points: 1,
        hierarchyRank: 1,
        highCardValue: pairValue,
        secondaryCardValue: kickerValue,
        killsMatch: false,
        label: `Ronda de ${pairValue}`,
      });
    }
  }

  return detected.sort((a, b) => {
    if (b.hierarchyRank !== a.hierarchyRank) {
      return b.hierarchyRank - a.hierarchyRank;
    }
    return (
      getCardSequenceIndex(b.highCardValue) -
      getCardSequenceIndex(a.highCardValue)
    );
  });
}

/**
 * Detecta automáticamente el canto de mayor jerarquía en una mano de 3 cartas.
 */
export function detectBestCanto(
  hand: readonly Card[],
  settings: RoomSettings
): DetectedCanto | null {
  const all = detectAllValidCantos(hand, settings);
  return all[0] ?? null;
}

/**
 * Verifica si el canto declarado por un jugador (Modo Manual a ciegas o Modo Automático)
 * es realmente verdadero con las 3 cartas de su mano.
 * Soporta tanto la familia hablada `'ronda'` (como se canta en la vida real al inicio del reparto
 * sin delatar si es de 4 o de 12) como un `CantoType` específico.
 */
export function verifyDeclaredCanto(
  hand: readonly Card[],
  declaredInput: DeclarableCantoInput,
  settings: RoomSettings
): DetectedCanto | null {
  const all = detectAllValidCantos(hand, settings);
  if (declaredInput === 'ronda') {
    return (
      all.find((canto) => getSpokenFamilyForCantoType(canto.type) === 'ronda') ??
      null
    );
  }
  return all.find((canto) => canto.type === declaredInput) ?? null;
}

/**
 * Construye una declaración de canto al inicio del reparto de 3 cartas.
 * - En Modo Automático: si el jugador posee un canto en su mano, lo declara obligatoriamente
 *   (no se permite saltarse ni callar un canto disponible); si no tiene canto, pasa.
 * - En Modo Manual: evalúa estrictamente lo que el jugador cantó (`'ronda'`, `'patrulla'`, etc.) contra su mano real,
 *   o registra `'pass'` si indicó no tener canto.
 */
export function createPlayerCantoDeclaration(params: {
  readonly seat: SeatIndex;
  readonly hand: readonly Card[];
  readonly action: 'pass' | 'declare';
  readonly declaredType?: DeclarableCantoInput | null;
  readonly settings: RoomSettings;
  readonly mode?: PlayerCountMode;
}): PlayerCantoDeclaration {
  const { seat, hand, action, declaredType, settings, mode = '4p' } = params;
  const team = getTeamForSeat(seat, mode);

  if (settings.playStyle === 'automatic') {
    const best = detectBestCanto(hand, settings);
    if (!best) {
      return {
        seat,
        team,
        action: 'pass',
        spokenFamily: null,
        declaredType: null,
        isValid: false,
        evaluatedCanto: null,
      };
    }

    return {
      seat,
      team,
      action: 'declare',
      spokenFamily: getSpokenFamilyForCantoType(best.type),
      declaredType: best.type,
      isValid: true,
      evaluatedCanto: best,
    };
  }

  if (action === 'pass') {
    return {
      seat,
      team,
      action: 'pass',
      spokenFamily: null,
      declaredType: null,
      isValid: false,
      evaluatedCanto: null,
    };
  }

  if (!declaredType) {
    return {
      seat,
      team,
      action: 'declare',
      spokenFamily: null,
      declaredType: null,
      isValid: false,
      evaluatedCanto: null,
    };
  }

  const spokenFamily: SpokenCantoFamily =
    declaredType === 'ronda'
      ? 'ronda'
      : getSpokenFamilyForCantoType(declaredType);
  const verified = verifyDeclaredCanto(hand, declaredType, settings);

  return {
    seat,
    team,
    action: 'declare',
    spokenFamily,
    declaredType:
      verified?.type ??
      (declaredType === 'ronda' ? 'ronda_simple' : declaredType),
    isValid: verified !== null,
    evaluatedCanto: verified,
  };
}

/**
 * Genera la vista pública segura de los cantos del reparto actual:
 * - Mientras se están jugando las 3 cartas (`revealDetails === false`), SOLO muestra quién cantó qué familia
 *   (`'ronda'`, `'patrulla'`, `'vigia'`, etc.) o quién pasó, permitiendo contar cartas como en la vida real
 *   sin filtrar jamás qué número tiene en la mano ni si fue farol.
 * - Al terminar las 3 cartas del reparto (`revealDetails === true`), expone los detalles completos.
 */
export function toPublicCantoAnnouncements(
  declarations: readonly PlayerCantoDeclaration[],
  revealDetails: boolean
): PublicCantoAnnouncement[] {
  return declarations.map((d) => ({
    seat: d.seat,
    team: d.team,
    action: d.action,
    spokenFamily: d.spokenFamily,
    revealedType: revealDetails ? d.declaredType : null,
    revealedHighCard:
      revealDetails && d.evaluatedCanto ? d.evaluatedCanto.highCardValue : null,
    revealedPoints:
      revealDetails && d.evaluatedCanto ? d.evaluatedCanto.points : null,
    revealedIsValid:
      revealDetails && d.action === 'declare' ? d.isValid : null,
  }));
}

/**
 * Compara dos declaraciones válidas. Devuelve > 0 si `a` gana a `b`, < 0 si `b` gana a `a`.
 * Orden oficial de desempate:
 * 1. Mayor jerarquía de canto (ej. Patrulla > Ronda).
 * 2. Carta principal más alta (ej. Ronda de 7 > Ronda de 4; Patrulla al 11 > Patrulla al 10).
 * 3. Carta secundaria más alta (ej. Vigía 6-6-7 > Vigía 6-6-5).
 * 4. Orden de mano (más cercano por la derecha al repartidor gana).
 */
export function compareValidDeclarations(
  a: PlayerCantoDeclaration,
  b: PlayerCantoDeclaration,
  dealerSeat: SeatIndex,
  mode: PlayerCountMode
): number {
  const ca = a.evaluatedCanto;
  const cb = b.evaluatedCanto;
  if (!ca && !cb) return 0;
  if (ca && !cb) return 1;
  if (!ca && cb) return -1;

  const cantoA = ca!;
  const cantoB = cb!;

  if (cantoA.hierarchyRank !== cantoB.hierarchyRank) {
    return cantoA.hierarchyRank - cantoB.hierarchyRank;
  }

  const primaryDiff =
    getCardSequenceIndex(cantoA.highCardValue) -
    getCardSequenceIndex(cantoB.highCardValue);
  if (primaryDiff !== 0) {
    return primaryDiff;
  }

  const secondaryDiff =
    getCardSequenceIndex(cantoA.secondaryCardValue) -
    getCardSequenceIndex(cantoB.secondaryCardValue);
  if (secondaryDiff !== 0) {
    return secondaryDiff;
  }

  const distA = getHandOrderDistance(a.seat, dealerSeat, mode);
  const distB = getHandOrderDistance(b.seat, dealerSeat, mode);
  // Menor distancia al mano = mayor prioridad
  return distB - distA;
}

/**
 * Resuelve quién gana los cantos de una ronda de reparto de 3 cartas.
 * Solo participan declaraciones con `action === 'declare'` y `isValid === true`.
 */
export function resolveRoundCantos(
  declarations: readonly PlayerCantoDeclaration[],
  dealerSeat: SeatIndex,
  mode: PlayerCountMode
): CantoResolutionResult {
  const validDeclarations = declarations.filter(
    (d) => d.action === 'declare' && d.isValid && d.evaluatedCanto !== null
  );

  if (validDeclarations.length === 0) {
    return {
      declarations,
      winner: null,
      pointsAwarded: 0,
      killsMatch: false,
    };
  }

  const sorted = [...validDeclarations].sort((a, b) =>
    compareValidDeclarations(b, a, dealerSeat, mode)
  );
  const winner = sorted[0]!;
  const winningCanto = winner.evaluatedCanto!;

  return {
    declarations,
    winner,
    pointsAwarded: winningCanto.points,
    killsMatch: winningCanto.killsMatch,
  };
}
