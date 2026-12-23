/**
 * connect() can resolve false without the session ever becoming active (the
 * "connecting" and "error" updates may land in one render), so the panel must
 * release the mic from the return value alone. The hook is mocked here to pin
 * that case: status never leaves "idle", so the session-drop effect cannot help.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const audio = {
  isCapturing: false,
  audioLevel: 0,
  sampleRate: 24000,
  startCapture: vi.fn(),
  stopCapture: vi.fn(),
  stopPlayback: vi.fn(),
  playAudio: vi.fn(),
};
vi.mock("../../hooks/useAudioStream", () => ({ useAudioStream: () => audio }));

const agent = {
  status: "idle" as const,
  isConnected: false,
  transcript: [],
  debugLogs: [],
  error: null,
  connect: vi.fn(),
  disconnect: vi.fn(),
  sendAudio: vi.fn(),
  sendText: vi.fn(),
  clearTranscript: vi.fn(),
  clearLogs: vi.fn(),
};
vi.mock("../../hooks/useVoiceAgent", () => ({ useVoiceAgent: () => agent }));

import { VoiceAgentPanel } from "../VoiceAgentPanel";

describe("VoiceAgentPanel when connect() reports failure", () => {
  beforeEach(() => {
    audio.startCapture.mockReset().mockResolvedValue(24000);
    audio.stopCapture.mockReset();
    agent.connect.mockReset();
  });

  it("releases the mic when connect() resolves false", async () => {
    agent.connect.mockResolvedValue(false);
    render(<VoiceAgentPanel apiKey="xai-test" />);
    fireEvent.click(screen.getByRole("button", { name: /start/i }));
    await waitFor(() => expect(agent.connect).toHaveBeenCalled());
    await waitFor(() => expect(audio.stopCapture).toHaveBeenCalledTimes(1));
  });

  it("keeps the mic when connect() resolves true", async () => {
    agent.connect.mockResolvedValue(true);
    render(<VoiceAgentPanel apiKey="xai-test" />);
    fireEvent.click(screen.getByRole("button", { name: /start/i }));
    await waitFor(() => expect(agent.connect).toHaveBeenCalledWith(expect.anything(), 24000));
    await new Promise((r) => setTimeout(r, 20));
    expect(audio.stopCapture).not.toHaveBeenCalled();
  });
});
