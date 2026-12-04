import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { lookupBarcode } from "@/lib/food";

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/api/foods/barcode/[code]">,
) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const { code } = await ctx.params;
  if (!/^\d{6,14}$/.test(code)) {
    return Response.json({ error: "Invalid barcode" }, { status: 400 });
  }

  try {
    const food = await lookupBarcode(code);
    if (!food) {
      return Response.json({ error: "Product not found" }, { status: 404 });
    }
    return Response.json({ food });
  } catch (error) {
    console.error("lookupBarcode failed:", error);
    return Response.json({ error: "Barcode lookup failed" }, { status: 502 });
  }
}
