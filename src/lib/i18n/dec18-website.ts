import type { Locale } from "@/lib/i18n/config";
import type { StartGoal, StartReach, StartWriter } from "@/lib/start-funnel/state";

/**
 * The words of the start funnel (/start, app/(funnel)), in every language.
 * One question on each screen. The words of the Free plan, the address
 * field's messages and the case study's figures are not here: they come from
 * where the rest of the site keeps them (app/(funnel)/start/start-page.tsx).
 *
 * Nothing here promises a result, a number or a date. `plan` says what the
 * product does for each answer, on the Free plan unless it says otherwise.
 */
type Option = { label: string; note: string };

export type StartFunnelCopy = {
  metaTitle: string;
  metaDescription: string;
  /** {step}, {total} */
  progress: string;
  back: string;
  continue: string;
  site: { title: string; lead: string; yes: Option; no: Option };
  goal: { title: string; lead: string; options: Record<StartGoal, Option> };
  writer: { title: string; lead: string; options: Record<StartWriter, Option> };
  reach: { title: string; lead: string; options: Record<StartReach, Option> };
  result: {
    eyebrow: string;
    title: string;
    clicks: string;
    impressions: string;
    before: string;
    after: string;
    /** {days}, {date} */
    source: string;
    /** The link to the case study, in a new tab. */
    story: string;
  };
  website: { title: string; lead: string; none: string };
  noWebsite: { title: string; lead: string; points: [string, string, string]; cta: string; have: string };
  plan: {
    eyebrow: string;
    /** {domain} */
    title: string;
    goal: Record<StartGoal, string>;
    writer: Record<StartWriter, string>;
    reach: Record<StartReach, string>;
    cta: string;
    note: string;
    /** When every Free place is taken: the button; its note is the Free plan's own. {days} */
    ctaFull: string;
    edit: string;
  };
};

const en: StartFunnelCopy = {
  metaTitle: "Get started",
  metaDescription: "A few short questions, then a free RepGet account set up for your website. No card required.",
  progress: "Step {step} of {total}",
  back: "Back",
  continue: "Continue",
  site: {
    title: "Do you have a website?",
    lead: "A few short questions, so RepGet can show you what it would do for you.",
    yes: { label: "Yes, I have one", note: "We will work with the website you already have." },
    no: { label: "Not yet", note: "That is fine. We can help with that too." },
  },
  goal: {
    title: "What do you want most?",
    lead: "Choose the one that matters most today.",
    options: {
      google: { label: "More visitors from Google", note: "Be found when people search for what you offer." },
      ai: { label: "To be named in AI answers", note: "In assistants such as ChatGPT." },
      content: { label: "Articles and posts written for me", note: "For the website and for social media." },
      unsure: { label: "I am not sure yet", note: "Show me what to improve first." },
    },
  },
  writer: {
    title: "Who writes for your website today?",
    lead: "There is no wrong answer.",
    options: {
      nobody: { label: "Nobody", note: "The website has no new articles." },
      me: { label: "I do, when I have time", note: "It is one more job on the list." },
      team: { label: "Someone on my team or an agency", note: "We already publish." },
    },
  },
  reach: {
    title: "Where are your customers?",
    lead: "It changes which searches are worth writing about.",
    options: {
      local: { label: "In my town or region", note: "They come to me, or I go to them." },
      country: { label: "All over my country", note: "Distance does not matter much." },
      world: { label: "In several countries", note: "And perhaps in several languages." },
    },
  },
  result: {
    eyebrow: "A real website on RepGet",
    title: "Image Studio, a film and photo studio in Italy",
    clicks: "Visits from Google search",
    impressions: "Times shown in Google search",
    before: "Before RepGet",
    after: "Latest report",
    source: "Google Search Console, {days} days, report of {date}.",
    story: "Read the whole case study",
  },
  website: {
    title: "What is your website address?",
    lead: "RepGet reads it to learn what you do. Nothing on your website is changed.",
    none: "I have no website yet",
  },
  noWebsite: {
    title: "No website yet? Our team can build it.",
    lead: "Describe your idea and see a first concept, free. You get one proposal before any work begins.",
    points: ["Built by real designers and developers", "No domain needed to start", "RepGet can be added once it is online"],
    cta: "See how it works",
    have: "I do have a website address",
  },
  plan: {
    eyebrow: "Your plan",
    title: "What RepGet will do for {domain}",
    goal: {
      google: "Find what your customers search for on Google, and write articles that answer it.",
      ai: "Check whether AI answers mention your business, and write clear articles that assistants can read and quote.",
      content: "Write articles and social media posts about your business, in your language.",
      unsure: "Check your website and list what is worth improving first.",
    },
    writer: {
      nobody: "Write the articles from start to finish. You can read and change every word.",
      me: "Give you finished drafts, so you edit instead of starting from an empty page.",
      team: "Give your team a content plan and finished drafts to work from.",
    },
    reach: {
      local: "Choose topics with your town or region in mind.",
      country: "Choose topics for your country and your language.",
      world: "Start with your main market. Automatic translations of articles are available on paid plans.",
    },
    cta: "Create my free account",
    note: "Free plan. No card required.",
    ctaFull: "Start the {days}-day free trial",
    edit: "Change the address",
  },
};

const es: StartFunnelCopy = {
  metaTitle: "Empezar",
  metaDescription: "Unas preguntas breves y una cuenta gratuita de RepGet preparada para su sitio web. Sin tarjeta.",
  progress: "Paso {step} de {total}",
  back: "Atrás",
  continue: "Continuar",
  site: {
    title: "¿Tiene un sitio web?",
    lead: "Unas preguntas breves para mostrarle lo que RepGet haría por usted.",
    yes: { label: "Sí, tengo uno", note: "Trabajaremos con el sitio que ya tiene." },
    no: { label: "Todavía no", note: "No pasa nada. También podemos ayudarle con eso." },
  },
  goal: {
    title: "¿Qué es lo que más le interesa?",
    lead: "Elija lo más importante para usted hoy.",
    options: {
      google: { label: "Más visitas desde Google", note: "Que le encuentren cuando buscan lo que usted ofrece." },
      ai: { label: "Aparecer en las respuestas de la IA", note: "En asistentes como ChatGPT." },
      content: { label: "Artículos y publicaciones ya escritos", note: "Para el sitio web y las redes sociales." },
      unsure: { label: "Todavía no lo sé", note: "Muéstrenme qué conviene mejorar primero." },
    },
  },
  writer: {
    title: "¿Quién escribe hoy para su sitio web?",
    lead: "No hay respuestas incorrectas.",
    options: {
      nobody: { label: "Nadie", note: "El sitio no tiene artículos nuevos." },
      me: { label: "Yo, cuando tengo tiempo", note: "Es una tarea más de la lista." },
      team: { label: "Alguien de mi equipo o una agencia", note: "Ya publicamos." },
    },
  },
  reach: {
    title: "¿Dónde están sus clientes?",
    lead: "De ello depende sobre qué búsquedas conviene escribir.",
    options: {
      local: { label: "En mi ciudad o región", note: "Vienen a mí, o voy yo a ellos." },
      country: { label: "En todo mi país", note: "La distancia no importa mucho." },
      world: { label: "En varios países", note: "Y quizá en varios idiomas." },
    },
  },
  result: {
    eyebrow: "Un sitio web real con RepGet",
    title: "Image Studio, un estudio de cine y fotografía en Italia",
    clicks: "Visitas desde la búsqueda de Google",
    impressions: "Veces que apareció en la búsqueda de Google",
    before: "Antes de RepGet",
    after: "Último informe",
    source: "Google Search Console, {days} días, informe del {date}.",
    story: "Leer el caso completo",
  },
  website: {
    title: "¿Cuál es la dirección de su sitio web?",
    lead: "RepGet lo lee para saber a qué se dedica. No se cambia nada en su sitio web.",
    none: "Todavía no tengo sitio web",
  },
  noWebsite: {
    title: "¿Aún no tiene sitio web? Nuestro equipo puede crearlo.",
    lead: "Describa su idea y vea un primer concepto gratis. Recibe una sola propuesta antes de empezar el trabajo.",
    points: ["Creado por diseñadores y desarrolladores reales", "No necesita un dominio para empezar", "RepGet se puede añadir cuando esté en línea"],
    cta: "Ver cómo funciona",
    have: "Sí tengo una dirección web",
  },
  plan: {
    eyebrow: "Su plan",
    title: "Lo que RepGet hará por {domain}",
    goal: {
      google: "Encontrar lo que sus clientes buscan en Google y escribir artículos que lo respondan.",
      ai: "Comprobar si las respuestas de la IA mencionan su negocio y escribir artículos claros que los asistentes puedan leer y citar.",
      content: "Escribir artículos y publicaciones para redes sociales sobre su negocio, en su idioma.",
      unsure: "Analizar su sitio web e indicar qué conviene mejorar primero.",
    },
    writer: {
      nobody: "Escribir los artículos de principio a fin. Usted puede leer y cambiar cada palabra.",
      me: "Entregarle borradores terminados, para que corrija en lugar de empezar desde una página en blanco.",
      team: "Dar a su equipo un plan de contenidos y borradores terminados con los que trabajar.",
    },
    reach: {
      local: "Elegir los temas pensando en su ciudad o región.",
      country: "Elegir los temas para su país y su idioma.",
      world: "Empezar por su mercado principal. Las traducciones automáticas de artículos están disponibles en los planes de pago.",
    },
    cta: "Crear mi cuenta gratuita",
    note: "Plan Free. Sin tarjeta.",
    ctaFull: "Empezar la prueba gratuita de {days} días",
    edit: "Cambiar la dirección",
  },
};

const fr: StartFunnelCopy = {
  metaTitle: "Commencer",
  metaDescription: "Quelques questions courtes, puis un compte RepGet gratuit préparé pour votre site. Sans carte bancaire.",
  progress: "Étape {step} sur {total}",
  back: "Retour",
  continue: "Continuer",
  site: {
    title: "Avez-vous un site web ?",
    lead: "Quelques questions courtes, pour vous montrer ce que RepGet ferait pour vous.",
    yes: { label: "Oui, j'en ai un", note: "Nous travaillerons avec votre site actuel." },
    no: { label: "Pas encore", note: "Ce n'est pas un problème. Nous pouvons aussi vous aider pour cela." },
  },
  goal: {
    title: "Que souhaitez-vous avant tout ?",
    lead: "Choisissez ce qui compte le plus pour vous aujourd'hui.",
    options: {
      google: { label: "Plus de visiteurs venant de Google", note: "Être trouvé quand on cherche ce que vous proposez." },
      ai: { label: "Être cité dans les réponses de l'IA", note: "Dans des assistants comme ChatGPT." },
      content: { label: "Des articles et des posts rédigés pour moi", note: "Pour le site et pour les réseaux sociaux." },
      unsure: { label: "Je ne sais pas encore", note: "Montrez-moi quoi améliorer en premier." },
    },
  },
  writer: {
    title: "Qui écrit pour votre site aujourd'hui ?",
    lead: "Il n'y a pas de mauvaise réponse.",
    options: {
      nobody: { label: "Personne", note: "Le site n'a pas de nouveaux articles." },
      me: { label: "Moi, quand j'ai le temps", note: "C'est une tâche de plus sur la liste." },
      team: { label: "Une personne de mon équipe ou une agence", note: "Nous publions déjà." },
    },
  },
  reach: {
    title: "Où se trouvent vos clients ?",
    lead: "Cela détermine les recherches sur lesquelles il est utile d'écrire.",
    options: {
      local: { label: "Dans ma ville ou ma région", note: "Ils viennent à moi, ou je vais à eux." },
      country: { label: "Dans tout mon pays", note: "La distance compte peu." },
      world: { label: "Dans plusieurs pays", note: "Et peut-être en plusieurs langues." },
    },
  },
  result: {
    eyebrow: "Un vrai site sur RepGet",
    title: "Image Studio, un studio de film et de photo en Italie",
    clicks: "Visites depuis la recherche Google",
    impressions: "Affichages dans la recherche Google",
    before: "Avant RepGet",
    after: "Dernier rapport",
    source: "Google Search Console, {days} jours, rapport du {date}.",
    story: "Lire l'étude de cas complète",
  },
  website: {
    title: "Quelle est l'adresse de votre site ?",
    lead: "RepGet le lit pour comprendre votre activité. Rien n'est modifié sur votre site.",
    none: "Je n'ai pas encore de site",
  },
  noWebsite: {
    title: "Pas encore de site ? Notre équipe peut le créer.",
    lead: "Décrivez votre idée et voyez un premier concept, gratuitement. Vous recevez une seule proposition avant le début du travail.",
    points: ["Créé par de vrais designers et développeurs", "Aucun nom de domaine nécessaire pour commencer", "RepGet peut être ajouté une fois le site en ligne"],
    cta: "Voir comment cela fonctionne",
    have: "J'ai bien une adresse de site",
  },
  plan: {
    eyebrow: "Votre plan",
    title: "Ce que RepGet fera pour {domain}",
    goal: {
      google: "Trouver ce que vos clients recherchent sur Google et rédiger des articles qui y répondent.",
      ai: "Vérifier si les réponses de l'IA mentionnent votre entreprise et rédiger des articles clairs, que les assistants peuvent lire et citer.",
      content: "Rédiger des articles et des posts pour les réseaux sociaux sur votre entreprise, dans votre langue.",
      unsure: "Analyser votre site et indiquer ce qu'il vaut la peine d'améliorer en premier.",
    },
    writer: {
      nobody: "Rédiger les articles du début à la fin. Vous pouvez lire et modifier chaque mot.",
      me: "Vous remettre des brouillons terminés : vous corrigez au lieu de partir d'une page blanche.",
      team: "Donner à votre équipe un plan de contenu et des brouillons terminés comme base de travail.",
    },
    reach: {
      local: "Choisir des sujets en pensant à votre ville ou à votre région.",
      country: "Choisir des sujets pour votre pays et votre langue.",
      world: "Commencer par votre marché principal. La traduction automatique des articles est disponible avec les plans payants.",
    },
    cta: "Créer mon compte gratuit",
    note: "Plan Free. Sans carte bancaire.",
    ctaFull: "Commencer l'essai gratuit de {days} jours",
    edit: "Modifier l'adresse",
  },
};

const it: StartFunnelCopy = {
  metaTitle: "Per iniziare",
  metaDescription: "Poche domande brevi e un account RepGet gratuito pronto per il suo sito. Nessuna carta richiesta.",
  progress: "Passo {step} di {total}",
  back: "Indietro",
  continue: "Continua",
  site: {
    title: "Ha un sito web?",
    lead: "Poche domande brevi, per mostrarle che cosa farebbe RepGet per lei.",
    yes: { label: "Sì, ne ho uno", note: "Lavoreremo con il sito che ha già." },
    no: { label: "Non ancora", note: "Nessun problema. Possiamo aiutarla anche in questo." },
  },
  goal: {
    title: "Che cosa desidera di più?",
    lead: "Scelga ciò che conta di più per lei oggi.",
    options: {
      google: { label: "Più visitatori da Google", note: "Farsi trovare da chi cerca ciò che lei offre." },
      ai: { label: "Essere citato nelle risposte dell'IA", note: "In assistenti come ChatGPT." },
      content: { label: "Articoli e post scritti per me", note: "Per il sito e per i social media." },
      unsure: { label: "Non lo so ancora", note: "Mostratemi che cosa migliorare per primo." },
    },
  },
  writer: {
    title: "Chi scrive oggi per il suo sito?",
    lead: "Non ci sono risposte sbagliate.",
    options: {
      nobody: { label: "Nessuno", note: "Il sito non ha articoli nuovi." },
      me: { label: "Io, quando ho tempo", note: "È un lavoro in più nell'elenco." },
      team: { label: "Qualcuno del mio team o un'agenzia", note: "Pubblichiamo già." },
    },
  },
  reach: {
    title: "Dove si trovano i suoi clienti?",
    lead: "Da questo dipende su quali ricerche conviene scrivere.",
    options: {
      local: { label: "Nella mia città o regione", note: "Vengono da me, o vado io da loro." },
      country: { label: "In tutto il mio Paese", note: "La distanza conta poco." },
      world: { label: "In più Paesi", note: "E forse in più lingue." },
    },
  },
  result: {
    eyebrow: "Un sito reale su RepGet",
    title: "Image Studio, uno studio di video e fotografia in Italia",
    clicks: "Visite dalla ricerca Google",
    impressions: "Volte in cui è apparso nella ricerca Google",
    before: "Prima di RepGet",
    after: "Ultimo report",
    source: "Google Search Console, {days} giorni, report del {date}.",
    story: "Legga l'intero caso di studio",
  },
  website: {
    title: "Qual è l'indirizzo del suo sito?",
    lead: "RepGet lo legge per capire di che cosa si occupa. Sul suo sito non viene modificato nulla.",
    none: "Non ho ancora un sito",
  },
  noWebsite: {
    title: "Non ha ancora un sito? Può crearlo il nostro team.",
    lead: "Descriva la sua idea e veda un primo concept, gratis. Riceve una sola proposta prima che il lavoro inizi.",
    points: ["Creato da designer e sviluppatori reali", "Non serve un dominio per iniziare", "RepGet si può aggiungere quando il sito è online"],
    cta: "Veda come funziona",
    have: "Ho già l'indirizzo di un sito",
  },
  plan: {
    eyebrow: "Il suo piano",
    title: "Che cosa farà RepGet per {domain}",
    goal: {
      google: "Trovare ciò che i suoi clienti cercano su Google e scrivere articoli che rispondono.",
      ai: "Verificare se le risposte dell'IA citano la sua attività e scrivere articoli chiari, che gli assistenti possono leggere e citare.",
      content: "Scrivere articoli e post per i social media sulla sua attività, nella sua lingua.",
      unsure: "Analizzare il suo sito ed elencare che cosa conviene migliorare per primo.",
    },
    writer: {
      nobody: "Scrivere gli articoli dall'inizio alla fine. Lei può leggere e modificare ogni parola.",
      me: "Consegnarle bozze già finite, così corregge invece di partire da una pagina bianca.",
      team: "Dare al suo team un piano dei contenuti e bozze già finite su cui lavorare.",
    },
    reach: {
      local: "Scegliere gli argomenti pensando alla sua città o regione.",
      country: "Scegliere gli argomenti per il suo Paese e la sua lingua.",
      world: "Iniziare dal suo mercato principale. Le traduzioni automatiche degli articoli sono disponibili nei piani a pagamento.",
    },
    cta: "Crea il mio account gratuito",
    note: "Piano Free. Nessuna carta richiesta.",
    ctaFull: "Inizia la prova gratuita di {days} giorni",
    edit: "Cambia l'indirizzo",
  },
};

const de: StartFunnelCopy = {
  metaTitle: "Jetzt starten",
  metaDescription: "Ein paar kurze Fragen, dann ein kostenloses RepGet-Konto für Ihre Website. Keine Karte erforderlich.",
  progress: "Schritt {step} von {total}",
  back: "Zurück",
  continue: "Weiter",
  site: {
    title: "Haben Sie eine Website?",
    lead: "Ein paar kurze Fragen, damit wir Ihnen zeigen können, was RepGet für Sie tun würde.",
    yes: { label: "Ja, ich habe eine", note: "Wir arbeiten mit der Website, die Sie bereits haben." },
    no: { label: "Noch nicht", note: "Kein Problem. Auch dabei können wir helfen." },
  },
  goal: {
    title: "Was wünschen Sie sich am meisten?",
    lead: "Wählen Sie, was Ihnen heute am wichtigsten ist.",
    options: {
      google: { label: "Mehr Besucher über Google", note: "Gefunden werden, wenn jemand Ihr Angebot sucht." },
      ai: { label: "In KI-Antworten genannt werden", note: "In Assistenten wie ChatGPT." },
      content: { label: "Artikel und Beiträge, für mich geschrieben", note: "Für die Website und für soziale Medien." },
      unsure: { label: "Ich weiß es noch nicht", note: "Zeigen Sie mir, was ich zuerst verbessern sollte." },
    },
  },
  writer: {
    title: "Wer schreibt heute für Ihre Website?",
    lead: "Es gibt keine falsche Antwort.",
    options: {
      nobody: { label: "Niemand", note: "Auf der Website erscheinen keine neuen Artikel." },
      me: { label: "Ich selbst, wenn ich Zeit habe", note: "Eine weitere Aufgabe auf der Liste." },
      team: { label: "Jemand aus meinem Team oder eine Agentur", note: "Wir veröffentlichen bereits." },
    },
  },
  reach: {
    title: "Wo sind Ihre Kunden?",
    lead: "Davon hängt ab, über welche Suchanfragen es sich zu schreiben lohnt.",
    options: {
      local: { label: "In meiner Stadt oder Region", note: "Sie kommen zu mir, oder ich fahre zu ihnen." },
      country: { label: "In meinem ganzen Land", note: "Die Entfernung spielt kaum eine Rolle." },
      world: { label: "In mehreren Ländern", note: "Und vielleicht in mehreren Sprachen." },
    },
  },
  result: {
    eyebrow: "Eine echte Website mit RepGet",
    title: "Image Studio, ein Film- und Fotostudio in Italien",
    clicks: "Besuche über die Google-Suche",
    impressions: "Einblendungen in der Google-Suche",
    before: "Vor RepGet",
    after: "Neuester Bericht",
    source: "Google Search Console, {days} Tage, Bericht vom {date}.",
    story: "Die ganze Fallstudie lesen",
  },
  website: {
    title: "Wie lautet die Adresse Ihrer Website?",
    lead: "RepGet liest sie, um zu verstehen, was Sie anbieten. An Ihrer Website wird nichts geändert.",
    none: "Ich habe noch keine Website",
  },
  noWebsite: {
    title: "Noch keine Website? Unser Team kann sie erstellen.",
    lead: "Beschreiben Sie Ihre Idee und sehen Sie kostenlos ein erstes Konzept. Sie erhalten ein Angebot, bevor die Arbeit beginnt.",
    points: ["Von echten Designern und Entwicklern erstellt", "Zum Start ist keine Domain nötig", "RepGet lässt sich hinzufügen, sobald sie online ist"],
    cta: "So funktioniert es",
    have: "Ich habe doch eine Website-Adresse",
  },
  plan: {
    eyebrow: "Ihr Plan",
    title: "Das wird RepGet für {domain} tun",
    goal: {
      google: "Herausfinden, wonach Ihre Kunden bei Google suchen, und Artikel schreiben, die darauf antworten.",
      ai: "Prüfen, ob KI-Antworten Ihr Unternehmen nennen, und klare Artikel schreiben, die Assistenten lesen und zitieren können.",
      content: "Artikel und Beiträge für soziale Medien über Ihr Unternehmen schreiben, in Ihrer Sprache.",
      unsure: "Ihre Website prüfen und auflisten, was sich zuerst zu verbessern lohnt.",
    },
    writer: {
      nobody: "Die Artikel von Anfang bis Ende schreiben. Sie können jedes Wort lesen und ändern.",
      me: "Ihnen fertige Entwürfe liefern: Sie überarbeiten, statt mit einer leeren Seite zu beginnen.",
      team: "Ihrem Team einen Inhaltsplan und fertige Entwürfe als Grundlage geben.",
    },
    reach: {
      local: "Themen mit Blick auf Ihre Stadt oder Region auswählen.",
      country: "Themen für Ihr Land und Ihre Sprache auswählen.",
      world: "Mit Ihrem wichtigsten Markt beginnen. Automatische Übersetzungen von Artikeln gibt es in den kostenpflichtigen Plänen.",
    },
    cta: "Mein kostenloses Konto erstellen",
    note: "Plan Free. Keine Karte erforderlich.",
    ctaFull: "Kostenlose Testphase von {days} Tagen starten",
    edit: "Adresse ändern",
  },
};

const ro: StartFunnelCopy = {
  metaTitle: "Începeți",
  metaDescription: "Câteva întrebări scurte, apoi un cont RepGet gratuit, pregătit pentru site-ul dumneavoastră. Fără card.",
  progress: "Pasul {step} din {total}",
  back: "Înapoi",
  continue: "Continuați",
  site: {
    title: "Aveți un site web?",
    lead: "Câteva întrebări scurte, ca să vă arătăm ce ar face RepGet pentru dumneavoastră.",
    yes: { label: "Da, am unul", note: "Vom lucra cu site-ul pe care îl aveți deja." },
    no: { label: "Încă nu", note: "Nu este nicio problemă. Vă putem ajuta și cu asta." },
  },
  goal: {
    title: "Ce vă doriți cel mai mult?",
    lead: "Alegeți ce contează cel mai mult pentru dumneavoastră astăzi.",
    options: {
      google: { label: "Mai mulți vizitatori din Google", note: "Să fiți găsit când cineva caută ce oferiți." },
      ai: { label: "Să apar în răspunsurile AI", note: "În asistenți precum ChatGPT." },
      content: { label: "Articole și postări scrise pentru mine", note: "Pentru site și pentru rețelele sociale." },
      unsure: { label: "Nu știu încă", note: "Arătați-mi ce merită îmbunătățit mai întâi." },
    },
  },
  writer: {
    title: "Cine scrie acum pentru site-ul dumneavoastră?",
    lead: "Nu există răspuns greșit.",
    options: {
      nobody: { label: "Nimeni", note: "Pe site nu apar articole noi." },
      me: { label: "Eu, când am timp", note: "Este încă o sarcină pe listă." },
      team: { label: "Cineva din echipă sau o agenție", note: "Publicăm deja." },
    },
  },
  reach: {
    title: "Unde sunt clienții dumneavoastră?",
    lead: "De asta depinde despre ce căutări merită să scriem.",
    options: {
      local: { label: "În orașul sau în regiunea mea", note: "Vin la mine sau merg eu la ei." },
      country: { label: "În toată țara", note: "Distanța nu contează prea mult." },
      world: { label: "În mai multe țări", note: "Și poate în mai multe limbi." },
    },
  },
  result: {
    eyebrow: "Un site real care folosește RepGet",
    title: "Image Studio, un studio de film și fotografie din Italia",
    clicks: "Vizite din căutarea Google",
    impressions: "Afișări în căutarea Google",
    before: "Înainte de RepGet",
    after: "Cel mai recent raport",
    source: "Google Search Console, {days} de zile, raportul din {date}.",
    story: "Citiți tot studiul de caz",
  },
  website: {
    title: "Care este adresa site-ului dumneavoastră?",
    lead: "RepGet îl citește ca să înțeleagă ce oferiți. Nu se modifică nimic pe site.",
    none: "Nu am încă un site",
  },
  noWebsite: {
    title: "Nu aveți încă un site? Îl poate crea echipa noastră.",
    lead: "Descrieți ideea și vedeți gratuit un prim concept. Primiți o singură ofertă înainte să înceapă lucrul.",
    points: ["Creat de designeri și programatori reali", "Nu aveți nevoie de un domeniu ca să începeți", "RepGet poate fi adăugat după ce site-ul este online"],
    cta: "Vedeți cum funcționează",
    have: "Am totuși o adresă de site",
  },
  plan: {
    eyebrow: "Planul dumneavoastră",
    title: "Ce va face RepGet pentru {domain}",
    goal: {
      google: "Găsește ce caută clienții dumneavoastră pe Google și scrie articole care răspund la acele căutări.",
      ai: "Verifică dacă răspunsurile AI menționează afacerea dumneavoastră și scrie articole clare, pe care asistenții le pot citi și cita.",
      content: "Scrie articole și postări pentru rețelele sociale despre afacerea dumneavoastră, în limba dumneavoastră.",
      unsure: "Verifică site-ul și arată ce merită îmbunătățit mai întâi.",
    },
    writer: {
      nobody: "Scrie articolele de la început până la sfârșit. Puteți citi și modifica fiecare cuvânt.",
      me: "Vă oferă ciorne gata scrise, ca să corectați în loc să porniți de la o pagină goală.",
      team: "Oferă echipei un plan de conținut și ciorne gata scrise, de la care să pornească.",
    },
    reach: {
      local: "Alege subiectele ținând cont de orașul sau de regiunea dumneavoastră.",
      country: "Alege subiectele pentru țara și limba dumneavoastră.",
      world: "Începe cu piața dumneavoastră principală. Traducerile automate ale articolelor sunt disponibile în planurile plătite.",
    },
    cta: "Creați contul gratuit",
    note: "Planul Free. Fără card.",
    ctaFull: "Începeți perioada de probă gratuită de {days} zile",
    edit: "Schimbați adresa",
  },
};

export const START_FUNNEL_COPY: Record<Locale, StartFunnelCopy> = { en, es, fr, it, de, ro };
