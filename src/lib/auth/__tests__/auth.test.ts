import { beforeEach, describe, expect, it, vi } from "vitest";
import { safeNext } from "../redirect";
import { isOwnPhotoPath } from "@/lib/biometrics/photo-types";

const claims = vi.hoisted(() => ({ result: null as unknown, throws: false }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServer: async () => {
    if (claims.throws) throw new Error("Supabase Auth is not configured");
    return { auth: { getClaims: async () => claims.result } };
  },
}));

import { getUser, requireUser } from "../index";

beforeEach(() => {
  claims.result = null;
  claims.throws = false;
});

describe("getUser / requireUser", () => {
  it("returns the verified subject as the user id", async () => {
    claims.result = { data: { claims: { sub: "u-1", email: "a@b.co" } }, error: null };
    expect(await getUser()).toEqual({ id: "u-1", email: "a@b.co" });
    expect(await requireUser()).toBe("u-1");
  });

  it.each([
    ["no session", { data: null, error: null }],
    ["invalid JWT", { data: null, error: new Error("invalid JWT") }],
    ["claims without sub", { data: { claims: {} }, error: null }],
    ["empty sub", { data: { claims: { sub: "" } }, error: null }],
  ])("%s → signed out, 401", async (_n, result) => {
    claims.result = result;
    expect(await getUser()).toBeNull();
    const res = await requireUser();
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(401);
  });

  it("misconfigured auth fails closed (never a default user)", async () => {
    claims.throws = true;
    expect(await getUser()).toBeNull();
  });
});

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/progress")).toBe("/progress");
    expect(safeNext("/log?add=1")).toBe("/log?add=1");
  });
  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "evil", "", "/a\nb", null, 42])(
    "rejects %s",
    (raw) => {
      expect(safeNext(raw, "/")).toBe("/");
    },
  );
});

describe("isOwnPhotoPath", () => {
  it("only accepts objects inside the user's folder", () => {
    expect(isOwnPhotoPath("u1", "u1/abc.jpg")).toBe(true);
    expect(isOwnPhotoPath("u1", "u2/abc.jpg")).toBe(false);
    expect(isOwnPhotoPath("u1", "local/abc.jpg")).toBe(false);
    expect(isOwnPhotoPath("u1", "u1/../u2/abc.jpg")).toBe(false);
    expect(isOwnPhotoPath("u1", "u10/abc.jpg")).toBe(false);
    expect(isOwnPhotoPath("", "/abc.jpg")).toBe(false);
  });
});
