export const SUITS = ['oros', 'copas', 'espadas', 'bastos'] as const;
export type Suit = (typeof SUITS)[number];

export const CARD_VALUES = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12] as const;
export type CardValue = (typeof CARD_VALUES)[number];

export type CardId = `${Suit}-${CardValue}`;

export interface Card {
  readonly id: CardId;
  readonly suit: Suit;
  readonly value: CardValue;
}

export const PLAYER_MODES = ['2p', '3p', '4p'] as const;
export type PlayerCountMode = (typeof PLAYER_MODES)[number];

export const PLAY_STYLES = ['automatic', 'manual'] as const;
export type PlayStyleMode = (typeof PLAY_STYLES)[number];

export const TEAMS = ['A', 'B', 'C'] as const;
export type TeamId = (typeof TEAMS)[number];

export type SeatIndex = 0 | 1 | 2 | 3;

export const ECHADO_DIRECTIONS = ['1-4', '4-1'] as const;
export type EchadoDirection = (typeof ECHADO_DIRECTIONS)[number];

export const GAME_PHASES = [
  'echado',
  'cantos',
  'playing',
  'round_end',
  'game_over',
] as const;
export type GamePhase = (typeof GAME_PHASES)[number];

/**
 * Paleta cromática según el valor e impacto de la caída:
 * - emerald: 1 pt (cartas 1 al 7)
 * - cyan: 2 pts (Sota / 10)
 * - violet: 3 pts (Caballo / 11)
 * - gold: 4 pts (Rey / 12)
 * - crimson-fire: >= 5 pts (Caída Corrida, Caída y Limpia o Mariquera)
 */
export const CAIDA_VISUAL_TIERS = [
  'emerald',
  'cyan',
  'violet',
  'gold',
  'crimson-fire',
] as const;
export type CaidaVisualTier = (typeof CAIDA_VISUAL_TIERS)[number];

export const CANTO_TYPES = [
  'ronda_simple',
  'ronda_10',
  'ronda_11',
  'ronda_12',
  'flor',
  'tricia',
  'patrulla',
  'vigia',
  'registro',
  'mariquera',
] as const;
export type CantoType = (typeof CANTO_TYPES)[number];

/**
 * Familia pública que se anuncia en voz alta al inicio de cada reparto de 3 cartas.
 * Nota clave para contadores de cartas: al inicio del reparto se canta "¡Ronda!" (sin revelar
 * si es del 1-7, Sota, Caballo o Rey, ni qué número compone la Patrulla o Vigía).
 */
export const SPOKEN_CANTO_FAMILIES = [
  'ronda',
  'flor',
  'tricia',
  'patrulla',
  'vigia',
  'registro',
  'mariquera',
] as const;
export type SpokenCantoFamily = (typeof SPOKEN_CANTO_FAMILIES)[number];

/** Entrada aceptada al declarar un canto (acepta familia hablada como 'ronda' o tipo específico) */
export type DeclarableCantoInput = CantoType | SpokenCantoFamily;

export interface PublicCantoAnnouncement {
  readonly seat: SeatIndex;
  readonly team: TeamId;
  readonly action: 'pass' | 'declare';
  readonly spokenFamily: SpokenCantoFamily | null;
  /** Solo se expone cuando termina la mano de 3 cartas (o si la sala desactiva ocultamiento) */
  readonly revealedType: CantoType | null;
  readonly revealedHighCard: CardValue | null;
  readonly revealedPoints: number | null;
  readonly revealedIsValid: boolean | null;
}

export interface RoomSettings {
  readonly playStyle: PlayStyleMode;
  readonly targetScore: number;
  readonly instantWinAtTarget: boolean;
  readonly enableFlor: boolean;
  readonly florPoints: number;
  readonly florBeatsTricia: boolean;
  readonly enableMariquera: boolean;
  readonly enableCaidaCorrida: boolean;
  readonly enableMalDanBonus: boolean;
  /**
   * Si es true (por defecto), todos cantan obligatoriamente al inicio de cada reparto de 3 cartas,
   * pero el valor exacto del canto (ej. si la Ronda era de 12 = 4 pts o quién ganó un empate de Rondas)
   * se liquida al terminar de lanzar las 3 cartas de ese reparto para no delatar las cartas en mano
   * a quienes cuentan cartas. (Mariquera mata-partida sí cierra de inmediato).
   */
  readonly concealCantoRankUntilDealEnd: boolean;
  readonly turnTimeoutSeconds: number | null;
}

export interface DetectedCanto {
  readonly type: CantoType;
  readonly points: number;
  readonly hierarchyRank: number;
  readonly highCardValue: CardValue;
  readonly secondaryCardValue: CardValue;
  readonly killsMatch: boolean;
  readonly label: string;
}

export interface PlayerCantoDeclaration {
  readonly seat: SeatIndex;
  readonly team: TeamId;
  readonly action: 'pass' | 'declare';
  /** Familia anunciada públicamente en voz alta al inicio del reparto (ej. 'ronda', 'patrulla') */
  readonly spokenFamily: SpokenCantoFamily | null;
  /** Canto específico evaluado o declarado */
  readonly declaredType: CantoType | null;
  /** Si el canto declarado es realmente válido con las 3 cartas de su mano */
  readonly isValid: boolean;
  /** Detalle evaluado si el canto es válido (secreto en servidor hasta liquidar las 3 cartas) */
  readonly evaluatedCanto: DetectedCanto | null;
}

export interface CantoResolutionResult {
  readonly declarations: readonly PlayerCantoDeclaration[];
  readonly winner: PlayerCantoDeclaration | null;
  readonly pointsAwarded: number;
  readonly killsMatch: boolean;
}

export interface EchadoMatchDetail {
  readonly position: 1 | 2 | 3 | 4;
  readonly expectedValue: 1 | 2 | 3 | 4;
  readonly card: Card;
  readonly matched: boolean;
  readonly points: number;
}

export interface EchadoResult {
  readonly direction: EchadoDirection;
  readonly tableCards: readonly Card[];
  readonly remainingDeck: readonly Card[];
  readonly matches: readonly EchadoMatchDetail[];
  readonly matchedPoints: number;
  readonly isMalEchada: boolean;
  readonly malDanBonusPoints: number;
  readonly hasDuplicateValues: boolean;
  readonly awardedTeam: TeamId;
  readonly totalPointsEarned: number;
}

export interface LastPlayedCardInfo {
  readonly card: Card;
  readonly seat: SeatIndex;
  readonly playerId: string;
  readonly team: TeamId;
  readonly wasCapture: boolean;
  readonly wasCaida: boolean;
  readonly isOnTable: boolean;
  readonly caidaStreak: number;
}

export interface ForgottenCardEntry {
  readonly card: Card;
  readonly leftBySeat: SeatIndex;
  readonly leftByTeam: TeamId;
  readonly turnNumber: number;
}

export type PointAwardReason =
  | 'echado'
  | 'mal_dan'
  | 'canto'
  | 'caida'
  | 'limpia'
  | 'caida_y_limpia'
  | 'carteo';

export interface PendingPointAward {
  readonly id: string;
  readonly team: TeamId;
  readonly points: number;
  readonly remainingPoints: number;
  readonly reason: PointAwardReason;
  readonly createdAtTurn: number;
  readonly expiresAfterTurn: number | null;
}

export interface PiedrasPalitosTeamBreakdown {
  readonly totalPoints: number;
  readonly stage: 'malas' | 'buenas';
  readonly stagePoints: number;
  readonly palitos: number;
  readonly piedras: number;
}

export interface ManualModeState {
  readonly unclaimedAwards: readonly PendingPointAward[];
  readonly forgottenTableCards: readonly ForgottenCardEntry[];
  readonly echadoHasUnclaimedDuplicates: boolean;
  readonly malDanAvailableForTeam: TeamId | null;
  readonly potRemainingPiedras: number;
}

export type GameEvent =
  | {
      readonly type: 'echado_completed';
      readonly direction: EchadoDirection;
      readonly points: number;
      readonly team: TeamId;
      readonly isMalEchada: boolean;
    }
  | {
      readonly type: 'cantos_announced';
      readonly announcements: readonly PublicCantoAnnouncement[];
    }
  | {
      readonly type: 'canto_resolved';
      readonly winnerSeat: SeatIndex | null;
      readonly winnerTeam: TeamId | null;
      readonly cantoType: CantoType | null;
      readonly points: number;
      readonly killsMatch: boolean;
    }
  | {
      readonly type: 'card_played';
      readonly seat: SeatIndex;
      readonly team: TeamId;
      readonly card: Card;
      readonly capturedCards: readonly Card[];
      readonly wasCaida: boolean;
      readonly isCaidaCorrida: boolean;
      readonly wasLimpia: boolean;
      readonly points: number;
      readonly visualTier: CaidaVisualTier | null;
    }
  | {
      readonly type: 'piedras_claimed';
      readonly seat: SeatIndex;
      readonly team: TeamId;
      readonly pointsClaimed: number;
    }
  | {
      readonly type: 'forgotten_cards_stolen';
      readonly stealerSeat: SeatIndex;
      readonly stealerTeam: TeamId;
      readonly stolenCards: readonly Card[];
    }
  | {
      readonly type: 'mal_dan_claimed';
      readonly claimerSeat: SeatIndex;
      readonly claimerTeam: TeamId;
      readonly kind: 'duplicate_echado' | 'mal_echada';
      readonly points: number;
    }
  | {
      readonly type: 'deck_counted';
      readonly counts: Record<TeamId, number>;
      readonly bonusPoints: Record<TeamId, number>;
      readonly lastCaptureTeam: TeamId | null;
    }
  | {
      readonly type: 'game_won';
      readonly winnerTeam: TeamId;
      readonly reason: 'target_reached' | 'mariquera' | 'round_end_lead';
    };

export interface PlayerSeatInfo {
  readonly seat: SeatIndex;
  readonly playerId: string;
  readonly team: TeamId;
}

export interface MatchState {
  readonly mode: PlayerCountMode;
  readonly settings: RoomSettings;
  readonly players: readonly PlayerSeatInfo[];
  readonly phase: GamePhase;
  readonly dealerSeat: SeatIndex;
  readonly currentTurnSeat: SeatIndex;
  readonly turnNumber: number;
  readonly deck: readonly Card[];
  readonly tableCards: readonly Card[];
  readonly hands: Readonly<Record<SeatIndex, readonly Card[]>>;
  readonly capturedCards: Readonly<Record<TeamId, readonly Card[]>>;
  readonly lastCaptureTeam: TeamId | null;
  readonly lastPlayedCard: LastPlayedCardInfo | null;
  readonly scores: Readonly<Record<TeamId, number>>;
  /** Número de reparto actual dentro del mazo (1..6 en 2p, 1..3 en 4p) */
  readonly dealNumber: number;
  readonly roundCantos: readonly PlayerCantoDeclaration[];
  /** Indica si los puntos del canto de este reparto ya fueron liquidados */
  readonly roundCantosSettled: boolean;
  readonly cantoTurnSeat: SeatIndex;
  readonly winnerTeam: TeamId | null;
  readonly manual: ManualModeState;
  readonly lastEvent: GameEvent | null;
}
