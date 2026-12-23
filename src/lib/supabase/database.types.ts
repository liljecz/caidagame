import type {
  Card,
  CardId,
  GameEvent,
  GamePhase,
  LastPlayedCardInfo,
  ManualModeState,
  PlayerCantoDeclaration,
  PlayerCountMode,
  PublicCantoAnnouncement,
  RoomSettings,
  SeatIndex,
  TeamId,
} from '@/lib/game-engine';

export type RoomStatus = 'waiting' | 'playing' | 'finished';

/**
 * Vista pública segura del Modo Manual Tradicional que viaja en `game_state.manual_public_state`.
 * Expone cuántas piedras quedan en el pozo, qué cartas están marcadas como olvidadas/robables en mesa
 * y cuánto crédito de piedras tiene disponible cada equipo para reclamar, sin revelar manos ni mazo.
 */
export interface ManualPublicState {
  readonly potRemainingPiedras: number;
  readonly forgottenCardIds: readonly CardId[];
  readonly echadoHasUnclaimedDuplicates: boolean;
  readonly malDanAvailableForTeam: TeamId | null;
  readonly unclaimedPointsByTeam: Readonly<Record<TeamId, number>>;
}

export type RoomRow = {
  id: string;
  code: string;
  host_id: string;
  mode: PlayerCountMode;
  status: RoomStatus;
  is_public?: boolean;
  settings: RoomSettings;
  created_at: string;
  updated_at: string;
};

export type PlayerStatsRow = {
  user_id: string;
  nickname: string;
  matches_played: number;
  matches_won: number;
  total_points_scored: number;
  rating: number;
  updated_at: string;
};

export type RoomPlayerRow = {
  id: string;
  room_id: string;
  user_id: string;
  nickname: string;
  seat: SeatIndex;
  team: TeamId;
  is_ready: boolean;
  connected: boolean;
  joined_at: string;
};

export type GameStateRow = {
  room_id: string;
  phase: GamePhase;
  deal_number: number;
  turn_number: number;
  table_cards: readonly Card[];
  last_played_card: LastPlayedCardInfo | null;
  current_turn_seat: SeatIndex;
  canto_turn_seat: SeatIndex;
  dealer_seat: SeatIndex;
  scores: Record<TeamId, number>;
  captured_counts: Record<TeamId, number>;
  last_capture_team: TeamId | null;
  deck_remaining_count: number;
  round_cantos: readonly PublicCantoAnnouncement[];
  round_cantos_settled: boolean;
  manual_public_state: ManualPublicState;
  winner_team: TeamId | null;
  last_event: GameEvent | null;
  turn_started_at: string;
  updated_at: string;
};

export type PlayerHandRow = {
  id: string;
  room_id: string;
  user_id: string;
  seat: SeatIndex;
  cards: readonly Card[];
  updated_at: string;
};

export type MatchSecretsRow = {
  room_id: string;
  deck: readonly Card[];
  captured_cards: Record<TeamId, readonly Card[]>;
  secret_round_cantos: readonly PlayerCantoDeclaration[];
  manual_secret_state: ManualModeState;
  updated_at: string;
};

export type BroadcastReactionType =
  | 'fuego'
  | 'arepa'
  | 'zapato'
  | 'risa'
  | 'aplauso'
  | 'mal_dan';

export type RoomBroadcastPayload =
  | {
      readonly kind: 'game_event';
      readonly event: GameEvent;
      readonly timestamp: string;
    }
  | {
      readonly kind: 'reaction';
      readonly seat: SeatIndex;
      readonly nickname: string;
      readonly reaction: BroadcastReactionType;
      readonly timestamp: string;
    }
  | {
      readonly kind: 'room_closed';
      readonly reason: 'host_closed' | 'inactivity_timeout';
      readonly timestamp: string;
    };

/**
 * Definición tipada compatible con `@supabase/supabase-js` v2.49+ y `@supabase/ssr`.
 */
export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '12';
  };
  public: {
    Tables: {
      rooms: {
        Row: RoomRow;
        Insert: Omit<RoomRow, 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<RoomRow, 'id' | 'created_at'>>;
        Relationships: [];
      };
      room_players: {
        Row: RoomPlayerRow;
        Insert: Omit<RoomPlayerRow, 'id' | 'joined_at'> & {
          id?: string;
          joined_at?: string;
        };
        Update: Partial<Omit<RoomPlayerRow, 'id' | 'joined_at'>>;
        Relationships: [];
      };
      game_state: {
        Row: GameStateRow;
        Insert: Omit<GameStateRow, 'turn_started_at' | 'updated_at'> & {
          turn_started_at?: string;
          updated_at?: string;
        };
        Update: Partial<GameStateRow>;
        Relationships: [];
      };
      player_hands: {
        Row: PlayerHandRow;
        Insert: Omit<PlayerHandRow, 'id' | 'updated_at'> & {
          id?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<PlayerHandRow, 'id'>>;
        Relationships: [];
      };
      match_secrets: {
        Row: MatchSecretsRow;
        Insert: Omit<MatchSecretsRow, 'updated_at'> & {
          updated_at?: string;
        };
        Update: Partial<MatchSecretsRow>;
        Relationships: [];
      };
      player_stats: {
        Row: PlayerStatsRow;
        Insert: Omit<PlayerStatsRow, 'updated_at'> & {
          updated_at?: string;
        };
        Update: Partial<PlayerStatsRow>;
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_room_member: {
        Args: { target_room_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
