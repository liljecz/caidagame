import { applyPlayCard } from '@/lib/game-engine';
import {
  ApiError,
  handleApiError,
  jsonOk,
  loadMatchContextForUser,
  parseJsonBody,
  persistMatchStateAndBroadcast,
  PlayCardSchema,
} from '@/lib/api/match-service';

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, PlayCardSchema);
    const ctx = await loadMatchContextForUser(body.roomId);

    if (ctx.state.phase !== 'playing') {
      throw new ApiError(
        409,
        `No puedes lanzar una carta durante la fase "${ctx.state.phase}".`
      );
    }

    if (ctx.callerPlayer.seat !== ctx.state.currentTurnSeat) {
      throw new ApiError(403, 'No es tu turno para lanzar carta.');
    }

    const nextState = applyPlayCard(ctx.state, {
      seat: ctx.callerPlayer.seat,
      cardId: body.cardId,
      manualSelectedTableCardIds: body.manualSelectedTableCardIds,
    });

    await persistMatchStateAndBroadcast({
      room: ctx.room,
      players: ctx.players,
      nextState,
    });

    return jsonOk({
      phase: nextState.phase,
      currentTurnSeat: nextState.currentTurnSeat,
      cantoTurnSeat: nextState.cantoTurnSeat,
      tableCards: nextState.tableCards,
      scores: nextState.scores,
      winnerTeam: nextState.winnerTeam,
      lastEvent: nextState.lastEvent,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
