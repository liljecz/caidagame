import {
  ApiError,
  handleApiError,
  INACTIVITY_TIMEOUT_MS,
  jsonOk,
  LeaveRoomSchema,
  parseJsonBody,
} from '@/lib/api/match-service';
import type { RoomRow } from '@/lib/supabase';
import {
  broadcastRoomEvent,
  createSupabaseAdminClient,
} from '@/lib/supabase/admin';
import { requireAuthenticatedUser } from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, LeaveRoomSchema);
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

    const { data: memberData } = await admin
      .from('room_players')
      .select('id, user_id')
      .eq('room_id', room.id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!memberData) {
      throw new ApiError(403, 'No perteneces a esta sala.');
    }

    if (body.action === 'close') {
      if (room.host_id !== user.id) {
        throw new ApiError(
          403,
          'Solo el anfitrión puede cerrar la sala para todos.'
        );
      }

      if (room.status !== 'finished') {
        await admin
          .from('rooms')
          .update({ status: 'finished' })
          .eq('id', room.id);
      }

      await broadcastRoomEvent(room.code, {
        kind: 'room_closed',
        reason: 'host_closed',
        timestamp: new Date().toISOString(),
      });

      return jsonOk({ closed: true, reason: 'host_closed' });
    }

    if (body.action === 'timeout_close') {
      const { data: gameData } = await admin
        .from('game_state')
        .select('updated_at')
        .eq('room_id', room.id)
        .maybeSingle();

      const lastActivityMs = Math.max(
        new Date(room.updated_at).getTime(),
        gameData?.updated_at ? new Date(gameData.updated_at).getTime() : 0
      );

      // Permitir cierre si ya vencieron los 10 minutos (con 5s de margen de reloj)
      const elapsed = Date.now() - lastActivityMs;
      if (elapsed < INACTIVITY_TIMEOUT_MS - 5000) {
        return jsonOk({
          closed: false,
          remainingMs: INACTIVITY_TIMEOUT_MS - elapsed,
        });
      }

      if (room.status !== 'finished') {
        await admin
          .from('rooms')
          .update({ status: 'finished' })
          .eq('id', room.id);
      }

      await broadcastRoomEvent(room.code, {
        kind: 'room_closed',
        reason: 'inactivity_timeout',
        timestamp: new Date().toISOString(),
      });

      return jsonOk({ closed: true, reason: 'inactivity_timeout' });
    }

    // action === 'leave' (jugador invitado sale de la mesa)
    if (room.status === 'waiting') {
      await admin
        .from('room_players')
        .delete()
        .eq('room_id', room.id)
        .eq('user_id', user.id);
    } else {
      await admin
        .from('room_players')
        .update({ connected: false })
        .eq('room_id', room.id)
        .eq('user_id', user.id);
    }

    return jsonOk({ left: true });
  } catch (error) {
    return handleApiError(error);
  }
}
