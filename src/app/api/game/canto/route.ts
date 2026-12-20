import {
  applyCantoDeclaration,
  getPublicRoundCantos,
  type DeclarableCantoInput,
} from '@/lib/game-engine';
import {
  ApiError,
  CantoSchema,
  handleApiError,
  jsonOk,
  loadMatchContextForUser,
  parseJsonBody,
  persistMatchStateAndBroadcast,
} from '@/lib/api/match-service';

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, CantoSchema);
    const ctx = await loadMatchContextForUser(body.roomId);

    if (ctx.state.phase !== 'cantos') {
      throw new ApiError(
        409,
        `Los cantos solo se declaran al inicio de cada reparto de 3 cartas (fase actual: "${ctx.state.phase}").`
      );
    }

    if (ctx.callerPlayer.seat !== ctx.state.cantoTurnSeat) {
      throw new ApiError(
        403,
        'Aún no es tu turno para cantar o pasar.'
      );
    }

    const nextState = applyCantoDeclaration(ctx.state, {
      seat: ctx.callerPlayer.seat,
      action: body.action,
      declaredType: (body.declaredType ?? null) as DeclarableCantoInput | null,
    });

    await persistMatchStateAndBroadcast({
      room: ctx.room,
      players: ctx.players,
      nextState,
    });

    return jsonOk({
      phase: nextState.phase,
      cantoTurnSeat: nextState.cantoTurnSeat,
      currentTurnSeat: nextState.currentTurnSeat,
      roundCantos: getPublicRoundCantos(nextState),
      lastEvent: nextState.lastEvent,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
