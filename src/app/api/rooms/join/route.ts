import {
  getPlayerCount,
  getTeamForSeat,
  type SeatIndex,
} from '@/lib/game-engine';
import {
  ApiError,
  handleApiError,
  JoinRoomSchema,
  jsonOk,
  parseJsonBody,
} from '@/lib/api/match-service';
import type { RoomPlayerRow, RoomRow } from '@/lib/supabase';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAuthenticatedUser } from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, JoinRoomSchema);
    const normalizedCode = body.code.toUpperCase();
    const admin = createSupabaseAdminClient();

    const { data: roomData, error: roomErr } = await admin
      .from('rooms')
      .select('*')
      .eq('code', normalizedCode)
      .single();

    if (roomErr || !roomData) {
      throw new ApiError(404, `No existe ninguna sala con código ${normalizedCode}.`);
    }

    const room = roomData as RoomRow;

    const { data: playersData, error: playersErr } = await admin
      .from('room_players')
      .select('*')
      .eq('room_id', room.id)
      .order('seat', { ascending: true });

    if (playersErr) {
      throw new ApiError(500, 'Error consultando jugadores de la sala.');
    }

    const players = (playersData ?? []) as RoomPlayerRow[];
    const existingPlayer = players.find((p) => p.user_id === user.id);

    // Si ya pertenecía a la sala (reconexión o recarga), actualizamos su apodo/estado
    if (existingPlayer) {
      const { data: updated, error: updErr } = await admin
        .from('room_players')
        .update({ nickname: body.nickname, connected: true })
        .eq('id', existingPlayer.id)
        .select('*')
        .single();

      if (updErr || !updated) {
        throw new ApiError(500, 'No se pudo reconectar a la sala.');
      }

      return jsonOk({
        room,
        player: updated as RoomPlayerRow,
        reconnected: true,
      });
    }

    if (room.status !== 'waiting') {
      throw new ApiError(
        409,
        'La partida ya comenzó y no admite nuevos jugadores.'
      );
    }

    const maxPlayers = getPlayerCount(room.mode);
    const occupiedSeats = new Set<number>(players.map((p) => p.seat));
    let freeSeat: SeatIndex | null = null;

    for (let s = 0; s < maxPlayers; s += 1) {
      if (!occupiedSeats.has(s)) {
        freeSeat = s as SeatIndex;
        break;
      }
    }

    if (freeSeat === null) {
      throw new ApiError(409, 'La sala está llena.');
    }

    const { data: inserted, error: insertErr } = await admin
      .from('room_players')
      .insert({
        room_id: room.id,
        user_id: user.id,
        nickname: body.nickname,
        seat: freeSeat,
        team: getTeamForSeat(freeSeat, room.mode),
        is_ready: false,
        connected: true,
      })
      .select('*')
      .single();

    if (insertErr || !inserted) {
      throw new ApiError(
        409,
        'No se pudo asignar el asiento (es posible que otro jugador lo ocupara primero).'
      );
    }

    return jsonOk(
      {
        room,
        player: inserted as RoomPlayerRow,
        reconnected: false,
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
