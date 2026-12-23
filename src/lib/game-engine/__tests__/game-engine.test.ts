import { describe, expect, it } from 'vitest';
import {
  applyCantoDeclaration,
  applyClaimMalDan,
  applyEchado,
  applyManualClaimPiedras,
  applyPlayCard,
  applyStealForgottenCards,
  calculateDeckEndScoring,
  computeTableLadder,
  createCard,
  createDefaultRoomSettings,
  createInitialMatch,
  createPlayerCantoDeclaration,
  createSpanishDeck,
  dealHands,
  detectBestCanto,
  executeEchado,
  getPiedrasPalitosBreakdown,
  getPublicRoundCantos,
  resolveCardPlay,
  resolveRoundCantos,
  shuffleDeck,
  startNextDeckRound,
  type Card,
} from '../index';

function createSeededRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('1. Baraja Española de 40 cartas y Reparto', () => {
  it('genera exactamente 40 cartas únicas sin 8 ni 9', () => {
    const deck = createSpanishDeck();
    expect(deck).toHaveLength(40);

    const uniqueIds = new Set(deck.map((c) => c.id));
    expect(uniqueIds.size).toBe(40);

    const rawValues = deck.map((c) => Number(c.value));
    expect(rawValues.includes(8)).toBe(false);
    expect(rawValues.includes(9)).toBe(false);
  });

  it('baraja de forma determinista con PRNG y reparte 3 cartas por jugador en orden de mano', () => {
    const base = createSpanishDeck();
    const shuffledA = shuffleDeck(base, createSeededRng(123));
    const shuffledB = shuffleDeck(base, createSeededRng(123));
    expect(shuffledA).toEqual(shuffledB);

    // En 4p con dealer en asiento 0, recibe primero el asiento 1 (mano), luego 2, 3 y 0
    const dealt = dealHands(shuffledA, 0, '4p');
    expect(dealt.hands[1]).toEqual(shuffledA.slice(0, 3));
    expect(dealt.hands[2]).toEqual(shuffledA.slice(3, 6));
    expect(dealt.hands[3]).toEqual(shuffledA.slice(6, 9));
    expect(dealt.hands[0]).toEqual(shuffledA.slice(9, 12));
    expect(dealt.remainingDeck).toHaveLength(28);
  });
});

describe('2. El Echado Inicial (1-4, 4-1, reemplazo de repetidas y Mal Echada)', () => {
  const settings = createDefaultRoomSettings('automatic');

  it('reemplaza cartas con valor repetido en las 4 iniciales conservando las 40 cartas totales', () => {
    const rest = createSpanishDeck().filter(
      (c) =>
        c.id !== 'oros-2' &&
        c.id !== 'copas-2' &&
        c.id !== 'espadas-2' &&
        c.id !== 'oros-5' &&
        c.id !== 'copas-6' &&
        c.id !== 'espadas-7'
    );
    const customDeck: Card[] = [
      createCard('oros', 2),
      createCard('copas', 2), // repetida
      createCard('espadas', 2), // repetida
      createCard('oros', 5),
      createCard('copas', 6),
      createCard('espadas', 7),
      ...rest,
    ];

    const result = executeEchado({
      deck: customDeck,
      direction: '1-4',
      dealerSeat: 0,
      mode: '2p',
      settings,
      rng: createSeededRng(7),
    });

    expect(result.tableCards).toHaveLength(4);
    expect(result.hasDuplicateValues).toBe(false);
    expect(result.tableCards.map((c) => c.value)).toEqual([2, 5, 6, 7]);
    expect(result.remainingDeck).toHaveLength(36);

    const allIds = new Set([
      ...result.tableCards.map((c) => c.id),
      ...result.remainingDeck.map((c) => c.id),
    ]);
    expect(allIds.size).toBe(40);
  });

  it('calcula correctamente los puntos cantando "1-4" y "4-1"', () => {
    const baseRest = createSpanishDeck().slice(4);
    const deckAsc: Card[] = [
      createCard('oros', 1), // pos 1 -> coincide (+1)
      createCard('copas', 7), // pos 2 -> no
      createCard('espadas', 3), // pos 3 -> coincide (+3)
      createCard('bastos', 4), // pos 4 -> coincide (+4)
      ...baseRest,
    ];

    const ascResult = executeEchado({
      deck: deckAsc,
      direction: '1-4',
      dealerSeat: 0, // mano = asiento 1 (Equipo B)
      mode: '4p',
      settings,
    });
    expect(ascResult.matchedPoints).toBe(8);
    expect(ascResult.isMalEchada).toBe(false);
    expect(ascResult.awardedTeam).toBe('B');

    const deckDesc: Card[] = [
      createCard('oros', 4), // pos 1 en 4-1 -> coincide (+4)
      createCard('copas', 3), // pos 2 en 4-1 -> coincide (+3)
      createCard('espadas', 10), // pos 3 -> no
      createCard('bastos', 1), // pos 4 en 4-1 -> coincide (+1)
      ...baseRest,
    ];
    const descResult = executeEchado({
      deck: deckDesc,
      direction: '4-1',
      dealerSeat: 1, // mano = asiento 2 (Equipo A)
      mode: '4p',
      settings,
    });
    expect(descResult.matchedPoints).toBe(8);
    expect(descResult.awardedTeam).toBe('A');
  });

  it('otorga +1 punto de bonificación por Mal Echada cuando ninguna carta coincide', () => {
    const deckNoMatch: Card[] = [
      createCard('oros', 10),
      createCard('copas', 11),
      createCard('espadas', 12),
      createCard('bastos', 7),
      ...createSpanishDeck().slice(4),
    ];

    const res = executeEchado({
      deck: deckNoMatch,
      direction: '1-4',
      dealerSeat: 0,
      mode: '2p',
      settings,
    });
    expect(res.matchedPoints).toBe(0);
    expect(res.isMalEchada).toBe(true);
    expect(res.malDanBonusPoints).toBe(1);
    expect(res.totalPointsEarned).toBe(1);
  });
});

describe('3. Detección de Todos los Cantos y Resolución de Desempates', () => {
  const baseSettings = createDefaultRoomSettings('automatic');

  it('detecta Ronda simple (1-7), Ronda de 10, Ronda de 11 y Ronda de 12', () => {
    expect(
      detectBestCanto(
        [createCard('oros', 4), createCard('copas', 4), createCard('bastos', 10)],
        baseSettings
      )
    ).toMatchObject({ type: 'ronda_simple', points: 1 });

    expect(
      detectBestCanto(
        [createCard('oros', 10), createCard('copas', 10), createCard('bastos', 2)],
        baseSettings
      )
    ).toMatchObject({ type: 'ronda_10', points: 2 });

    expect(
      detectBestCanto(
        [createCard('oros', 11), createCard('copas', 11), createCard('bastos', 1)],
        baseSettings
      )
    ).toMatchObject({ type: 'ronda_11', points: 3 });

    expect(
      detectBestCanto(
        [createCard('oros', 12), createCard('copas', 12), createCard('bastos', 1)],
        baseSettings
      )
    ).toMatchObject({ type: 'ronda_12', points: 4 });
  });

  it('detecta Tricia / Trivilín (5 pts) y Mariquera mata-partida (24 pts) cuando se habilita', () => {
    const triciaHand = [
      createCard('oros', 6),
      createCard('copas', 6),
      createCard('espadas', 6),
    ];

    expect(detectBestCanto(triciaHand, baseSettings)).toMatchObject({
      type: 'tricia',
      points: 5,
      killsMatch: false,
    });

    const mariqueraSettings = { ...baseSettings, enableMariquera: true };
    expect(detectBestCanto(triciaHand, mariqueraSettings)).toMatchObject({
      type: 'mariquera',
      points: 24,
      killsMatch: true,
    });
  });

  it('detecta Patrulla (6 pts) incluyendo el salto directo 7 -> 10 y rechaza falsos saltos', () => {
    expect(
      detectBestCanto(
        [createCard('oros', 6), createCard('copas', 7), createCard('espadas', 10)],
        baseSettings
      )
    ).toMatchObject({ type: 'patrulla', points: 6, highCardValue: 10 });

    expect(
      detectBestCanto(
        [createCard('oros', 7), createCard('copas', 10), createCard('espadas', 11)],
        baseSettings
      )
    ).toMatchObject({ type: 'patrulla', points: 6, highCardValue: 11 });

    // 6-7-11 NO es patrulla
    expect(
      detectBestCanto(
        [createCard('oros', 6), createCard('copas', 7), createCard('espadas', 11)],
        baseSettings
      )
    ).toBeNull();
  });

  it('detecta Vigía (7 pts) arriba y abajo, incluyendo adyacencia 7 <-> 10', () => {
    expect(
      detectBestCanto(
        [createCard('oros', 5), createCard('copas', 5), createCard('espadas', 6)],
        baseSettings
      )
    ).toMatchObject({ type: 'vigia', points: 7 });

    expect(
      detectBestCanto(
        [createCard('oros', 7), createCard('copas', 7), createCard('espadas', 10)],
        baseSettings
      )
    ).toMatchObject({ type: 'vigia', points: 7 });

    expect(
      detectBestCanto(
        [createCard('oros', 10), createCard('copas', 10), createCard('espadas', 7)],
        baseSettings
      )
    ).toMatchObject({ type: 'vigia', points: 7 });
  });

  it('detecta Registro (1, 11, 12 -> 8 pts) y Flor opcional (3 cartas del mismo palo)', () => {
    expect(
      detectBestCanto(
        [createCard('oros', 1), createCard('copas', 11), createCard('espadas', 12)],
        baseSettings
      )
    ).toMatchObject({ type: 'registro', points: 8 });

    const florHand = [
      createCard('espadas', 1),
      createCard('espadas', 5),
      createCard('espadas', 10),
    ];
    expect(detectBestCanto(florHand, baseSettings)).toBeNull();
    expect(
      detectBestCanto(florHand, { ...baseSettings, enableFlor: true })
    ).toMatchObject({ type: 'flor', points: 3 });
  });

  it('resuelve múltiples cantos por jerarquía, carta más alta y orden de mano', () => {
    // Caso A: Ronda vs Patrulla -> solo gana Patrulla
    const declRonda = createPlayerCantoDeclaration({
      seat: 1,
      hand: [createCard('oros', 7), createCard('copas', 7), createCard('bastos', 1)],
      action: 'declare',
      settings: baseSettings,
    });
    const declPatrulla = createPlayerCantoDeclaration({
      seat: 2,
      hand: [createCard('oros', 2), createCard('copas', 3), createCard('bastos', 4)],
      action: 'declare',
      settings: baseSettings,
    });

    const resHierarchy = resolveRoundCantos([declRonda, declPatrulla], 0, '4p');
    expect(resHierarchy.winner?.seat).toBe(2);
    expect(resHierarchy.pointsAwarded).toBe(6);

    // Caso B: Misma jerarquía (Ronda simple), desempata carta más alta (Ronda de 6 > Ronda de 4)
    const ronda4Mano = createPlayerCantoDeclaration({
      seat: 1, // es mano
      hand: [createCard('oros', 4), createCard('copas', 4), createCard('bastos', 1)],
      action: 'declare',
      settings: baseSettings,
    });
    const ronda6Postre = createPlayerCantoDeclaration({
      seat: 0, // repartidor
      hand: [createCard('oros', 6), createCard('copas', 6), createCard('bastos', 1)],
      action: 'declare',
      settings: baseSettings,
    });

    const resHighCard = resolveRoundCantos([ronda4Mano, ronda6Postre], 0, '4p');
    expect(resHighCard.winner?.seat).toBe(0);

    // Caso C: Empate exacto en Ronda de 5 y carta acompañante -> gana quien sea "mano" (asiento 1 con dealer 0)
    const tieSeat2 = createPlayerCantoDeclaration({
      seat: 2,
      hand: [createCard('oros', 5), createCard('copas', 5), createCard('oros', 1)],
      action: 'declare',
      settings: baseSettings,
    });
    const tieSeat1Mano = createPlayerCantoDeclaration({
      seat: 1,
      hand: [createCard('espadas', 5), createCard('bastos', 5), createCard('copas', 1)],
      action: 'declare',
      settings: baseSettings,
    });

    const resHandOrder = resolveRoundCantos([tieSeat2, tieSeat1Mano], 0, '4p');
    expect(resHandOrder.winner?.seat).toBe(1);
  });
});

describe('4. Escaleras 7->10, Caídas (Colores por Valor), Caída Corrida y Limpias', () => {
  const settings = createDefaultRoomSettings('automatic');

  it('recoge en escalera saltando directamente de 7 a 10 y dejando cartas no consecutivas', () => {
    const tableCards = [
      createCard('oros', 5),
      createCard('copas', 6),
      createCard('espadas', 7),
      createCard('bastos', 10),
      createCard('oros', 12),
    ];

    const ladder = computeTableLadder(tableCards, 5);
    expect(ladder.map((c) => c.value)).toEqual([5, 6, 7, 10]);

    const play = resolveCardPlay({
      card: createCard('bastos', 5),
      seat: 0,
      playerId: 'p0',
      tableCards,
      lastPlayedCard: null,
      settings,
      turnNumber: 1,
    });

    expect(play.didCapture).toBe(true);
    expect(play.capturedCards).toHaveLength(5); // 5 jugado + 5,6,7,10
    expect(play.remainingTableCards.map((c) => c.value)).toEqual([12]);
    expect(play.wasCaida).toBe(false);
    expect(play.wasLimpia).toBe(false);
  });

  it('puntúa Caídas por valor (1-7=1pt, 10=2pts, 11=3pts, 12=4pts) con su color visual', () => {
    const cases = [
      { value: 7 as const, expectedPts: 1, expectedColor: 'emerald' },
      { value: 10 as const, expectedPts: 2, expectedColor: 'cyan' },
      { value: 11 as const, expectedPts: 3, expectedColor: 'violet' },
      { value: 12 as const, expectedPts: 4, expectedColor: 'gold' },
    ];

    for (const item of cases) {
      const prevCard = createCard('oros', item.value);
      const keepTableNonEmpty = createCard('bastos', 1);
      const res = resolveCardPlay({
        card: createCard('copas', item.value),
        seat: 1,
        playerId: 'p1',
        tableCards: [keepTableNonEmpty, prevCard],
        lastPlayedCard: {
          card: prevCard,
          seat: 0,
          playerId: 'p0',
          team: 'A',
          wasCapture: false,
          wasCaida: false,
          isOnTable: true,
          caidaStreak: 0,
        },
        settings,
        turnNumber: 2,
      });

      expect(res.wasCaida).toBe(true);
      expect(res.caidaPoints).toBe(item.expectedPts);
      expect(res.wasLimpia).toBe(false);
      expect(res.visualTier).toBe(item.expectedColor);
    }
  });

  it('calcula Limpia (+4 pts), Caída y Limpia (+8 pts con Rey) y Caída Corrida (doble)', () => {
    const loneKing = createCard('oros', 12);

    // Caída de Rey (4) + Limpia (4) = 8 pts -> crimson-fire
    const caidaYLimpia = resolveCardPlay({
      card: createCard('espadas', 12),
      seat: 1,
      playerId: 'p1',
      tableCards: [loneKing],
      lastPlayedCard: {
        card: loneKing,
        seat: 0,
        playerId: 'p0',
        team: 'A',
        wasCapture: false,
        wasCaida: false,
        isOnTable: true,
        caidaStreak: 0,
      },
      settings,
      turnNumber: 3,
    });

    expect(caidaYLimpia.wasCaida).toBe(true);
    expect(caidaYLimpia.wasLimpia).toBe(true);
    expect(caidaYLimpia.totalPointsEarned).toBe(8);
    expect(caidaYLimpia.visualTier).toBe('crimson-fire');

    // Caída Corrida en el turno inmediatamente siguiente con un tercer Rey (doble = 8 pts)
    const caidaCorrida = resolveCardPlay({
      card: createCard('copas', 12),
      seat: 2,
      playerId: 'p2',
      tableCards: [createCard('bastos', 2)],
      lastPlayedCard: caidaYLimpia.nextLastPlayedCard,
      settings,
      turnNumber: 4,
    });

    expect(caidaCorrida.wasCaida).toBe(true);
    expect(caidaCorrida.isCaidaCorrida).toBe(true);
    expect(caidaCorrida.caidaPoints).toBe(8);
    expect(caidaCorrida.visualTier).toBe('crimson-fire');
  });
});

describe('5. Conteo Final del Mazo (Carteo > 20) y Partida Completa de 40 Cartas', () => {
  it('asigna sobrantes de mesa al último equipo en recoger y calcula puntos sobre 20 (empate 20-20 = 0)', () => {
    const deck = createSpanishDeck();
    const resWinA = calculateDeckEndScoring({
      tableCards: deck.slice(0, 3), // 3 sobrantes en mesa
      capturedCards: {
        A: deck.slice(3, 26), // 23 cartas + 3 sobrantes = 26 -> +6 pts
        B: deck.slice(26, 40), // 14 cartas -> 0 pts
        C: [],
      },
      lastCaptureTeam: 'A',
    });

    expect(resWinA.counts).toEqual({ A: 26, B: 14, C: 0 });
    expect(resWinA.bonusPoints).toEqual({ A: 6, B: 0, C: 0 });

    const resTie = calculateDeckEndScoring({
      tableCards: [],
      capturedCards: {
        A: deck.slice(0, 20),
        B: deck.slice(20, 40),
        C: [],
      },
      lastCaptureTeam: 'B',
    });

    expect(resTie.counts).toEqual({ A: 20, B: 20, C: 0 });
    expect(resTie.bonusPoints).toEqual({ A: 0, B: 0, C: 0 });
  });

  it('ejecuta un mazo completo de 40 cartas en modo 3 jugadores (4 repartos exactos y carteo 14/13/13)', () => {
    const deck = createSpanishDeck();
    // Carteo oficial 3 jugadores con repartidor en asiento 0 (Equipo A -> base 14; B y C -> base 13)
    const carteo3p = calculateDeckEndScoring({
      tableCards: [],
      capturedCards: {
        A: deck.slice(0, 16), // 16 - 14 = +2 pts
        B: deck.slice(16, 31), // 15 - 13 = +2 pts
        C: deck.slice(31, 40), // 9 <= 13 = 0 pts
      },
      lastCaptureTeam: 'B',
      mode: '3p',
      dealerSeat: 0,
    });
    expect(carteo3p.counts).toEqual({ A: 16, B: 15, C: 9 });
    expect(carteo3p.bonusPoints).toEqual({ A: 2, B: 2, C: 0 });

    const rng = createSeededRng(3030);
    let state = createInitialMatch({
      mode: '3p',
      dealerSeat: 0,
      settings: { targetScore: 100 },
      rng,
    });

    state = applyEchado(state, { direction: '1-4', rng });
    expect(state.phase).toBe('cantos');
    expect(state.deck).toHaveLength(27); // 40 - 4 mesa - 9 repartidas = 27 (quedan 3 repartos de 9)

    for (let dealRound = 0; dealRound < 4; dealRound += 1) {
      expect(state.phase).toBe('cantos');
      for (let p = 0; p < 3; p += 1) {
        state = applyCantoDeclaration(state, {
          seat: state.cantoTurnSeat,
          action: 'declare',
        });
      }
      expect(state.phase).toBe('playing');

      for (let turn = 0; turn < 9; turn += 1) {
        const seat = state.currentTurnSeat;
        const firstCard = state.hands[seat][0]!;
        state = applyPlayCard(state, { seat, cardId: firstCard.id });
      }
    }

    expect(state.phase).toBe('round_end');
    expect(
      state.capturedCards.A.length +
        state.capturedCards.B.length +
        state.capturedCards.C.length
    ).toBe(40);
  });

  it('ejecuta un mazo completo de 40 cartas en 4 jugadores (3 repartos) conservando todas las cartas', () => {
    const rng = createSeededRng(2026);
    let state = createInitialMatch({
      mode: '4p',
      dealerSeat: 0,
      settings: { targetScore: 100 }, // alto para llegar hasta el conteo final del mazo
      rng,
    });

    state = applyEchado(state, { direction: '1-4', rng });
    expect(state.phase).toBe('cantos');
    expect(state.tableCards).toHaveLength(4);
    expect(state.deck).toHaveLength(24); // 40 - 4 mesa - 12 repartidas = 24

    // 3 repartos de 12 cartas en modo 4p
    for (let dealRound = 0; dealRound < 3; dealRound += 1) {
      expect(state.phase).toBe('cantos');
      for (let p = 0; p < 4; p += 1) {
        state = applyCantoDeclaration(state, {
          seat: state.cantoTurnSeat,
          action: 'declare',
        });
      }
      expect(state.phase).toBe('playing');

      for (let turn = 0; turn < 12; turn += 1) {
        const seat = state.currentTurnSeat;
        const firstCard = state.hands[seat][0]!;
        state = applyPlayCard(state, { seat, cardId: firstCard.id });
      }
    }

    expect(state.phase).toBe('round_end');
    expect(state.tableCards).toHaveLength(0);
    expect(
      state.capturedCards.A.length + state.capturedCards.B.length
    ).toBe(40);

    // Rotación al siguiente mazo
    const nextRound = startNextDeckRound(state, { rng });
    expect(nextRound.phase).toBe('echado');
    expect(nextRound.dealerSeat).toBe(1);
  });
});

describe('6. Modo Manual Tradicional Venezolano (Piedras y Palitos, Robo de Mesa, Cantos a Ciegas, Mariquera y Mal Dan)', () => {
  it('calcula correctamente las tandas de Malas/Buenas en Piedras y Palitos y bloquea cobros excesivos', () => {
    expect(getPiedrasPalitosBreakdown(7)).toEqual({
      totalPoints: 7,
      stage: 'malas',
      stagePoints: 7,
      palitos: 1,
      piedras: 2,
    });
    expect(getPiedrasPalitosBreakdown(19)).toEqual({
      totalPoints: 19,
      stage: 'buenas',
      stagePoints: 7,
      palitos: 1,
      piedras: 2,
    });

    // Preparar mazo donde el echado 1-4 acierta el 1 y el 2 (+3 puntos pendientes para Equipo B, asiento 1)
    const rest = createSpanishDeck().filter(
      (c) =>
        c.id !== 'oros-1' &&
        c.id !== 'copas-2' &&
        c.id !== 'espadas-10' &&
        c.id !== 'bastos-11'
    );
    const customDeck: Card[] = [
      createCard('oros', 1),
      createCard('copas', 2),
      createCard('espadas', 10),
      createCard('bastos', 11),
      ...rest,
    ];

    let state = createInitialMatch({
      mode: '2p',
      dealerSeat: 0,
      settings: { playStyle: 'manual' },
      customDeck,
    });

    state = applyEchado(state, { direction: '1-4' });
    // En Modo Manual NO se suman automáticamente al marcador
    expect(state.scores.B).toBe(0);

    // Intentar agarrar 4 piedras cuando solo ganó 3 -> rechazado por overclaim
    const badClaim = applyManualClaimPiedras(state, 1, 4);
    expect(badClaim.ok).toBe(false);
    if (!badClaim.ok) {
      expect(badClaim.error).toBe('overclaim');
      expect(badClaim.availablePoints).toBe(3);
    }

    // Tomar sus 3 piedras legítimas de la mesa -> actualiza marcador
    const validClaim = applyManualClaimPiedras(state, 1, 3);
    expect(validClaim.ok).toBe(true);
    if (validClaim.ok) {
      state = validClaim.state;
      expect(state.scores.B).toBe(3);
    }
  });

  it('valida cantos a ciegas en Modo Manual: faroles no suman, jerarquía anula menor y Mariquera mata partida', () => {
    const usedIds = new Set([
      'oros-7',
      'copas-10',
      'espadas-11',
      'bastos-12',
      // Mano asiento 1 (mano): tiene Ronda de 4, pero miente cantando Patrulla
      'oros-4',
      'copas-4',
      'bastos-1',
      // Mano asiento 0 (dealer): tiene Ronda de 5 y la canta de verdad
      'oros-5',
      'copas-5',
      'bastos-2',
    ]);
    const rest = createSpanishDeck().filter((c) => !usedIds.has(c.id));

    const customDeck: Card[] = [
      createCard('oros', 7),
      createCard('copas', 10),
      createCard('espadas', 11),
      createCard('bastos', 12),
      createCard('oros', 4),
      createCard('copas', 4),
      createCard('bastos', 1),
      createCard('oros', 5),
      createCard('copas', 5),
      createCard('bastos', 2),
      ...rest,
    ];

    let state = createInitialMatch({
      mode: '2p',
      dealerSeat: 0,
      settings: { playStyle: 'manual' },
      customDeck,
    });
    state = applyEchado(state, { direction: '1-4' });

    // Asiento 1 miente diciendo que tiene Patrulla -> no es válido, no suma
    state = applyCantoDeclaration(state, {
      seat: 1,
      action: 'declare',
      declaredType: 'patrulla',
    });
    // Asiento 0 canta simplemente "Ronda" al inicio del reparto (sin revelar número)
    state = applyCantoDeclaration(state, {
      seat: 0,
      action: 'declare',
      declaredType: 'ronda',
    });

    // Al iniciar 'playing', la vista pública anuncia quién cantó qué familia para que puedan contar cartas,
    // pero oculta números, puntajes y validez hasta que se jueguen las 3 cartas del reparto:
    expect(state.phase).toBe('playing');
    const publicCantos = getPublicRoundCantos(state);
    expect(publicCantos).toEqual([
      {
        seat: 1,
        team: 'B',
        action: 'declare',
        spokenFamily: 'patrulla',
        revealedType: null,
        revealedHighCard: null,
        revealedPoints: null,
        revealedIsValid: null,
      },
      {
        seat: 0,
        team: 'A',
        action: 'declare',
        spokenFamily: 'ronda',
        revealedType: null,
        revealedHighCard: null,
        revealedPoints: null,
        revealedIsValid: null,
      },
    ]);

    // Intentar cantar una vez iniciada la ronda de juego ('playing') está bloqueado
    expect(() =>
      applyCantoDeclaration(state, {
        seat: 1,
        action: 'declare',
        declaredType: 'ronda',
      })
    ).toThrow();

    // Se juegan las 3 cartas de cada jugador en ese reparto
    for (let i = 0; i < 6; i += 1) {
      const turnSeat = state.currentTurnSeat;
      const card = state.hands[turnSeat][0]!;
      state = applyPlayCard(state, { seat: turnSeat, cardId: card.id });
    }

    // Al terminar las 3 cartas del reparto:
    // 1) El nuevo reparto entra obligatoriamente en fase 'cantos' (dealNumber = 2)
    expect(state.phase).toBe('cantos');
    expect(state.dealNumber).toBe(2);
    // 2) El farol de Patrulla valió 0 y la Ronda real de Asiento 0 otorgó +1 piedra reclamable al Equipo A
    const claimCantoStone = applyManualClaimPiedras(state, 0, 1);
    expect(claimCantoStone.ok).toBe(true);

    // Ahora probamos el canto mata-partida "¡Mariquera!" con 3 cartas iguales reales
    const mariqueraIds = new Set([
      'oros-7',
      'copas-10',
      'espadas-11',
      'bastos-12',
      'oros-3',
      'copas-3',
      'espadas-3',
      'oros-1',
      'copas-11',
      'espadas-12',
    ]);
    const mariqueraDeck: Card[] = [
      createCard('oros', 7),
      createCard('copas', 10),
      createCard('espadas', 11),
      createCard('bastos', 12),
      createCard('oros', 3),
      createCard('copas', 3),
      createCard('espadas', 3), // Asiento 1 tiene Mariquera
      createCard('oros', 1),
      createCard('copas', 11),
      createCard('espadas', 12), // Asiento 0 tiene Registro (8 pts), pero Mariquera mata partida
      ...createSpanishDeck().filter((c) => !mariqueraIds.has(c.id)),
    ];

    let mState = createInitialMatch({
      mode: '2p',
      dealerSeat: 0,
      settings: { playStyle: 'manual', enableMariquera: true },
      customDeck: mariqueraDeck,
    });
    mState = applyEchado(mState, { direction: '1-4' });
    mState = applyCantoDeclaration(mState, {
      seat: 1,
      action: 'declare',
      declaredType: 'mariquera',
    });
    mState = applyCantoDeclaration(mState, {
      seat: 0,
      action: 'declare',
      declaredType: 'registro',
    });

    expect(mState.phase).toBe('game_over');
    expect(mState.winnerTeam).toBe('B');
    expect(mState.scores.B).toBe(24);
  });

  it('permite robar la carta de la mesa si el jugador que recogió olvidó llevarse toda la escalera', () => {
    const usedIds = new Set([
      'oros-5',
      'copas-6',
      'espadas-7',
      'bastos-12',
      'bastos-5',
      'oros-1',
      'copas-1',
      'oros-2',
      'copas-2',
      'oros-3',
    ]);
    const customDeck: Card[] = [
      // Mesa: 5, 6, 7, 12
      createCard('oros', 5),
      createCard('copas', 6),
      createCard('espadas', 7),
      createCard('bastos', 12),
      // Mano asiento 1: tiene bastos-5
      createCard('bastos', 5),
      createCard('oros', 1),
      createCard('oros', 2),
      // Mano asiento 0
      createCard('copas', 1),
      createCard('copas', 2),
      createCard('oros', 3),
      ...createSpanishDeck().filter((c) => !usedIds.has(c.id)),
    ];

    let state = createInitialMatch({
      mode: '2p',
      dealerSeat: 0,
      settings: { playStyle: 'manual' },
      customDeck,
    });
    state = applyEchado(state, { direction: '1-4' });
    state = applyCantoDeclaration(state, { seat: 1, action: 'pass' });
    state = applyCantoDeclaration(state, { seat: 0, action: 'pass' });

    // Asiento 1 juega bastos-5, pero en Modo Manual solo selecciona recoger oros-5 y copas-6, ¡olvidando espadas-7!
    state = applyPlayCard(state, {
      seat: 1,
      cardId: 'bastos-5',
      manualSelectedTableCardIds: ['oros-5', 'copas-6'],
    });

    expect(state.tableCards.map((c) => c.id)).toEqual([
      'espadas-7',
      'bastos-12',
    ]);
    expect(state.manual.forgottenTableCards.map((f) => f.card.id)).toEqual([
      'espadas-7',
    ]);

    // El rival (asiento 0, Equipo A) ve que dejaron el 7 olvidado y se lo roba de la mesa!
    const stealRes = applyStealForgottenCards(state, 0);
    expect(stealRes.ok).toBe(true);
    expect(stealRes.stolenCards.map((c) => c.id)).toEqual(['espadas-7']);
    expect(stealRes.state.capturedCards.A.map((c) => c.id)).toEqual([
      'espadas-7',
    ]);
    expect(stealRes.state.tableCards.map((c) => c.id)).toEqual(['bastos-12']);
  });

  it('permite cantar "¡Mal dan!" en Modo Manual ante cartas repetidas en el echado o Mal Echada', () => {
    const dupIds = new Set(['oros-6', 'copas-6', 'espadas-10', 'bastos-11']);
    const dupDeck: Card[] = [
      createCard('oros', 6),
      createCard('copas', 6), // repetida en el echado crudo
      createCard('espadas', 10),
      createCard('bastos', 11),
      ...createSpanishDeck().filter((c) => !dupIds.has(c.id)),
    ];

    let state = createInitialMatch({
      mode: '2p',
      dealerSeat: 0,
      settings: { playStyle: 'manual' },
      customDeck: dupDeck,
    });

    state = applyEchado(state, {
      direction: '1-4',
      preserveRawDuplicatesInManual: true,
    });
    expect(state.manual.echadoHasUnclaimedDuplicates).toBe(true);

    // Asiento 1 canta "¡Mal dan!", re-hace el echado sin duplicados y gana 1 piedra para cobrar
    state = applyClaimMalDan(state, 1, createSeededRng(99));
    expect(state.manual.echadoHasUnclaimedDuplicates).toBe(false);
    expect(new Set(state.tableCards.map((c) => c.value)).size).toBe(4);

    const claim = applyManualClaimPiedras(state, 1, 1);
    expect(claim.ok).toBe(true);
    if (claim.ok) {
      expect(claim.state.scores.B).toBe(1);
    }
  });

  it('protege el conteo de cartas en Modo Automático: anuncia "Ronda" al inicio sin delatar Ronda de Rey (+4) hasta jugar las 3 cartas', () => {
    const usedIds = new Set([
      'oros-1',
      'copas-2',
      'espadas-3',
      'bastos-4',
      // Asiento 1 (mano, Equipo B): Ronda de Rey (12-12 -> 4 pts)
      'oros-12',
      'copas-12',
      'bastos-6',
      // Asiento 0 (dealer, Equipo A): sin canto
      'oros-5',
      'copas-7',
      'espadas-10',
    ]);
    const customDeck: Card[] = [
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

    let state = createInitialMatch({
      mode: '2p',
      dealerSeat: 0,
      settings: { playStyle: 'automatic' },
      customDeck,
    });

    state = applyEchado(state, { direction: '4-1' }); // 0 coincidencias + 1 mal echada = 1 pt Equipo B
    const scoreAfterEchado = state.scores.B;

    // Al inicio del reparto 1: Asiento 1 canta su canto disponible y Asiento 0 pasa
    state = applyCantoDeclaration(state, { seat: 1, action: 'declare' });
    state = applyCantoDeclaration(state, { seat: 0, action: 'pass' });

    // Público al inicio del reparto: solo se sabe que Asiento 1 cantó "ronda" (no dice que es de 12 ni suma +4 aún)
    expect(getPublicRoundCantos(state)[0]).toMatchObject({
      seat: 1,
      spokenFamily: 'ronda',
      revealedType: null,
      revealedHighCard: null,
      revealedPoints: null,
    });
    expect(state.scores.B).toBe(scoreAfterEchado);

    // Se juegan las 3 cartas de cada jugador (evitando caídas para aislar los +4 pts del canto)
    const playOrder: [0 | 1, Card['id']][] = [
      [1, 'bastos-6'],
      [0, 'oros-5'],
      [1, 'oros-12'],
      [0, 'copas-7'],
      [1, 'copas-12'], // cae o recoge? copas-7 fue la anterior, oros-12 estaba en mesa -> recoge oros-12 sin caída!
      [0, 'espadas-10'],
    ];
    for (const [seat, cardId] of playOrder) {
      state = applyPlayCard(state, { seat, cardId });
    }

    // Al concluir las 3 cartas del reparto 1: se liquidan los +4 pts de la Ronda de Rey y el reparto 2 abre en 'cantos'
    expect(state.scores.B).toBe(scoreAfterEchado + 4);
    expect(state.phase).toBe('cantos');
    expect(state.dealNumber).toBe(2);
  });

  it('no permite saltarse un canto en Modo Automático cuando el jugador sí tiene canto en su mano', () => {
    const autoSettings = createDefaultRoomSettings('automatic');
    const decl = createPlayerCantoDeclaration({
      seat: 1,
      hand: [
        createCard('oros', 6),
        createCard('copas', 7),
        createCard('espadas', 10),
      ],
      action: 'pass',
      settings: autoSettings,
    });

    expect(decl.action).toBe('declare');
    expect(decl.spokenFamily).toBe('patrulla');
    expect(decl.isValid).toBe(true);
    expect(decl.evaluatedCanto?.points).toBe(6);
  });
});
