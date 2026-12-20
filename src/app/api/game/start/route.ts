import {
  createInitialMatch,
  getPlayerCount,
  startNextDeckRound,
} from '@/lib/game-engine';
import {
  ApiError,
  handleApiError,
  jsonOk,
  loadMatchContextForUser,
  persistMatchStateAndBroadcast,
  StartGameSchema,
  parseJsonBody,
} from '@/lib/api/match-service';
import type { RoomPlayerRow, RoomRow } from '@/lib/supabase';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAuthenticatedUser } from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, StartGameSchema);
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
    if (room.host_id !== user.id) {
      throw new ApiError(403, 'Solo el anfitrión puede iniciar la partida.');
    }

    // Si la partida ya estaba en curso y terminó un mazo ('round_end'), iniciar el siguiente mazo
    if (room.status === 'playing') {
      const ctx = await loadMatchContextForUser(room.id);
      if (ctx.state.phase !== 'round_end') {
        throw new ApiError(
          409,
          'La partida ya está en curso y aún no termina el mazo actual.'
        );
      }

      const nextDeckState = startNextDeckRound(ctx.state);
      await persistMatchStateAndBroadcast({
        room: ctx.room,
        players: ctx.players,
        nextState: nextDeckState,
      });

      return jsonOk({
        started: true,
        phase: nextDeckState.phase,
        dealerSeat: nextDeckState.dealerSeat,
      });
    }

    if (room.status !== 'waiting') {
      throw new ApiError(409, 'La sala ya finalizó.');
    }

    const { data: playersData, error: playersErr } = await admin
      .from('room_players')
      .select('*')
      .eq('room_id', room.id)
      .order('seat', { ascending: true });

    if (playersErr || !playersData) {
      throw new ApiError(500, 'No se pudieron obtener los jugadores.');
    }

    const players = playersData as RoomPlayerRow[];
    const requiredPlayers = getPlayerCount(room.mode);

    if (players.length < requiredPlayers) {
      throw new ApiError(
        409,
        `Faltan jugadores para iniciar (${players.length}/${requiredPlayers}).`
      );
    }

    const unready = players.filter((p) => !p.is_ready);
    if (unready.length > 0) {
      throw new ApiError(
        409,
        'Todos los jugadores deben marcar "Listo" antes de iniciar.'
      );
    }

    const initialState = createInitialMatch({
      mode: room.mode,
      dealerSeat: 0,
      settings: room.settings,
      players: players.map((p) => ({
        seat: p.seat,
        playerId: p.user_id,
        team: p.team,
      })),
    });

    await persistMatchStateAndBroadcast({
      room,
      players,
      nextState: initialState,
    });

    return jsonOk({
      started: true,
      phase: initialState.phase,
      dealerSeat: initialState.dealerSeat,
      currentTurnSeat: initialState.currentTurnSeat,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
