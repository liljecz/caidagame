'use client';

import { useSearchParams } from 'next/navigation';
import {
  BOT_DIFFICULTIES,
  type BotDifficulty,
  type PlayerCountMode,
  type PlayStyleMode,
} from '@/lib/game-engine';
import { SoloGameClient } from '@/components/game/SoloGameClient';

export function SoloPageLoader() {
  const searchParams = useSearchParams();

  const rawDiff = searchParams.get('difficulty');
  const difficulty: BotDifficulty = BOT_DIFFICULTIES.includes(
    rawDiff as BotDifficulty
  )
    ? (rawDiff as BotDifficulty)
    : 'medium';

  const rawMode = searchParams.get('mode');
  const mode: PlayerCountMode =
    rawMode === '4p' ? '4p' : rawMode === '3p' ? '3p' : '2p';
  const playStyle: PlayStyleMode =
    searchParams.get('style') === 'manual' ? 'manual' : 'automatic';

  const rawNick = searchParams.get('nickname');
  const nickname =
    rawNick && rawNick.trim().length > 0
      ? rawNick.trim().slice(0, 24)
      : 'Jugador';

  return (
    <SoloGameClient
      nickname={nickname}
      difficulty={difficulty}
      mode={mode}
      playStyle={playStyle}
    />
  );
}
