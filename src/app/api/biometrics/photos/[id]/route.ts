import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { deletePhoto } from "@/lib/biometrics/photos";

// DELETE /api/biometrics/photos/[id]
// Removes the file from the private bucket first, then the BiometricEntry row.
export async function DELETE(
  _request: NextRequest,
  ctx: RouteContext<"/api/biometrics/photos/[id]">,
) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;

  try {
    const result = await deletePhoto(auth, id);
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.status });
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unexpected error" },
      { status: 500 },
    );
  }
}
