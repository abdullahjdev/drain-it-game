import { useCallback } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Toast } from '@/components/game/Toast';
import { clearAdNotice, useAdState } from '@/services/adState';

/** Ad notices ("No video available right now…"), above every screen. */
export function AdNoticeToast() {
  const insets = useSafeAreaInsets();
  const notice = useAdState((s) => s.notice);
  const hide = useCallback(() => clearAdNotice(), []);
  return <Toast msg={notice} top={insets.top + 70} onHide={hide} />;
}
