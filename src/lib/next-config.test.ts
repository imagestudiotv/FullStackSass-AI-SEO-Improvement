import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";

/** Settings in next.config.ts that are about what responses reveal. */
describe("next.config", () => {
  it("does not send X-Powered-By (live check, 2026-10-13: it named the framework on every per-request page)", async () => {
    const config = typeof nextConfig === "function" ? await (nextConfig as (phase: string, ctx: object) => Promise<object>)("phase-production-build", {}) : nextConfig;
    expect((config as { poweredByHeader?: boolean }).poweredByHeader).toBe(false);
  });

  it("accepts Server Actions from both brand hosts (client, 2026-12-04: actions from https://repget.com were aborted)", async () => {
    const config = typeof nextConfig === "function" ? await (nextConfig as (phase: string, ctx: object) => Promise<object>)("phase-production-build", {}) : nextConfig;
    const origins = (config as { experimental?: { serverActions?: { allowedOrigins?: string[] } } }).experimental?.serverActions?.allowedOrigins;
    expect(origins).toEqual(expect.arrayContaining(["repget.com", "www.repget.com"]));
    // Host-only entries (Next matches the Origin's host): no scheme, no wildcard that would open every subdomain.
    for (const origin of origins ?? []) expect(origin).toMatch(/^[a-z0-9.-]+$/);
  });
});
