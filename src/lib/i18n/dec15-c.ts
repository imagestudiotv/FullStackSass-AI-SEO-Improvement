import type { Locale } from "@/lib/i18n/config";

/**
 * The Network's words added by the 15 Dec 2026 fixes (live test of /network and /@handle):
 *  - `profile.ownerNoPosts`: the owner's own empty "Recent activity" (a visitor still reads
 *    "Follow this profile to see future activity.").
 * Formal address like the rest of the app (usted / vous / Lei / Sie / dumneavoastră).
 */
export type Dec15NetworkCopy = {
  profile: { ownerNoPosts: string };
};

export const DEC15_NETWORK_COPY: Record<Locale, Dec15NetworkCopy> = {
  en: { profile: { ownerNoPosts: "Write your first post so visitors can see what your business is working on." } },
  es: { profile: { ownerNoPosts: "Escriba su primera publicación para que los visitantes vean en qué trabaja su empresa." } },
  fr: { profile: { ownerNoPosts: "Rédigez votre première publication pour que les visiteurs voient sur quoi travaille votre entreprise." } },
  it: { profile: { ownerNoPosts: "Scriva il suo primo post, così i visitatori vedono a cosa sta lavorando la sua attività." } },
  de: { profile: { ownerNoPosts: "Schreiben Sie Ihren ersten Beitrag, damit Besucher sehen, woran Ihr Unternehmen arbeitet." } },
  ro: { profile: { ownerNoPosts: "Scrieți prima postare, ca vizitatorii să vadă la ce lucrează afacerea dumneavoastră." } },
};
