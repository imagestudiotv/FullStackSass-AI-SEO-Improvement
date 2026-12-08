import { isLocale, type Locale } from "@/lib/i18n/config";

import { cleanProjectUrl, type WebsiteProjectKind } from "./shared";
import type { StartProjectInput } from "./service";
import { isSiteTypeFor, TEMPLATE_PATTERN, type SiteType } from "./workspace-shared";

/**
 * The funnel's draft (Dec 8 ticket): what a visitor typed on /website-creation
 * or /website-improvements before they had an account. It must survive the
 * sign-up - a Google round trip or a one-time code - and then become a
 * project in the NEW account's workspace.
 *
 * HOW IT TRAVELS. Saved by a server action (draft-actions.ts) in an httpOnly
 * cookie on this site, a week at most, and turned into a project by the
 * workspace (/website-projects) on the first visit with a session. The
 * cookie holds only what the visitor typed; nothing in it is trusted:
 * everything is checked here and again by startProject. Its requestKey makes
 * the claim idempotent, so a reload or a second tab makes one project.
 *
 * Plain functions with no server imports, shared by the action, the funnel
 * and the tests.
 */

export const DRAFT_COOKIE = "rg_website_draft";
/** A week: long enough to find a code in a mailbox or come back tomorrow. */
export const DRAFT_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
/** The brief's limits, as startProject applies them. */
export const BRIEF_MIN = 20;
export const BRIEF_MAX = 4000;
/** The funnel's text boxes (the mockups' maxlength). */
export const IDEA_MAX = 800;
export const NAME_MAX = 120;

export type WebsiteDraft = {
  kind: WebsiteProjectKind;
  requestKey: string;
  siteType: SiteType;
  /** The business or project name; empty means "use a default at claim time". */
  name: string;
  /** The first message of the project. */
  brief: string;
  /** The desired domain (new) or the existing website (improvements, redesign). */
  domain: string | null;
  /** The fixed concept template the visitor saw (concept-templates.ts). */
  template: string | null;
  /** The language the funnel was in, for the default name. */
  locale: Locale;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : null;
}

/** Checks a draft from anywhere (the browser, the cookie). Null when anything is off. */
export function parseDraft(value: unknown): WebsiteDraft | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const kind = raw.kind;
  if (kind !== "new" && kind !== "redesign" && kind !== "improvements") return null;
  if (typeof raw.requestKey !== "string" || !UUID.test(raw.requestKey)) return null;
  if (!isSiteTypeFor(kind, raw.siteType)) return null;
  const name = text(raw.name ?? "", NAME_MAX);
  const brief = text(raw.brief, BRIEF_MAX);
  if (name === null || brief === null || brief.length < BRIEF_MIN) return null;
  let domain: string | null = null;
  if (raw.domain !== null && raw.domain !== undefined && raw.domain !== "") {
    if (typeof raw.domain !== "string" || !cleanProjectUrl(raw.domain)) return null;
    domain = raw.domain.trim();
  }
  if (kind !== "new" && !domain) return null;
  let template: string | null = null;
  if (raw.template !== null && raw.template !== undefined) {
    if (typeof raw.template !== "string" || !TEMPLATE_PATTERN.test(raw.template)) return null;
    template = raw.template;
  }
  const locale = typeof raw.locale === "string" && isLocale(raw.locale) ? raw.locale : "en";
  return { kind, requestKey: raw.requestKey.toLowerCase(), siteType: raw.siteType, name, brief, domain, template, locale };
}

/** The cookie's value: base64url JSON (no characters a cookie must escape). */
export function encodeDraft(draft: WebsiteDraft): string {
  return Buffer.from(JSON.stringify(draft), "utf8").toString("base64url");
}

export function decodeDraft(value: string | null | undefined): WebsiteDraft | null {
  if (!value || value.length > 12_000) return null;
  try {
    return parseDraft(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
  } catch {
    return null;
  }
}

/**
 * The project the draft becomes, for the signed-in person. The name falls back
 * to the website (improvements, redesign) or "{name}'s website project".
 */
export function draftToProject(
  draft: WebsiteDraft,
  person: { name: string | null; email: string },
  defaultName: (name: string) => string,
): StartProjectInput {
  const contactName = person.name?.trim() || person.email.split("@")[0];
  const host = draft.domain ? hostOf(draft.domain) : null;
  const name = draft.name || (draft.kind !== "new" && host ? host : defaultName(contactName));
  return {
    kind: draft.kind,
    requestKey: draft.requestKey,
    name: name.slice(0, NAME_MAX),
    siteType: draft.siteType,
    conceptTemplate: draft.template,
    brief: draft.brief,
    domain: draft.domain,
    contactName,
    contactEmail: person.email,
  };
}

/** "https://www.acme.com/x" -> "acme.com". */
export function hostOf(address: string): string | null {
  const url = cleanProjectUrl(address);
  return url ? new URL(url).hostname.replace(/^www\./, "") : null;
}
