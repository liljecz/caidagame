import { describe, expect, it } from 'vitest';
import {
  applyCantoDeclaration,
  applyEchado,
  applyPlayCard,
  BOT_DIFFICULTIES,
  createCard,
  createInitialMatch,
  createSpanishDeck,
  decideBotCanto,
  decideBotEchado,
  decideBotPlay,
  type Card,
} from '../index';

function createSeededRng(seed = 99): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('Bots de Caída (Sifrino, UNELLEZ, Tío Maracucho, Gocho)', () => {
  it('los 4 niveles completan mazos enteros de 40 cartas en 2p y 3p sin errores', () => {
    const rng = createSeededRng(101);

    for (const mode of ['2p', '3p'] as const) {
      for (const difficulty of BOT_DIFFICULTIES) {
        let state = createInitialMatch({
          mode,
          dealerSeat: 0,
          settings: { playStyle: 'automatic', targetScore: 100 },
          rng,
        });

        const dir = decideBotEchado(difficulty, rng);
        state = applyEchado(state, { direction: dir, rng });

        while (state.phase === 'cantos' || state.phase === 'playing') {
          if (state.phase === 'cantos') {
            const seat = state.cantoTurnSeat;
            const canto = decideBotCanto(state, seat, difficulty, rng);
            state = applyCantoDeclaration(state, {
              seat,
              action: canto.action,
              declaredType: canto.declaredType,
            });
          } else if (state.phase === 'playing') {
            const seat = state.currentTurnSeat;
            const play = decideBotPlay(state, seat, difficulty, rng);
            state = applyPlayCard(state, {
              seat,
              cardId: play.cardId,
              manualSelectedTableCardIds: play.manualSelectedTableCardIds,
            });
          }
        }

        expect(state.phase === 'round_end').toBe(true);
        expect(
          state.capturedCards.A.length +
            state.capturedCards.B.length +
            state.capturedCards.C.length
        ).toBe(40);
      }
    }
  });

  it('el Gocho (Ultra Difícil) elige hacer Caída de Rey (12) sobre una jugada pasiva', () => {
    const usedIds = new Set([
      'oros-12',
      'bastos-4',
      'oros-1',
      'copas-2',
      'espadas-12',
      'copas-5',
      'bastos-7',
      'oros-3',
      'copas-3',
      'espadas-6',
    ]);

    const customDeck: Card[] = [
      createCard('oros', 12), // mesa
      createCard('bastos', 4),
      createCard('oros', 1),
      createCard('copas', 2),
      // Mano asiento 1 (bot Gocho): tiene espadas-12
      createCard('espadas', 12),
      createCard('copas', 5),
      createCard('bastos', 7),
      // Mano asiento 0
      createCard('oros', 3),
      createCard('copas', 3),
      createCard('espadas', 6),
      ...createSpanishDeck().filter((c) => !usedIds.has(c.id)),
    ];

    let state = createInitialMatch({
      mode: '2p',
      dealerSeat: 0,
      customDeck,
    });
    state = applyEchado(state, { direction: '1-4' });
    state = applyCantoDeclaration(state, { seat: 1, action: 'pass' });
    state = applyCantoDeclaration(state, { seat: 0, action: 'pass' });

    // Simulamos que oros-12 fue la última carta lanzada por asiento 0
    state = {
      ...state,
      lastPlayedCard: {
        card: createCard('oros', 12),
        seat: 0,
        playerId: 'player-0',
        team: 'A',
        wasCapture: false,
        wasCaida: false,
        isOnTable: true,
        caidaStreak: 0,
      },
    };

    const decision = decideBotPlay(state, 1, 'ultra');
    expect(decision.cardId).toBe('espadas-12');
  });
});
