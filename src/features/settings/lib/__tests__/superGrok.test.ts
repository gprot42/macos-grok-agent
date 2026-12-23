import { describe, expect, it } from "vitest";
import { isSuperGrokReady } from "../superGrok";

describe("isSuperGrokReady", () => {
  it("is true only in SuperGrok mode with a stored sign-in", () => {
    expect(isSuperGrokReady({ authMode: "SUPERGROK_OAUTH", oauthSignedIn: true })).toBe(true);
  });

  it("is false when SuperGrok mode is selected but nobody has signed in", () => {
    expect(isSuperGrokReady({ authMode: "SUPERGROK_OAUTH", oauthSignedIn: false })).toBe(false);
    expect(isSuperGrokReady({ authMode: "SUPERGROK_OAUTH" })).toBe(false);
  });

  it("is false in API key mode even if a SuperGrok session is still stored", () => {
    expect(isSuperGrokReady({ authMode: "API_KEY", oauthSignedIn: true })).toBe(false);
    expect(isSuperGrokReady({})).toBe(false);
  });
});
