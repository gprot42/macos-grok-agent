import type { AppSettings } from "@shared/types";

/**
 * SuperGrok mode with a stored session: the backend can resolve the bearer
 * itself, so panels need not hold a token. Mode alone is not enough — it can
 * be selected in Settings before signing in.
 */
export function isSuperGrokReady(
  settings: Pick<AppSettings, "authMode" | "oauthSignedIn">
): boolean {
  return settings.authMode === "SUPERGROK_OAUTH" && !!settings.oauthSignedIn;
}
