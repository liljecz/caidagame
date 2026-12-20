import { applyEchado } from '@/lib/game-engine';
import {
  ApiError,
  EchadoSchema,
  handleApiError,
  jsonOk,
  loadMatchContextForUser,
  parseJsonBody,
  persistMatchStateAndBroadcast,
} from '@/lib/api/match-service';

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, EchadoSchema);
    const ctx = await loadMatchContextForUser(body.roomId);

    if (ctx.state.phase !== 'echado') {
      throw new ApiError(
        409,
        `El echado solo puede cantarse en la fase "echado" (actual: "${ctx.state.phase}").`
      );
    }

    // Quien canta "1-4" o "4-1" es el jugador mano (a la derecha del repartidor)
    if (ctx.callerPlayer.seat !== ctx.state.currentTurnSeat) {
      throw new ApiError(
        403,
        'Solo el jugador mano (a la derecha del repartidor) puede cantar el echado.'
      );
    }

    const nextState = applyEchado(ctx.state, {
      direction: body.direction,
      preserveRawDuplicatesInManual: ctx.state.settings.playStyle === 'manual',
    });

    await persistMatchStateAndBroadcast({
      room: ctx.room,
      players: ctx.players,
      nextState,
    });

    return jsonOk({
      phase: nextState.phase,
      tableCards: nextState.tableCards,
      cantoTurnSeat: nextState.cantoTurnSeat,
      lastEvent: nextState.lastEvent,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
