// A brand-new player is sent straight into Level 1, once per app open (coming
// back to home via pause → Home keeps them on home).
let redirected = false;

/** True the first time it's called for a new player this app open. */
export function takeFtueRedirect(isNewPlayer: boolean): boolean {
  if (redirected || !isNewPlayer) return false;
  redirected = true;
  return true;
}
