import "server-only";

import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";
import { OWN_WEBSITE_ONLY } from "@/lib/i18n/own-website";

import { NotOwnWebsiteError, type InvalidUrlError } from "./url";

/** Why an address was refused as somebody's website, for the signed-in forms: a social page or share link in their own language. */
export async function websiteErrorText(error: InvalidUrlError, userId: string): Promise<string> {
  if (!(error instanceof NotOwnWebsiteError)) return error.message;
  return OWN_WEBSITE_ONLY[await resolveAppLocale(userId).catch(() => DEFAULT_LOCALE)];
}
