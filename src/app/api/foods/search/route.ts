import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { searchFoods } from "@/lib/food";

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;

  const query = request.nextUrl.searchParams.get("q")?.trim();
  if (!query) {
    return Response.json(
      { error: "Missing ?q= search query" },
      { status: 400 },
    );
  }

  try {
    const foods = await searchFoods(auth, query);
    return Response.json({ foods });
  } catch (error) {
    console.error("searchFoods failed:", error);
    return Response.json({ error: "Food search failed" }, { status: 502 });
  }
}
