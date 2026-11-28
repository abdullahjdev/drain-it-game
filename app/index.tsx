import { useState } from 'react';
import { Redirect } from 'expo-router';

import { takeFtueRedirect } from '@/components/home/ftue';
import { HomeScreen } from '@/components/home/HomeScreen';
import { useProgress } from '@/state/progress';

/** A brand-new player skips home and starts Level 1 (with its finger hint) right away. */
export default function Home() {
  const [redirect] = useState(() => {
    const s = useProgress.getState();
    return takeFtueRedirect(s.highestUnlocked === 1 && !s.flags.seenTutorial && Object.keys(s.stars).length === 0);
  });
  if (redirect) return <Redirect href={{ pathname: '/game', params: { level: '1' } }} />;
  return <HomeScreen />;
}
