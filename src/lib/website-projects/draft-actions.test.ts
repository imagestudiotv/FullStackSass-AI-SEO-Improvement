import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The funnel's draft across the sign-up (draft-actions.ts): saved without an
 * account, claimed only with a session, always into the caller's own
 * workspace (requireOrg), never one the browser names.
 */

const jar = new Map<string, { value: string; options?: Record<string, unknown> }>();
const cookieStore = {
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
  set: (name: string, value: string, options?: Record<string, unknown>) => void jar.set(name, { value, options }),
  delete: (name: string) => void jar.delete(name),
};
const session = vi.fn();
const startProject = vi.fn();
const sharedOnly = vi.fn();

vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth-guard", () => ({ getSession: () => session() }));
vi.mock("@/lib/tenant", () => ({ requireOrg: async () => ({ orgId: "org_own", userId: "user_1" }) }));
vi.mock("@/lib/i18n/app-locale", () => ({ getAppMessages: async () => ({ locale: "en", t: {} }) }));
vi.mock("@/lib/websites/accessible", () => ({ hasOnlySharedWork: () => sharedOnly() }));
vi.mock("./service", () => ({ startProject: (...args: unknown[]) => startProject(...args) }));

import { claimWebsiteDraft, hasWebsiteDraft, saveWebsiteDraft } from "./draft-actions";
import { DRAFT_COOKIE } from "./draft";

const draft = {
  kind: "improvements",
  requestKey: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  siteType: "technical",
  name: "",
  brief: "Website: acme.com\nFocus: Technical fixes\nThe contact form fails.",
  domain: "acme.com",
  template: "technical-v1",
  locale: "en",
  // Whatever else the browser sends is not kept.
  organizationId: "org_someone_else",
};

beforeEach(() => {
  jar.clear();
  session.mockReset();
  startProject.mockReset();
  sharedOnly.mockReset().mockResolvedValue(false);
});

describe("saveWebsiteDraft", () => {
  it("keeps a valid draft in an httpOnly, same-site cookie for a week, without needing an account", async () => {
    expect(await saveWebsiteDraft(draft)).toEqual({ ok: true });
    const saved = jar.get(DRAFT_COOKIE)!;
    expect(saved.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 7 * 24 * 60 * 60 });
    expect(saved.value).not.toContain("org_someone_else");
    expect(Buffer.from(saved.value, "base64url").toString()).not.toContain("organizationId");
    expect(await hasWebsiteDraft()).toBe(true);
    expect(session).not.toHaveBeenCalled();
  });

  it("refuses a draft the server would refuse, and keeps nothing", async () => {
    expect(await saveWebsiteDraft({ ...draft, brief: "short" })).toEqual({ ok: false });
    expect(await saveWebsiteDraft({ ...draft, domain: null })).toEqual({ ok: false });
    expect(jar.size).toBe(0);
  });
});

describe("claimWebsiteDraft", () => {
  it("does nothing without a draft", async () => {
    expect(await claimWebsiteDraft()).toEqual({ ok: false, code: "none" });
    expect(startProject).not.toHaveBeenCalled();
  });

  it("needs a session, and keeps the draft for after sign-in", async () => {
    await saveWebsiteDraft(draft);
    session.mockResolvedValue(null);
    expect(await claimWebsiteDraft()).toEqual({ ok: false, code: "signedOut" });
    expect(startProject).not.toHaveBeenCalled();
    expect(jar.has(DRAFT_COOKIE)).toBe(true);
  });

  it("opens the project in the caller's own workspace, as the caller, then forgets the draft", async () => {
    await saveWebsiteDraft(draft);
    session.mockResolvedValue({ user: { id: "user_1", name: "Alex Rivera", email: "alex@example.com" } });
    startProject.mockResolvedValue({ ok: true, id: "p1", created: true });
    expect(await claimWebsiteDraft()).toEqual({ ok: true, id: "p1", created: true });
    expect(startProject).toHaveBeenCalledTimes(1);
    const [actor, input] = startProject.mock.calls[0];
    expect(actor).toEqual({ side: "client", organizationId: "org_own", userId: "user_1", locale: "en" });
    expect(input).toMatchObject({
      kind: "improvements",
      requestKey: draft.requestKey,
      name: "acme.com",
      siteType: "technical",
      conceptTemplate: "technical-v1",
      domain: "acme.com",
      contactName: "Alex Rivera",
      contactEmail: "alex@example.com",
    });
    expect(jar.has(DRAFT_COOKIE)).toBe(false);
  });

  it("keeps the draft while too many requests wait, and drops one the server refuses", async () => {
    session.mockResolvedValue({ user: { id: "user_1", name: "Alex", email: "alex@example.com" } });
    await saveWebsiteDraft(draft);
    startProject.mockResolvedValue({ ok: false, error: "wait", code: "tooManyOpen" });
    expect(await claimWebsiteDraft()).toEqual({ ok: false, code: "refused", error: "wait" });
    expect(jar.has(DRAFT_COOKIE)).toBe(true);
    startProject.mockResolvedValue({ ok: false, error: "domain", code: "domain" });
    await claimWebsiteDraft();
    expect(jar.has(DRAFT_COOKIE)).toBe(false);
  });

  it("is not claimed by someone here only for another workspace's website", async () => {
    session.mockResolvedValue({ user: { id: "user_1", name: "Alex", email: "alex@example.com" } });
    sharedOnly.mockResolvedValue(true);
    await saveWebsiteDraft(draft);
    expect(await claimWebsiteDraft()).toEqual({ ok: false, code: "guest" });
    expect(startProject).not.toHaveBeenCalled();
  });
});
