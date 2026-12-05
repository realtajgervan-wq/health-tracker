import "server-only";

// Sends a nutrition-label photo to Claude's vision model and returns the
// facts in a strict schema (lib/food/label). Server-only: the key is
// ANTHROPIC_API_KEY (never NEXT_PUBLIC_), and when it's missing the whole
// feature reports itself disabled so the app shows manual entry instead.
// The photo is passed through in memory and never stored or logged.

import Anthropic from "@anthropic-ai/sdk";
import { LABEL_JSON_SCHEMA, parseLabelReading, type LabelImageType, type LabelReading } from "./label";

const MODEL = "claude-opus-5-5";

const SYSTEM = `You read photos of food packaging nutrition labels (Nutrition Facts tables, including Canadian bilingual "Nutrition Facts / Valeur nutritive" tables, US labels and EU/UK per-100 g tables) and report exactly what is printed.

Rules:
- Read ONE column. If the label has a per-serving column, use it; otherwise use the per 100 g / per 100 mL column. Report that column's size as column_amount and column_unit ("g" or "ml"); if the serving is only given in household units with no gram or mL amount, set both to null.
- Report absolute amounts in these units: energy_kcal in kcal (if only kJ is printed, divide by 4.184), grams for *_g, milligrams for *_mg, micrograms for *_mcg. Convert units printed differently (for example sodium printed in g).
- Never compute an amount from a % Daily Value. If a nutrient shows only a %DV, set it to null.
- "Carbohydrate"/"Glucides" is carbs_g (total carbohydrate). "Fibre" is fiber_g, "Sugars" is sugar_g, "Saturated" is sat_fat_g. Use 0 only when the label prints 0.
- Anything not printed, cut off, blurred or unreadable is null. Do not guess or fill in typical values.
- product_name and brand only if clearly visible on the photo, else null.
- If the photo is not a nutrition label, or is too blurry to read, set is_nutrition_label accordingly and explain briefly in problem (one short, friendly sentence, e.g. "The numbers are too blurry to read; try again closer and in better light.").`;

export class LabelReadError extends Error {
  constructor(
    message: string,
    readonly kind: "refused" | "truncated" | "bad_output" | "upstream",
  ) {
    super(message);
  }
}

/** The label reader is available only when the server has a key. */
export function labelReaderEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 50_000 });
  return client;
}

export async function readLabel(image: { base64: string; mediaType: LabelImageType }): Promise<LabelReading> {
  let res: Anthropic.Beta.BetaMessage;
  try {
    res = await anthropic().beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      // Reading a label is simple extraction: low effort keeps the wait short.
      output_config: { effort: "low", format: { type: "json_schema", schema: LABEL_JSON_SCHEMA } },
      // If a safety classifier declines, the API retries on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.base64 } },
            { type: "text", text: "Read the nutrition facts on this label." },
          ],
        },
      ],
    });
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      throw new LabelReadError(`Label reader request failed (${error.status ?? "network"})`, "upstream");
    }
    throw error;
  }

  if (res.stop_reason === "refusal") throw new LabelReadError("Label reader declined", "refused");
  if (res.stop_reason === "max_tokens") throw new LabelReadError("Label reader ran out of room", "truncated");
  const text = res.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")?.text;
  if (!text) throw new LabelReadError("Label reader returned no text", "bad_output");
  try {
    return parseLabelReading(JSON.parse(text));
  } catch {
    throw new LabelReadError("Label reader returned an unexpected shape", "bad_output");
  }
}
