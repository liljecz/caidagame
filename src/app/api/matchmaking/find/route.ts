import {
  createDefaultRoomSettings,
  createInitialMatch,
  getPlayerCount,
  getTeamForSeat,
  type SeatIndex,
} from '@/lib/game-engine';
import {
  ApiError,
  generateRoomCode,
  handleApiError,
  INACTIVITY_TIMEOUT_MS,
  jsonOk,
  MatchmakingFindSchema,
  parseJsonBody,
  persistMatchStateAndBroadcast,
} from '@/lib/api/match-service';
import type { RoomPlayerRow, RoomRow } from '@/lib/supabase';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAuthenticatedUser } from '@/lib/supabase/server';

/**
 * Emparejamiento activo ("Buscar partida online"):
 * 1. Busca una sala pública en espera (`status = 'waiting'`, `is_public = true`) con el mismo `mode` y `playStyle`.
 * 2. Si encuentra una con asiento libre, sienta al jugador (`is_ready: true`) y, si con él se completa el cupo,
 *    inicia automáticamente la partida (`createInitialMatch`).
 * 3. Si no hay ninguna sala esperando, crea una sala pública nueva lista para recibir al próximo jugador que busque.
 */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await parseJsonBody(request, MatchmakingFindSchema);
    const admin = createSupabaseAdminClient();
    const cutoffIso = new Date(Date.now() - INACTIVITY_TIMEOUT_MS).toISOString();

    let candidateRes = await admin
      .from('rooms')
      .select('*')
      .eq('status', 'waiting')
      .eq('mode', body.mode)
      .eq('is_public', true)
      .gte('updated_at', cutoffIso)
      .order('created_at', { ascending: true })
      .limit(10);

    let hasIsPublicColumn = true;
    if (candidateRes.error && candidateRes.error.code === '42703') {
      hasIsPublicColumn = false;
      candidateRes = await admin
        .from('rooms')
        .select('*')
        .eq('status', 'waiting')
        .eq('mode', body.mode)
        .gte('updated_at', cutoffIso)
        .order('created_at', { ascending: true })
        .limit(10);
    }

    const candidates = ((candidateRes.data ?? []) as RoomRow[]).filter(
      (r) => (r.settings?.playStyle ?? 'automatic') === body.playStyle
    );

    const requiredPlayers = getPlayerCount(body.mode);

    for (const candidate of candidates) {
      const { data: pData } = await admin
        .from('room_players')
        .select('*')
        .eq('room_id', candidate.id)
        .order('seat', { ascending: true });

      const seated = (pData ?? []) as RoomPlayerRow[];
      const alreadyMine = seated.find((p) => p.user_id === user.id);
      if (alreadyMine) {
        return jsonOk({
          room: candidate,
          matched: seated.length >= requiredPlayers,
          autoStarted: false,
        });
      }

      if (seated.length >= requiredPlayers) continue;

      const occupied = new Set<number>(seated.map((p) => p.seat));
      let freeSeat: SeatIndex | null = null;
      for (let s = 0; s < requiredPlayers; s += 1) {
        if (!occupied.has(s)) {
          freeSeat = s as SeatIndex;
          break;
        }
      }
      if (freeSeat === null) continue;

      const { data: joinedPlayer, error: joinErr } = await admin
        .from('room_players')
        .insert({
          room_id: candidate.id,
          user_id: user.id,
          nickname: body.nickname,
          seat: freeSeat,
          team: getTeamForSeat(freeSeat, candidate.mode),
          is_ready: true,
          connected: true,
        })
        .select('*')
        .single();

      if (joinErr || !joinedPlayer) continue;

      const allPlayers = [...seated, joinedPlayer as RoomPlayerRow].sort(
        (a, b) => a.seat - b.seat
      );

      // Si todos los asientos están ocupados y listos, arrancamos la partida automáticamente!
      if (
        allPlayers.length === requiredPlayers &&
        allPlayers.every((p) => p.is_ready)
      ) {
        const initialState = createInitialMatch({
          mode: candidate.mode,
          dealerSeat: 0,
          settings: candidate.settings,
          players: allPlayers.map((p) => ({
            seat: p.seat,
            playerId: p.user_id,
            team: p.team,
          })),
        });

        await persistMatchStateAndBroadcast({
          room: candidate,
          players: allPlayers,
          nextState: initialState,
        });

        return jsonOk({
          room: { ...candidate, status: 'playing' as const },
          matched: true,
          autoStarted: true,
        });
      }

      return jsonOk({
        room: candidate,
        matched: true,
        autoStarted: false,
      });
    }

    // No había sala compatible en espera -> crear una nueva sala pública en cola
    const settings = {
      ...createDefaultRoomSettings(body.playStyle),
      enableMariquera: body.playStyle === 'manual',
    };

    let createdRoom: RoomRow | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateRoomCode(6);
      const payload = {
        code,
        host_id: user.id,
        mode: body.mode,
        status: 'waiting' as const,
        settings,
        ...(hasIsPublicColumn ? { is_public: true } : {}),
      };
      const { data, error } = await admin
        .from('rooms')
        .insert(payload)
        .select('*')
        .single();

      if (!error && data) {
        createdRoom = data as RoomRow;
        break;
      }
      if (error && error.code !== '23505') {
        throw new ApiError(500, `Error creando sala de búsqueda: ${error.message}`);
      }
    }

    if (!createdRoom) {
      throw new ApiError(500, 'No se pudo generar código de búsqueda.');
    }

    const { error: hostSeatErr } = await admin.from('room_players').insert({
      room_id: createdRoom.id,
      user_id: user.id,
      nickname: body.nickname,
      seat: 0,
      team: getTeamForSeat(0, body.mode),
      is_ready: true,
      connected: true,
    });

    if (hostSeatErr) {
      await admin.from('rooms').delete().eq('id', createdRoom.id);
      throw new ApiError(500, 'No se pudo registrar en la cola de búsqueda.');
    }

    return jsonOk(
      {
        room: createdRoom,
        matched: false,
        autoStarted: false,
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
