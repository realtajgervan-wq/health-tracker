import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { isBarcode, lookupBarcode } from "@/lib/food";

// 200 { food } when found (the user's own food for this code wins);
// 404 { error, incomplete?: { name, brand } } when it isn't, so the app can
// offer "Add it yourself", prefilled when Open Food Facts knew the name.
export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/api/foods/barcode/[code]">,
) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const { code } = await ctx.params;
  if (!isBarcode(code)) {
    return Response.json({ error: "Invalid barcode" }, { status: 400 });
  }

  try {
    const result = await lookupBarcode(auth, code);
    if (result.status === "found") return Response.json({ food: result.food });
    if (result.status === "incomplete") {
      return Response.json(
        { error: "No nutrition facts for this product", incomplete: { name: result.name, brand: result.brand } },
        { status: 404 },
      );
    }
    return Response.json({ error: "Product not found" }, { status: 404 });
  } catch (error) {
    console.error("lookupBarcode failed:", error);
    return Response.json({ error: "Barcode lookup failed" }, { status: 502 });
  }
}
