import { handleApiError, jsonOk } from '@/lib/api/match-service';
import type { PlayerStatsRow } from '@/lib/supabase';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('player_stats')
      .select('*')
      .order('rating', { ascending: false })
      .order('matches_won', { ascending: false })
      .order('total_points_scored', { ascending: false })
      .limit(25);

    if (error) {
      // Si la migración 002 aún no se ejecutó en Supabase, devolver lista vacía sin romper UI
      return jsonOk({ leaderboard: [] as PlayerStatsRow[] });
    }

    return jsonOk({
      leaderboard: (data ?? []) as PlayerStatsRow[],
    });
  } catch (error) {
    return handleApiError(error);
  }
}
