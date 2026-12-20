import {
  applyClaimMalDan,
  applyManualClaimPiedras,
  applyStealForgottenCards,
} from '@/lib/game-engine';
import {
  ApiError,
  handleApiError,
  jsonOk,
  loadMatchContextForUser,
  ManualActionSchema,
  parseJsonBody,
  persistMatchStateAndBroadcast,
} from '@/lib/api/match-service';

/**
 * Endpoint exclusivo del Modo Manual Tradicional Venezolano:
 * - `claim_piedras`: Tomar piedras/palitos de la reserva por puntos ganados.
 * - `steal_forgotten`: Robar cartas de escalera que un rival olvidó recoger en mesa.
 * - `claim_mal_dan`: Cantar "¡Mal dan!" ante cartas repetidas en el echado o Mal Echada.
 */
export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, ManualActionSchema);
    const ctx = await loadMatchContextForUser(body.roomId);

    if (ctx.state.settings.playStyle !== 'manual') {
      throw new ApiError(
        409,
        'Esta acción pertenece exclusivamente al Modo Manual Tradicional.'
      );
    }

    let nextState = ctx.state;

    switch (body.action) {
      case 'claim_piedras': {
        const res = applyManualClaimPiedras(
          ctx.state,
          ctx.callerPlayer.seat,
          body.points
        );
        if (!res.ok) {
          throw new ApiError(
            409,
            res.error === 'overclaim'
              ? `Intentaste tomar más piedras de las ganadas (disponibles: ${res.availablePoints}).`
              : 'Cantidad de piedras inválida.'
          );
        }
        nextState = res.state;
        break;
      }

      case 'steal_forgotten': {
        const res = applyStealForgottenCards(
          ctx.state,
          ctx.callerPlayer.seat,
          body.cardIds
        );
        if (!res.ok) {
          throw new ApiError(
            409,
            'No hay cartas olvidadas disponibles para robar en la mesa.'
          );
        }
        nextState = res.state;
        break;
      }

      case 'claim_mal_dan': {
        nextState = applyClaimMalDan(ctx.state, ctx.callerPlayer.seat);
        break;
      }
    }

    await persistMatchStateAndBroadcast({
      room: ctx.room,
      players: ctx.players,
      nextState,
    });

    return jsonOk({
      phase: nextState.phase,
      scores: nextState.scores,
      tableCards: nextState.tableCards,
      winnerTeam: nextState.winnerTeam,
      lastEvent: nextState.lastEvent,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
