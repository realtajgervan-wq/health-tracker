import Link from "next/link";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

// Phase 0 proof: read the seeded Food row back from Supabase and display it.
export default async function Home() {
  let food = null;
  let dbError: string | null = null;

  try {
    food = await prisma.food.findFirst({ include: { per100g: true } });
  } catch (e) {
    dbError = e instanceof Error ? e.message : String(e);
  }

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="mb-2 flex items-baseline justify-between">
          <p className="text-xs uppercase tracking-[0.2em] text-text-faint">
            Phase 0 · database check
          </p>
          <Link href="/log" className="text-sm text-accent">
            Log →
          </Link>
        </div>

        {dbError ? (
          <div className="rounded-panel border border-edge bg-surface p-6">
            <h1 className="mb-2 font-medium text-warn">Database not reachable</h1>
            <p className="text-sm leading-relaxed text-text-muted">
              Fill in <code className="font-mono text-text">.env.local</code>, then run{" "}
              <code className="font-mono text-text">npm run db:migrate</code> and{" "}
              <code className="font-mono text-text">npm run db:seed</code>.
            </p>
            <p className="mt-4 break-all font-mono text-xs text-text-faint">{dbError}</p>
          </div>
        ) : !food ? (
          <div className="rounded-panel border border-edge bg-surface p-6">
            <h1 className="mb-2 font-medium">No foods yet</h1>
            <p className="text-sm text-text-muted">
              Run <code className="font-mono text-text">npm run db:seed</code> to insert the
              test row.
            </p>
          </div>
        ) : (
          <div className="glow-accent rounded-panel border border-edge bg-surface p-6">
            <div className="mb-6 flex items-baseline justify-between gap-4">
              <h1 className="text-xl font-medium tracking-tight">{food.name}</h1>
              <span className="rounded-control bg-accent-faint px-2 py-0.5 font-mono text-xs text-accent">
                {food.source}:{food.sourceId}
              </span>
            </div>

            <dl className="grid grid-cols-4 gap-3 text-center">
              {[
                { label: "kcal", value: food.per100g?.energy_kcal },
                { label: "protein", value: food.per100g?.protein_g, unit: "g" },
                { label: "carbs", value: food.per100g?.carbs_g, unit: "g" },
                { label: "fat", value: food.per100g?.fat_g, unit: "g" },
              ].map(({ label, value, unit }) => (
                <div key={label} className="rounded-control bg-surface-raised py-3">
                  <dd className="text-lg font-medium tabular-nums text-accent">
                    {value ?? "—"}
                    {unit && <span className="text-xs text-text-muted"> {unit}</span>}
                  </dd>
                  <dt className="mt-1 text-xs text-text-muted">{label}</dt>
                </div>
              ))}
            </dl>

            <p className="mt-6 text-xs text-text-faint">
              per 100 g · default serving {food.defaultServingG} g · potassium{" "}
              <span className="tabular-nums text-text-muted">
                {food.per100g?.potassium_mg ?? "—"} mg
              </span>
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
