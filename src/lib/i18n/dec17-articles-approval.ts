import type { Locale } from "@/lib/i18n/config";

/**
 * What a customer reads when they approve an article the RepGet team is
 * checking (lib/articles/research-actions.ts). It says who has it and that
 * nothing is needed from them - never what the checks found.
 */
export type ArticlesApprovalCopy = { teamHasIt: string };

export const ARTICLES_APPROVAL_COPY: Record<Locale, ArticlesApprovalCopy> = {
  en: { teamHasIt: "The RepGet team is checking this article before it can be published. Nothing is needed from you." },
  es: { teamHasIt: "El equipo de RepGet está revisando este artículo antes de que se pueda publicar. No necesita hacer nada." },
  fr: { teamHasIt: "L’équipe RepGet vérifie cet article avant qu’il puisse être publié. Vous n’avez rien à faire." },
  it: { teamHasIt: "Il team RepGet sta controllando questo articolo prima che possa essere pubblicato. Non deve fare nulla." },
  de: { teamHasIt: "Das RepGet-Team prüft diesen Artikel, bevor er veröffentlicht werden kann. Sie müssen nichts tun." },
  ro: { teamHasIt: "Echipa RepGet verifică acest articol înainte să poată fi publicat. Nu trebuie să faceți nimic." },
};
