import "server-only";

// Per-user daily limit for the label reader (LABEL_SCANS_PER_DAY in a
// rolling 24 hours), stored in label_scans: who and when, nothing else.
// Until that table's migration is applied, it falls back to a per-server-
// instance count, which still caps each instance but isn't shared between
// them (noted in DEPLOY.md).

import { prisma } from "@/lib/db";
import { LABEL_SCANS_PER_DAY } from "./label";

const DAY_MS = 24 * 60 * 60 * 1000;
const memory = new Map<string, number[]>();
let warned = false;

function tableMissing(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && (error as { code: unknown }).code === "P2021");
}

function fallback(): void {
  if (!warned) {
    warned = true;
    console.warn("label_scans table missing: using a per-instance label scan limit until the migration is applied");
  }
}

function memoryRecent(userId: string, now: number): number[] {
  const recent = (memory.get(userId) ?? []).filter((t) => now - t < DAY_MS);
  memory.set(userId, recent);
  return recent;
}

export async function labelScansRemaining(userId: string, now = new Date()): Promise<number> {
  try {
    const used = await prisma.labelScan.count({
      where: { userId, createdAt: { gte: new Date(now.getTime() - DAY_MS) } },
    });
    return Math.max(0, LABEL_SCANS_PER_DAY - used);
  } catch (error) {
    if (!tableMissing(error)) throw error;
    fallback();
    return Math.max(0, LABEL_SCANS_PER_DAY - memoryRecent(userId, now.getTime()).length);
  }
}

export type ScanTicket = { ok: true; remaining: number; refund: () => Promise<void> } | { ok: false };

/** Take one scan from today's allowance (insert, then count, so it holds under concurrency). */
export async function takeLabelScan(userId: string, now = new Date()): Promise<ScanTicket> {
  try {
    const row = await prisma.labelScan.create({ data: { userId, createdAt: now } });
    const used = await prisma.labelScan.count({
      where: { userId, createdAt: { gte: new Date(now.getTime() - DAY_MS) } },
    });
    const refund = async () => {
      await prisma.labelScan.deleteMany({ where: { id: row.id, userId } });
    };
    if (used > LABEL_SCANS_PER_DAY) {
      await refund();
      return { ok: false };
    }
    // Housekeeping: older rows no longer count for anything.
    await prisma.labelScan.deleteMany({ where: { userId, createdAt: { lt: new Date(now.getTime() - 2 * DAY_MS) } } });
    return { ok: true, remaining: LABEL_SCANS_PER_DAY - used, refund };
  } catch (error) {
    if (!tableMissing(error)) throw error;
    fallback();
    const t = now.getTime();
    const recent = memoryRecent(userId, t);
    if (recent.length >= LABEL_SCANS_PER_DAY) return { ok: false };
    recent.push(t);
    return {
      ok: true,
      remaining: LABEL_SCANS_PER_DAY - recent.length,
      refund: async () => {
        const i = recent.indexOf(t);
        if (i >= 0) recent.splice(i, 1);
      },
    };
  }
}

/** Tests only. */
export function __resetLabelLimitMemory(): void {
  memory.clear();
  warned = false;
}
