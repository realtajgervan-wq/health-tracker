import { type NextRequest } from "next/server";
import { createCustomFood, parseCustomFoodInput } from "@/lib/food";

export async function POST(request: NextRequest) {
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

  const food = await createCustomFood(parsed.input);
  return Response.json({ food }, { status: 201 });
}
