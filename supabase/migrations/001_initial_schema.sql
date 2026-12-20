-- ============================================================================
-- Caída Venezolana Online — Esquema Inicial + Seguridad Antitrampas (RLS)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABLAS PRINCIPALES
-- ----------------------------------------------------------------------------

-- Salas de juego
CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(8) UNIQUE NOT NULL CHECK (code ~ '^[A-Z0-9]{4,8}$'),
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('2p', '4p')),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'playing', 'finished')),
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rooms_code ON public.rooms(code);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON public.rooms(status);

-- Jugadores sentados en cada sala (0..1 en 2p; 0..3 cruzados A/B en 4p)
CREATE TABLE IF NOT EXISTS public.room_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL CHECK (char_length(btrim(nickname)) BETWEEN 1 AND 24),
  seat SMALLINT NOT NULL CHECK (seat BETWEEN 0 AND 3),
  team TEXT NOT NULL CHECK (team IN ('A', 'B')),
  is_ready BOOLEAN NOT NULL DEFAULT FALSE,
  connected BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, user_id),
  UNIQUE (room_id, seat)
);

CREATE INDEX IF NOT EXISTS idx_room_players_room_user
  ON public.room_players(room_id, user_id);

-- Estado público de la mesa (visible únicamente para miembros de la sala)
-- NUNCA contiene el mazo, las manos privadas ni valores ocultos de cantos sin liquidar.
CREATE TABLE IF NOT EXISTS public.game_state (
  room_id UUID PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  phase TEXT NOT NULL CHECK (phase IN ('echado', 'cantos', 'playing', 'round_end', 'game_over')),
  deal_number SMALLINT NOT NULL DEFAULT 0,
  turn_number INTEGER NOT NULL DEFAULT 0,
  table_cards JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_played_card JSONB,
  current_turn_seat SMALLINT NOT NULL CHECK (current_turn_seat BETWEEN 0 AND 3),
  canto_turn_seat SMALLINT NOT NULL CHECK (canto_turn_seat BETWEEN 0 AND 3),
  dealer_seat SMALLINT NOT NULL CHECK (dealer_seat BETWEEN 0 AND 3),
  scores JSONB NOT NULL DEFAULT '{"A": 0, "B": 0}'::jsonb,
  captured_counts JSONB NOT NULL DEFAULT '{"A": 0, "B": 0}'::jsonb,
  last_capture_team TEXT CHECK (last_capture_team IN ('A', 'B')),
  deck_remaining_count SMALLINT NOT NULL DEFAULT 40 CHECK (deck_remaining_count BETWEEN 0 AND 40),
  round_cantos JSONB NOT NULL DEFAULT '[]'::jsonb,
  round_cantos_settled BOOLEAN NOT NULL DEFAULT FALSE,
  manual_public_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  winner_team TEXT CHECK (winner_team IN ('A', 'B')),
  last_event JSONB,
  turn_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Manos privadas de cada jugador (3 cartas como máximo)
CREATE TABLE IF NOT EXISTS public.player_hands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seat SMALLINT NOT NULL CHECK (seat BETWEEN 0 AND 3),
  cards JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, user_id),
  UNIQUE (room_id, seat)
);

CREATE INDEX IF NOT EXISTS idx_player_hands_room_user
  ON public.player_hands(room_id, user_id);

-- Secretos exclusivos del servidor (mazo restante, cartas capturadas exactas y cantos secretos)
-- Sin NINGÚN acceso desde el cliente (solo SUPABASE_SERVICE_ROLE_KEY en el servidor).
CREATE TABLE IF NOT EXISTS public.match_secrets (
  room_id UUID PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  deck JSONB NOT NULL DEFAULT '[]'::jsonb,
  captured_cards JSONB NOT NULL DEFAULT '{"A": [], "B": []}'::jsonb,
  secret_round_cantos JSONB NOT NULL DEFAULT '[]'::jsonb,
  manual_secret_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. TRIGGERS DE UPDATED_AT
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rooms_updated_at ON public.rooms;
CREATE TRIGGER trg_rooms_updated_at
  BEFORE UPDATE ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_game_state_updated_at ON public.game_state;
CREATE TRIGGER trg_game_state_updated_at
  BEFORE UPDATE ON public.game_state
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_player_hands_updated_at ON public.player_hands;
CREATE TRIGGER trg_player_hands_updated_at
  BEFORE UPDATE ON public.player_hands
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_match_secrets_updated_at ON public.match_secrets;
CREATE TRIGGER trg_match_secrets_updated_at
  BEFORE UPDATE ON public.match_secrets
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- 3. FUNCIÓN HELPER SECURITY DEFINER (Evita recursión infinita en RLS)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_room_member(target_room_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.room_players
    WHERE room_id = target_room_id
      AND user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_room_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_room_member(UUID) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS ESTRICTO — CERO ESCRITURAS DESDE EL CLIENTE)
-- ----------------------------------------------------------------------------

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_hands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_secrets ENABLE ROW LEVEL SECURITY;

-- Defensa en profundidad: revocar privilegios de tabla sobre match_secrets a clientes
REVOKE ALL ON public.match_secrets FROM anon, authenticated;

-- Políticas de lectura (SELECT) para `rooms`:
-- Un usuario autenticado (incluyendo Anonymous Auth) puede leer salas donde participa
-- o salas en estado 'waiting' para previsualizar antes de unirse por código/link.
DROP POLICY IF EXISTS "rooms_select_members_or_waiting" ON public.rooms;
CREATE POLICY "rooms_select_members_or_waiting"
  ON public.rooms
  FOR SELECT
  TO authenticated
  USING (
    status = 'waiting'
    OR public.is_room_member(id)
  );

-- Políticas de lectura (SELECT) para `room_players`:
-- Visible para miembros de la sala o visitantes autenticados viendo el lobby en espera.
DROP POLICY IF EXISTS "room_players_select_members_or_waiting" ON public.room_players;
CREATE POLICY "room_players_select_members_or_waiting"
  ON public.room_players
  FOR SELECT
  TO authenticated
  USING (
    public.is_room_member(room_id)
    OR EXISTS (
      SELECT 1
      FROM public.rooms r
      WHERE r.id = room_players.room_id
        AND r.status = 'waiting'
    )
  );

-- Políticas de lectura (SELECT) para `game_state`:
-- Estrictamente solo miembros sentados en la sala.
DROP POLICY IF EXISTS "game_state_select_room_members_only" ON public.game_state;
CREATE POLICY "game_state_select_room_members_only"
  ON public.game_state
  FOR SELECT
  TO authenticated
  USING (public.is_room_member(room_id));

-- Políticas de lectura (SELECT) para `player_hands`:
-- ESTRICTAMENTE PRIVADA: cada jugador únicamente puede leer su propia mano.
DROP POLICY IF EXISTS "player_hands_select_own_hand_only" ON public.player_hands;
CREATE POLICY "player_hands_select_own_hand_only"
  ON public.player_hands
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Nota intencional sobre `match_secrets`:
-- RLS habilitado SIN ninguna política pública. Solo accesible con SUPABASE_SERVICE_ROLE_KEY.
-- Tampoco existen políticas INSERT/UPDATE/DELETE en ninguna tabla para `anon` o `authenticated`;
-- toda mutación pasa exclusivamente por Next.js Route Handlers validados en servidor.

-- ----------------------------------------------------------------------------
-- 5. CONFIGURACIÓN DE SUPABASE REALTIME (Postgres Changes)
-- ----------------------------------------------------------------------------

ALTER TABLE public.rooms REPLICA IDENTITY FULL;
ALTER TABLE public.room_players REPLICA IDENTITY FULL;
ALTER TABLE public.game_state REPLICA IDENTITY FULL;
ALTER TABLE public.player_hands REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'rooms'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'room_players'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.room_players;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'game_state'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.game_state;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'player_hands'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.player_hands;
    END IF;
  END IF;
END
$$;
