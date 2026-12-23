import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  CARD_VALUES,
  CANTO_TYPES,
  ECHADO_DIRECTIONS,
  PLAYER_MODES,
  PLAY_STYLES,
  SPOKEN_CANTO_FAMILIES,
  SUITS,
  type CardId,
  type MatchState,
} from '@/lib/game-engine';
import {
  rehydrateMatchStateFromRows,
  serializeMatchStateToRows,
  type GameStateRow,
  type MatchSecretsRow,
  type PlayerHandRow,
  type RoomPlayerRow,
  type RoomRow,
} from '@/lib/supabase';
import {
  broadcastRoomEvent,
  createSupabaseAdminClient,
} from '@/lib/supabase/admin';
import { requireAuthenticatedUser } from '@/lib/supabase/server';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
    code += CODE_ALPHABET[idx]!;
  }
  return code;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string
  ) {
    super(message);
  }
}

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status }
    );
  }
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      {
        error: 'Datos de entrada inválidos.',
        details: error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }
  if (error instanceof Error) {
    if (error.message === 'UNAUTHORIZED') {
      return NextResponse.json(
        { error: 'Sesión no autenticada.' },
        { status: 401 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json(
    { error: 'Error interno del servidor.' },
    { status: 500 }
  );
}

export async function parseJsonBody<TSchema extends z.ZodTypeAny>(
  request: Request,
  schema: TSchema
): Promise<z.infer<TSchema>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, 'El cuerpo de la petición debe ser JSON válido.');
  }
  return schema.parse(raw);
}

export const RoomSettingsPatchSchema = z
  .object({
    playStyle: z.enum(PLAY_STYLES).optional(),
    targetScore: z.number().int().min(12).max(48).optional(),
    instantWinAtTarget: z.boolean().optional(),
    enableFlor: z.boolean().optional(),
    florPoints: z.number().int().min(1).max(12).optional(),
    florBeatsTricia: z.boolean().optional(),
    enableMariquera: z.boolean().optional(),
    enableCaidaCorrida: z.boolean().optional(),
    enableMalDanBonus: z.boolean().optional(),
    concealCantoRankUntilDealEnd: z.boolean().optional(),
    turnTimeoutSeconds: z.number().int().min(10).max(120).nullable().optional(),
  })
  .strict();

export const CreateRoomSchema = z.object({
  nickname: z.string().trim().min(1).max(24),
  mode: z.enum(PLAYER_MODES).default('2p'),
  isPublic: z.boolean().optional(),
  settings: RoomSettingsPatchSchema.optional(),
});

export const MatchmakingFindSchema = z.object({
  nickname: z.string().trim().min(1).max(24),
  mode: z.enum(PLAYER_MODES).default('2p'),
  playStyle: z.enum(PLAY_STYLES).default('automatic'),
});

export const JoinRoomSchema = z.object({
  code: z.string().trim().min(4).max(8),
  nickname: z.string().trim().min(1).max(24),
});

export const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;

export const LeaveRoomSchema = z.object({
  roomId: z.string().uuid(),
  action: z.enum(['leave', 'close', 'timeout_close']).default('leave'),
});

export const RoomReadySchema = z.object({
  roomId: z.string().uuid(),
  isReady: z.boolean().optional(),
  settings: RoomSettingsPatchSchema.optional(),
});

export const StartGameSchema = z.object({
  roomId: z.string().uuid(),
});

export const EchadoSchema = z.object({
  roomId: z.string().uuid(),
  direction: z.enum(ECHADO_DIRECTIONS),
});

const DeclarableCantoSchema = z.enum([
  ...CANTO_TYPES,
  ...SPOKEN_CANTO_FAMILIES,
] as [string, ...string[]]);

export const CantoSchema = z.object({
  roomId: z.string().uuid(),
  action: z.enum(['pass', 'declare']),
  declaredType: DeclarableCantoSchema.nullable().optional(),
});

const VALID_CARD_IDS = new Set<string>(
  SUITS.flatMap((suit) => CARD_VALUES.map((val) => `${suit}-${val}`))
);

export const CardIdSchema = z
  .string()
  .refine((val): val is CardId => VALID_CARD_IDS.has(val), {
    message: 'Identificador de carta inválido.',
  });

export const PlayCardSchema = z.object({
  roomId: z.string().uuid(),
  cardId: CardIdSchema,
  manualSelectedTableCardIds: z.array(CardIdSchema).optional(),
});

export const ManualActionSchema = z.discriminatedUnion('action', [
  z.object({
    roomId: z.string().uuid(),
    action: z.literal('claim_piedras'),
    points: z.number().int().min(1).max(24),
  }),
  z.object({
    roomId: z.string().uuid(),
    action: z.literal('steal_forgotten'),
    cardIds: z.array(CardIdSchema).optional(),
  }),
  z.object({
    roomId: z.string().uuid(),
    action: z.literal('claim_mal_dan'),
  }),
]);

export interface LoadedMatchContext {
  readonly userId: string;
  readonly room: RoomRow;
  readonly players: RoomPlayerRow[];
  readonly callerPlayer: RoomPlayerRow;
  readonly state: MatchState;
}

/**
 * Autentica al usuario, verifica su pertenencia a la sala y rehidrata el `MatchState` completo
 * desde PostgreSQL usando el cliente administrativo.
 */
export async function loadMatchContextForUser(
  roomId: string
): Promise<LoadedMatchContext> {
  const user = await requireAuthenticatedUser();
  const admin = createSupabaseAdminClient();

  const [roomRes, playersRes, gameRes, handsRes, secretsRes] =
    await Promise.all([
      admin.from('rooms').select('*').eq('id', roomId).single(),
      admin
        .from('room_players')
        .select('*')
        .eq('room_id', roomId)
        .order('seat', { ascending: true }),
      admin.from('game_state').select('*').eq('room_id', roomId).single(),
      admin.from('player_hands').select('*').eq('room_id', roomId),
      admin.from('match_secrets').select('*').eq('room_id', roomId).single(),
    ]);

  if (roomRes.error || !roomRes.data) {
    throw new ApiError(404, 'Sala no encontrada.');
  }
  if (playersRes.error || !playersRes.data) {
    throw new ApiError(404, 'No se encontraron jugadores en la sala.');
  }

  const players = playersRes.data as RoomPlayerRow[];
  const callerPlayer = players.find((p) => p.user_id === user.id);
  if (!callerPlayer) {
    throw new ApiError(403, 'No perteneces a esta sala.');
  }

  if (
    gameRes.error ||
    !gameRes.data ||
    secretsRes.error ||
    !secretsRes.data ||
    handsRes.error
  ) {
    throw new ApiError(409, 'La partida aún no ha comenzado en esta sala.');
  }

  const room = roomRes.data as RoomRow;
  const lastActivityMs = Math.max(
    new Date(room.updated_at).getTime(),
    new Date((gameRes.data as GameStateRow).updated_at).getTime()
  );

  if (
    room.status !== 'finished' &&
    Number.isFinite(lastActivityMs) &&
    Date.now() - lastActivityMs >= INACTIVITY_TIMEOUT_MS
  ) {
    await admin
      .from('rooms')
      .update({ status: 'finished' })
      .eq('id', room.id);
    await broadcastRoomEvent(room.code, {
      kind: 'room_closed',
      reason: 'inactivity_timeout',
      timestamp: new Date().toISOString(),
    });
    throw new ApiError(
      410,
      'La sala se cerró automáticamente tras 10 minutos sin actividad.'
    );
  }

  if (room.status === 'finished') {
    throw new ApiError(410, 'Esta sala ya fue cerrada.');
  }
  const state = rehydrateMatchStateFromRows({
    room,
    players,
    gameState: gameRes.data as GameStateRow,
    playerHands: (handsRes.data ?? []) as PlayerHandRow[],
    matchSecrets: secretsRes.data as MatchSecretsRow,
  });

  return {
    userId: user.id,
    room,
    players,
    callerPlayer,
    state,
  };
}

/**
 * Persiste el nuevo `MatchState` en `game_state`, `player_hands` y `match_secrets`,
 * actualiza el estado de la sala si terminó, y emite el evento Broadcast efímero.
 */
export async function persistMatchStateAndBroadcast(params: {
  readonly room: RoomRow;
  readonly players: readonly RoomPlayerRow[];
  readonly nextState: MatchState;
}): Promise<void> {
  const { room, players, nextState } = params;
  const admin = createSupabaseAdminClient();
  const serialized = serializeMatchStateToRows(room.id, nextState, players);

  const [gameUpsert, handsUpsert, secretsUpsert] = await Promise.all([
    admin
      .from('game_state')
      .upsert(serialized.gameState, { onConflict: 'room_id' }),
    admin
      .from('player_hands')
      .upsert([...serialized.playerHands], { onConflict: 'room_id,user_id' }),
    admin
      .from('match_secrets')
      .upsert(serialized.matchSecrets, { onConflict: 'room_id' }),
  ]);

  if (gameUpsert.error) {
    throw new ApiError(500, `Error guardando game_state: ${gameUpsert.error.message}`);
  }
  if (handsUpsert.error) {
    throw new ApiError(500, `Error guardando player_hands: ${handsUpsert.error.message}`);
  }
  if (secretsUpsert.error) {
    throw new ApiError(
      500,
      `Error guardando match_secrets: ${secretsUpsert.error.message}`
    );
  }

  if (nextState.phase === 'game_over' && room.status !== 'finished') {
    await admin
      .from('rooms')
      .update({ status: 'finished' })
      .eq('id', room.id);

    // Actualizar tabla global de puntajes por jugador (tolerante si migración 002 aún no se aplicó)
    if (nextState.winnerTeam) {
      try {
        const userIds = players.map((p) => p.user_id);
        const { data: existingRows } = await admin
          .from('player_stats')
          .select('*')
          .in('user_id', userIds);

        const existingMap = new Map(
          (existingRows ?? []).map((row) => [row.user_id, row])
        );

        const upserts = players.map((p) => {
          const prev = existingMap.get(p.user_id);
          const won = p.team === nextState.winnerTeam;
          const teamPts = nextState.scores[p.team] ?? 0;
          const prevRating = prev?.rating ?? 1000;
          const deltaRating = won ? 25 : -8;

          return {
            user_id: p.user_id,
            nickname: p.nickname,
            matches_played: (prev?.matches_played ?? 0) + 1,
            matches_won: (prev?.matches_won ?? 0) + (won ? 1 : 0),
            total_points_scored: (prev?.total_points_scored ?? 0) + teamPts,
            rating: Math.max(800, prevRating + deltaRating),
          };
        });

        await admin
          .from('player_stats')
          .upsert(upserts, { onConflict: 'user_id' });
      } catch {
        // Ignorar silenciosamente si la tabla player_stats aún no existe en BD
      }
    }
  } else if (nextState.phase !== 'game_over') {
    await admin
      .from('rooms')
      .update({ status: 'playing', updated_at: new Date().toISOString() })
      .eq('id', room.id);
  }

  if (nextState.lastEvent) {
    await broadcastRoomEvent(room.code, {
      kind: 'game_event',
      event: nextState.lastEvent,
      timestamp: new Date().toISOString(),
    });
  }
}
