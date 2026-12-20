export interface PublicSupabaseEnv {
  readonly url: string;
  readonly anonKey: string;
}

export function hasPublicSupabaseEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function getPublicSupabaseEnv(): PublicSupabaseEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'Faltan variables de entorno públicas de Supabase: define NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local.'
    );
  }

  return { url, anonKey };
}

export function getServiceRoleKey(): string {
  if (typeof window !== 'undefined') {
    throw new Error(
      'Seguridad violada: SUPABASE_SERVICE_ROLE_KEY nunca puede invocarse desde el navegador.'
    );
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error(
      'Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno del servidor (.env.local).'
    );
  }

  return serviceRoleKey;
}
