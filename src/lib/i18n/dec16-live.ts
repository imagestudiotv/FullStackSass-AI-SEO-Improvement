import type { Locale } from "@/lib/i18n/config";

/**
 * What an article's publishing panel says about a post its owner published
 * (lib/articles/review.ts, ownerPublishedSql), in the six languages, in the
 * formal address the app uses.
 */
export type OwnerPublishedCopy = {
  /** Instead of "saved as a draft" or "not sent yet", once the page was seen live. */
  found: string;
  /** Copied by hand, so RepGet has no post of its own to update: instead of the buttons. */
  ownPage: string;
};

/**
 * The reminder on Home, naming the article that became ready last, so it does
 * not say the same thing each day. {title} is that article's.
 */
export type NudgeNewestCopy = {
  /** One approved article; several, this one the newest. */
  approvedOne: string;
  approvedMany: string;
  /** Written, for the customer to read first. */
  reviewOne: string;
  reviewMany: string;
};

export const NUDGE_NEWEST_COPY: Record<Locale, NudgeNewestCopy> = {
  en: {
    approvedOne: "“{title}” is finished. You can publish it now.",
    approvedMany: "The newest is “{title}”. You can publish it now, or see your other finished articles.",
    reviewOne: "“{title}” is written. Read it, and publish it when you are happy with it.",
    reviewMany: "The newest is “{title}”. Read it, and publish it when you are happy with it.",
  },
  es: {
    approvedOne: "«{title}» está terminado. Ya puede publicarlo.",
    approvedMany: "El más reciente es «{title}». Ya puede publicarlo, o ver sus otros artículos terminados.",
    reviewOne: "«{title}» ya está escrito. Léalo y publíquelo cuando le parezca bien.",
    reviewMany: "El más reciente es «{title}». Léalo y publíquelo cuando le parezca bien.",
  },
  fr: {
    approvedOne: "« {title} » est terminé. Vous pouvez le publier dès maintenant.",
    approvedMany: "Le plus récent est « {title} ». Vous pouvez le publier dès maintenant, ou voir vos autres articles terminés.",
    reviewOne: "« {title} » est rédigé. Relisez-le, puis publiez-le quand il vous convient.",
    reviewMany: "Le plus récent est « {title} ». Relisez-le, puis publiez-le quand il vous convient.",
  },
  it: {
    approvedOne: "«{title}» è pronto. Può pubblicarlo ora.",
    approvedMany: "Il più recente è «{title}». Può pubblicarlo ora, o vedere gli altri articoli completati.",
    reviewOne: "«{title}» è scritto. Lo legga e lo pubblichi quando la convince.",
    reviewMany: "Il più recente è «{title}». Lo legga e lo pubblichi quando la convince.",
  },
  de: {
    approvedOne: "„{title}“ ist fertig. Sie können den Artikel jetzt veröffentlichen.",
    approvedMany: "Der neueste ist „{title}“. Sie können ihn jetzt veröffentlichen oder Ihre anderen fertigen Artikel ansehen.",
    reviewOne: "„{title}“ ist geschrieben. Lesen Sie den Artikel und veröffentlichen Sie ihn, wenn er Ihnen gefällt.",
    reviewMany: "Der neueste ist „{title}“. Lesen Sie ihn und veröffentlichen Sie ihn, wenn er Ihnen gefällt.",
  },
  ro: {
    approvedOne: "„{title}” este gata. Îl puteți publica acum.",
    approvedMany: "Cel mai nou este „{title}”. Îl puteți publica acum sau puteți vedea celelalte articole finalizate.",
    reviewOne: "„{title}” este scris. Citiți-l și publicați-l când sunteți mulțumit de el.",
    reviewMany: "Cel mai nou este „{title}”. Citiți-l și publicați-l când sunteți mulțumit de el.",
  },
};

export const OWNER_PUBLISHED_COPY: Record<Locale, OwnerPublishedCopy> = {
  en: {
    found: "Published on your website. RepGet found the live page.",
    ownPage: "You published this article on your website yourself, so RepGet cannot update that page. Make further changes directly on your website.",
  },
  es: {
    found: "Publicado en su sitio web. RepGet ha encontrado la página en línea.",
    ownPage: "Usted mismo publicó este artículo en su sitio web, así que RepGet no puede actualizar esa página. Haga los demás cambios directamente en su sitio web.",
  },
  fr: {
    found: "Publié sur votre site. RepGet a trouvé la page en ligne.",
    ownPage: "Vous avez publié cet article vous-même sur votre site : RepGet ne peut donc pas mettre cette page à jour. Faites les modifications suivantes directement sur votre site.",
  },
  it: {
    found: "Pubblicato sul suo sito. RepGet ha trovato la pagina online.",
    ownPage: "Ha pubblicato lei stesso questo articolo sul suo sito, quindi RepGet non può aggiornare quella pagina. Apporti le altre modifiche direttamente sul suo sito.",
  },
  de: {
    found: "Auf Ihrer Website veröffentlicht. RepGet hat die Live-Seite gefunden.",
    ownPage: "Sie haben diesen Artikel selbst auf Ihrer Website veröffentlicht, daher kann RepGet diese Seite nicht aktualisieren. Nehmen Sie weitere Änderungen direkt auf Ihrer Website vor.",
  },
  ro: {
    found: "Publicat pe site-ul dumneavoastră. RepGet a găsit pagina publicată.",
    ownPage: "Ați publicat chiar dumneavoastră acest articol pe site, așa că RepGet nu poate actualiza acea pagină. Faceți alte modificări direct pe site-ul dumneavoastră.",
  },
};
