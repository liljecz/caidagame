import type { BotDifficulty } from '@/lib/game-engine';

export interface LocalPlayerStats {
  readonly nickname: string;
  readonly gamesPlayed: number;
  readonly wins: number;
  readonly losses: number;
  readonly totalPoints: number;
  readonly currentStreak: number;
  readonly bestStreak: number;
  readonly winsByDifficulty: Readonly<Record<BotDifficulty, number>>;
  readonly updatedAt: string;
}

const LOCAL_STATS_KEY = 'caida_local_stats_v1';

const EMPTY_STATS: LocalPlayerStats = {
  nickname: 'Jugador',
  gamesPlayed: 0,
  wins: 0,
  losses: 0,
  totalPoints: 0,
  currentStreak: 0,
  bestStreak: 0,
  winsByDifficulty: {
    easy: 0,
    medium: 0,
    hard: 0,
    ultra: 0,
  },
  updatedAt: '',
};

export function readLocalPlayerStats(): LocalPlayerStats {
  if (typeof window === 'undefined') return EMPTY_STATS;
  try {
    const raw = window.localStorage.getItem(LOCAL_STATS_KEY);
    if (!raw) return EMPTY_STATS;
    const parsed = JSON.parse(raw) as Partial<LocalPlayerStats>;
    return {
      ...EMPTY_STATS,
      ...parsed,
      winsByDifficulty: {
        ...EMPTY_STATS.winsByDifficulty,
        ...(parsed.winsByDifficulty ?? {}),
      },
    };
  } catch {
    return EMPTY_STATS;
  }
}

export function recordLocalBotMatchResult(params: {
  readonly nickname: string;
  readonly won: boolean;
  readonly myPoints: number;
  readonly difficulty: BotDifficulty;
}): LocalPlayerStats {
  const prev = readLocalPlayerStats();
  const nextStreak = params.won ? prev.currentStreak + 1 : 0;
  const next: LocalPlayerStats = {
    nickname: params.nickname || prev.nickname,
    gamesPlayed: prev.gamesPlayed + 1,
    wins: prev.wins + (params.won ? 1 : 0),
    losses: prev.losses + (params.won ? 0 : 1),
    totalPoints: prev.totalPoints + Math.max(0, params.myPoints),
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    winsByDifficulty: {
      ...prev.winsByDifficulty,
      [params.difficulty]:
        (prev.winsByDifficulty[params.difficulty] ?? 0) + (params.won ? 1 : 0),
    },
    updatedAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  return next;
}
