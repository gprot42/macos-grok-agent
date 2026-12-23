import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const connectMock = vi.fn();
vi.mock("../../lib/rustVoiceSocket", () => ({
  SOCKET_OPEN: 1,
  RustVoiceSocket: { connect: (...args: unknown[]) => connectMock(...args) },
}));

// Stable function identities, like the real hook's useCallback results.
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

import { VoiceAgentPanel } from "../VoiceAgentPanel";

type FakeSocket = {
  readyState: number;
  send: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  onopen?: () => void;
  onclose?: (e: { code: number; reason: string }) => void;
};

function fakeSocket(): FakeSocket {
  return { readyState: 1, send: vi.fn(), close: vi.fn() };
}

const startButton = () => screen.getByRole("button", { name: /start/i });
const NOTICE = /Add your xAI API key in Settings/;

describe("VoiceAgentPanel", () => {
  beforeEach(() => {
    connectMock.mockReset();
    audio.startCapture.mockReset().mockResolvedValue(24000);
    audio.stopCapture.mockReset();
    audio.stopPlayback.mockReset();
  });

  describe("credential gate", () => {
    it("blocks Start and asks for a key when there is no key and no SuperGrok sign-in", () => {
      render(<VoiceAgentPanel apiKey="" />);
      expect(startButton()).toBeDisabled();
      expect(screen.getByText(NOTICE)).toBeInTheDocument();
    });

    it("allows Start with an empty key when SuperGrok is signed in", () => {
      render(<VoiceAgentPanel apiKey="" isSuperGrok />);
      expect(startButton()).toBeEnabled();
      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    });

    it("allows Start with an API key", () => {
      render(<VoiceAgentPanel apiKey="xai-test" />);
      expect(startButton()).toBeEnabled();
    });
  });

  describe("microphone release", () => {
    it("stops capture when the session fails to open", async () => {
      connectMock.mockRejectedValue(new Error("401 Unauthorized"));
      render(<VoiceAgentPanel apiKey="xai-test" />);
      fireEvent.click(startButton());
      await waitFor(() => expect(audio.stopCapture).toHaveBeenCalled());
      expect(audio.startCapture).toHaveBeenCalledTimes(1);
    });

    it("keeps capturing while a session is open, then stops when it drops on its own", async () => {
      const socket = fakeSocket();
      connectMock.mockResolvedValue({
        socket,
        info: { credential: "xAI API key", fallbackUsed: false },
      });
      render(<VoiceAgentPanel apiKey="xai-test" />);
      fireEvent.click(startButton());
      await waitFor(() => expect(socket.onclose).toBeTypeOf("function"));
      act(() => socket.onopen?.());
      expect(audio.stopCapture).not.toHaveBeenCalled();

      // Abnormal close from the server side — nobody pressed Stop.
      act(() => socket.onclose?.({ code: 1006, reason: "" }));
      await waitFor(() => expect(audio.stopCapture).toHaveBeenCalled());
      expect(audio.stopPlayback).toHaveBeenCalled();
      expect(startButton()).toBeInTheDocument();
    });
  });
});
