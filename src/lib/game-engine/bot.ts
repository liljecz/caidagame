import {
  getBaseCaidaPoints,
  getCardSequenceIndex,
  getNextConsecutiveValue,
  getNextSeat,
  getPlayerCount,
  getTeamForSeat,
} from './constants';
import { createSpanishDeck } from './deck';
import { computeTableLadder, resolveCardPlay } from './play';
import { detectBestCanto, getSpokenFamilyForCantoType } from './cantos';
import type {
  Card,
  CardId,
  CardValue,
  DeclarableCantoInput,
  EchadoDirection,
  MatchState,
  PlayerCountMode,
  SeatIndex,
} from './types';

export const BOT_DIFFICULTIES = ['easy', 'medium', 'hard', 'ultra'] as const;
export type BotDifficulty = (typeof BOT_DIFFICULTIES)[number];

export interface BotProfileMeta {
  readonly id: BotDifficulty;
  readonly name: string;
  readonly subtitle: string;
  readonly badge: string;
  readonly catchphrases: readonly string[];
}

export const BOT_PROFILES: Record<BotDifficulty, BotProfileMeta> = {
  easy: {
    id: 'easy',
    name: 'Sifrino',
    subtitle: 'Fácil · Toma caídas claras pero descuida defensas',
    badge: 'Fácil',
    catchphrases: ['¡Qué brutal!', 'O sea, esa era mía', 'Cero estrés'],
  },
  medium: {
    id: 'medium',
    name: 'Estudiante de la UNELLEZ',
    subtitle: 'Medio · Cuida figuras, arma escaleras y cobra todo',
    badge: 'Medio',
    catchphrases: ['¡Activos!', 'Esta mesa es mía', '¡Anota esa piedra!'],
  },
  hard: {
    id: 'hard',
    name: 'Tío Maracucho',
    subtitle: 'Difícil · Cuenta cartas vistas, tranca limpias y caza caídas',
    badge: 'Difícil',
    catchphrases: ['¡Vergación, te caí!', '¡Qué molleja!', '¡Agarrá esa!'],
  },
  ultra: {
    id: 'ultra',
    name: 'Gocho',
    subtitle: 'Ultra · Conteo exacto de 40 cartas, lectura de cantos y trampas',
    badge: 'Ultra',
    catchphrases: ['¡Ni una piedra regalada!', 'Toche, ya te conté', '¡Mesa limpia!'],
  },
};

export interface BotCantoDecision {
  readonly action: 'pass' | 'declare';
  readonly declaredType?: DeclarableCantoInput | null;
}

export interface BotPlayDecision {
  readonly cardId: CardId;
  readonly manualSelectedTableCardIds?: readonly CardId[];
}

export function decideBotEchado(
  difficulty: BotDifficulty,
  rng: () => number = Math.random
): EchadoDirection {
  if (difficulty === 'easy') {
    return rng() < 0.5 ? '1-4' : '4-1';
  }
  return rng() < 0.55 ? '1-4' : '4-1';
}

export function decideBotCanto(
  state: MatchState,
  seat: SeatIndex,
  difficulty: BotDifficulty,
  rng: () => number = Math.random
): BotCantoDecision {
  const hand = state.hands[seat];
  const best = detectBestCanto(hand, state.settings);

  if (state.settings.playStyle === 'automatic') {
    if (!best) return { action: 'pass' };
    return { action: 'declare' };
  }

  if (!best) {
    if (difficulty === 'easy' && rng() < 0.08) {
      return { action: 'declare', declaredType: 'ronda' };
    }
    return { action: 'pass' };
  }

  // Incluso Sifrino ahora canta sus combinaciones el 92% de las veces
  if (difficulty === 'easy' && rng() < 0.08) {
    return { action: 'pass' };
  }

  return {
    action: 'declare',
    declaredType:
      best.type === 'mariquera'
        ? 'mariquera'
        : getSpokenFamilyForCantoType(best.type),
  };
}

/**
 * Cuenta cuántas cartas de cada valor aún NO han sido vistas por el bot
 * (restando mesa, cartas capturadas por todos los equipos y la propia mano del bot).
 */
function countRemainingUnseenByValue(
  state: MatchState,
  myHand: readonly Card[]
): Map<CardValue, number> {
  const seenCounts = new Map<CardValue, number>();
  const addSeen = (cards: readonly Card[]) => {
    for (const c of cards) {
      seenCounts.set(c.value, (seenCounts.get(c.value) ?? 0) + 1);
    }
  };

  addSeen(state.tableCards);
  addSeen(state.capturedCards.A ?? []);
  addSeen(state.capturedCards.B ?? []);
  addSeen(state.capturedCards.C ?? []);
  addSeen(myHand);

  const unseen = new Map<CardValue, number>();
  const allValues = new Set(createSpanishDeck().map((c) => c.value));
  for (const val of allValues) {
    unseen.set(val, Math.max(0, 4 - (seenCounts.get(val) ?? 0)));
  }
  return unseen;
}

/**
 * Evalúa tácticamente una carta candidata con heurísticas agresivas de Caída Venezolana:
 * - Prioridad absoluta a Caídas, Caída Corrida y Limpias.
 * - Conteo exacto de cartas muertas (`unseen === 0` = descarte 100% inmune a caída).
 * - Lectura de cantos del rival siguiente (`registro` = tiene 1, 11, 12; `ronda`/`vigia` = peligro alto de caída).
 * - Armado de auto-escalera (botar carta intermedia segura cuando tienes la base en mano).
 * - Defensa contra regalar Mesa Limpia cuando queda 1 sola carta en mesa.
 */
function scoreCandidatePlay(params: {
  readonly state: MatchState;
  readonly seat: SeatIndex;
  readonly card: Card;
  readonly hand: readonly Card[];
  readonly difficulty: BotDifficulty;
  readonly unseenByValue: Map<CardValue, number>;
}): number {
  const { state, seat, card, hand, difficulty, unseenByValue } = params;
  const myTeam = getTeamForSeat(seat, state.mode);
  const sim = resolveCardPlay({
    card,
    seat,
    playerId: `bot-${seat}`,
    tableCards: state.tableCards,
    lastPlayedCard: state.lastPlayedCard,
    settings: state.settings,
    turnNumber: state.turnNumber + 1,
    mode: state.mode,
  });

  let score = 0;

  // 1. Puntos directos (Caída / Limpia / Caída Corrida) — peso muy alto en TODOS los niveles
  score += sim.totalPointsEarned * 42;
  if (sim.wasCaida) score += 22;
  if (sim.wasLimpia) score += 28;

  // 2. Cartas acumuladas para el carteo (> 20 o > 13/14)
  if (sim.didCapture) {
    score += sim.capturedCards.length * 7;

    // Evitar dejar exactamente 1 carta viva en la mesa (regala posible Limpia +4 al rival!)
    if (difficulty !== 'easy' && sim.remainingTableCards.length === 1) {
      const loneCard = sim.remainingTableCards[0]!;
      const loneUnseen = unseenByValue.get(loneCard.value) ?? 0;
      if (loneUnseen > 0) {
        score -= difficulty === 'ultra' ? 24 : 14;
      } else {
        // Si la única carta que queda en mesa ya no tiene copias vivas, es imposible que la limpien!
        score += 10;
      }
    }
  }

  // Nivel Fácil (Sifrino mejorado): siempre aprovecha caídas/limpias/capturas, pero no calcula riesgo profundo al descartar
  if (difficulty === 'easy') {
    if (!sim.didCapture) {
      score -= getBaseCaidaPoints(card.value) * 2.5;
    }
    return score;
  }

  const nextSeat = getNextSeat(seat, state.mode);
  const nextIsOpponent = getTeamForSeat(nextSeat, state.mode) !== myTeam;
  const unseenSameValue = unseenByValue.get(card.value) ?? 0;
  const otherHandCards = hand.filter((c) => c.id !== card.id);

  // Nivel Medio (UNELLEZ mejorado): protege figuras, evita alimentar escaleras y guarda pares propios para cazar caídas
  if (difficulty === 'medium') {
    if (!sim.didCapture) {
      score -= getBaseCaidaPoints(card.value) * (unseenSameValue > 0 ? 7 : 1);
      // Si tengo otra carta del mismo valor en mi mano, lanzarla primero me permite defender/recoger luego
      if (otherHandCards.some((c) => c.value === card.value)) {
        score += 6;
      }
    }
    return score;
  }

  // Niveles Difícil (Tío Maracucho) y Ultra (Gocho): conteo completo + lectura de cantos + trampas
  const nextPlayerCanto = state.roundCantos.find((c) => c.seat === nextSeat);
  const nextOpponentSang =
    nextIsOpponent && nextPlayerCanto?.action === 'declare'
      ? nextPlayerCanto.spokenFamily
      : null;

  if (!sim.didCapture) {
    if (unseenSameValue === 0) {
      // Las otras 3 copias ya salieron (o las tengo yo): ¡0% probabilidad de que me caigan!
      score += difficulty === 'ultra' ? 26 : 18;
    } else if (nextIsOpponent) {
      let caidaRisk = getBaseCaidaPoints(card.value) * unseenSameValue * 9.5;

      // Lectura de cantos del jugador siguiente!
      if (nextOpponentSang === 'registro' && (card.value === 1 || card.value === 11 || card.value === 12)) {
        // Sabemos con certeza que el rival tiene 1, 11 y 12! Prohibido regalarle esa caída!
        caidaRisk += 90;
      } else if (
        (nextOpponentSang === 'ronda' ||
          nextOpponentSang === 'vigia' ||
          nextOpponentSang === 'tricia') &&
        unseenSameValue >= 2
      ) {
        // Tiene pareja en mano: riesgo altísimo si aún faltan >= 2 cartas de este número
        caidaRisk *= 1.55;
      }

      score -= difficulty === 'ultra' ? caidaRisk * 1.35 : caidaRisk;
    }

    // Armado de auto-escalera ("preparar la mesa"):
    // Si tengo en mano la carta inmediatamente inferior (ej. tengo 5 y lanzo 6 de forma segura),
    // en mi próximo turno podré barrer 5 -> 6 (+7 si estaba en mesa)!
    const hasLowerStarterInHand = otherHandCards.some(
      (c) => getNextConsecutiveValue(c.value) === card.value
    );
    if (hasLowerStarterInHand && unseenSameValue <= 1) {
      score += difficulty === 'ultra' ? 14 : 9;
    }

    // Penalizar conectar dos tramos en mesa que le armen una escalera larga al rival
    const nextVal = getNextConsecutiveValue(card.value);
    const prevIdx = getCardSequenceIndex(card.value) - 1;
    const connectsTableCards = state.tableCards.some(
      (t) => t.value === nextVal || getCardSequenceIndex(t.value) === prevIdx
    );
    if (connectsTableCards && !hasLowerStarterInHand) {
      score -= difficulty === 'ultra' ? 13 : 8;
    }

    // En Gocho (Ultra): si un rival cantó Registro (1-11-12) y yo tengo un 12 o 11, ¡lo guardo en mano para CAERLE cuando él lo bote!
    const anyOpponentSangRegistro = state.roundCantos.some(
      (c) =>
        getTeamForSeat(c.seat, state.mode) !== myTeam &&
        c.action === 'declare' &&
        c.spokenFamily === 'registro'
    );
    if (
      difficulty === 'ultra' &&
      anyOpponentSangRegistro &&
      (card.value === 12 || card.value === 11 || card.value === 1)
    ) {
      score -= 35;
    }
  }

  return score;
}

export function decideBotPlay(
  state: MatchState,
  seat: SeatIndex,
  difficulty: BotDifficulty,
  rng: () => number = Math.random
): BotPlayDecision {
  const hand = state.hands[seat];
  if (hand.length === 0) {
    throw new Error(`El bot en asiento ${seat} no tiene cartas en mano.`);
  }

  const unseenByValue = countRemainingUnseenByValue(state, hand);

  const scored = hand.map((card) => ({
    card,
    score: scoreCandidatePlay({
      state,
      seat,
      card,
      hand,
      difficulty,
      unseenByValue,
    }),
  }));

  scored.sort((a, b) => b.score - a.score);

  // Sifrino ahora solo comete un desliz menor el 18% de las veces (y NUNCA desperdicia una Caída o Limpia)
  let chosen = scored[0]!.card;
  if (
    difficulty === 'easy' &&
    scored.length > 1 &&
    scored[0]!.score < 35 &&
    rng() < 0.18
  ) {
    chosen = scored[1]!.card;
  }

  if (state.settings.playStyle === 'manual') {
    const ladder = computeTableLadder(state.tableCards, chosen.value);
    if (difficulty === 'easy' && ladder.length > 2 && rng() < 0.2) {
      return {
        cardId: chosen.id,
        manualSelectedTableCardIds: ladder.slice(0, -1).map((c) => c.id),
      };
    }
    return {
      cardId: chosen.id,
      manualSelectedTableCardIds: ladder.map((c) => c.id),
    };
  }

  return { cardId: chosen.id };
}

export function getBotSeatNickname(
  difficulty: BotDifficulty,
  seat: SeatIndex,
  mode: PlayerCountMode
): string {
  const base = BOT_PROFILES[difficulty].name;
  if (mode === '2p') return `${base} (Bot)`;
  if (mode === '3p') {
    return seat === 1 ? `${base} I` : `${base} II`;
  }
  if (seat === 2) return `Compañero ${base}`;
  if (seat === 1) return `${base} I`;
  return `${base} II`;
}

export function isBotSeat(
  seat: SeatIndex,
  humanSeat: SeatIndex,
  mode: PlayerCountMode
): boolean {
  const count = getPlayerCount(mode);
  return seat < count && seat !== humanSeat;
}
