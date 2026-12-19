import type { Locale } from "@/lib/i18n/config";

/**
 * "What Pro gives" (19 December 2026 ticket; docs/points.md), in every
 * language: on the left what RepGet's Grow plan does, on the right the two
 * choices, Business Pro (the Network only) and Grow.
 *
 * Every number and price is filled in by lib/points/benefits.ts from where
 * the product reads it (the live plan row, lib/geo, lib/video, lib/audit,
 * lib/club/pay-config.ts), so none is written here. What each line may say:
 *  - articles, posts: the plan row's monthly limits;
 *  - ideas: IDEAS_PER_DAY; making a video or carousel costs credits;
 *  - ai: the questions are asked to AI assistants; which ones can change;
 *  - backlinks: placed in other members' articles, counted once live;
 *  - impact: only while the Impact pages are switched on.
 * Formal address. Product names stay in English.
 */
export const BENEFIT_KEYS = ["articles", "posts", "ideas", "ai", "health", "backlinks", "calendar", "traffic", "google", "copilot", "replies", "impact", "network"] as const;
export type BenefitKey = (typeof BENEFIT_KEYS)[number];

export type ProBenefitsCopy = {
  title: string;
  lead: string;
  close: string;
  error: string;
  retry: string;
  lines: Record<BenefitKey, { title: string; text: string }>;
  choose: string;
  perMonth: string;
  business: {
    /** What it is, and that it is not a plan with articles. */
    body: string;
    points: string[];
    orYear: string;
    open: string;
    soon: string;
    active: string;
    manage: string;
  };
  grow: {
    body: string;
    free: string;
    freeBody: string;
    start: string;
    points: string;
    paid: string;
    running: string;
    manage: string;
  };
};

const en: ProBenefitsCopy = {
  title: "What Pro gives",
  lead: "With Grow, RepGet does this for your website:",
  close: "Close",
  error: "This could not be loaded.",
  retry: "Try again",
  lines: {
    articles: { title: "{articles} articles a month", text: "Planned, written and published on your website." },
    posts: { title: "{posts} social posts a month", text: "Ready to check and share on your channels." },
    ideas: { title: "{ideas} video and carousel ideas a day", text: "Make the ones you like with credits." },
    ai: { title: "{prompts} questions to AI assistants", text: "See whether they name your business, or somebody else." },
    health: { title: "A check of up to {pages} pages", text: "What to fix on your website, in plain words." },
    backlinks: { title: "Links from other websites", text: "Placed in members' articles, counted once they are live." },
    calendar: { title: "A content calendar", text: "Every topic has its day. Move it, change it or write it now." },
    traffic: { title: "Pages losing traffic", text: "Find out which ones Google sends fewer visitors to." },
    google: { title: "Google figures in one place", text: "Search Console and Analytics, next to your content." },
    copilot: { title: "Growth Copilot", text: "Ask about your website and get answers from your own data." },
    replies: { title: "Conversations worth joining", text: "With a reply drafted for you to edit and post." },
    impact: { title: "RepGet Impact", text: "One public report that shows what a campaign achieved." },
    network: { title: "Business Pro included", text: "The paid plan brings every Network extra with it." },
  },
  choose: "Two ways to go Pro",
  perMonth: "a month",
  business: {
    body: "Extras for the Network only. It has no articles, videos or backlinks.",
    points: ["{messages} direct messages a day", "Profile analytics you can download", "More contact options on your profile", "{credits} promotion credits a month, no ads"],
    orYear: "or {price} a year",
    open: "See Business Pro",
    soon: "Available soon",
    active: "You already have Business Pro.",
    manage: "Open Business Pro",
  },
  grow: {
    body: "Everything in this list, for one website.",
    free: "Or free with your points",
    freeBody: "{week} points give 1 week, {month} points give 1 month. No card.",
    start: "Choose Grow",
    points: "See my points",
    paid: "Your website already has a plan.",
    running: "Grow is on for {domain} until {date}.",
    manage: "See my plan",
  },
};

const es: ProBenefitsCopy = {
  title: "Qué ofrece Pro",
  lead: "Con Grow, RepGet hace esto por su sitio web:",
  close: "Cerrar",
  error: "No se ha podido cargar.",
  retry: "Intentar de nuevo",
  lines: {
    articles: { title: "{articles} artículos al mes", text: "Planificados, escritos y publicados en su sitio web." },
    posts: { title: "{posts} publicaciones sociales al mes", text: "Listas para revisar y compartir en sus canales." },
    ideas: { title: "{ideas} ideas de vídeos y carruseles al día", text: "Cree las que le gusten con créditos." },
    ai: { title: "{prompts} preguntas a asistentes de IA", text: "Vea si nombran a su empresa o a otra." },
    health: { title: "Una revisión de hasta {pages} páginas", text: "Qué arreglar en su sitio web, con palabras sencillas." },
    backlinks: { title: "Enlaces desde otros sitios web", text: "En artículos de otros miembros, contados cuando están en línea." },
    calendar: { title: "Un calendario de contenidos", text: "Cada tema tiene su día. Muévalo, cámbielo o escríbalo ahora." },
    traffic: { title: "Páginas que pierden tráfico", text: "Descubra a cuáles envía Google menos visitas." },
    google: { title: "Sus datos de Google en un solo lugar", text: "Search Console y Analytics, junto a su contenido." },
    copilot: { title: "Growth Copilot", text: "Pregunte por su sitio web y reciba respuestas con sus propios datos." },
    replies: { title: "Conversaciones que merecen la pena", text: "Con una respuesta redactada para que la edite y publique." },
    impact: { title: "RepGet Impact", text: "Un informe público que muestra lo que consiguió una campaña." },
    network: { title: "Business Pro incluido", text: "El plan de pago trae todos los extras de la Network." },
  },
  choose: "Dos maneras de pasar a Pro",
  perMonth: "al mes",
  business: {
    body: "Extras solo para la Network. No incluye artículos, vídeos ni backlinks.",
    points: ["{messages} mensajes directos al día", "Analítica de su perfil que puede descargar", "Más opciones de contacto en su perfil", "{credits} créditos de promoción al mes, sin anuncios"],
    orYear: "o {price} al año",
    open: "Ver Business Pro",
    soon: "Disponible pronto",
    active: "Ya tiene Business Pro.",
    manage: "Abrir Business Pro",
  },
  grow: {
    body: "Todo lo de esta lista, para un sitio web.",
    free: "O gratis con sus puntos",
    freeBody: "{week} puntos dan 1 semana y {month} puntos dan 1 mes. Sin tarjeta.",
    start: "Elegir Grow",
    points: "Ver mis puntos",
    paid: "Su sitio web ya tiene un plan.",
    running: "Grow está activo para {domain} hasta el {date}.",
    manage: "Ver mi plan",
  },
};

const fr: ProBenefitsCopy = {
  title: "Ce que Pro apporte",
  lead: "Avec Grow, RepGet fait ceci pour votre site :",
  close: "Fermer",
  error: "Le chargement a échoué.",
  retry: "Réessayer",
  lines: {
    articles: { title: "{articles} articles par mois", text: "Planifiés, rédigés et publiés sur votre site." },
    posts: { title: "{posts} publications sociales par mois", text: "Prêtes à relire et à partager sur vos réseaux." },
    ideas: { title: "{ideas} idées de vidéos et carrousels par jour", text: "Créez celles qui vous plaisent avec des crédits." },
    ai: { title: "{prompts} questions aux assistants IA", text: "Voyez s’ils citent votre entreprise, ou une autre." },
    health: { title: "Un contrôle de {pages} pages au maximum", text: "Ce qu’il faut corriger sur votre site, en mots simples." },
    backlinks: { title: "Des liens depuis d’autres sites", text: "Dans les articles des membres, comptés une fois en ligne." },
    calendar: { title: "Un calendrier de contenu", text: "Chaque sujet a son jour. Déplacez-le, modifiez-le ou rédigez-le." },
    traffic: { title: "Les pages qui perdent du trafic", text: "Découvrez celles auxquelles Google envoie moins de visiteurs." },
    google: { title: "Vos chiffres Google au même endroit", text: "Search Console et Analytics, à côté de vos contenus." },
    copilot: { title: "Growth Copilot", text: "Interrogez-le sur votre site : il répond avec vos propres données." },
    replies: { title: "Des conversations à rejoindre", text: "Avec une réponse rédigée, à modifier puis à publier." },
    impact: { title: "RepGet Impact", text: "Un rapport public qui montre les résultats d’une campagne." },
    network: { title: "Business Pro inclus", text: "L’abonnement payant apporte tous les avantages du Network." },
  },
  choose: "Deux façons de passer à Pro",
  perMonth: "par mois",
  business: {
    body: "Des avantages pour le Network uniquement. Sans articles, vidéos ni backlinks.",
    points: ["{messages} messages directs par jour", "Des statistiques de profil à télécharger", "Plus de moyens de contact sur votre profil", "{credits} crédits de promotion par mois, sans publicité"],
    orYear: "ou {price} par an",
    open: "Voir Business Pro",
    soon: "Bientôt disponible",
    active: "Vous avez déjà Business Pro.",
    manage: "Ouvrir Business Pro",
  },
  grow: {
    body: "Tout ce qui figure dans cette liste, pour un site.",
    free: "Ou gratuit avec vos points",
    freeBody: "{week} points offrent 1 semaine, {month} points offrent 1 mois. Sans carte.",
    start: "Choisir Grow",
    points: "Voir mes points",
    paid: "Votre site a déjà un abonnement.",
    running: "Grow est actif pour {domain} jusqu’au {date}.",
    manage: "Voir mon abonnement",
  },
};

const it: ProBenefitsCopy = {
  title: "Cosa offre Pro",
  lead: "Con Grow, RepGet fa questo per il Suo sito:",
  close: "Chiudi",
  error: "Caricamento non riuscito.",
  retry: "Riprova",
  lines: {
    articles: { title: "{articles} articoli al mese", text: "Pianificati, scritti e pubblicati sul Suo sito." },
    posts: { title: "{posts} post social al mese", text: "Pronti da controllare e condividere sui Suoi canali." },
    ideas: { title: "{ideas} idee per video e caroselli al giorno", text: "Crei quelle che Le piacciono con i crediti." },
    ai: { title: "{prompts} domande agli assistenti IA", text: "Veda se nominano la Sua azienda o un’altra." },
    health: { title: "Un controllo fino a {pages} pagine", text: "Cosa sistemare sul Suo sito, in parole semplici." },
    backlinks: { title: "Link da altri siti web", text: "Negli articoli dei membri, contati quando sono online." },
    calendar: { title: "Un calendario dei contenuti", text: "Ogni argomento ha il suo giorno. Lo sposti, lo cambi o lo scriva ora." },
    traffic: { title: "Pagine che perdono traffico", text: "Scopra a quali Google manda meno visitatori." },
    google: { title: "I dati di Google in un solo posto", text: "Search Console e Analytics, accanto ai Suoi contenuti." },
    copilot: { title: "Growth Copilot", text: "Chieda del Suo sito e riceva risposte dai Suoi dati." },
    replies: { title: "Conversazioni a cui partecipare", text: "Con una risposta già scritta da modificare e pubblicare." },
    impact: { title: "RepGet Impact", text: "Un report pubblico che mostra i risultati di una campagna." },
    network: { title: "Business Pro incluso", text: "Il piano a pagamento porta con sé tutti gli extra del Network." },
  },
  choose: "Due modi per passare a Pro",
  perMonth: "al mese",
  business: {
    body: "Extra solo per il Network. Senza articoli, video o backlink.",
    points: ["{messages} messaggi diretti al giorno", "Statistiche del profilo da scaricare", "Più modi per contattarla sul Suo profilo", "{credits} crediti promozionali al mese, senza pubblicità"],
    orYear: "oppure {price} all’anno",
    open: "Vedi Business Pro",
    soon: "Presto disponibile",
    active: "Ha già Business Pro.",
    manage: "Apri Business Pro",
  },
  grow: {
    body: "Tutto ciò che vede in questa lista, per un sito.",
    free: "Oppure gratis con i Suoi punti",
    freeBody: "{week} punti danno 1 settimana, {month} punti danno 1 mese. Senza carta.",
    start: "Scegli Grow",
    points: "Vedi i miei punti",
    paid: "Il Suo sito ha già un piano.",
    running: "Grow è attivo per {domain} fino al {date}.",
    manage: "Vedi il mio piano",
  },
};

const de: ProBenefitsCopy = {
  title: "Was Pro bietet",
  lead: "Mit Grow erledigt RepGet das für Ihre Website:",
  close: "Schließen",
  error: "Das konnte nicht geladen werden.",
  retry: "Erneut versuchen",
  lines: {
    articles: { title: "{articles} Artikel im Monat", text: "Geplant, geschrieben und auf Ihrer Website veröffentlicht." },
    posts: { title: "{posts} Social-Media-Beiträge im Monat", text: "Fertig zum Prüfen und Teilen auf Ihren Kanälen." },
    ideas: { title: "{ideas} Ideen für Videos und Karussells am Tag", text: "Was Ihnen gefällt, erstellen Sie mit Credits." },
    ai: { title: "{prompts} Fragen an KI-Assistenten", text: "Sehen Sie, ob Ihr Unternehmen genannt wird oder ein anderes." },
    health: { title: "Eine Prüfung von bis zu {pages} Seiten", text: "Was auf Ihrer Website zu verbessern ist, einfach erklärt." },
    backlinks: { title: "Links von anderen Websites", text: "In Artikeln anderer Mitglieder, gezählt, sobald sie online sind." },
    calendar: { title: "Ein Inhaltskalender", text: "Jedes Thema hat seinen Tag. Verschieben, ändern oder gleich schreiben." },
    traffic: { title: "Seiten, die Besucher verlieren", text: "Erfahren Sie, wohin Google weniger Besucher schickt." },
    google: { title: "Google-Zahlen an einem Ort", text: "Search Console und Analytics neben Ihren Inhalten." },
    copilot: { title: "Growth Copilot", text: "Fragen Sie zu Ihrer Website, die Antworten kommen aus Ihren Daten." },
    replies: { title: "Gespräche, die sich lohnen", text: "Mit einem Antwortentwurf, den Sie anpassen und posten." },
    impact: { title: "RepGet Impact", text: "Ein öffentlicher Bericht, der zeigt, was eine Kampagne erreicht hat." },
    network: { title: "Business Pro inklusive", text: "Der bezahlte Tarif bringt alle Network-Extras mit." },
  },
  choose: "Zwei Wege zu Pro",
  perMonth: "im Monat",
  business: {
    body: "Extras nur für das Network. Ohne Artikel, Videos oder Backlinks.",
    points: ["{messages} Direktnachrichten am Tag", "Profil-Statistiken zum Herunterladen", "Mehr Kontaktmöglichkeiten in Ihrem Profil", "{credits} Werbe-Credits im Monat, keine Anzeigen"],
    orYear: "oder {price} im Jahr",
    open: "Business Pro ansehen",
    soon: "Bald verfügbar",
    active: "Sie haben Business Pro bereits.",
    manage: "Business Pro öffnen",
  },
  grow: {
    body: "Alles aus dieser Liste, für eine Website.",
    free: "Oder gratis mit Ihren Punkten",
    freeBody: "{week} Punkte ergeben 1 Woche, {month} Punkte 1 Monat. Ohne Karte.",
    start: "Grow wählen",
    points: "Meine Punkte ansehen",
    paid: "Ihre Website hat bereits einen Tarif.",
    running: "Grow läuft für {domain} bis zum {date}.",
    manage: "Meinen Tarif ansehen",
  },
};

const ro: ProBenefitsCopy = {
  title: "Ce oferă Pro",
  lead: "Cu Grow, RepGet face toate acestea pentru site-ul dumneavoastră:",
  close: "Închideți",
  error: "Nu s-a putut încărca.",
  retry: "Încercați din nou",
  lines: {
    articles: { title: "{articles} de articole pe lună", text: "Planificate, scrise și publicate pe site-ul dumneavoastră." },
    posts: { title: "{posts} de postări sociale pe lună", text: "Gata de verificat și distribuit pe canalele dumneavoastră." },
    ideas: { title: "{ideas} de idei de videoclipuri și carusele pe zi", text: "Pe cele care vă plac le realizați cu credite." },
    ai: { title: "{prompts} de întrebări către asistenții AI", text: "Vedeți dacă vă menționează afacerea sau pe alta." },
    health: { title: "O verificare a cel mult {pages} de pagini", text: "Ce este de reparat pe site, în cuvinte simple." },
    backlinks: { title: "Linkuri de pe alte site-uri", text: "În articolele membrilor, numărate după ce sunt online." },
    calendar: { title: "Un calendar de conținut", text: "Fiecare subiect are ziua lui. Îl mutați, îl schimbați sau îl scrieți acum." },
    traffic: { title: "Pagini care pierd trafic", text: "Aflați către care trimite Google mai puțini vizitatori." },
    google: { title: "Datele Google într-un singur loc", text: "Search Console și Analytics, lângă conținutul dumneavoastră." },
    copilot: { title: "Growth Copilot", text: "Întrebați despre site și primiți răspunsuri din datele dumneavoastră." },
    replies: { title: "Conversații la care merită să participați", text: "Cu un răspuns pregătit, de modificat și publicat." },
    impact: { title: "RepGet Impact", text: "Un raport public care arată ce a obținut o campanie." },
    network: { title: "Business Pro inclus", text: "Planul plătit aduce toate avantajele din Network." },
  },
  choose: "Două moduri de a trece la Pro",
  perMonth: "pe lună",
  business: {
    body: "Avantaje doar pentru Network. Fără articole, videoclipuri sau backlinkuri.",
    points: ["{messages} de mesaje directe pe zi", "Statistici ale profilului, de descărcat", "Mai multe opțiuni de contact pe profil", "{credits} credite de promovare pe lună, fără reclame"],
    orYear: "sau {price} pe an",
    open: "Vedeți Business Pro",
    soon: "Disponibil în curând",
    active: "Aveți deja Business Pro.",
    manage: "Deschideți Business Pro",
  },
  grow: {
    body: "Tot ce este în această listă, pentru un site.",
    free: "Sau gratuit cu punctele dumneavoastră",
    freeBody: "{week} de puncte înseamnă 1 săptămână, {month} de puncte înseamnă 1 lună. Fără card.",
    start: "Alegeți Grow",
    points: "Vedeți punctele mele",
    paid: "Site-ul dumneavoastră are deja un plan.",
    running: "Grow este activ pentru {domain} până pe {date}.",
    manage: "Vedeți planul meu",
  },
};

export const PRO_BENEFITS_COPY: Record<Locale, ProBenefitsCopy> = { en, es, fr, it, de, ro };
