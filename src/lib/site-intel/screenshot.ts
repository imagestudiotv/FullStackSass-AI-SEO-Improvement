import { createHmac } from "node:crypto";

import { noteRefusal, requireService } from "@/lib/spending/limits";

import { unseal } from "./seal";

/**
 * Website screenshots (12 Dec ticket; shared by the website improvement
 * opportunities and, later, the SEO audit). One small interface, one provider
 * today: ScreenshotOne (https://screenshotone.com/docs/options/), called with
 * a SIGNED GET request so the access key alone cannot be replayed with other
 * options (https://screenshotone.com/docs/signed-requests/); a request too
 * long for an address (an "after" section) goes as POST (MAX_GET_URL_LENGTH).
 *
 * NO KEYS, NO CALLS. Without SCREENSHOTONE_ACCESS_KEY and
 * SCREENSHOTONE_SECRET_KEY every capture answers { ok: false, reason:
 * "unavailable" } at once: nothing is sent and nothing throws.
 *
 * Captures block cookie banners, ads and chat widgets (they would hide the
 * page and are not the customer's design), and can inject CSS and a script -
 * that is how an "after" section is placed into the live page and how the
 * "before" gets its highlight box (lib/opportunities/templates.ts).
 */

export type Device = "desktop" | "mobile";

/** The two sizes every capture uses (the brief: desktop 1440x900, phone 390x844). */
export const VIEWPORTS: Record<Device, { width: number; height: number; scale: number; mobile: boolean }> = {
  desktop: { width: 1440, height: 900, scale: 1, mobile: false },
  mobile: { width: 390, height: 844, scale: 2, mobile: true },
};

export type ScreenshotRequest = {
  /** The page to capture. */
  url: string;
  device: Device;
  fullPage?: boolean;
  /** CSS added to the page before the capture. */
  styles?: string;
  /** JavaScript run in the page before the capture (insert a section, draw a box, scroll). */
  scripts?: string;
  /** The script draws the seal (seal.ts): a picture without it does not show what the script added, and is not used. */
  sealed?: boolean;
  /** Take the picture although the website answers with an error (404, 500): the picture IS the error page. */
  allowErrorPage?: boolean;
  /** Seconds for the whole capture; ScreenshotOne allows up to 90 for a synchronous call. */
  timeoutSeconds?: number;
};

export type ScreenshotResult =
  | { ok: true; image: Buffer; contentType: string; provider: string }
  | { ok: false; reason: "unavailable" | "failed"; error?: string };

export interface ScreenshotProvider {
  readonly name: string;
  /** Whether captures can be made at all (the keys are set). */
  available(): boolean;
  capture(request: ScreenshotRequest): Promise<ScreenshotResult>;
  /** What one capture costs, in US cents, for the run's cost cap. */
  readonly centsPerCapture: number;
}

type Env = Record<string, string | undefined>;

export const SCREENSHOTONE_ENDPOINT = "https://api.screenshotone.com/take";
/** Our default timeout per capture, in seconds; the provider's maximum for a synchronous call is 90. */
export const DEFAULT_TIMEOUT_SECONDS = 45;

/** Seconds to wait after an injected script before the picture is taken. */
export const SCRIPT_SETTLE_SECONDS = 2;
/**
 * A capture's price for the cost cap. ScreenshotOne's paid plans are about
 * $0.004-$0.017 per screenshot; SCREENSHOT_CENTS_PER_CAPTURE overrides it.
 */
export const DEFAULT_CENTS_PER_CAPTURE = 1;

export function screenshotKeys(env: Env = process.env): { accessKey: string; secretKey: string } | null {
  const accessKey = env.SCREENSHOTONE_ACCESS_KEY?.trim();
  const secretKey = env.SCREENSHOTONE_SECRET_KEY?.trim();
  return accessKey && secretKey ? { accessKey, secretKey } : null;
}

/**
 * The signed capture address. The signature is the HMAC-SHA256 (hex) of the
 * exact query string sent, with the secret key, appended as `signature`.
 * Parameter order is kept as built: the string signed is the string sent.
 */
/** The options as query parameters, in the order they are signed. */
function screenshotOneParams(request: ScreenshotRequest, accessKey: string): URLSearchParams {
  const viewport = VIEWPORTS[request.device];
  const timeout = Math.min(90, Math.max(10, Math.round(request.timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS)));
  const params = new URLSearchParams();
  params.set("access_key", accessKey);
  params.set("url", request.url);
  params.set("viewport_width", String(viewport.width));
  params.set("viewport_height", String(viewport.height));
  params.set("device_scale_factor", String(viewport.scale));
  if (viewport.mobile) {
    params.set("viewport_mobile", "true");
    params.set("viewport_has_touch", "true");
  }
  params.set("format", "jpg");
  params.set("image_quality", "82");
  params.set("full_page", request.fullPage ? "true" : "false");
  params.set("block_cookie_banners", "true");
  params.set("block_banners_by_heuristics", "true");
  params.set("block_ads", "true");
  params.set("block_chats", "true");
  params.set("block_trackers", "true");
  params.set("wait_until", "networkidle2");
  params.set("timeout", String(timeout));
  params.set("navigation_timeout", String(Math.min(30, timeout)));
  // Without it the provider refuses a page that answers 4xx/5xx ("host_returned_error").
  if (request.allowErrorPage) params.set("ignore_host_errors", "true");
  if (request.styles) params.set("styles", request.styles);
  if (request.scripts) {
    params.set("scripts", request.scripts);
    // A website that allows only its own scripts refuses ours without this (a live test, 15 Dec 2026).
    params.set("bypass_csp", "true");
    // No scripts_wait_until: the injected section is plain markup, and a page
    // with a video, a chat or analytics never goes network-idle again, so
    // every capture with a script timed out (live, 14 Dec 2026). A short
    // pause lets the browser lay the section out instead.
    params.set("delay", String(SCRIPT_SETTLE_SECONDS));
  }
  return params;
}

export function buildScreenshotOneUrl(request: ScreenshotRequest, keys: { accessKey: string; secretKey: string }): string {
  const query = screenshotOneParams(request, keys.accessKey).toString();
  const signature = createHmac("sha256", keys.secretKey).update(query, "utf8").digest("hex");
  return `${SCREENSHOTONE_ENDPOINT}?${query}&signature=${signature}`;
}

/**
 * Past this length a GET address is at risk with proxies and servers, and an
 * "after" capture carries the whole section (markup and CSS) in its script.
 * Longer requests go as POST with a JSON body: ScreenshotOne accepts that but
 * signs only GET, so a POST carries the access key in the X-Access-Key header,
 * unsigned (the key's "enforce signing" setting must stay off).
 * https://screenshotone.com/docs/getting-started/
 */
export const MAX_GET_URL_LENGTH = 8000;

/** The JSON body for a POST: the same options, with real booleans and numbers. */
export function screenshotOneBody(request: ScreenshotRequest): Record<string, string | number | boolean | string[]> {
  const body: Record<string, string | number | boolean | string[]> = {};
  for (const [key, value] of screenshotOneParams(request, "").entries()) {
    if (key === "access_key") continue;
    // The wait options take several values: a list in JSON, as ScreenshotOne documents them.
    if (key === "wait_until" || key === "scripts_wait_until") body[key] = [value];
    else body[key] = value === "true" ? true : value === "false" ? false : key !== "url" && /^\d+$/.test(value) ? Number(value) : value;
  }
  return body;
}

/** The page did not keep, or did not accept, what the script added. */
export const NOT_IN_PICTURE = "the new section is not in the picture";

/** The biggest picture accepted from the provider. */
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

export function screenshotOneProvider(env: Env = process.env, fetchImpl: typeof fetch = fetch): ScreenshotProvider {
  const cents = Number(env.SCREENSHOT_CENTS_PER_CAPTURE);
  return {
    name: "screenshotone",
    centsPerCapture: Number.isFinite(cents) && cents >= 0 ? cents : DEFAULT_CENTS_PER_CAPTURE,
    available: () => screenshotKeys(env) !== null,
    async capture(request) {
      const keys = screenshotKeys(env);
      if (!keys) return { ok: false, reason: "unavailable" };
      try {
        await requireService("screenshotone");
        const timeout = (request.timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS) + 15;
        const signal = AbortSignal.timeout(timeout * 1000);
        const signed = buildScreenshotOneUrl(request, keys);
        const response =
          signed.length <= MAX_GET_URL_LENGTH
            ? await fetchImpl(signed, { signal })
            : await fetchImpl(SCREENSHOTONE_ENDPOINT, {
                method: "POST",
                headers: { "content-type": "application/json", "x-access-key": keys.accessKey },
                body: JSON.stringify(screenshotOneBody(request)),
                signal,
              });
        if (!response.ok) {
          const detail = (await response.text().catch(() => "")).slice(0, 300);
          await noteRefusal("screenshotone", response.status, detail);
          return { ok: false, reason: "failed", error: `ScreenshotOne ${response.status}${detail ? `: ${detail}` : ""}` };
        }
        const contentType = response.headers.get("content-type")?.split(";")[0].trim() || "image/jpeg";
        if (!contentType.startsWith("image/")) return { ok: false, reason: "failed", error: `Not an image: ${contentType}` };
        const image = Buffer.from(await response.arrayBuffer());
        if (image.byteLength === 0 || image.byteLength > MAX_IMAGE_BYTES) return { ok: false, reason: "failed", error: `Image size ${image.byteLength}` };
        if (!request.sealed) return { ok: true, image, contentType, provider: "screenshotone" };
        const clean = await unseal(image, contentType, VIEWPORTS[request.device].scale);
        return clean ? { ok: true, image: clean, contentType, provider: "screenshotone" } : { ok: false, reason: "failed", error: NOT_IN_PICTURE };
      } catch (error) {
        return { ok: false, reason: "failed", error: error instanceof Error ? error.message : "Capture failed" };
      }
    },
  };
}

/** The provider in use. One today; the interface keeps the callers free of it. */
export function getScreenshotProvider(env: Env = process.env): ScreenshotProvider {
  return screenshotOneProvider(env);
}
