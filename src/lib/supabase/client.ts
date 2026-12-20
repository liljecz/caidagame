'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { User } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { getPublicSupabaseEnv } from './env';

export type BrowserSupabaseClient = ReturnType<
  typeof createBrowserClient<Database>
>;

let browserClientSingleton: BrowserSupabaseClient | null = null;

/**
 * Cliente Supabase para componentes cliente (Browser) con soporte para
 * Realtime (Presence, Postgres Changes y Broadcast) y Anonymous Auth.
 */
export function createSupabaseBrowserClient(): BrowserSupabaseClient {
  if (browserClientSingleton) {
    return browserClientSingleton;
  }

  const { url, anonKey } = getPublicSupabaseEnv();
  const client = createBrowserClient<Database>(url, anonKey);
  browserClientSingleton = client;
  return client;
}

/**
 * Garantiza una sesión activa sin fricción mediante Supabase Anonymous Auth.
 * Si el usuario ya tiene sesión (anónima o vinculada con Google), la reutiliza.
 */
export async function ensureAnonymousSession(
  nickname?: string
): Promise<User> {
  const supabase = createSupabaseBrowserClient();
  const {
    data: { user: existingUser },
  } = await supabase.auth.getUser();

  if (existingUser) {
    if (
      nickname &&
      nickname.trim().length > 0 &&
      existingUser.user_metadata?.nickname !== nickname.trim()
    ) {
      const { data: updated } = await supabase.auth.updateUser({
        data: { nickname: nickname.trim() },
      });
      if (updated.user) {
        return updated.user;
      }
    }
    return existingUser;
  }

  const { data, error } = await supabase.auth.signInAnonymously({
    options: nickname ? { data: { nickname: nickname.trim() } } : undefined,
  });

  if (error || !data.user) {
    throw new Error(
      error?.message ??
        'No fue posible iniciar sesión anónima. Verifica que Anonymous Sign-Ins esté activo en Supabase.'
    );
  }

  return data.user;
}
