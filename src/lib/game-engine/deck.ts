import { HAND_SIZE } from './constants';
import {
  CARD_VALUES,
  SUITS,
  type Card,
  type CardId,
  type CardValue,
  type PlayerCountMode,
  type SeatIndex,
  type Suit,
} from './types';
import { getNextSeat, getPlayerCount } from './constants';

export type RandomFn = () => number;

export function createCard(suit: Suit, value: CardValue): Card {
  const id: CardId = `${suit}-${value}`;
  return { id, suit, value };
}

/**
 * Crea la baraja española reglamentaria de 40 cartas (sin 8 ni 9).
 */
export function createSpanishDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const value of CARD_VALUES) {
      deck.push(createCard(suit, value));
    }
  }
  return deck;
}

/**
 * Barajado determinista Fisher-Yates (recibe PRNG inyectable para pruebas reproducibles).
 */
export function shuffleDeck(
  cards: readonly Card[],
  rng: RandomFn = Math.random
): Card[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const temp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = temp;
  }
  return copy;
}

export interface DealHandsResult {
  readonly hands: Record<SeatIndex, readonly Card[]>;
  readonly remainingDeck: readonly Card[];
}

/**
 * Reparte 3 cartas a cada jugador activo siguiendo el orden de mano (empezando a la derecha del repartidor).
 */
export function dealHands(
  deck: readonly Card[],
  dealerSeat: SeatIndex,
  mode: PlayerCountMode,
  cardsPerPlayer: number = HAND_SIZE
): DealHandsResult {
  const playerCount = getPlayerCount(mode);
  const totalNeeded = playerCount * cardsPerPlayer;

  if (deck.length < totalNeeded) {
    throw new Error(
      `No hay suficientes cartas en el mazo para repartir: quedan ${deck.length}, se requieren ${totalNeeded}.`
    );
  }

  const mutableHands: Record<SeatIndex, Card[]> = {
    0: [],
    1: [],
    2: [],
    3: [],
  };

  let cursor = 0;
  let seat = getNextSeat(dealerSeat, mode);
  for (let p = 0; p < playerCount; p += 1) {
    const slice = deck.slice(cursor, cursor + cardsPerPlayer);
    mutableHands[seat] = [...slice];
    cursor += cardsPerPlayer;
    seat = getNextSeat(seat, mode);
  }

  return {
    hands: mutableHands,
    remainingDeck: deck.slice(cursor),
  };
}
