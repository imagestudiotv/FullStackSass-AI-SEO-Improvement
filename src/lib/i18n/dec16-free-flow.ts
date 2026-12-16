import type { Locale } from "@/lib/i18n/config";

/**
 * Words for the "Free 3-article flow" (lib/plans/free-flow.ts) that its first
 * copy (dec12-s2.ts) had no version of, in every language (16 Dec 2026):
 *
 *  - what Free includes WHILE THE SWITCH IS ON: three articles in all, not
 *    four a month. With the switch off every page keeps its own sentence
 *    (free-plan.ts, pricing-page.ts, ai-blog-writer.ts, home/pricing.ts);
 *  - the reminders of the LAST free article, which must not promise another
 *    free one: after it, a paid plan continues the content plan.
 *
 * `{articles}`, `{posts}`, `{terms}`, `{copilot}` are FREE_PLAN's and the
 * flow's numbers (freePlanValues); `{free}` / `{paid}` as in
 * ai-blog-writer.ts. `**words**` are bold. Formal address.
 */
export type Dec16FreeFlowCopy = {
  /** The Free card's article line. */
  cardArticles: string;
  /** /pricing's comparison table: the Free cell of "articles / month". */
  compareArticles: string;
  /** The homepage card's caption under the figure. */
  homeArticles: string;
  /** Billing, for a website on Free. */
  onFree: string;
  /** /pricing's question "Is the Free plan really free?". */
  pricingAnswer: string;
  /** /ai-blog-writer: the Free card's line and the answer on what plans include. */
  writerArticles: string;
  writerAnswer: string;
  /** Growth Copilot's card for writing an article: what it costs. */
  chatArticle: string;
  /** Planned Articles: the last free article is still with the RepGet team. */
  subTeamLast: string;
  /** Under a free topic that is not the next one. */
  heldLater: string;
  /** The dashboard's line about the last free article. */
  noticeWaitingLast: string;
  bellWaitingLast: string;
  /** The "ready to publish" email about the last free article, where free_flow_ready promises another. */
  email: { subject3: string; subject7: string; how: string; next: string };
};

const en: Dec16FreeFlowCopy = {
  cardArticles: "**{articles} AI SEO articles** in total",
  compareArticles: "{articles} in total",
  homeArticles: "SEO articles in total",
  onFree: "This website is on the Free plan: {articles} AI SEO articles in total and {posts} social posts a month. Choose a plan below to grow faster.",
  pricingAnswer:
    "Yes. Free costs nothing and needs no credit card: it includes {articles} AI SEO articles in total, the next one written the day after the last is live on your website, and each month {posts} social posts, 1 limited SEO audit and 1 AI visibility snapshot, with {terms} search terms, 1 connected website and {copilot} Growth Copilot requests a day. It also takes part in the Backlink Exchange with partner websites. More articles, AI video production and advanced automation need a paid plan, and you can upgrade or buy credits at any time. Free places are limited during the launch.",
  writerArticles: "{n} articles in total",
  writerAnswer: "The Free plan includes {free} articles in total.{paid} The pricing page lists everything each plan includes.",
  chatArticle: "One of your free articles",
  subTeamLast: "The RepGet team is preparing your last free article. After it, a plan continues your content plan.",
  heldLater: "Written the day after the article before it is live on your website.",
  noticeWaitingLast: "Publish “{title}” on your website. It is the last of your free articles: a plan continues your content plan after it. Already published? Paste its link on the article page.",
  bellWaitingLast: "It is the last of your free articles: publish it on your website. A plan continues your content plan after it. Already published? Paste its link on the article page.",
  email: {
    subject3: "Your article for {domain} is still waiting",
    subject7: "Last reminder: your article for {domain} is ready to publish",
    how: "Publish it on your website: copy it from the article page, or connect your website to publish it with one click.",
    next: "This is the last of your free articles. A plan continues your content plan with the topics already prepared for you.",
  },
};

const es: Dec16FreeFlowCopy = {
  cardArticles: "**{articles} artículos SEO con IA** en total",
  compareArticles: "{articles} en total",
  homeArticles: "artículos SEO en total",
  onFree: "Este sitio web está en el plan Free: {articles} artículos SEO con IA en total y {posts} publicaciones sociales al mes. Elija un plan abajo para crecer más rápido.",
  pricingAnswer:
    "Sí. Free no cuesta nada y no requiere tarjeta de crédito: incluye {articles} artículos SEO con IA en total, cada uno escrito el día después de que el anterior esté publicado en su web, y cada mes {posts} publicaciones sociales, 1 auditoría SEO limitada y 1 instantánea de visibilidad en IA, con {terms} términos de búsqueda, 1 sitio web conectado y {copilot} consultas a Growth Copilot al día. También participa en el intercambio de backlinks con sitios socios. Más artículos, la producción de vídeo con IA y la automatización avanzada requieren un plan de pago, y puede mejorar su plan o comprar créditos en cualquier momento. Las plazas gratuitas son limitadas durante el lanzamiento.",
  writerArticles: "{n} artículos en total",
  writerAnswer: "El plan Free incluye {free} artículos en total.{paid} La página de precios detalla todo lo que incluye cada plan.",
  chatArticle: "Uno de sus artículos gratuitos",
  subTeamLast: "El equipo de RepGet está preparando su último artículo gratuito. Después, un plan continúa su plan de contenidos.",
  heldLater: "Se escribe el día después de que el artículo anterior esté publicado en su web.",
  noticeWaitingLast: "Publique «{title}» en su web. Es el último de sus artículos gratuitos: después, un plan continúa su plan de contenidos. ¿Ya lo ha publicado? Pegue su enlace en la página del artículo.",
  bellWaitingLast: "Es el último de sus artículos gratuitos: publíquelo en su web. Después, un plan continúa su plan de contenidos. ¿Ya lo ha publicado? Pegue su enlace en la página del artículo.",
  email: {
    subject3: "Su artículo para {domain} sigue esperando",
    subject7: "Último recordatorio: su artículo para {domain} está listo para publicar",
    how: "Publíquelo en su web: cópielo desde la página del artículo o conecte su web para publicarlo con un clic.",
    next: "Este es el último de sus artículos gratuitos. Un plan continúa su plan de contenidos con los temas que ya tiene preparados.",
  },
};

const fr: Dec16FreeFlowCopy = {
  cardArticles: "**{articles} articles SEO rédigés par l'IA** au total",
  compareArticles: "{articles} au total",
  homeArticles: "articles SEO au total",
  onFree: "Ce site web est sur le plan Free : {articles} articles SEO rédigés par l'IA au total et {posts} publications sociales par mois. Choisissez un plan ci-dessous pour grandir plus vite.",
  pricingAnswer:
    "Oui. Free ne coûte rien et ne demande aucune carte bancaire : il comprend {articles} articles SEO rédigés par l'IA au total, chacun rédigé le lendemain de la mise en ligne du précédent sur votre site, et chaque mois {posts} publications sociales, 1 audit SEO limité et 1 instantané de visibilité IA, avec {terms} termes de recherche, 1 site web connecté et {copilot} demandes à Growth Copilot par jour. Il participe aussi à l'échange de backlinks avec des sites partenaires. Davantage d'articles, la production vidéo par l'IA et l'automatisation avancée nécessitent un plan payant, et vous pouvez passer à un plan supérieur ou acheter des crédits à tout moment. Les places gratuites sont limitées pendant le lancement.",
  writerArticles: "{n} articles au total",
  writerAnswer: "L’offre Free comprend {free} articles au total.{paid} La page des tarifs détaille tout ce que comprend chaque offre.",
  chatArticle: "Un de vos articles gratuits",
  subTeamLast: "L’équipe RepGet prépare votre dernier article gratuit. Ensuite, un plan payant poursuit votre plan de contenu.",
  heldLater: "Rédigé le lendemain de la mise en ligne de l’article précédent sur votre site.",
  noticeWaitingLast: "Publiez « {title} » sur votre site. C'est le dernier de vos articles gratuits : ensuite, un plan payant poursuit votre plan de contenu. Déjà publié ? Collez son lien sur la page de l'article.",
  bellWaitingLast: "C'est le dernier de vos articles gratuits : publiez-le sur votre site. Ensuite, un plan payant poursuit votre plan de contenu. Déjà publié ? Collez son lien sur la page de l'article.",
  email: {
    subject3: "Votre article pour {domain} attend toujours",
    subject7: "Dernier rappel : votre article pour {domain} est prêt à publier",
    how: "Publiez-le sur votre site : copiez-le depuis la page de l'article, ou connectez votre site pour le publier en un clic.",
    next: "C'est le dernier de vos articles gratuits. Un plan payant poursuit votre plan de contenu avec les sujets déjà préparés pour vous.",
  },
};

const it: Dec16FreeFlowCopy = {
  cardArticles: "**{articles} articoli SEO con IA** in totale",
  compareArticles: "{articles} in totale",
  homeArticles: "articoli SEO in totale",
  onFree: "Questo sito web è sul piano Free: {articles} articoli SEO con IA in totale e {posts} post social al mese. Scelga un piano qui sotto per crescere più in fretta.",
  pricingAnswer:
    "Sì. Free non costa nulla e non richiede la carta di credito: include {articles} articoli SEO con IA in totale, ognuno scritto il giorno dopo che il precedente è online sul suo sito, e ogni mese {posts} post social, 1 audit SEO limitato e 1 istantanea di visibilità IA, con {terms} termini di ricerca, 1 sito web collegato e {copilot} richieste a Growth Copilot al giorno. Partecipa anche allo scambio di backlink con siti partner. Altri articoli, la produzione video con IA e l'automazione avanzata richiedono un piano a pagamento, e può passare a un piano superiore o acquistare crediti in qualsiasi momento. I posti gratuiti sono limitati durante il lancio.",
  writerArticles: "{n} articoli in totale",
  writerAnswer: "Il piano Free include {free} articoli in totale.{paid} La pagina dei prezzi elenca tutto ciò che include ogni piano.",
  chatArticle: "Uno dei suoi articoli gratuiti",
  subTeamLast: "Il team RepGet sta preparando il suo ultimo articolo gratuito. Dopo, un piano a pagamento continua il suo piano editoriale.",
  heldLater: "Viene scritto il giorno dopo che l'articolo precedente è online sul suo sito.",
  noticeWaitingLast: "Pubblichi «{title}» sul suo sito. È l'ultimo dei suoi articoli gratuiti: dopo, un piano a pagamento continua il suo piano editoriale. L'ha già pubblicato? Incolli il link nella pagina dell'articolo.",
  bellWaitingLast: "È l'ultimo dei suoi articoli gratuiti: lo pubblichi sul suo sito. Dopo, un piano a pagamento continua il suo piano editoriale. L'ha già pubblicato? Incolli il link nella pagina dell'articolo.",
  email: {
    subject3: "Il suo articolo per {domain} è ancora in attesa",
    subject7: "Ultimo promemoria: il suo articolo per {domain} è pronto da pubblicare",
    how: "Lo pubblichi sul suo sito: lo copi dalla pagina dell'articolo, oppure colleghi il sito per pubblicarlo con un clic.",
    next: "Questo è l'ultimo dei suoi articoli gratuiti. Un piano a pagamento continua il suo piano editoriale con gli argomenti già preparati per lei.",
  },
};

const de: Dec16FreeFlowCopy = {
  cardArticles: "**{articles} KI-SEO-Artikel** insgesamt",
  compareArticles: "{articles} insgesamt",
  homeArticles: "SEO-Artikel insgesamt",
  onFree: "Diese Website nutzt den Free-Plan: insgesamt {articles} KI-SEO-Artikel und {posts} Social-Media-Beiträge pro Monat. Wählen Sie unten einen Plan, um schneller zu wachsen.",
  pricingAnswer:
    "Ja. Free kostet nichts und braucht keine Kreditkarte: Er enthält insgesamt {articles} KI-SEO-Artikel, jeder am Tag geschrieben, nachdem der vorige auf Ihrer Website live ist, und jeden Monat {posts} Social-Media-Beiträge, 1 eingeschränktes SEO-Audit und 1 KI-Sichtbarkeits-Momentaufnahme, dazu {terms} Suchbegriffe, 1 verbundene Website und {copilot} Growth-Copilot-Anfragen pro Tag. Er nimmt auch am Backlink-Austausch mit Partner-Websites teil. Weitere Artikel, KI-Videoproduktion und erweiterte Automatisierung erfordern einen bezahlten Plan, und Sie können jederzeit upgraden oder Credits kaufen. Die kostenlosen Plätze sind während des Starts begrenzt.",
  writerArticles: "{n} Artikel insgesamt",
  writerAnswer: "Der Free-Plan enthält insgesamt {free} Artikel.{paid} Die Preisseite zeigt alles, was jeder Plan enthält.",
  chatArticle: "Einer Ihrer kostenlosen Artikel",
  subTeamLast: "Das RepGet-Team bereitet Ihren letzten kostenlosen Artikel vor. Danach führt ein bezahlter Plan Ihren Inhaltsplan fort.",
  heldLater: "Wird am Tag geschrieben, nachdem der vorige Artikel auf Ihrer Website live ist.",
  noticeWaitingLast: "Veröffentlichen Sie „{title}“ auf Ihrer Website. Es ist der letzte Ihrer kostenlosen Artikel: Danach führt ein bezahlter Plan Ihren Inhaltsplan fort. Schon veröffentlicht? Fügen Sie den Link auf der Seite des Artikels ein.",
  bellWaitingLast: "Es ist der letzte Ihrer kostenlosen Artikel: Veröffentlichen Sie ihn auf Ihrer Website. Danach führt ein bezahlter Plan Ihren Inhaltsplan fort. Schon veröffentlicht? Fügen Sie den Link auf der Seite des Artikels ein.",
  email: {
    subject3: "Ihr Artikel für {domain} wartet noch",
    subject7: "Letzte Erinnerung: Ihr Artikel für {domain} ist bereit zur Veröffentlichung",
    how: "Veröffentlichen Sie ihn auf Ihrer Website: Kopieren Sie ihn von der Seite des Artikels, oder verbinden Sie Ihre Website, um ihn mit einem Klick zu veröffentlichen.",
    next: "Dies ist der letzte Ihrer kostenlosen Artikel. Ein bezahlter Plan führt Ihren Inhaltsplan mit den schon vorbereiteten Themen fort.",
  },
};

const ro: Dec16FreeFlowCopy = {
  cardArticles: "**{articles} articole SEO cu AI** în total",
  compareArticles: "{articles} în total",
  homeArticles: "articole SEO în total",
  onFree: "Acest site este pe planul Free: {articles} articole SEO cu AI în total și {posts} postări sociale pe lună. Alegeți un plan mai jos pentru a crește mai rapid.",
  pricingAnswer:
    "Da. Free nu costă nimic și nu necesită card: include {articles} articole SEO scrise cu AI în total, fiecare scris a doua zi după ce precedentul este live pe site-ul dumneavoastră, și în fiecare lună {posts} postări sociale, 1 audit SEO limitat și 1 instantaneu al vizibilității în AI, cu {terms} termeni de căutare, 1 site conectat și {copilot} solicitări Growth Copilot pe zi. Participă și la Schimbul de backlinkuri cu site-uri partenere. Mai multe articole, producția de videoclipuri cu AI și automatizarea avansată necesită un plan plătit, iar dumneavoastră puteți trece oricând la un plan superior sau cumpăra credite. Locurile Free sunt limitate în perioada de lansare.",
  writerArticles: "Articole în total: {n}",
  writerAnswer: "Planul Free include {free} articole în total.{paid} Pagina de prețuri arată tot ce include fiecare plan.",
  chatArticle: "Unul dintre articolele gratuite",
  subTeamLast: "Echipa RepGet vă pregătește ultimul articol gratuit. După el, un plan plătit continuă planul de conținut.",
  heldLater: "Se scrie a doua zi după ce articolul dinaintea lui este live pe site-ul dumneavoastră.",
  noticeWaitingLast: "Publicați „{title}” pe site-ul dumneavoastră. Este ultimul dintre articolele gratuite: după el, un plan plătit continuă planul de conținut. L-ați publicat deja? Lipiți linkul lui pe pagina articolului.",
  bellWaitingLast: "Este ultimul dintre articolele gratuite: publicați-l pe site. După el, un plan plătit continuă planul de conținut. L-ați publicat deja? Lipiți linkul lui pe pagina articolului.",
  email: {
    subject3: "Articolul pentru {domain} încă așteaptă",
    subject7: "Ultimul memento: articolul pentru {domain} este gata de publicat",
    how: "Publicați-l pe site: copiați-l de pe pagina articolului sau conectați site-ul pentru a-l publica cu un clic.",
    next: "Acesta este ultimul dintre articolele gratuite. Un plan plătit continuă planul de conținut cu subiectele deja pregătite.",
  },
};

export const DEC16_FREE_FLOW: Record<Locale, Dec16FreeFlowCopy> = { en, es, fr, it, de, ro };
