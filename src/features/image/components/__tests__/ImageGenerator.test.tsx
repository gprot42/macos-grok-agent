import type React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const openMock = vi.fn();
vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: (...args: unknown[]) => openMock(...args),
  save: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  readFile: vi.fn(async () => new Uint8Array([1, 2, 3])),
  writeFile: vi.fn(),
}));

import { ImageGenerator } from "../ImageGenerator";

type GenerateImage = React.ComponentProps<typeof ImageGenerator>["onGenerateImage"];

const COMPACT_KEY = "grok-agent.image.compactControls";
const WARNING = /xAI API key required/;

function renderGenerator(props: { apiKey?: string; isSuperGrok?: boolean } = {}) {
  const onGenerateImage = vi.fn<GenerateImage>(async () => undefined);
  render(
    <ImageGenerator
      apiKey={props.apiKey ?? "xai-test"}
      isSuperGrok={props.isSuperGrok}
      onGenerateImage={onGenerateImage}
      generatedImages={[]}
      isLoading={false}
      error={null}
      activeProject={null}
      onDeleteImage={vi.fn()}
      onClearImages={vi.fn()}
    />
  );
  return { onGenerateImage };
}

const typePrompt = (text: string) =>
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
const generateButton = () => screen.getByRole("button", { name: /^(Generate|Edit Image)$/ });

describe("ImageGenerator", () => {
  beforeEach(() => {
    localStorage.clear();
    openMock.mockReset();
    // jsdom never loads images, so dimension detection would hang.
    vi.stubGlobal(
      "Image",
      class {
        naturalWidth = 64;
        naturalHeight = 64;
        onload: (() => void) | null = null;
        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
      }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("credential gate", () => {
    it("warns and blocks Generate when there is no key and no SuperGrok sign-in", () => {
      renderGenerator({ apiKey: "" });
      typePrompt("a red fox");
      expect(screen.getByText(WARNING)).toBeInTheDocument();
      expect(generateButton()).toBeDisabled();
    });

    it("allows Generate with an empty key when SuperGrok is signed in", () => {
      const { onGenerateImage } = renderGenerator({ apiKey: "", isSuperGrok: true });
      typePrompt("a red fox");
      expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
      expect(generateButton()).toBeEnabled();
      fireEvent.click(generateButton());
      expect(onGenerateImage).toHaveBeenCalledWith(
        expect.objectContaining({ prompt: "a red fox", apiKey: "" })
      );
    });
  });

  describe("reference images with options hidden", () => {
    async function addTwoReferences() {
      openMock.mockResolvedValue(["/tmp/one.png", "/tmp/two.jpg"]);
      fireEvent.click(screen.getByRole("button", { name: "+ Refs" }));
      await waitFor(() => expect(screen.getAllByAltText("two.jpg").length).toBeGreaterThan(0));
    }

    it("shows no reference indicator when nothing is attached", () => {
      localStorage.setItem(COMPACT_KEY, "1");
      renderGenerator();
      expect(screen.getByRole("button", { name: /Show options/ })).toBeInTheDocument();
      expect(screen.queryByLabelText("Remove all reference images")).not.toBeInTheDocument();
    });

    it("keeps attached references visible and still sends them", async () => {
      const { onGenerateImage } = renderGenerator();
      await addTwoReferences();
      // Expanded view manages references individually, not through the compact indicator.
      expect(screen.queryByLabelText("Remove all reference images")).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Hide options/ }));
      expect(localStorage.getItem(COMPACT_KEY)).toBe("1");
      expect(screen.getByText(/2 references/)).toBeInTheDocument();
      expect(screen.getByAltText("one.png")).toBeInTheDocument();
      expect(screen.getByAltText("two.jpg")).toBeInTheDocument();

      typePrompt("combine them");
      fireEvent.click(generateButton());
      const sent = onGenerateImage.mock.calls[0][0];
      expect(sent.referenceImages).toHaveLength(2);
      expect(sent.editImage).toBeTruthy();
    });

    it("Remove clears every reference so nothing unseen is sent", async () => {
      const { onGenerateImage } = renderGenerator();
      await addTwoReferences();
      fireEvent.click(screen.getByRole("button", { name: /Hide options/ }));

      fireEvent.click(screen.getByLabelText("Remove all reference images"));
      expect(screen.queryByText(/2 references/)).not.toBeInTheDocument();
      expect(screen.queryByAltText("one.png")).not.toBeInTheDocument();

      typePrompt("just text");
      fireEvent.click(generateButton());
      const sent = onGenerateImage.mock.calls[0][0];
      expect(sent.editImage).toBeUndefined();
      expect(sent.referenceImages).toBeUndefined();
    });
  });
});
