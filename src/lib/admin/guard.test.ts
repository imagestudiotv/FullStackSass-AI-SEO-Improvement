import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Admin authorization: an allowlisted address counts only once it is PROVEN
 * (emailVerified strictly true). requireAdmin() - the gate on admin pages,
 * server actions and operations - and isAdmin() - the gate on
 * /api/stripe/whoami and the menu - must give the same answer.
 */

const state = vi.hoisted(() => ({ session: null as unknown, path: null as string | null }));
vi.mock("@/lib/auth-guard", () => ({ getSession: vi.fn(async () => state.session) }));
// The page being rendered, as src/proxy.ts passes it on.
vi.mock("next/headers", () => ({ headers: async () => new Headers(state.path ? { "x-repget-path": state.path } : {}) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`redirect:${to}`), { redirectTo: to });
  },
}));

import { adminFromSession, isAdmin, NotAdminError, requireAdmin } from "./guard";

function session(user: Record<string, unknown>) {
  return { user: { id: "user_1", email: "owner@admin.test", ...user }, session: { id: "s1" } };
}

async function decision() {
  const allowed = await requireAdmin().then(
    () => true,
    (error) => {
      expect(error).toBeInstanceOf(NotAdminError);
      return false;
    },
  );
  // The menu / API predicate never disagrees with the server gate.
  expect(await isAdmin()).toBe(allowed);
  return allowed;
}

beforeEach(() => {
  vi.stubEnv("ADMIN_EMAILS", "owner@admin.test, second@admin.test");
  state.session = null;
  state.path = null;
});

describe("admin authorization", () => {
  it("sends an unauthenticated caller (expired session) to sign-in, back to the same page - not an error page (client, 2026-12-04)", async () => {
    state.path = "/admin/network?page=2";
    await expect(requireAdmin()).rejects.toMatchObject({ redirectTo: "/sign-in?next=%2Fadmin%2Fnetwork%3Fpage%3D2" });
    expect(await isAdmin()).toBe(false);
    // Without the proxy's header: back to the admin overview.
    state.path = null;
    await expect(requireAdmin()).rejects.toMatchObject({ redirectTo: "/sign-in?next=%2Fadmin" });
    // A crafted header never becomes an off-site redirect.
    state.path = "//evil.example";
    await expect(requireAdmin()).rejects.toMatchObject({ redirectTo: "/sign-in" });
  });

  it("still answers a signed-in non-admin with NotAdminError (404), never the sign-in page", async () => {
    state.path = "/admin";
    state.session = session({ email: "customer@example.test", emailVerified: true });
    await expect(requireAdmin()).rejects.toBeInstanceOf(NotAdminError);
    await expect(requireAdmin()).rejects.toMatchObject({ status: 404 });
  });

  it("refuses an allowlisted address that is not verified", async () => {
    state.session = session({ emailVerified: false });
    expect(await decision()).toBe(false);
  });

  it.each([
    ["missing", {}],
    ["null", { emailVerified: null }],
    ["a truthy non-boolean", { emailVerified: "true" }],
    ["1", { emailVerified: 1 }],
  ])("refuses when verification information is %s", async (_label, user) => {
    state.session = session(user);
    expect(await decision()).toBe(false);
  });

  it("refuses a verified address that is not on the allowlist", async () => {
    state.session = session({ email: "customer@example.test", emailVerified: true });
    expect(await decision()).toBe(false);
  });

  it("admits a verified allowlisted administrator, matching case-insensitively", async () => {
    state.session = session({ email: "Owner@Admin.TEST", emailVerified: true });
    expect(await decision()).toBe(true);
    await expect(requireAdmin()).resolves.toEqual({ userId: "user_1", email: "Owner@Admin.TEST" });
  });

  it.each(["", " , ,"])("admits nobody when the allowlist is empty (%j)", async (value) => {
    vi.stubEnv("ADMIN_EMAILS", value);
    state.session = session({ emailVerified: true });
    expect(await decision()).toBe(false);
  });

  it("decides from the session's CURRENT email, so a changed address loses access", () => {
    expect(adminFromSession(session({ email: "moved@elsewhere.test", emailVerified: true }))).toBeNull();
  });
});
