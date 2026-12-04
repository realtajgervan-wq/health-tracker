import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { parseCustomFoodInput, updateCustomFood } from "@/lib/food";

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/foods/custom/[id]">,
) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = parseCustomFoodInput(body);
  if ("error" in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const food = await updateCustomFood(auth, id, parsed.input);
  if (!food) {
    return Response.json({ error: "Custom food not found" }, { status: 404 });
  }
  return Response.json({ food });
}
