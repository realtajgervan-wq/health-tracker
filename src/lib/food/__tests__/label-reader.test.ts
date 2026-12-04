import { beforeEach, describe, expect, it, vi } from "vitest";
import { NUTRIENT_KEYS } from "../types";

// The model call is mocked: these check what we send and how we handle
// every kind of answer, without a key or the network.
const h = vi.hoisted(() => ({
  calls: [] as Array<Record<string, unknown>>,
  reply: null as unknown,
  throwError: null as unknown,
}));

vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {
    status = 500;
  }
  class Anthropic {
    static APIError = APIError;
    beta = {
      messages: {
        create: async (params: Record<string, unknown>) => {
          h.calls.push(params);
          if (h.throwError) throw h.throwError;
          return h.reply;
        },
      },
    };
  }
  return { default: Anthropic, APIError };
});

import { LabelReadError, labelReaderEnabled, readLabel } from "../label-reader";
import Anthropic from "@anthropic-ai/sdk";

const nutrients = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, null]));
const answer = (json: unknown, stop_reason = "end_turn") => ({
  stop_reason,
  content: [{ type: "thinking", thinking: "" }, { type: "text", text: JSON.stringify(json) }],
});
const IMG = { base64: "AAAA", mediaType: "image/jpeg" as const };

beforeEach(() => {
  h.calls.length = 0;
  h.reply = null;
  h.throwError = null;
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
});

describe("label reader", () => {
  it("is enabled only with a key", () => {
    expect(labelReaderEnabled()).toBe(true);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(labelReaderEnabled()).toBe(false);
  });

  it("sends the photo as a base64 image with the strict schema", async () => {
    h.reply = answer({
      is_nutrition_label: true, product_name: null, brand: null, serving_description: "1 bar (40 g)",
      column_amount: 40, column_unit: "g", nutrients: { ...nutrients, energy_kcal: 190, protein_g: 10, carbs_g: 22, fat_g: 7 }, problem: null,
    });
    const r = await readLabel(IMG);
    expect(r.nutrients.protein_g).toBe(10);
    const p = h.calls[0] as {
      model: string; output_config: { format: { type: string; schema: unknown } };
      messages: Array<{ content: Array<{ type: string; source?: { type: string; media_type: string; data: string } }> }>;
    };
    expect(p.model).toBe("claude-opus-5-5");
    expect(p.output_config.format.type).toBe("json_schema");
    const img = p.messages[0].content.find((c) => c.type === "image")!;
    expect(img.source).toEqual({ type: "base64", media_type: "image/jpeg", data: "AAAA" });
  });

  it("turns refusals, truncation and junk into LabelReadError", async () => {
    h.reply = { stop_reason: "refusal", content: [] };
    await expect(readLabel(IMG)).rejects.toMatchObject({ kind: "refused" });
    h.reply = answer({}, "max_tokens");
    await expect(readLabel(IMG)).rejects.toMatchObject({ kind: "truncated" });
    h.reply = { stop_reason: "end_turn", content: [{ type: "text", text: "not json" }] };
    await expect(readLabel(IMG)).rejects.toMatchObject({ kind: "bad_output" });
    h.throwError = new (Anthropic as unknown as { APIError: new () => Error }).APIError();
    await expect(readLabel(IMG)).rejects.toBeInstanceOf(LabelReadError);
  });
});
