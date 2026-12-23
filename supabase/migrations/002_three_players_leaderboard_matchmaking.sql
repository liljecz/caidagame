-- ============================================================================
-- Migración 002: Modo 3 Jugadores (Equipo C), Matchmaking Público y Ranking
-- ============================================================================

-- 1. Permitir modo '3p' y salas públicas en `public.rooms`
ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_mode_check;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_mode_check CHECK (mode IN ('2p', '3p', '4p'));

ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_rooms_public_waiting
  ON public.rooms(status, is_public, mode);

-- 2. Permitir equipo 'C' (tercer jugador individual en modo 3p)
ALTER TABLE public.room_players DROP CONSTRAINT IF EXISTS room_players_team_check;
ALTER TABLE public.room_players
  ADD CONSTRAINT room_players_team_check CHECK (team IN ('A', 'B', 'C'));

ALTER TABLE public.game_state DROP CONSTRAINT IF EXISTS game_state_last_capture_team_check;
ALTER TABLE public.game_state
  ADD CONSTRAINT game_state_last_capture_team_check CHECK (last_capture_team IN ('A', 'B', 'C'));

ALTER TABLE public.game_state DROP CONSTRAINT IF EXISTS game_state_winner_team_check;
ALTER TABLE public.game_state
  ADD CONSTRAINT game_state_winner_team_check CHECK (winner_team IN ('A', 'B', 'C'));

-- 3. Tabla de Puntaje / Ranking Global por Jugadores
CREATE TABLE IF NOT EXISTS public.player_stats (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL CHECK (char_length(btrim(nickname)) BETWEEN 1 AND 24),
  matches_played INTEGER NOT NULL DEFAULT 0,
  matches_won INTEGER NOT NULL DEFAULT 0,
  total_points_scored INTEGER NOT NULL DEFAULT 0,
  rating INTEGER NOT NULL DEFAULT 1000,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_stats_ranking
  ON public.player_stats(rating DESC, matches_won DESC, total_points_scored DESC);

DROP TRIGGER IF EXISTS trg_player_stats_updated_at ON public.player_stats;
CREATE TRIGGER trg_player_stats_updated_at
  BEFORE UPDATE ON public.player_stats
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.player_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "player_stats_public_read" ON public.player_stats;
CREATE POLICY "player_stats_public_read"
  ON public.player_stats
  FOR SELECT
  USING (true);
