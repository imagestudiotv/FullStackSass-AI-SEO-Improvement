import type { Locale } from "@/lib/i18n/config";

import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { it } from "./it";
import { ro } from "./ro";

type Words<T> = { [K in keyof T]: T[K] extends string ? string : Words<T[K]> };

/** The Impact dashboard's words. A page sends only the language it shows to the browser. */
export type ManageCopy = Words<typeof en>;

export const MANAGE_COPY: Record<Locale, ManageCopy> = { en, es, fr, it, de, ro };
