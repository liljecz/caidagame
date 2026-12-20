import {
  BOT_DIFFICULTIES,
  type BotDifficulty,
  type PlayerCountMode,
  type PlayStyleMode,
} from '@/lib/game-engine';
import { SoloGameClient } from '@/components/game/SoloGameClient';

export default async function SoloPage({
  searchParams,
}: {
  searchParams: Promise<{
    difficulty?: string;
    mode?: string;
    style?: string;
    nickname?: string;
  }>;
}) {
  const params = await searchParams;

  const difficulty: BotDifficulty = BOT_DIFFICULTIES.includes(
    params.difficulty as BotDifficulty
  )
    ? (params.difficulty as BotDifficulty)
    : 'medium';

  const mode: PlayerCountMode = params.mode === '4p' ? '4p' : '2p';
  const playStyle: PlayStyleMode =
    params.style === 'manual' ? 'manual' : 'automatic';
  const nickname =
    params.nickname && params.nickname.trim().length > 0
      ? params.nickname.trim().slice(0, 24)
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
