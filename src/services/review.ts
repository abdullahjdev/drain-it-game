import * as StoreReview from 'expo-store-review';

/**
 * App Store / Play rating prompt. The OS decides whether it actually shows
 * (and rate-limits it); we only ask once, from home, after a 3-star win on
 * level 8+ (economy.shouldAskReview), never after a loss or during play.
 */
export async function requestReview(): Promise<void> {
  try {
    if (await StoreReview.isAvailableAsync()) await StoreReview.requestReview();
  } catch (e) {
    console.warn('[review] request failed', e);
  }
}
