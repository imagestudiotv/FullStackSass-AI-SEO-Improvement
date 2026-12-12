/**
 * Signing in on a Vercel PREVIEW (owner's OK, 2026-12-13: "allow preview sign-in").
 *
 * Better Auth trusts only its baseURL (BETTER_AUTH_URL), so a sign-in posted
 * from a preview's own address was refused with 403 and nobody could check a
 * signed-in screen before a release. On a preview only, the deployment's own
 * addresses are trusted too: its unique URL (VERCEL_URL) and its branch URL
 * (VERCEL_BRANCH_URL), both set by Vercel. Previews are behind Vercel's own
 * login (Deployment Protection), so only the team reaches them.
 *
 * Production never gets anything from here: the list is empty unless
 * VERCEL_ENV is exactly "preview" (lib/deployment.ts).
 *
 * NO IMPORTS from "@/" paths that need the server: the browser half
 * (previewAuthBaseUrl) runs in lib/auth-client.ts.
 */
import { isPreviewDeployment } from "@/lib/deployment";

/** Only plain Vercel hostnames, nothing that could smuggle a path or a port. */
const VERCEL_HOST = /^[a-z0-9-]+\.vercel\.app$/;

/** Origins the server trusts for sign-in on a preview; [] everywhere else. */
export function previewTrustedOrigins(env: Record<string, string | undefined> = process.env): string[] {
  if (!isPreviewDeployment(env.VERCEL_ENV)) return [];
  const hosts = [env.VERCEL_URL, env.VERCEL_BRANCH_URL]
    .map((host) => host?.trim().toLowerCase())
    .filter((host): host is string => Boolean(host && VERCEL_HOST.test(host)));
  return [...new Set(hosts)].map((host) => `https://${host}`);
}

/**
 * The browser's auth address. On a *.vercel.app page it is the page's own
 * origin, so the sign-in request stays on the preview (the configured
 * NEXT_PUBLIC_APP_URL may name another host). Everywhere else - the real site,
 * a laptop - it is the configured address, exactly as before.
 */
export function previewAuthBaseUrl(
  configured: string | undefined,
  location: { protocol: string; hostname: string; origin: string } | undefined,
): string | undefined {
  if (location && location.protocol === "https:" && VERCEL_HOST.test(location.hostname.toLowerCase())) {
    return location.origin;
  }
  return configured;
}
