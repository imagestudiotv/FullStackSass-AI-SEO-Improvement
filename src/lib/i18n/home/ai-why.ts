import type { Locale } from "@/lib/i18n/config";

/**
 * Two sections of the step-34 homepage (client, 2026-12-08,
 * repget-step-34-graphite-backlink.html), right after "Top features":
 *
 *  - AI Visibility, "Don't just rank. Get recommended." (`rg-ai-feature`),
 *    with the 3D scanner and the ChatGPT, Gemini and Claude labels - the
 *    client asked for all three to be named;
 *  - "Why choose RepGet?", "One workspace. Every channel." (`rg-why`), the
 *    exploded 3D stack.
 *
 * English is the design's own wording. Assistant and platform names are
 * product names and are never translated.
 */
export type AiWhyCopy = {
  ai: {
    kicker: string;
    /** The title's first line. */
    title: string;
    /** Its second line, in the accent colour. */
    titleAccent: string;
    body: [string, string];
    more: string;
    /** The drawing's label for a screen reader. */
    artLabel: string;
    /** On the scanner's screen. */
    screen: string;
    mentioned: string;
    example: string;
  };
  why: {
    title: string;
    kicker: string;
    heading: string;
    headingAccent: string;
    body: [string, string];
    more: string;
    artLabel: string;
  };
};

const en: AiWhyCopy = {
  ai: {
    kicker: "AI Visibility",
    title: "Don't just rank.",
    titleAccent: "Get recommended.",
    body: [
      "More people are asking AI what to buy, who to trust and which businesses to choose. Is your brand part of the answer?",
      "RepGet helps you track where AI assistants mention your business, identify missed opportunities and understand what to improve.",
    ],
    more: "Explore AI Visibility",
    artLabel: "3D AI visibility scanner with a sample brand mention and floating ChatGPT, Gemini and Claude labels",
    screen: "AI visibility",
    mentioned: "Brand mentioned",
    example: "Example AI answer",
  },
  why: {
    title: "Why choose RepGet?",
    kicker: "Content automation",
    heading: "One workspace.",
    headingAccent: "Every channel.",
    body: [
      "Creating content shouldn't take over your day. Plan SEO articles, create social posts and keep your brand active across the channels where your customers spend their time.",
      "RepGet brings your content calendar, AI-assisted writing and publishing workflow together, so you can review what matters and spend more time growing your business.",
    ],
    more: "Explore content automation",
    artLabel: "Animated exploded 3D illustration of the RepGet content engine, SEO articles and social media content",
  },
};

const es: AiWhyCopy = {
  ai: {
    kicker: "Visibilidad en IA",
    title: "No se limite a posicionar.",
    titleAccent: "Consiga que le recomienden.",
    body: [
      "Cada vez más personas preguntan a la IA qué comprar, en quién confiar y qué empresas elegir. ¿Forma su marca parte de la respuesta?",
      "RepGet le ayuda a ver dónde mencionan los asistentes de IA a su empresa, detectar oportunidades perdidas y entender qué mejorar.",
    ],
    more: "Descubrir la visibilidad en IA",
    artLabel: "Escáner 3D de visibilidad en IA con una mención de marca de ejemplo y las etiquetas flotantes ChatGPT, Gemini y Claude",
    screen: "Visibilidad IA",
    mentioned: "Marca mencionada",
    example: "Respuesta de IA de ejemplo",
  },
  why: {
    title: "¿Por qué elegir RepGet?",
    kicker: "Automatización de contenido",
    heading: "Un solo espacio.",
    headingAccent: "Todos los canales.",
    body: [
      "Crear contenido no debería ocuparle todo el día. Planifique artículos SEO, cree publicaciones sociales y mantenga su marca activa en los canales donde sus clientes pasan su tiempo.",
      "RepGet reúne su calendario de contenido, la redacción asistida por IA y el flujo de publicación, para que revise lo importante y dedique más tiempo a hacer crecer su negocio.",
    ],
    more: "Descubrir la automatización de contenido",
    artLabel: "Ilustración 3D animada y despiezada del motor de contenido de RepGet, con artículos SEO y contenido para redes sociales",
  },
};

const fr: AiWhyCopy = {
  ai: {
    kicker: "Visibilité IA",
    title: "Ne vous contentez pas de vous classer.",
    titleAccent: "Soyez recommandé.",
    body: [
      "De plus en plus de personnes demandent à l’IA quoi acheter, à qui faire confiance et quelles entreprises choisir. Votre marque fait-elle partie de la réponse ?",
      "RepGet vous aide à suivre où les assistants IA mentionnent votre entreprise, à repérer les occasions manquées et à comprendre quoi améliorer.",
    ],
    more: "Découvrir la visibilité IA",
    artLabel: "Scanner 3D de visibilité IA avec une mention de marque d’exemple et les étiquettes flottantes ChatGPT, Gemini et Claude",
    screen: "Visibilité IA",
    mentioned: "Marque mentionnée",
    example: "Exemple de réponse IA",
  },
  why: {
    title: "Pourquoi choisir RepGet ?",
    kicker: "Automatisation du contenu",
    heading: "Un seul espace.",
    headingAccent: "Tous les canaux.",
    body: [
      "Créer du contenu ne devrait pas occuper toute votre journée. Planifiez des articles SEO, créez des publications sociales et gardez votre marque active sur les canaux où vos clients passent leur temps.",
      "RepGet réunit votre calendrier de contenu, la rédaction assistée par IA et votre flux de publication, pour que vous relisiez l’essentiel et consacriez plus de temps à développer votre activité.",
    ],
    more: "Découvrir l’automatisation du contenu",
    artLabel: "Illustration 3D animée et éclatée du moteur de contenu RepGet, avec des articles SEO et du contenu pour les réseaux sociaux",
  },
};

const it: AiWhyCopy = {
  ai: {
    kicker: "Visibilità nell’IA",
    title: "Non basta posizionarsi.",
    titleAccent: "Si faccia raccomandare.",
    body: [
      "Sempre più persone chiedono all’IA cosa comprare, di chi fidarsi e quali aziende scegliere. Il Suo brand fa parte della risposta?",
      "RepGet La aiuta a vedere dove gli assistenti IA citano la Sua attività, a individuare le occasioni perse e a capire cosa migliorare.",
    ],
    more: "Scopra la visibilità nell’IA",
    artLabel: "Scanner 3D della visibilità nell’IA con una citazione di brand di esempio e le etichette fluttuanti ChatGPT, Gemini e Claude",
    screen: "Visibilità IA",
    mentioned: "Brand citato",
    example: "Risposta IA di esempio",
  },
  why: {
    title: "Perché scegliere RepGet?",
    kicker: "Automazione dei contenuti",
    heading: "Un solo spazio di lavoro.",
    headingAccent: "Ogni canale.",
    body: [
      "Creare contenuti non dovrebbe occupare tutta la Sua giornata. Pianifichi articoli SEO, crei post per i social e mantenga il Suo brand attivo sui canali dove i Suoi clienti passano il loro tempo.",
      "RepGet riunisce il calendario dei contenuti, la scrittura assistita dall’IA e il flusso di pubblicazione, così può rivedere ciò che conta e dedicare più tempo alla crescita della Sua attività.",
    ],
    more: "Scopra l’automazione dei contenuti",
    artLabel: "Illustrazione 3D animata ed esplosa del motore di contenuti di RepGet, con articoli SEO e contenuti per i social",
  },
};

const de: AiWhyCopy = {
  ai: {
    kicker: "KI-Sichtbarkeit",
    title: "Nicht nur ranken.",
    titleAccent: "Empfohlen werden.",
    body: [
      "Immer mehr Menschen fragen die KI, was sie kaufen, wem sie vertrauen und welche Unternehmen sie wählen sollen. Ist Ihre Marke Teil der Antwort?",
      "RepGet zeigt Ihnen, wo KI-Assistenten Ihr Unternehmen erwähnen, welche Chancen Sie verpassen und was Sie verbessern können.",
    ],
    more: "KI-Sichtbarkeit entdecken",
    artLabel: "3D-Scanner für KI-Sichtbarkeit mit einer beispielhaften Markenerwähnung und den schwebenden Labels ChatGPT, Gemini und Claude",
    screen: "KI-Sichtbarkeit",
    mentioned: "Marke erwähnt",
    example: "Beispielhafte KI-Antwort",
  },
  why: {
    title: "Warum RepGet?",
    kicker: "Content-Automatisierung",
    heading: "Ein Arbeitsbereich.",
    headingAccent: "Jeder Kanal.",
    body: [
      "Inhalte zu erstellen sollte nicht Ihren ganzen Tag beanspruchen. Planen Sie SEO-Artikel, erstellen Sie Social-Media-Beiträge und halten Sie Ihre Marke auf den Kanälen aktiv, auf denen Ihre Kunden ihre Zeit verbringen.",
      "RepGet vereint Ihren Content-Kalender, KI-gestütztes Schreiben und Ihren Veröffentlichungsablauf, damit Sie prüfen, was zählt, und mehr Zeit in das Wachstum Ihres Unternehmens stecken.",
    ],
    more: "Content-Automatisierung entdecken",
    artLabel: "Animierte 3D-Explosionsgrafik der RepGet-Content-Engine mit SEO-Artikeln und Social-Media-Inhalten",
  },
};

const ro: AiWhyCopy = {
  ai: {
    kicker: "Vizibilitate în AI",
    title: "Nu te opri la clasare.",
    titleAccent: "Fii recomandat.",
    body: [
      "Tot mai mulți oameni întreabă AI-ul ce să cumpere, în cine să aibă încredere și ce afaceri să aleagă. Brandul tău face parte din răspuns?",
      "RepGet te ajută să vezi unde te menționează asistenții AI, să descoperi oportunitățile ratate și să înțelegi ce să îmbunătățești.",
    ],
    more: "Descoperă vizibilitatea în AI",
    artLabel: "Scaner 3D de vizibilitate în AI, cu o mențiune de brand exemplu și etichetele plutitoare ChatGPT, Gemini și Claude",
    screen: "Vizibilitate AI",
    mentioned: "Brand menționat",
    example: "Exemplu de răspuns AI",
  },
  why: {
    title: "De ce RepGet?",
    kicker: "Automatizarea conținutului",
    heading: "Un singur spațiu de lucru.",
    headingAccent: "Toate canalele.",
    body: [
      "Crearea de conținut nu ar trebui să-ți ocupe toată ziua. Planifică articole SEO, creează postări pentru social media și păstrează-ți brandul activ pe canalele unde clienții tăi își petrec timpul.",
      "RepGet îți reunește calendarul de conținut, scrierea asistată de AI și fluxul de publicare, ca să verifici ce contează și să ai mai mult timp pentru creșterea afacerii.",
    ],
    more: "Descoperă automatizarea conținutului",
    artLabel: "Ilustrație 3D animată, explodată, a motorului de conținut RepGet, cu articole SEO și conținut pentru social media",
  },
};

const COPY: Record<Locale, AiWhyCopy> = { en, es, fr, it, de, ro };

export function aiWhyCopy(locale: Locale): AiWhyCopy {
  return COPY[locale] ?? en;
}
