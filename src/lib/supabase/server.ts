import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import type { Database } from './database.types';
import { getPublicSupabaseEnv } from './env';

export type ServerSupabaseClient = ReturnType<
  typeof createServerClient<Database>
>;

/**
 * Cliente Supabase para Server Components y Route Handlers (valida la sesión del jugador con cookies SSR).
 */
export async function createSupabaseServerClient(): Promise<ServerSupabaseClient> {
  const cookieStore = await cookies();
  const { url, anonKey } = getPublicSupabaseEnv();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: {
          name: string;
          value: string;
          options: CookieOptions;
        }[]
      ) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Si se invoca desde un Server Component de solo lectura, el middleware refresca la cookie.
        }
      },
    },
  });
}

/**
 * Obtiene el usuario autenticado en un Route Handler o lanza un error controlado de autorización.
 */
export async function requireAuthenticatedUser(): Promise<User> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error('UNAUTHORIZED');
  }

  return user;
}
