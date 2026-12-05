// Cross-user isolation: user A's rows are invisible and untouchable to user
// B on EVERY API route, and every route answers 401 without a session.
//
// These run the real route handlers and the real data helpers (goals,
// biometrics, photos, custom foods, progress) against an in-memory Prisma
// (src/test/fakePrisma.ts). Only three edges are faked: the database, the
// session (who is signed in), and Supabase Storage.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { FakeDb } from "@/test/fakePrisma";

const h = vi.hoisted(() => ({
  db: null as unknown as InstanceType<typeof import("@/test/fakePrisma").FakeDb>,
  user: null as string | null,
  storage: {
    uploads: [] as string[],
    removed: [] as string[],
    signed: [] as string[],
  },
}));

vi.mock("@/lib/db", () => ({
  get prisma() {
    return h.db;
  },
}));

vi.mock("@/lib/auth", () => {
  const unauthorized = () => Response.json({ error: "Not signed in" }, { status: 401 });
  return {
    unauthorized,
    getUser: async () => (h.user ? { id: h.user, email: `${h.user}@example.com` } : null),
    requireUser: async () => h.user ?? unauthorized(),
  };
});

vi.mock("@/lib/supabase/admin", () => ({
  PHOTO_BUCKET: "progress-photos",
  supabaseAdmin: () => ({
    storage: {
      getBucket: async () => ({ data: { public: false } }),
      createBucket: async () => ({ error: null }),
      from: () => ({
        upload: async (path: string) => {
          h.storage.uploads.push(path);
          return { error: null };
        },
        remove: async (paths: string[]) => {
          h.storage.removed.push(...paths);
          return { error: null };
        },
        createSignedUrls: async (paths: string[]) => {
          h.storage.signed.push(...paths);
          return { data: paths.map((path) => ({ path, signedUrl: `https://signed/${path}` })) };
        },
      }),
    },
  }),
}));

// External food sources: nothing remote, so search returns only custom foods.
vi.mock("@/lib/food/usda", () => ({ searchUsdaFoods: async () => [] }));
vi.mock("@/lib/food/off", () => ({ lookupOffBarcode: async () => null }));

import * as logRoute from "@/app/api/log/route";
import * as logIdRoute from "@/app/api/log/[id]/route";
import * as recentRoute from "@/app/api/log/recent/route";
import * as copyRoute from "@/app/api/log/copy/route";
import * as moveRoute from "@/app/api/log/move/route";
import * as quickRoute from "@/app/api/log/quick/route";
import * as progressRoute from "@/app/api/progress/route";
import * as goalsRoute from "@/app/api/goals/route";
import * as profileRoute from "@/app/api/profile/route";
import * as bioRoute from "@/app/api/biometrics/route";
import * as photosRoute from "@/app/api/biometrics/photos/route";
import * as photoIdRoute from "@/app/api/biometrics/photos/[id]/route";
import * as customRoute from "@/app/api/foods/custom/route";
import * as customIdRoute from "@/app/api/foods/custom/[id]/route";
import * as searchRoute from "@/app/api/foods/search/route";
import * as barcodeRoute from "@/app/api/foods/barcode/[code]/route";
import * as labelRoute from "@/app/api/foods/label/route";

const A = "aaaaaaaa-0000-4000-8000-00000000000a";
const B = "bbbbbbbb-0000-4000-8000-00000000000b";
const DAY = "2026-12-04";

const url = (path: string) => `http://localhost:3100${path}`;
const get = (path: string) => new NextRequest(url(path));
const send = (path: string, method: string, body?: unknown) =>
  new NextRequest(url(path), {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
// Route handlers take Next's typed RouteContext; the tests only need params.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as any;

function as(user: string | null) {
  h.user = user;
}

async function json<T = Record<string, unknown>>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

/** A shared-cache (USDA) food anyone may log. */
async function seedSharedFood(): Promise<string> {
  const food = await h.db.food.create({
    data: {
      source: "usda",
      sourceId: "173944",
      name: "Banana, raw",
      defaultServingG: 118,
      per100g: { create: { energy_kcal: 89, protein_g: 1.1, carbs_g: 22.8, fat_g: 0.3 } },
    },
  });
  return food.id as string;
}

const CUSTOM = {
  name: "Gran's flapjack",
  servingGrams: 50,
  perServing: { energy_kcal: 220, protein_g: 3, carbs_g: 30, fat_g: 10 },
};

beforeEach(() => {
  h.db = new FakeDb();
  h.user = null;
  h.storage.uploads.length = 0;
  h.storage.removed.length = 0;
  h.storage.signed.length = 0;
});

describe("every route needs a session", () => {
  const cases: Array<[string, () => Promise<Response>]> = [
    ["GET /api/log", () => logRoute.GET(get(`/api/log?date=${DAY}`))],
    ["POST /api/log", () => logRoute.POST(send("/api/log", "POST", {}))],
    ["PATCH /api/log/[id]", () => logIdRoute.PATCH(send("/api/log/x", "PATCH", {}), ctx({ id: "x" }))],
    ["DELETE /api/log/[id]", () => logIdRoute.DELETE(send("/api/log/x", "DELETE"), ctx({ id: "x" }))],
    ["GET /api/log/recent", () => recentRoute.GET(get("/api/log/recent"))],
    ["POST /api/log/copy", () => copyRoute.POST(send("/api/log/copy", "POST", {}))],
    ["POST /api/log/move", () => moveRoute.POST(send("/api/log/move", "POST", {}))],
    ["POST /api/log/quick", () => quickRoute.POST(send("/api/log/quick", "POST", {}))],
    ["GET /api/progress", () => progressRoute.GET(get(`/api/progress?from=${DAY}&to=${DAY}`))],
    ["GET /api/goals", () => goalsRoute.GET()],
    ["PUT /api/goals", () => goalsRoute.PUT(send("/api/goals", "PUT", {}))],
    ["GET /api/profile", () => profileRoute.GET()],
    ["PUT /api/profile", () => profileRoute.PUT(send("/api/profile", "PUT", {}))],
    ["GET /api/biometrics", () => bioRoute.GET(get(`/api/biometrics?type=weight&from=${DAY}&to=${DAY}`))],
    ["POST /api/biometrics", () => bioRoute.POST(send("/api/biometrics", "POST", {}))],
    ["GET /api/biometrics/photos", () => photosRoute.GET(get(`/api/biometrics/photos?from=${DAY}&to=${DAY}`))],
    ["POST /api/biometrics/photos", () => photosRoute.POST(send("/api/biometrics/photos", "POST"))],
    [
      "DELETE /api/biometrics/photos/[id]",
      () => photoIdRoute.DELETE(send("/api/biometrics/photos/x", "DELETE"), ctx({ id: "x" })),
    ],
    ["POST /api/foods/custom", () => customRoute.POST(send("/api/foods/custom", "POST", {}))],
    [
      "PATCH /api/foods/custom/[id]",
      () => customIdRoute.PATCH(send("/api/foods/custom/x", "PATCH", {}), ctx({ id: "x" })),
    ],
    ["GET /api/foods/search", () => searchRoute.GET(get("/api/foods/search?q=banana"))],
    ["GET /api/foods/label", () => labelRoute.GET()],
    ["POST /api/foods/label", () => labelRoute.POST(send("/api/foods/label", "POST", {}))],
    [
      "GET /api/foods/barcode/[code]",
      () => barcodeRoute.GET(get("/api/foods/barcode/3017624010701"), ctx({ code: "3017624010701" })),
    ],
  ];

  it.each(cases)("%s → 401 when signed out", async (_name, call) => {
    as(null);
    const res = await call();
    expect(res.status).toBe(401);
  });

  it("covers every route handler in src/app/api", async () => {
    const { readdirSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) {
          if (name !== "__tests__") walk(p);
        } else if (name === "route.ts") {
          found.push(p);
        }
      }
    };
    walk(join(process.cwd(), "src/app/api"));
    const src = await Promise.all(found.map(async (p) => (await import("node:fs")).readFileSync(p, "utf8")));
    const methods = found.flatMap((p, i) =>
      [...src[i].matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)/g)].map(
        (m) => `${m[1]} /api${p.split("src/app/api")[1].replace(/\/route\.ts$/, "")}`,
      ),
    );
    expect(methods.sort()).toEqual(cases.map(([n]) => n).sort());
  });
});

describe("food log", () => {
  it("B can't read, edit or delete A's entries", async () => {
    const foodId = await seedSharedFood();
    as(A);
    const created = await logRoute.POST(send("/api/log", "POST", { date: DAY, meal: "lunch", foodId, gramsConsumed: 100 }));
    expect(created.status).toBe(201);
    const { entry } = await json<{ entry: { id: string } }>(created);

    as(B);
    const list = await json<{ entries: unknown[] }>(await logRoute.GET(get(`/api/log?date=${DAY}`)));
    expect(list.entries).toEqual([]);

    const patch = await logIdRoute.PATCH(send(`/api/log/${entry.id}`, "PATCH", { gramsConsumed: 999 }), ctx({ id: entry.id }));
    expect(patch.status).toBe(404);
    const del = await logIdRoute.DELETE(send(`/api/log/${entry.id}`, "DELETE"), ctx({ id: entry.id }));
    expect(del.status).toBe(404);

    const recent = await json<{ recent: unknown[] }>(await recentRoute.GET(get("/api/log/recent")));
    expect(recent.recent).toEqual([]);
    const progress = await json<{ days: unknown[] }>(await progressRoute.GET(get(`/api/progress?from=${DAY}&to=${DAY}`)));
    expect(progress.days).toEqual([]);

    // A's entry is untouched.
    as(A);
    const mine = await json<{ entries: Array<{ gramsConsumed: number }> }>(await logRoute.GET(get(`/api/log?date=${DAY}`)));
    expect(mine.entries).toHaveLength(1);
    expect(mine.entries[0].gramsConsumed).toBe(100);
    const aRecent = await json<{ recent: unknown[] }>(await recentRoute.GET(get("/api/log/recent")));
    expect(aRecent.recent).toHaveLength(1);
    const aProgress = await json<{ days: unknown[] }>(await progressRoute.GET(get(`/api/progress?from=${DAY}&to=${DAY}`)));
    expect(aProgress.days).toHaveLength(1);
  });

  it("new entries are stamped with the signed-in user, whatever the body says", async () => {
    const foodId = await seedSharedFood();
    as(B);
    await logRoute.POST(send("/api/log", "POST", { date: DAY, meal: "lunch", foodId, gramsConsumed: 50, userId: A }));
    expect(h.db.tables.logEntry.map((r) => r.userId)).toEqual([B]);
  });

  it("each user's edit and delete still work on their own rows", async () => {
    const foodId = await seedSharedFood();
    as(B);
    const { entry } = await json<{ entry: { id: string } }>(
      await logRoute.POST(send("/api/log", "POST", { date: DAY, meal: "dinner", foodId, gramsConsumed: 80 })),
    );
    const patch = await logIdRoute.PATCH(send(`/api/log/${entry.id}`, "PATCH", { gramsConsumed: 90 }), ctx({ id: entry.id }));
    expect(patch.status).toBe(200);
    const del = await logIdRoute.DELETE(send(`/api/log/${entry.id}`, "DELETE"), ctx({ id: entry.id }));
    expect(del.status).toBe(204);
  });
});

describe("moving and copying entries", () => {
  type Entry = { id: string; date: string; loggedAt: string; meal: string; gramsConsumed: number };
  const log = async (foodId: string, loggedAt: string, grams = 100) =>
    (
      await json<{ entry: Entry }>(
        await logRoute.POST(send("/api/log", "POST", { date: loggedAt.slice(0, 10), loggedAt, foodId, gramsConsumed: grams })),
      )
    ).entry;

  it("B can't move A's entry to another time or day", async () => {
    const foodId = await seedSharedFood();
    as(A);
    const entry = await log(foodId, `${DAY}T08:15`);

    as(B);
    for (const body of [{ loggedAt: `${DAY}T19:00` }, { loggedAt: "2026-12-01T08:15" }]) {
      const res = await logIdRoute.PATCH(send(`/api/log/${entry.id}`, "PATCH", body), ctx({ id: entry.id }));
      expect(res.status).toBe(404);
    }
    // Still exactly where A left it.
    const row = h.db.tables.logEntry.find((r) => r.id === entry.id)!;
    expect((row.loggedAt as Date).toISOString().slice(0, 16)).toBe(`${DAY}T08:15`);
    expect((row.date as Date).toISOString().slice(0, 10)).toBe(DAY);
    expect(row.userId).toBe(A);
  });

  it("B can't move A's meal as a group, alone or mixed in with their own", async () => {
    const foodId = await seedSharedFood();
    as(A);
    const a1 = await log(foodId, `${DAY}T12:30`);
    as(B);
    const b1 = await log(foodId, `${DAY}T13:00`);

    for (const ids of [[a1.id], [b1.id, a1.id]]) {
      const res = await moveRoute.POST(send("/api/log/move", "POST", { ids, loggedAt: "2026-12-01T07:00" }));
      expect(res.status).toBe(404);
    }
    // Neither A's nor B's entry moved.
    const times = h.db.tables.logEntry.map((r) => (r.loggedAt as Date).toISOString().slice(0, 16)).sort();
    expect(times).toEqual([`${DAY}T12:30`, `${DAY}T13:00`]);

    // B can move their own.
    const own = await moveRoute.POST(send("/api/log/move", "POST", { ids: [b1.id], loggedAt: "2026-12-01T07:00" }));
    expect(own.status).toBe(200);
    expect((await json<{ entries: Entry[] }>(own)).entries[0]).toMatchObject({ date: "2026-12-01", meal: "breakfast" });
  });

  it("B can't copy A's entries, alone or mixed in with their own", async () => {
    const foodId = await seedSharedFood();
    as(A);
    const a1 = await log(foodId, `${DAY}T12:30`);
    const a2 = await log(foodId, `${DAY}T12:40`);
    as(B);
    const b1 = await log(foodId, `${DAY}T13:00`);

    const onlyA = await copyRoute.POST(send("/api/log/copy", "POST", { ids: [a1.id, a2.id], loggedAt: "2026-12-05T12:00" }));
    expect(onlyA.status).toBe(404);
    const mixed = await copyRoute.POST(send("/api/log/copy", "POST", { ids: [b1.id, a1.id], loggedAt: "2026-12-05T12:00" }));
    expect(mixed.status).toBe(404);

    // Nothing was created for anyone.
    expect(h.db.tables.logEntry).toHaveLength(3);
    as(A);
    const aNext = await json<{ entries: unknown[] }>(await logRoute.GET(get("/api/log?date=2026-12-05")));
    expect(aNext.entries).toEqual([]);
  });

  it("the owner can change the time, move to another day, and copy a meal", async () => {
    const foodId = await seedSharedFood();
    as(A);
    const e1 = await log(foodId, `${DAY}T12:30`, 150);
    const e2 = await log(foodId, `${DAY}T12:50`, 50);
    expect(e1.meal).toBe("lunch"); // derived from the time, none sent

    const later = await logIdRoute.PATCH(send(`/api/log/${e1.id}`, "PATCH", { loggedAt: `${DAY}T19:05` }), ctx({ id: e1.id }));
    expect(later.status).toBe(200);
    const moved = (await json<{ entry: Entry }>(later)).entry;
    expect(moved).toMatchObject({ date: DAY, loggedAt: `${DAY}T19:05`, meal: "dinner" });

    const otherDay = await logIdRoute.PATCH(send(`/api/log/${e1.id}`, "PATCH", { loggedAt: "2026-12-03T08:00" }), ctx({ id: e1.id }));
    expect((await json<{ entry: Entry }>(otherDay)).entry).toMatchObject({ date: "2026-12-03", loggedAt: "2026-12-03T08:00" });

    const copy = await copyRoute.POST(send("/api/log/copy", "POST", { ids: [e2.id, e1.id], loggedAt: "2026-12-06T18:00" }));
    expect(copy.status).toBe(201);
    const { entries } = await json<{ entries: Entry[] }>(copy);
    // e1 (Dec 3, 08:00) is earliest, so it lands at 18:00; e2 keeps its offset
    // (a day later) but is clamped to the target day.
    expect(entries.map((e) => [e.date, e.loggedAt, e.gramsConsumed])).toEqual([
      ["2026-12-06", "2026-12-06T18:00", 150],
      ["2026-12-06", "2026-12-06T23:59", 50],
    ]);
    expect(h.db.tables.logEntry.filter((r) => r.userId === A)).toHaveLength(4);
  });

  it("copies keep the source's spacing on the target day", async () => {
    const foodId = await seedSharedFood();
    as(A);
    const e1 = await log(foodId, `${DAY}T08:00`);
    const e2 = await log(foodId, `${DAY}T08:20`);
    const res = await copyRoute.POST(send("/api/log/copy", "POST", { ids: [e1.id, e2.id], loggedAt: "2026-12-05T09:00" }));
    const { entries } = await json<{ entries: Entry[] }>(res);
    expect(entries.map((e) => e.loggedAt)).toEqual(["2026-12-05T09:00", "2026-12-05T09:20"]);
  });
});

describe("quick add", () => {
  type Entry = { id: string; gramsConsumed: number; food: { id: string; source: string; name: string; per100g: Record<string, number | null> } };
  const quick = async (body: Record<string, unknown>) =>
    quickRoute.POST(send("/api/log/quick", "POST", { date: DAY, loggedAt: `${DAY}T13:05`, ...body }));

  it("logs typed calories as a private, hidden food with micros unknown", async () => {
    as(A);
    const res = await quick({ kcal: 650, protein_g: 35, carbs_g: 70, fat_g: 22, name: "Burrito bowl" });
    expect(res.status).toBe(201);
    const { entry } = await json<{ entry: Entry }>(res);
    expect(entry.food).toMatchObject({ source: "quick", name: "Burrito bowl" });
    expect(entry.food.per100g).toMatchObject({ energy_kcal: 650, protein_g: 35, vitamin_c_mg: null, iron_mg: null });
    expect(entry.gramsConsumed).toBe(100);
    expect(h.db.tables.food.find((f) => f.id === entry.food.id)?.ownerId).toBe(A);

    // Not in search, not a Recent chip, not editable as a custom food.
    const search = await json<{ foods: unknown[] }>(await searchRoute.GET(get("/api/foods/search?q=burrito")));
    expect(search.foods).toEqual([]);
    const recent = await json<{ recent: unknown[] }>(await recentRoute.GET(get("/api/log/recent")));
    expect(recent.recent).toEqual([]);
    const asCustom = await customIdRoute.PATCH(
      send(`/api/foods/custom/${entry.food.id}`, "PATCH", CUSTOM),
      ctx({ id: entry.food.id }),
    );
    expect(asCustom.status).toBe(404);
  });

  it("B can't log, re-type, move, copy or delete A's quick add", async () => {
    as(A);
    const { entry } = await json<{ entry: Entry }>(await quick({ kcal: 300 }));

    as(B);
    const log = await logRoute.POST(send("/api/log", "POST", { date: DAY, loggedAt: `${DAY}T13:00`, foodId: entry.food.id, gramsConsumed: 100 }));
    expect(log.status).toBe(400);
    const retype = await logIdRoute.PATCH(send(`/api/log/${entry.id}`, "PATCH", { quick: { kcal: 1 } }), ctx({ id: entry.id }));
    expect(retype.status).toBe(404);
    const copy = await copyRoute.POST(send("/api/log/copy", "POST", { ids: [entry.id], loggedAt: `${DAY}T18:00` }));
    expect(copy.status).toBe(404);
    const del = await logIdRoute.DELETE(send(`/api/log/${entry.id}`, "DELETE"), ctx({ id: entry.id }));
    expect(del.status).toBe(404);

    expect(h.db.tables.logEntry).toHaveLength(1);
    expect(h.db.tables.nutrientProfile.find((p) => p.foodId === entry.food.id)?.energy_kcal).toBe(300);
  });

  it("re-typing gives the entry a fresh food; copies keep theirs; the last delete cleans up", async () => {
    as(A);
    const { entry } = await json<{ entry: Entry }>(await quick({ kcal: 300, protein_g: 20 }));
    const copied = await json<{ entries: Entry[] }>(
      await copyRoute.POST(send("/api/log/copy", "POST", { ids: [entry.id], loggedAt: "2026-12-05T13:05" })),
    );
    expect(copied.entries[0].food.id).toBe(entry.food.id);

    const retyped = await json<{ entry: Entry }>(
      await logIdRoute.PATCH(send(`/api/log/${entry.id}`, "PATCH", { quick: { kcal: 420, protein_g: 30, name: "Bigger" } }), ctx({ id: entry.id })),
    );
    expect(retyped.entry.food.id).not.toBe(entry.food.id);
    expect(retyped.entry.food.per100g.energy_kcal).toBe(420);
    // The copy still points at the old food, which therefore survives.
    expect(h.db.tables.food.some((f) => f.id === entry.food.id)).toBe(true);

    // Grams don't apply to a quick add; calories don't apply to a normal food.
    const grams = await logIdRoute.PATCH(send(`/api/log/${entry.id}`, "PATCH", { gramsConsumed: 50 }), ctx({ id: entry.id }));
    expect(grams.status).toBe(400);
    const shared = await seedSharedFood();
    const normal = await json<{ entry: Entry }>(
      await logRoute.POST(send("/api/log", "POST", { date: DAY, loggedAt: `${DAY}T09:00`, foodId: shared, gramsConsumed: 100 })),
    );
    const typed = await logIdRoute.PATCH(send(`/api/log/${normal.entry.id}`, "PATCH", { quick: { kcal: 5 } }), ctx({ id: normal.entry.id }));
    expect(typed.status).toBe(400);

    // Deleting the copy (last user of the old food) removes that food.
    await logIdRoute.DELETE(send(`/api/log/${copied.entries[0].id}`, "DELETE"), ctx({ id: copied.entries[0].id }));
    expect(h.db.tables.food.some((f) => f.id === entry.food.id)).toBe(false);
    await logIdRoute.DELETE(send(`/api/log/${entry.id}`, "DELETE"), ctx({ id: entry.id }));
    expect(h.db.tables.food.filter((f) => f.source === "quick")).toHaveLength(0);
    // Shared foods are never cleaned up.
    expect(h.db.tables.food.some((f) => f.id === shared)).toBe(true);
  });

  it("rejects a quick add without calories or with a bad time", async () => {
    as(A);
    expect((await quick({ protein_g: 10, kcal: undefined })).status).toBe(400);
    expect((await quick({ kcal: 100, loggedAt: "2026-12-05T13:05" })).status).toBe(400);
  });
});

describe("custom foods", () => {
  it("are private: B can't find, edit or log A's custom food", async () => {
    as(A);
    const res = await customRoute.POST(send("/api/foods/custom", "POST", CUSTOM));
    expect(res.status).toBe(201);
    const { food } = await json<{ food: { id: string } }>(res);
    expect(h.db.tables.food.find((f) => f.id === food.id)?.ownerId).toBe(A);

    as(B);
    const search = await json<{ foods: unknown[] }>(await searchRoute.GET(get("/api/foods/search?q=flapjack")));
    expect(search.foods).toEqual([]);

    const edit = await customIdRoute.PATCH(
      send(`/api/foods/custom/${food.id}`, "PATCH", { ...CUSTOM, name: "Hijacked" }),
      ctx({ id: food.id }),
    );
    expect(edit.status).toBe(404);
    expect(h.db.tables.food.find((f) => f.id === food.id)?.name).toBe("Gran's flapjack");

    const log = await logRoute.POST(send("/api/log", "POST", { date: DAY, meal: "snack", foodId: food.id, gramsConsumed: 50 }));
    expect(log.status).toBe(400);
    expect(h.db.tables.logEntry).toHaveLength(0);

    // The owner can do all three.
    as(A);
    const mine = await json<{ foods: Array<{ id: string }> }>(await searchRoute.GET(get("/api/foods/search?q=flapjack")));
    expect(mine.foods.map((f) => f.id)).toEqual([food.id]);
    const ownEdit = await customIdRoute.PATCH(
      send(`/api/foods/custom/${food.id}`, "PATCH", { ...CUSTOM, name: "Gran's best flapjack" }),
      ctx({ id: food.id }),
    );
    expect(ownEdit.status).toBe(200);
    const ownLog = await logRoute.POST(send("/api/log", "POST", { date: DAY, meal: "snack", foodId: food.id, gramsConsumed: 50 }));
    expect(ownLog.status).toBe(201);
  });

  it("a scanned barcode's own food is private to the person who added it", async () => {
    const code = "0628915117001";
    as(A);
    const missing = await barcodeRoute.GET(get(`/api/foods/barcode/${code}`), ctx({ code }));
    expect(missing.status).toBe(404);
    const made = await customRoute.POST(send("/api/foods/custom", "POST", { ...CUSTOM, barcode: code }));
    expect(made.status).toBe(201);
    const { food } = await json<{ food: { id: string } }>(made);
    expect(h.db.tables.food.find((f) => f.id === food.id)?.ownerId).toBe(A);

    const found = await barcodeRoute.GET(get(`/api/foods/barcode/${code}`), ctx({ code }));
    expect((await json<{ food: { id: string } }>(found)).food.id).toBe(food.id);

    // B scanning the same code sees "not found", not A's food...
    as(B);
    const theirs = await barcodeRoute.GET(get(`/api/foods/barcode/${code}`), ctx({ code }));
    expect(theirs.status).toBe(404);
    // ...and adding it themselves makes a separate row, leaving A's alone.
    const bMade = await customRoute.POST(send("/api/foods/custom", "POST", { ...CUSTOM, name: "B's", barcode: code }));
    const bFood = (await json<{ food: { id: string } }>(bMade)).food;
    expect(bFood.id).not.toBe(food.id);
    expect(h.db.tables.food.find((f) => f.id === food.id)?.name).toBe("Gran's flapjack");
  });

  it("rejects a malformed barcode on a custom food", async () => {
    as(A);
    const res = await customRoute.POST(send("/api/foods/custom", "POST", { ...CUSTOM, barcode: "abc" }));
    expect(res.status).toBe(400);
  });

  it("shared-cache foods stay loggable by everyone", async () => {
    const foodId = await seedSharedFood();
    for (const user of [A, B]) {
      as(user);
      const res = await logRoute.POST(send("/api/log", "POST", { date: DAY, meal: "lunch", foodId, gramsConsumed: 100 }));
      expect(res.status).toBe(201);
    }
  });
});

describe("goals and profile", () => {
  it("B gets their own defaults and can't overwrite A's targets", async () => {
    as(A);
    const put = await goalsRoute.PUT(
      send("/api/goals", "PUT", { macroTargets: { kcal: 2600, protein_g: 170, carbs_g: 280, fat_g: 85 } }),
    );
    expect(put.status).toBe(200);

    as(B);
    const bGoal = await json<{ goal: { macroTargets: { kcal: number } } }>(await goalsRoute.GET());
    expect(bGoal.goal.macroTargets.kcal).toBe(2200); // defaults, not A's 2600
    await goalsRoute.PUT(send("/api/goals", "PUT", { macroTargets: { kcal: 1900, protein_g: 120, carbs_g: 200, fat_g: 65 } }));

    as(A);
    const aGoal = await json<{ goal: { macroTargets: { kcal: number } } }>(await goalsRoute.GET());
    expect(aGoal.goal.macroTargets.kcal).toBe(2600);
    expect(h.db.tables.goal.map((g) => g.userId).sort()).toEqual([A, B].sort());
  });

  it("B can't read or overwrite A's profile or weight", async () => {
    const profile = { age: 31, sex: "female", heightCm: 168, activityLevel: "moderate", units: "metric" };
    as(A);
    expect((await profileRoute.PUT(send("/api/profile", "PUT", profile))).status).toBe(200);
    await bioRoute.POST(send("/api/biometrics", "POST", { date: DAY, type: "weight", value: 64 }));

    as(B);
    const bView = await json<{ profile: unknown; latestWeightKg: unknown; email: string }>(await profileRoute.GET());
    expect(bView.profile).toBeNull();
    expect(bView.latestWeightKg).toBeNull();
    expect(bView.email).toBe(`${B}@example.com`);
    await profileRoute.PUT(send("/api/profile", "PUT", { ...profile, age: 50, sex: "male" }));

    as(A);
    const aView = await json<{ profile: { age: number; sex: string }; latestWeightKg: number }>(await profileRoute.GET());
    expect(aView.profile.age).toBe(31);
    expect(aView.profile.sex).toBe("female");
    expect(aView.latestWeightKg).toBe(64);
  });
});

describe("biometrics", () => {
  it("B can't see A's entries, and same-day writes never merge across users", async () => {
    as(A);
    await bioRoute.POST(send("/api/biometrics", "POST", { date: DAY, type: "water_ml", value: 500 }));
    as(B);
    const bList = await json<{ entries: unknown[] }>(await bioRoute.GET(get(`/api/biometrics?type=water_ml&from=${DAY}&to=${DAY}`)));
    expect(bList.entries).toEqual([]);
    // Water accumulates per day; B's add must start from B's zero, not A's 500.
    const bAdd = await json<{ entry: { value: number } }>(
      await bioRoute.POST(send("/api/biometrics", "POST", { date: DAY, type: "water_ml", value: 250 })),
    );
    expect(bAdd.entry.value).toBe(250);

    as(A);
    const aList = await json<{ entries: Array<{ value: number }> }>(
      await bioRoute.GET(get(`/api/biometrics?type=water_ml&from=${DAY}&to=${DAY}`)),
    );
    expect(aList.entries.map((e) => e.value)).toEqual([500]);
  });
});

describe("progress photos", () => {
  function upload(): NextRequest {
    const form = new FormData();
    form.set("file", new File([new Uint8Array([1, 2, 3])], "p.jpg", { type: "image/jpeg" }));
    form.set("date", DAY);
    return new NextRequest(url("/api/biometrics/photos"), { method: "POST", body: form });
  }

  it("live under the owner's folder; B can't list, sign or delete them", async () => {
    as(A);
    const res = await photosRoute.POST(upload());
    expect(res.status).toBe(201);
    const { photo } = await json<{ photo: { id: string } }>(res);
    expect(h.storage.uploads).toEqual([`${A}/${photo.id}.jpg`]);

    as(B);
    const bList = await json<{ photos: unknown[] }>(await photosRoute.GET(get(`/api/biometrics/photos?from=${DAY}&to=${DAY}`)));
    expect(bList.photos).toEqual([]);
    expect(h.storage.signed).toEqual([]);

    const del = await photoIdRoute.DELETE(send(`/api/biometrics/photos/${photo.id}`, "DELETE"), ctx({ id: photo.id }));
    expect(del.status).toBe(404);
    expect(h.storage.removed).toEqual([]);
    expect(h.db.tables.biometricEntry).toHaveLength(1);

    as(A);
    const aList = await json<{ photos: Array<{ url: string }> }>(
      await photosRoute.GET(get(`/api/biometrics/photos?from=${DAY}&to=${DAY}`)),
    );
    expect(aList.photos.map((p) => p.url)).toEqual([`https://signed/${A}/${photo.id}.jpg`]);
    const own = await photoIdRoute.DELETE(send(`/api/biometrics/photos/${photo.id}`, "DELETE"), ctx({ id: photo.id }));
    expect(own.status).toBe(204);
    expect(h.storage.removed).toEqual([`${A}/${photo.id}.jpg`]);
  });

  it("never signs or deletes an object outside the owner's folder", async () => {
    // A row of A's whose path points into B's folder (corrupt or legacy data).
    const row = await h.db.biometricEntry.create({
      data: { userId: A, date: new Date(`${DAY}T00:00:00.000Z`), type: "photo", photoUrl: `${B}/secret.jpg` },
    });
    as(A);
    const list = await json<{ photos: Array<{ url: string | null }> }>(
      await photosRoute.GET(get(`/api/biometrics/photos?from=${DAY}&to=${DAY}`)),
    );
    expect(list.photos.map((p) => p.url)).toEqual([null]);
    expect(h.storage.signed).toEqual([]);
    await photoIdRoute.DELETE(send(`/api/biometrics/photos/${row.id}`, "DELETE"), ctx({ id: row.id as string }));
    expect(h.storage.removed).toEqual([]);
  });
});

describe("fake prisma sanity", () => {
  it("update/delete with an owner filter that doesn't match throws P2025", async () => {
    const db = new FakeDb();
    const row = await db.logEntry.create({ data: { userId: A, date: new Date(), meal: "lunch", foodId: "f", gramsConsumed: 1 } });
    await expect(db.logEntry.update({ where: { id: row.id as string, userId: B }, data: { gramsConsumed: 2 } })).rejects.toMatchObject({ code: "P2025" });
    await expect(db.logEntry.delete({ where: { id: row.id as string, userId: B } })).rejects.toMatchObject({ code: "P2025" });
  });
});
