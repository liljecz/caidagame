import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database, RoomBroadcastPayload } from './database.types';
import { getPublicSupabaseEnv, getServiceRoleKey } from './env';

let adminClientSingleton: SupabaseClient<Database> | null = null;

/**
 * Cliente administrativo exclusivo del servidor (bypassa RLS usando SUPABASE_SERVICE_ROLE_KEY).
 * Solo debe emplearse dentro de Next.js Route Handlers después de validar `requireAuthenticatedUser()`.
 */
export function createSupabaseAdminClient(): SupabaseClient<Database> {
  if (typeof window !== 'undefined') {
    throw new Error(
      'Seguridad violada: createSupabaseAdminClient no puede ejecutarse en el cliente.'
    );
  }

  if (adminClientSingleton) {
    return adminClientSingleton;
  }

  const { url } = getPublicSupabaseEnv();
  const serviceRoleKey = getServiceRoleKey();

  adminClientSingleton = createClient<Database>(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return adminClientSingleton;
}

export function getRoomChannelName(roomCode: string): string {
  return `room:${roomCode.toUpperCase()}`;
}

/**
 * Emite un evento efímero por Supabase Realtime Broadcast desde entornos Serverless (Vercel Route Handlers)
 * utilizando `httpSend` para no requerir un WebSocket persistente en la función serverless.
 */
export async function broadcastRoomEvent(
  roomCode: string,
  payload: RoomBroadcastPayload
): Promise<void> {
  const admin = createSupabaseAdminClient();
  const channel = admin.channel(getRoomChannelName(roomCode));

  try {
    await channel.httpSend(payload.kind, payload);
  } catch {
    // Fallback silencioso: el estado autoritativo ya quedó persistido vía Postgres Changes.
  } finally {
    await admin.removeChannel(channel);
  }
}
