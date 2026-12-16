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
