import { describe, expect, it } from "vitest";

import { previewAuthBaseUrl, previewTrustedOrigins } from "./preview-origin";

describe("previewTrustedOrigins", () => {
  it("trusts the preview's own unique and branch addresses", () => {
    expect(
      previewTrustedOrigins({
        VERCEL_ENV: "preview",
        VERCEL_URL: "app-abc123-team.vercel.app",
        VERCEL_BRANCH_URL: "app-git-release-team.vercel.app",
      }),
    ).toEqual(["https://app-abc123-team.vercel.app", "https://app-git-release-team.vercel.app"]);
  });

  it("trusts nothing on production, development or an unset environment", () => {
    const hosts = { VERCEL_URL: "app-abc123-team.vercel.app", VERCEL_BRANCH_URL: "app-git-main-team.vercel.app" };
    expect(previewTrustedOrigins({ ...hosts, VERCEL_ENV: "production" })).toEqual([]);
    expect(previewTrustedOrigins({ ...hosts, VERCEL_ENV: "development" })).toEqual([]);
    expect(previewTrustedOrigins(hosts)).toEqual([]);
  });

  it("ignores anything that is not a plain vercel.app hostname", () => {
    expect(
      previewTrustedOrigins({
        VERCEL_ENV: "preview",
        VERCEL_URL: "evil.example.com",
        VERCEL_BRANCH_URL: "x.vercel.app/../evil",
      }),
    ).toEqual([]);
  });

  it("lists one address once", () => {
    expect(previewTrustedOrigins({ VERCEL_ENV: "preview", VERCEL_URL: "a.vercel.app", VERCEL_BRANCH_URL: "A.vercel.app" })).toEqual([
      "https://a.vercel.app",
    ]);
  });
});

describe("previewAuthBaseUrl", () => {
  const configured = "https://www.repget.com";

  it("uses the page's own origin on a vercel.app preview", () => {
    expect(
      previewAuthBaseUrl(configured, { protocol: "https:", hostname: "app-git-x-team.vercel.app", origin: "https://app-git-x-team.vercel.app" }),
    ).toBe("https://app-git-x-team.vercel.app");
  });

  it("keeps the configured address on the real site, a laptop and the server", () => {
    expect(previewAuthBaseUrl(configured, { protocol: "https:", hostname: "www.repget.com", origin: "https://www.repget.com" })).toBe(configured);
    expect(previewAuthBaseUrl(configured, { protocol: "http:", hostname: "localhost", origin: "http://localhost:3001" })).toBe(configured);
    expect(previewAuthBaseUrl(configured, undefined)).toBe(configured);
  });
});
