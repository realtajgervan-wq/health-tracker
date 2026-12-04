// /api/foods/label with the model call mocked.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { FakeDb } from "@/test/fakePrisma";
import { NUTRIENT_KEYS } from "@/lib/food/types";

const h = vi.hoisted(() => ({
  db: null as unknown as InstanceType<typeof import("@/test/fakePrisma").FakeDb>,
  user: null as string | null,
  reads: [] as Array<{ base64: string; mediaType: string }>,
  next: null as null | (() => unknown),
}));

vi.mock("@/lib/db", () => ({
  get prisma() {
    return h.db;
  },
}));
vi.mock("@/lib/auth", () => {
  const unauthorized = () => Response.json({ error: "Not signed in" }, { status: 401 });
  return { unauthorized, requireUser: async () => h.user ?? unauthorized() };
});
vi.mock("@/lib/food/label-reader", async () => {
  const actual = await vi.importActual<typeof import("@/lib/food/label-reader")>("@/lib/food/label-reader");
  return {
    LabelReadError: actual.LabelReadError,
    labelReaderEnabled: () => Boolean(process.env.ANTHROPIC_API_KEY),
    readLabel: async (img: { base64: string; mediaType: string }) => {
      h.reads.push(img);
      return h.next ? h.next() : READING;
    },
  };
});

import * as route from "@/app/api/foods/label/route";
import { LabelReadError } from "@/lib/food/label-reader";
import { __resetLabelLimitMemory } from "@/lib/food/label-limit";
import { LABEL_MAX_BYTES, LABEL_SCANS_PER_DAY, type LabelReading } from "@/lib/food/label";

const READING: LabelReading = {
  isLabel: true, productName: "Oat crisps", brand: null, servingDescription: "30 g", amount: 30, unit: "g",
  nutrients: { ...Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, null])), energy_kcal: 120, protein_g: 3, carbs_g: 22, fat_g: 2 } as LabelReading["nutrients"],
  problem: null,
};
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

function post(bytes: Uint8Array | null, type = "image/jpeg") {
  const form = new FormData();
  if (bytes) form.set("image", new Blob([bytes as BlobPart], { type }), "label.jpg");
  return route.POST(new NextRequest("http://localhost/api/foods/label", { method: "POST", body: form }));
}
const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T;

beforeEach(() => {
  h.db = new FakeDb();
  h.user = "user-a";
  h.reads.length = 0;
  h.next = null;
  __resetLabelLimitMemory();
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
});

describe("/api/foods/label", () => {
  it("needs a session", async () => {
    h.user = null;
    expect((await route.GET()).status).toBe(401);
    expect((await post(JPEG)).status).toBe(401);
    expect(h.reads).toHaveLength(0);
  });

  it("reports disabled and refuses to read without a key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await json(await route.GET())).toMatchObject({ enabled: false });
    expect((await post(JPEG)).status).toBe(503);
    expect(h.reads).toHaveLength(0);
  });

  it("reads a label and returns the facts and what's left today, storing nothing else", async () => {
    expect(await json(await route.GET())).toEqual({ enabled: true, remaining: LABEL_SCANS_PER_DAY, limit: LABEL_SCANS_PER_DAY });
    const res = await post(JPEG);
    expect(res.status).toBe(200);
    const body = await json<{ reading: LabelReading; remaining: number }>(res);
    expect(body.reading.nutrients.energy_kcal).toBe(120);
    expect(body.remaining).toBe(LABEL_SCANS_PER_DAY - 1);
    expect(h.reads[0]).toEqual({ base64: Buffer.from(JPEG).toString("base64"), mediaType: "image/jpeg" });
    // Nothing saved: no food, and the scan row holds only who and when.
    expect(h.db.tables.food).toHaveLength(0);
    expect(h.db.tables.labelScan).toHaveLength(1);
    expect(Object.keys(h.db.tables.labelScan[0]).sort()).toEqual(["createdAt", "id", "userId"]);
  });

  it("rejects missing, oversized and non-image uploads before calling the model", async () => {
    expect((await post(null)).status).toBe(400);
    expect((await post(new Uint8Array(LABEL_MAX_BYTES + 1).fill(0xff))).status).toBe(413);
    expect((await post(new TextEncoder().encode("<svg onload=alert(1)>"), "image/jpeg")).status).toBe(415);
    expect(h.reads).toHaveLength(0);
    expect(h.db.tables.labelScan).toHaveLength(0);
  });

  it(`stops at ${LABEL_SCANS_PER_DAY} a day per user`, async () => {
    for (let i = 0; i < LABEL_SCANS_PER_DAY; i++) expect((await post(JPEG)).status).toBe(200);
    const over = await post(JPEG);
    expect(over.status).toBe(429);
    expect(await json(over)).toMatchObject({ remaining: 0 });
    expect(h.reads).toHaveLength(LABEL_SCANS_PER_DAY);
    // Someone else still has their own allowance.
    h.user = "user-b";
    expect((await post(JPEG)).status).toBe(200);
    expect(await json(await route.GET())).toMatchObject({ remaining: LABEL_SCANS_PER_DAY - 1 });
  });

  it("a failed read doesn't use up a scan; an unreadable photo does", async () => {
    h.next = () => {
      throw new LabelReadError("down", "upstream");
    };
    expect((await post(JPEG)).status).toBe(502);
    expect(h.db.tables.labelScan).toHaveLength(0);

    h.next = () => ({ ...READING, isLabel: false, problem: "Too blurry to read." });
    const res = await post(JPEG);
    expect(res.status).toBe(422);
    expect(await json(res)).toMatchObject({ error: "Too blurry to read." });
    expect(h.db.tables.labelScan).toHaveLength(1);
  });

  it("still limits (per instance) before the label_scans migration is applied", async () => {
    const missing = Object.assign(new Error("table missing"), { code: "P2021" });
    const fail = async () => {
      throw missing;
    };
    Object.assign(h.db.labelScan, { create: fail, count: fail, deleteMany: fail });
    expect(await json(await route.GET())).toMatchObject({ remaining: LABEL_SCANS_PER_DAY });
    for (let i = 0; i < LABEL_SCANS_PER_DAY; i++) expect((await post(JPEG)).status).toBe(200);
    expect((await post(JPEG)).status).toBe(429);
  });
});
