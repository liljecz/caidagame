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
    subtitle: 'Fácil · Juega relajado y a veces se despista',
    badge: 'Fácil',
    catchphrases: ['¡Qué brutal!', 'O sea, cero estrés', 'Wait, ¿esa era mía?'],
  },
  medium: {
    id: 'medium',
    name: 'Estudiante de la UNELLEZ',
    subtitle: 'Medio · Busca caídas y cartas altas',
    badge: 'Medio',
    catchphrases: ['¡Activos!', 'Esta mesa es mía', '¡Anotá esa piedra!'],
  },
  hard: {
    id: 'hard',
    name: 'Tío Maracucho',
    subtitle: 'Difícil · Cuenta mesa y castiga descuidos',
    badge: 'Difícil',
    catchphrases: ['¡Vergación, te caí!', '¡Qué molleja!', '¡Agarrá esa!'],
  },
  ultra: {
    id: 'ultra',
    name: 'Gocho',
    subtitle: 'Ultra Difícil · Contador implacable de cartas',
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

/**
 * Decide la dirección del Echado inicial ("1-4" o "4-1") cuando el bot es mano.
 */
export function decideBotEchado(
  difficulty: BotDifficulty,
  rng: () => number = Math.random
): EchadoDirection {
  if (difficulty === 'easy') {
    return rng() < 0.5 ? '1-4' : '4-1';
  }
  return rng() < 0.6 ? '1-4' : '4-1';
}

/**
 * Decide el canto del bot al inicio de cada reparto de 3 cartas.
 */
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

  // Modo Manual: el Sifrino puede despistarse o farolear ocasionalmente;
  // niveles superiores cantan con precisión la familia real.
  if (!best) {
    if (difficulty === 'easy' && rng() < 0.15) {
      return { action: 'declare', declaredType: 'ronda' };
    }
    return { action: 'pass' };
  }

  if (difficulty === 'easy' && rng() < 0.2) {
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
 * (restando mesa, cartas capturadas por ambos equipos y la propia mano del bot).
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
  addSeen(state.capturedCards.A);
  addSeen(state.capturedCards.B);
  addSeen(myHand);

  const unseen = new Map<CardValue, number>();
  const allValues = new Set(createSpanishDeck().map((c) => c.value));
  for (const val of allValues) {
    unseen.set(val, Math.max(0, 4 - (seenCounts.get(val) ?? 0)));
  }
  return unseen;
}

/**
 * Evalúa una jugada candidata según la dificultad del bot.
 */
function scoreCandidatePlay(params: {
  readonly state: MatchState;
  readonly seat: SeatIndex;
  readonly card: Card;
  readonly difficulty: BotDifficulty;
  readonly unseenByValue: Map<CardValue, number>;
}): number {
  const { state, seat, card, difficulty, unseenByValue } = params;
  const myTeam = getTeamForSeat(seat);
  const sim = resolveCardPlay({
    card,
    seat,
    playerId: `bot-${seat}`,
    tableCards: state.tableCards,
    lastPlayedCard: state.lastPlayedCard,
    settings: state.settings,
    turnNumber: state.turnNumber + 1,
  });

  let score = 0;

  // 1. Puntos inmediatos (Caída, Caída Corrida, Limpia)
  score += sim.totalPointsEarned * 28;
  if (sim.wasCaida) score += 12;
  if (sim.wasLimpia) score += 16;

  // 2. Cartas recogidas para el carteo (> 20)
  if (sim.didCapture) {
    score += sim.capturedCards.length * 4.5;
  }

  if (difficulty === 'medium') {
    // El Estudiante de la UNELLEZ evita botar reyes/caballos si no recoge
    if (!sim.didCapture) {
      score -= getBaseCaidaPoints(card.value) * 2;
    }
    return score;
  }

  // 3. Estrategia avanzada para Tío Maracucho (hard) y Gocho (ultra)
  const nextSeat = getNextSeat(seat, state.mode);
  const nextIsOpponent = getTeamForSeat(nextSeat) !== myTeam;
  const unseenSameValue = unseenByValue.get(card.value) ?? 0;

  if (!sim.didCapture) {
    // Si no recogemos, nuestra carta queda expuesta a una caída del siguiente jugador!
    if (nextIsOpponent) {
      const caidaRisk = getBaseCaidaPoints(card.value) * unseenSameValue * 5.5;
      score -= difficulty === 'ultra' ? caidaRisk * 1.45 : caidaRisk;
    }

    // Penalizar dejar una carta que completa una escalera jugosa en la mesa
    const nextVal = getNextConsecutiveValue(card.value);
    const prevIdx = getCardSequenceIndex(card.value) - 1;
    const hasAdjacentOnTable = state.tableCards.some(
      (t) =>
        t.value === nextVal || getCardSequenceIndex(t.value) === prevIdx
    );
    if (hasAdjacentOnTable && difficulty === 'ultra') {
      score -= 8;
    }

    // En ultra, si ya salieron las 4 cartas o 3 de ese valor (0 unseen), ¡es 100% seguro botarla!
    if (unseenSameValue === 0) {
      score += 9;
    }
  } else {
    // Si recoge, verificar si el rival siguiente cantó algo este reparto (cuidado con las rondas)
    const nextPlayerCanto = state.roundCantos.find((c) => c.seat === nextSeat);
    if (
      difficulty === 'ultra' &&
      nextPlayerCanto?.action === 'declare' &&
      sim.remainingTableCards.length > 0
    ) {
      score += 2;
    }
  }

  return score;
}

/**
 * Elige qué carta (y en Modo Manual, qué cartas de la mesa) juega el bot en su turno.
 */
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

  // Fácil (Sifrino): elige carta casi aleatoria (con leve preferencia por recoger si ve una obvia)
  if (difficulty === 'easy') {
    const pick =
      rng() < 0.65
        ? hand[Math.floor(rng() * hand.length)]!
        : (hand.find((c) =>
            state.tableCards.some((t) => t.value === c.value)
          ) ?? hand[0]!);

    if (state.settings.playStyle === 'manual') {
      const ladder = computeTableLadder(state.tableCards, pick.value);
      // El Sifrino a veces olvida llevarse la última carta de la escalera en modo manual
      if (ladder.length > 1 && rng() < 0.45) {
        return {
          cardId: pick.id,
          manualSelectedTableCardIds: ladder.slice(0, -1).map((c) => c.id),
        };
      }
      return {
        cardId: pick.id,
        manualSelectedTableCardIds: ladder.map((c) => c.id),
      };
    }

    return { cardId: pick.id };
  }

  const unseenByValue = countRemainingUnseenByValue(state, hand);
  let bestCard = hand[0]!;
  let bestScore = -Infinity;

  for (const card of hand) {
    const score = scoreCandidatePlay({
      state,
      seat,
      card,
      difficulty,
      unseenByValue,
    });
    if (score > bestScore) {
      bestScore = score;
      bestCard = card;
    }
  }

  if (state.settings.playStyle === 'manual') {
    const ladder = computeTableLadder(state.tableCards, bestCard.value);
    return {
      cardId: bestCard.id,
      manualSelectedTableCardIds: ladder.map((c) => c.id),
    };
  }

  return { cardId: bestCard.id };
}

export function getBotSeatNickname(
  difficulty: BotDifficulty,
  seat: SeatIndex,
  mode: '2p' | '4p'
): string {
  const base = BOT_PROFILES[difficulty].name;
  if (mode === '2p') return `${base} (Bot)`;
  if (seat === 2) return `Compañero ${base}`;
  if (seat === 1) return `${base} I`;
  return `${base} II`;
}

export function isBotSeat(
  seat: SeatIndex,
  humanSeat: SeatIndex,
  mode: '2p' | '4p'
): boolean {
  const count = getPlayerCount(mode);
  return seat < count && seat !== humanSeat;
}
