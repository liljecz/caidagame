import { createDefaultRoomSettings, type RoomSettings } from '@/lib/game-engine';
import {
  ApiError,
  handleApiError,
  jsonOk,
  parseJsonBody,
  RoomReadySchema,
} from '@/lib/api/match-service';
import type { RoomPlayerRow, RoomRow } from '@/lib/supabase';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAuthenticatedUser } from '@/lib/supabase/server';

/**
 * Permite marcarse como "Listo" en la sala de espera y, si el solicitante es el anfitrión,
 * actualizar las reglas de la sala mientras `status === 'waiting'`.
 */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, RoomReadySchema);
    const admin = createSupabaseAdminClient();

    const { data: roomData, error: roomErr } = await admin
      .from('rooms')
      .select('*')
      .eq('id', body.roomId)
      .single();

    if (roomErr || !roomData) {
      throw new ApiError(404, 'Sala no encontrada.');
    }

    const room = roomData as RoomRow;
    if (room.status !== 'waiting') {
      throw new ApiError(
        409,
        'No se puede modificar el lobby cuando la partida ya inició.'
      );
    }

    const { data: playerData, error: playerErr } = await admin
      .from('room_players')
      .select('*')
      .eq('room_id', room.id)
      .eq('user_id', user.id)
      .single();

    if (playerErr || !playerData) {
      throw new ApiError(403, 'No perteneces a esta sala.');
    }

    let updatedPlayer = playerData as RoomPlayerRow;
    if (typeof body.isReady === 'boolean') {
      const { data: pUpd, error: pErr } = await admin
        .from('room_players')
        .update({ is_ready: body.isReady })
        .eq('id', updatedPlayer.id)
        .select('*')
        .single();

      if (pErr || !pUpd) {
        throw new ApiError(500, 'No se pudo actualizar tu estado de listo.');
      }
      updatedPlayer = pUpd as RoomPlayerRow;
    }

    let updatedRoom = room;
    if (body.settings) {
      if (room.host_id !== user.id) {
        throw new ApiError(
          403,
          'Solo el anfitrión puede modificar las reglas de la sala.'
        );
      }

      const nextStyle = body.settings.playStyle ?? room.settings.playStyle;
      const base = createDefaultRoomSettings(nextStyle);
      const nextSettings: RoomSettings = {
        ...base,
        ...room.settings,
        ...body.settings,
      };

      const { data: rUpd, error: rErr } = await admin
        .from('rooms')
        .update({ settings: nextSettings })
        .eq('id', room.id)
        .select('*')
        .single();

      if (rErr || !rUpd) {
        throw new ApiError(500, 'No se pudieron guardar las reglas.');
      }
      updatedRoom = rUpd as RoomRow;
    }

    return jsonOk({
      room: updatedRoom,
      player: updatedPlayer,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
