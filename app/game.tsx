import { Redirect, useLocalSearchParams } from 'expo-router';

import { GameHost } from '@/components/game/GameHost';
import { getLevel } from '@/levels';

/** /game?level=N */
export default function GameRoute() {
  const { level } = useLocalSearchParams<{ level?: string }>();
  const lv = getLevel(Number(level ?? 1));
  if (!lv) return <Redirect href="/" />;
  // Keyed by level so "Next level" (same route, new param) starts completely fresh.
  return <GameHost key={lv.id} level={lv} />;
}
