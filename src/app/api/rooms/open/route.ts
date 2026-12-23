import { getPlayerCount } from '@/lib/game-engine';
import {
  handleApiError,
  INACTIVITY_TIMEOUT_MS,
  jsonOk,
} from '@/lib/api/match-service';
import type { RoomPlayerRow, RoomRow } from '@/lib/supabase';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export interface OpenPublicRoomSummary {
  readonly id: string;
  readonly code: string;
  readonly mode: RoomRow['mode'];
  readonly playStyle: RoomRow['settings']['playStyle'];
  readonly hostNickname: string;
  readonly currentPlayers: number;
  readonly maxPlayers: number;
  readonly createdAt: string;
}

export async function GET() {
  try {
    const admin = createSupabaseAdminClient();
    const cutoffIso = new Date(Date.now() - INACTIVITY_TIMEOUT_MS).toISOString();

    let roomsQuery = await admin
      .from('rooms')
      .select('*')
      .eq('status', 'waiting')
      .eq('is_public', true)
      .gte('updated_at', cutoffIso)
      .order('created_at', { ascending: false })
      .limit(20);

    // Fallback si la columna is_public aún no existe
    if (roomsQuery.error && roomsQuery.error.code === '42703') {
      roomsQuery = await admin
        .from('rooms')
        .select('*')
        .eq('status', 'waiting')
        .gte('updated_at', cutoffIso)
        .order('created_at', { ascending: false })
        .limit(15);
    }

    const rooms = (roomsQuery.data ?? []) as RoomRow[];
    if (rooms.length === 0) {
      return jsonOk({ rooms: [] as OpenPublicRoomSummary[] });
    }

    const roomIds = rooms.map((r) => r.id);
    const { data: playersData } = await admin
      .from('room_players')
      .select('*')
      .in('room_id', roomIds);

    const players = (playersData ?? []) as RoomPlayerRow[];

    const summaries: OpenPublicRoomSummary[] = [];
    for (const room of rooms) {
      const seated = players.filter((p) => p.room_id === room.id);
      const maxPlayers = getPlayerCount(room.mode);
      if (seated.length >= maxPlayers || seated.length === 0) continue;

      const host =
        seated.find((p) => p.user_id === room.host_id) ?? seated[0]!;
      summaries.push({
        id: room.id,
        code: room.code,
        mode: room.mode,
        playStyle: room.settings?.playStyle ?? 'automatic',
        hostNickname: host.nickname,
        currentPlayers: seated.length,
        maxPlayers,
        createdAt: room.created_at,
      });
    }

    return jsonOk({ rooms: summaries });
  } catch (error) {
    return handleApiError(error);
  }
}
