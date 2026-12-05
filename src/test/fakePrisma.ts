// An in-memory stand-in for the slice of Prisma the API uses, so the
// isolation tests run the REAL route handlers and data helpers against two
// users' rows without a database. It applies `where` filters faithfully
// (equality, ranges, not, contains, OR/AND/NOT, compound unique keys) and
// throws P2025 like Prisma when an update/delete matches nothing — which is
// exactly the behaviour the owner-scoped queries rely on.

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;

let seq = 0;
const cuid = () => `c${(++seq).toString(36).padStart(6, "0")}`;

function notFound(): Error {
  return Object.assign(new Error("Record to update not found."), { code: "P2025" });
}

function cmp(a: unknown, b: unknown): number {
  const x = a instanceof Date ? a.getTime() : (a as number | string);
  const y = b instanceof Date ? b.getTime() : (b as number | string);
  return x < y ? -1 : x > y ? 1 : 0;
}

function eq(a: unknown, b: unknown): boolean {
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  return (a ?? null) === (b ?? null);
}

const OPS = new Set(["equals", "gte", "gt", "lte", "lt", "not", "contains", "in", "mode", "startsWith"]);

function matchValue(value: unknown, cond: unknown): boolean {
  if (cond === null || typeof cond !== "object" || cond instanceof Date) return eq(value, cond);
  const c = cond as Record<string, unknown>;
  if (!Object.keys(c).every((k) => OPS.has(k))) return false;
  const insensitive = c.mode === "insensitive";
  const str = (v: unknown) => (insensitive ? String(v).toLowerCase() : String(v));
  if ("equals" in c && !eq(value, c.equals)) return false;
  if ("gte" in c && (value == null || cmp(value, c.gte) < 0)) return false;
  if ("gt" in c && (value == null || cmp(value, c.gt) <= 0)) return false;
  if ("lte" in c && (value == null || cmp(value, c.lte) > 0)) return false;
  if ("lt" in c && (value == null || cmp(value, c.lt) >= 0)) return false;
  if ("not" in c && matchValue(value, c.not)) return false;
  if ("in" in c && !(c.in as unknown[]).some((v) => eq(value, v))) return false;
  if ("contains" in c && (value == null || !str(value).includes(str(c.contains)))) return false;
  if ("startsWith" in c && (value == null || !str(value).startsWith(str(c.startsWith)))) return false;
  return true;
}

export function matches(row: Row, where: Where | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, cond]) => {
    if (cond === undefined) return true;
    if (key === "AND") return (cond as Where[]).every((w) => matches(row, w));
    if (key === "OR") return (cond as Where[]).some((w) => matches(row, w));
    if (key === "NOT") return !matches(row, cond as Where);
    if (key === "source_sourceId") return matches(row, cond as Where);
    return matchValue(row[key], cond);
  });
}

function sortRows(rows: Row[], orderBy: unknown): Row[] {
  const list = (Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : []) as Record<string, "asc" | "desc">[];
  return [...rows].sort((a, b) => {
    for (const o of list) {
      const [k, dir] = Object.entries(o)[0];
      const c = cmp(a[k], b[k]);
      if (c !== 0) return dir === "desc" ? -c : c;
    }
    return 0;
  });
}

interface Args {
  where?: Where;
  data?: Row;
  create?: Row;
  update?: Row;
  include?: Record<string, unknown>;
  select?: Record<string, boolean>;
  orderBy?: unknown;
  take?: number;
}

function model(name: string, db: FakeDb, defaults: () => Row) {
  const table = (): Row[] => db.tables[name];
  const out = (row: Row, args: Args) => {
    let r: Row = db.hydrate(name, row, args.include);
    if (args.select) r = Object.fromEntries(Object.keys(args.select).map((k) => [k, r[k]]));
    return structuredClone(r);
  };
  const strip = (data: Row) => {
    const plain: Row = {};
    const nested: Row = {};
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && !(v instanceof Date) && !Array.isArray(v) && ("create" in v || "upsert" in v)) nested[k] = v;
      else plain[k] = v;
    }
    return { plain, nested };
  };
  const one = (where: Where | undefined) => table().find((r) => matches(r, where));

  return {
    async findMany(args: Args = {}) {
      let rows = sortRows(table().filter((r) => matches(r, args.where)), args.orderBy);
      if (args.take !== undefined) rows = rows.slice(0, args.take);
      return rows.map((r) => out(r, args));
    },
    async findFirst(args: Args = {}) {
      const rows = sortRows(table().filter((r) => matches(r, args.where)), args.orderBy);
      return rows[0] ? out(rows[0], args) : null;
    },
    async findUnique(args: Args) {
      const r = one(args.where);
      return r ? out(r, args) : null;
    },
    async create(args: Args) {
      const { plain, nested } = strip(args.data ?? {});
      const row = { ...defaults(), ...plain };
      table().push(row);
      db.writeNested(name, row, nested);
      return out(row, args);
    },
    async update(args: Args) {
      const row = one(args.where);
      if (!row) throw notFound();
      const { plain, nested } = strip(args.data ?? {});
      Object.assign(row, plain);
      db.writeNested(name, row, nested);
      return out(row, args);
    },
    async upsert(args: Args) {
      const row = one(args.where);
      if (row) return this.update({ ...args, data: args.update });
      return this.create({ ...args, data: args.create });
    },
    async delete(args: Args) {
      const i = table().findIndex((r) => matches(r, args.where));
      if (i < 0) throw notFound();
      const [row] = table().splice(i, 1);
      return structuredClone(row);
    },
    async count(args: Args = {}) {
      return table().filter((r) => matches(r, args.where)).length;
    },
    async deleteMany(args: Args = {}) {
      const keep = table().filter((r) => !matches(r, args.where));
      const count = table().length - keep.length;
      db.tables[name] = keep;
      return { count };
    },
    async groupBy() {
      return [];
    },
  };
}

export class FakeDb {
  tables: Record<string, Row[]> = {
    food: [],
    nutrientProfile: [],
    logEntry: [],
    goal: [],
    biometricEntry: [],
    userProfile: [],
    labelScan: [],
  };

  hydrate(name: string, row: Row, include?: Record<string, unknown>): Row {
    if (!include) return row;
    const r = { ...row };
    if (name === "food" && include.per100g) {
      r.per100g = this.tables.nutrientProfile.find((p) => p.foodId === row.id) ?? null;
    }
    if (name === "logEntry" && include.food) {
      const food = this.tables.food.find((f) => f.id === row.foodId)!;
      const nested = (include.food as { include?: Record<string, unknown> }).include;
      r.food = this.hydrate("food", food, nested);
    }
    return r;
  }

  writeNested(name: string, row: Row, nested: Row) {
    if (name !== "food" || !nested.per100g) return;
    const op = nested.per100g as { create?: Row; upsert?: { create: Row; update: Row } };
    const existing = this.tables.nutrientProfile.find((p) => p.foodId === row.id);
    if (op.create) this.tables.nutrientProfile.push({ id: cuid(), foodId: row.id, ...op.create });
    if (op.upsert) {
      if (existing) Object.assign(existing, op.upsert.update);
      else this.tables.nutrientProfile.push({ id: cuid(), foodId: row.id, ...op.upsert.create });
    }
  }

  /** Array form: run the queries in order. Callback form: hand over this
   *  client. (No rollback: tests that need atomicity assert on validation
   *  happening before any write.) */
  async $transaction(arg: unknown): Promise<unknown> {
    if (typeof arg === "function") return (arg as (tx: FakeDb) => Promise<unknown>)(this);
    const out: unknown[] = [];
    for (const p of arg as Promise<unknown>[]) out.push(await p);
    return out;
  }

  // The client surface, keyed like PrismaClient.
  food = model("food", this, () => ({ id: cuid(), ownerId: null, brand: null, servingOptions: [], createdAt: new Date() }));
  logEntry = model("logEntry", this, () => ({ id: cuid(), createdAt: new Date(), loggedAt: new Date() }));
  goal = model("goal", this, () => ({
    id: cuid(),
    activePresets: [],
    weightTargetKg: null,
    mode: "maintain",
    targetRate: null,
    updatedAt: new Date(),
  }));
  biometricEntry = model("biometricEntry", this, () => ({ id: cuid(), value: null, photoUrl: null, note: null, createdAt: new Date() }));
  userProfile = model("userProfile", this, () => ({ units: "metric" }));
  labelScan = model("labelScan", this, () => ({ id: cuid(), createdAt: new Date() }));
}
