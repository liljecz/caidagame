import { describe, expect, it } from 'vitest';
import {
  applyCantoDeclaration,
  applyEchado,
  createCard,
  createInitialMatch,
  createSpanishDeck,
} from '@/lib/game-engine';
import {
  rehydrateMatchStateFromRows,
  serializeMatchStateToRows,
} from '../mappers';

describe('Supabase Anti-Cheat Persistence Mappers', () => {
  it('separa estado público, manos individuales y secretos del servidor sin filtrar cartas ni valores de cantos activos', () => {
    const usedIds = new Set([
      'oros-1',
      'copas-2',
      'espadas-3',
      'bastos-4',
      'oros-12',
      'copas-12',
      'bastos-6',
      'oros-5',
      'copas-7',
      'espadas-10',
    ]);
    const customDeck = [
      createCard('oros', 1),
      createCard('copas', 2),
      createCard('espadas', 3),
      createCard('bastos', 4),
      createCard('oros', 12),
      createCard('copas', 12),
      createCard('bastos', 6),
      createCard('oros', 5),
      createCard('copas', 7),
      createCard('espadas', 10),
      ...createSpanishDeck().filter((c) => !usedIds.has(c.id)),
    ];

    const players = [
      { user_id: 'uid-0', seat: 0 as const, team: 'A' as const },
      { user_id: 'uid-1', seat: 1 as const, team: 'B' as const },
    ];

    let state = createInitialMatch({
      mode: '2p',
      dealerSeat: 0,
      players: players.map((p) => ({
        seat: p.seat,
        playerId: p.user_id,
        team: p.team,
      })),
      customDeck,
    });

    state = applyEchado(state, { direction: '1-4' });
    // Asiento 1 declara Ronda (tiene dos Reyes = 4 pts) y Asiento 0 pasa
    state = applyCantoDeclaration(state, { seat: 1, action: 'declare' });
    state = applyCantoDeclaration(state, { seat: 0, action: 'pass' });

    const roomId = '11111111-2222-3333-4444-555555555555';
    const serialized = serializeMatchStateToRows(roomId, state, players);

    // 1. Verificar que game_state NO contiene el mazo ni cartas en mano ni el valor oculto de la Ronda de 12
    expect(serialized.gameState.deck_remaining_count).toBe(30);
    expect('deck' in serialized.gameState).toBe(false);
    expect(serialized.gameState.round_cantos[0]).toEqual({
      seat: 1,
      team: 'B',
      action: 'declare',
      spokenFamily: 'ronda',
      revealedType: null,
      revealedHighCard: null,
      revealedPoints: null,
      revealedIsValid: null,
    });

    // 2. Verificar que cada fila de player_hands contiene únicamente las 3 cartas de su dueño
    expect(serialized.playerHands).toHaveLength(2);
    expect(serialized.playerHands.find((h) => h.user_id === 'uid-1')?.cards).toHaveLength(3);
    expect(serialized.playerHands.find((h) => h.user_id === 'uid-0')?.cards).toHaveLength(3);

    // 3. Verificar que match_secrets conserva el mazo completo y la evaluación secreta para rehidratar en el servidor
    expect(serialized.matchSecrets.deck).toHaveLength(30);
    expect(
      serialized.matchSecrets.secret_round_cantos[0]?.evaluatedCanto?.points
    ).toBe(4);

    // 4. Rehidratación exacta sin pérdida de información en servidor
    const now = new Date().toISOString();
    const rehydrated = rehydrateMatchStateFromRows({
      room: { mode: '2p', settings: state.settings },
      players,
      gameState: {
        ...serialized.gameState,
        turn_started_at: now,
        updated_at: now,
      },
      playerHands: serialized.playerHands.map((h, i) => ({
        ...h,
        id: `hand-${i}`,
        updated_at: now,
      })),
      matchSecrets: {
        ...serialized.matchSecrets,
        updated_at: now,
      },
    });

    expect(rehydrated).toEqual(state);
  });
});
