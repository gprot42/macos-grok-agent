import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

const connectMock = vi.fn();
vi.mock("../../lib/rustVoiceSocket", () => ({
  SOCKET_OPEN: 1,
  RustVoiceSocket: { connect: (...args: unknown[]) => connectMock(...args) },
}));

import { useVoiceAgent } from "../useVoiceAgent";

const CONFIG = { modelId: "grok-voice-test", voice: "eve", instructions: "" };

function fakeSocket() {
  return { readyState: 1, send: vi.fn(), close: vi.fn() } as Record<string, unknown>;
}

function setup(apiKey: string, isSuperGrok: boolean) {
  const onError = vi.fn();
  const hook = renderHook(() =>
    useVoiceAgent({
      apiKey,
      isSuperGrok,
      onAudioDelta: vi.fn(),
      onSpeechStarted: vi.fn(),
      onError,
    })
  );
  return { ...hook, onError };
}

describe("useVoiceAgent connect()", () => {
  beforeEach(() => {
    connectMock.mockReset();
  });

  it("resolves false without opening a socket when there is no key and no SuperGrok sign-in", async () => {
    const { result, onError } = setup("", false);
    let connected: boolean | undefined;
    await act(async () => {
      connected = await result.current.connect(CONFIG, 24000);
    });
    expect(connected).toBe(false);
    expect(connectMock).not.toHaveBeenCalled();
    expect(result.current.status).toBe("error");
    expect(result.current.error).toMatch(/API key required/);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("treats a whitespace-only key as missing", async () => {
    const { result } = setup("   ", false);
    let connected: boolean | undefined;
    await act(async () => {
      connected = await result.current.connect(CONFIG, 24000);
    });
    expect(connected).toBe(false);
    expect(connectMock).not.toHaveBeenCalled();
  });

  it("opens the session with an empty key when SuperGrok is signed in", async () => {
    connectMock.mockResolvedValue({
      socket: fakeSocket(),
      info: { credential: "SuperGrok", fallbackUsed: false },
    });
    const { result } = setup("", true);
    let connected: boolean | undefined;
    await act(async () => {
      connected = await result.current.connect(CONFIG, 24000);
    });
    expect(connected).toBe(true);
    expect(connectMock).toHaveBeenCalledWith("", "grok-voice-test");
    expect(result.current.error).toBeNull();
  });

  it("resolves false and surfaces the message when the backend refuses the connection", async () => {
    connectMock.mockRejectedValue(new Error("401 Unauthorized"));
    const { result, onError } = setup("xai-test", false);
    let connected: boolean | undefined;
    await act(async () => {
      connected = await result.current.connect(CONFIG, 24000);
    });
    expect(connected).toBe(false);
    expect(result.current.status).toBe("error");
    expect(result.current.error).toBe("401 Unauthorized");
    expect(result.current.isConnected).toBe(false);
    expect(onError).toHaveBeenCalledWith("401 Unauthorized");
  });
});
