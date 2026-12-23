import {
  createDefaultRoomSettings,
  getTeamForSeat,
  type RoomSettings,
} from '@/lib/game-engine';
import {
  ApiError,
  CreateRoomSchema,
  generateRoomCode,
  handleApiError,
  jsonOk,
  parseJsonBody,
} from '@/lib/api/match-service';
import type { RoomPlayerRow, RoomRow } from '@/lib/supabase';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAuthenticatedUser } from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, CreateRoomSchema);
    const admin = createSupabaseAdminClient();

    const baseSettings = createDefaultRoomSettings(
      body.settings?.playStyle ?? 'automatic'
    );
    const settings: RoomSettings = {
      ...baseSettings,
      ...body.settings,
    };

    let createdRoom: RoomRow | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateRoomCode(6);
      const insertPayload = {
        code,
        host_id: user.id,
        mode: body.mode,
        status: 'waiting' as const,
        settings,
        ...(body.isPublic ? { is_public: true } : {}),
      };

      let { data, error } = await admin
        .from('rooms')
        .insert(insertPayload)
        .select('*')
        .single();

      // Fallback si la columna is_public aún no fue creada en Supabase
      if (error && body.isPublic && error.code === '42703') {
        const retry = await admin
          .from('rooms')
          .insert({
            code,
            host_id: user.id,
            mode: body.mode,
            status: 'waiting',
            settings,
          })
          .select('*')
          .single();
        data = retry.data;
        error = retry.error;
      }

      if (!error && data) {
        createdRoom = data as RoomRow;
        break;
      }
      // Si el código chocó (23505), reintentar
      if (error && error.code !== '23505') {
        throw new ApiError(500, `No se pudo crear la sala: ${error.message}`);
      }
    }

    if (!createdRoom) {
      throw new ApiError(500, 'No se pudo generar un código único de sala.');
    }

    const { data: hostPlayer, error: playerErr } = await admin
      .from('room_players')
      .insert({
        room_id: createdRoom.id,
        user_id: user.id,
        nickname: body.nickname,
        seat: 0,
        team: getTeamForSeat(0, body.mode),
        is_ready: true,
        connected: true,
      })
      .select('*')
      .single();

    if (playerErr || !hostPlayer) {
      await admin.from('rooms').delete().eq('id', createdRoom.id);
      throw new ApiError(
        500,
        `No se pudo sentar al anfitrión: ${playerErr?.message ?? 'Error'}`
      );
    }

    return jsonOk(
      {
        room: createdRoom,
        player: hostPlayer as RoomPlayerRow,
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
