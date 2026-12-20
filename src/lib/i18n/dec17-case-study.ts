import type { Locale } from "@/lib/i18n/config";

/**
 * The words of the Image Studio case study's 2026-12-16 design
 * (/success-stories/image-studio), in every language. They are part of
 * CASE_STUDY_COPY (lib/marketing/case-study-image-studio.ts), so each one is
 * also editable in Admin -> Success stories -> Image Studio -> Page text
 * (lib/success-stories/image-studio-copy.ts).
 *
 * Every number is a {marker} filled from IMAGE_STUDIO and the saved report,
 * so the words cannot disagree with the figures. The sentences that speak of
 * growth have a second wording, `neutral`, for a report that does not bear
 * them out. Formal register, as the rest of the site.
 *
 * In an answer, [words](#section), [words](/page) and [words](https://...)
 * are links (success-stories/image-studio/inline-text.tsx).
 */

type TitleText = { title: string; text: string };
type Step = { tag: string; title: string; text: string };

export type CaseStudyStoryCopy = {
  story: {
    /** RepGet's line, over three calls to action. */
    motto: string;
    location: string;
    bannerAlt: string;
    businessEyebrow: string;
    businessText: string;
    visitWebsite: string;
    businessProfile: string;
    industryLabel: string;
    industry: string;
    journeyLabel: string;
    /** {month} */
    journey: string;
    platformLabel: string;
    heroEyebrow: string;
    heroTitle: string;
    /** The title's second line, in italics. */
    heroAccent: string;
    heroText: string;
    explore: string;
    visitStudio: string;
    /** {month} */
    heroNote: string;
    reportLabel: string;
    ongoing: string;
    moreClicks: string;
    baseline: string;
    latest: string;
    clicks: string;
    impressions: string;
    position: string;
    ctr: string;
    /** {days} */
    reportSource: string;
    /** {date} */
    reportPublished: string;
    menuTitle: string;
    menu: { results: string; video: string; business: string; strategy: string; journal: string; evidence: string; faq: string };
    menuCta: string;
    resultsEyebrow: string;
    resultsTitle: string;
    /** {days} */
    resultsText: string;
    resultsTag: string;
    compareTitle: string;
    compareBaseline: string;
    /** {days} */
    compareLatest: string;
    compareNote: string;
    videoEyebrow: string;
    videoTitle: string;
    videoText: string;
    videoName: string;
    videoLink: string;
    strategyEyebrow: string;
    strategyTitle: string;
    strategyText: string;
    audit: Step;
    research: Step;
    plan: Step;
    create: Step;
    monitor: Step;
    strategyCta: string;
    strategyLink: string;
    journalEyebrow: string;
    journalTitle: string;
    begins: TitleText;
    /** text: {written} */
    engine: TitleText;
    /** text: {impressions}, the increase ("216%") */
    doubled: TitleText;
    /** Shown in place of the growth wording when the numbers do not bear it out. */
    neutral: {
      heroAccent: string;
      heroText: string;
      moreClicks: string;
      resultsTitle: string;
      strategyTitle: string;
      reportTitle: string;
      /** {impressions}, the change with its sign ("-12%") */
      reportText: string;
    };
    readUpdate: string;
    latestTag: string;
    latestTitle: string;
    latestText: string;
    latestLink: string;
    evidenceEyebrow: string;
    evidenceTitle: string;
    dataTitle: string;
    dataMetric: string;
    dataBaseline: string;
    dataLatest: string;
    dataClicks: string;
    dataImpressions: string;
    /** {days} */
    dataNote: string;
    originalTitle: string;
    /** {date} */
    originalIntro: string;
    ownershipTitle: string;
    ownershipText: string;
    faqEyebrow: string;
    faqText: string;
    /** {trial}: the free trial's days. */
    ctaNote: string;
  };
  ctaTitle: string;
  ctaBody: string;
  ctaPrimary: string;
  faqTitle: string;
  /** {live}, {planned}, {written}, {keywords}, {questions}, {checks}, {from}, {to}, {weekClicks}, {weekImpressions}, {days}, {clicksUp} and {impressionsUp} (with their sign: "+134%"), {updated}, {next} */
  faq: { q: string; a: string }[];
};

export const CASE_STUDY_STORY_COPY: Record<Locale, CaseStudyStoryCopy> = {
  en: {
    story: {
      motto: "Your brand. Everywhere.",
      location: "Italy / Worldwide",
      bannerAlt: "Image Studio photograph: a woman in a polka-dot dress stands in a classic motorboat on Lake Como, with a man at the wheel",
      businessEyebrow: "The business",
      businessText: "International photography and film production. A creative business building visibility across search and digital channels.",
      visitWebsite: "Visit website",
      businessProfile: "Business profile",
      industryLabel: "Industry",
      industry: "Photography & Film",
      journeyLabel: "Growth journey",
      journey: "{month} – ongoing",
      platformLabel: "Website platform",
      heroEyebrow: "Growth in public / 01",
      heroTitle: "A creative business.",
      heroAccent: "A growing presence.",
      heroText: "How Image Studio more than doubled its organic clicks during its growth journey with RepGet.",
      explore: "Explore the results",
      visitStudio: "Visit Image Studio",
      heroNote: "Photography & Film · Italy · Since {month}",
      reportLabel: "Performance report",
      ongoing: "Ongoing",
      moreClicks: "More organic clicks",
      baseline: "Baseline",
      latest: "Latest period",
      clicks: "Organic clicks",
      impressions: "Search impressions",
      position: "Average position",
      ctr: "Click-through rate",
      reportSource: "Google Search Console · {days}-day comparison",
      reportPublished: "Published {date}",
      menuTitle: "In this story",
      menu: {
        results: "Performance",
        video: "Watch the story",
        business: "The business",
        strategy: "Growth strategy",
        journal: "Growth journal",
        evidence: "Data & transparency",
        faq: "Questions & answers",
      },
      menuCta: "Start your own growth journey.",
      resultsEyebrow: "The results",
      resultsTitle: "Growth you can measure.",
      resultsText: "Latest reported {days}-day performance.",
      resultsTag: "Ongoing case study",
      compareTitle: "Before vs. latest report",
      compareBaseline: "Normalized baseline (approx.)",
      compareLatest: "Latest {days}-day period",
      compareNote: "Baseline values are approximate, normalized comparisons; not daily time-series data.",
      videoEyebrow: "Watch the story",
      videoTitle: "The growth journey on film.",
      videoText: "Watch the Image Studio growth story on YouTube.",
      videoName: "Image Studio growth story video",
      videoLink: "Watch on YouTube",
      strategyEyebrow: "The growth engine",
      strategyTitle: "From strategy to measurable growth.",
      strategyText: "The work behind the reported results.",
      audit: { tag: "Audit", title: "Website intelligence", text: "Initial website health score" },
      research: { tag: "Research", title: "Keyword discovery", text: "Search opportunities researched" },
      plan: { tag: "Plan", title: "Content strategy", text: "Articles planned" },
      create: { tag: "Create", title: "Content creation", text: "Articles written in the first two weeks" },
      monitor: { tag: "Monitor", title: "AI visibility", text: "AI search questions monitored" },
      strategyCta: "Build your own growth strategy.",
      strategyLink: "Explore RepGet",
      journalEyebrow: "Growth in public",
      journalTitle: "Every milestone. Every step.",
      begins: { title: "The journey begins", text: "Website audit, keyword research and content strategy." },
      engine: { title: "The content engine starts", text: "{written} articles created and AI visibility monitoring established." },
      doubled: { title: "Organic clicks more than double", text: "Search impressions increase by {impressions}." },
      neutral: {
        heroAccent: "Its progress, in public.",
        heroText: "How Image Studio's organic clicks have changed during its growth journey with RepGet.",
        moreClicks: "Organic clicks against the baseline",
        resultsTitle: "Results you can measure.",
        strategyTitle: "From strategy to measurable results.",
        reportTitle: "The latest search report",
        reportText: "Search impressions against the baseline: {impressions}.",
      },
      readUpdate: "Read the full update",
      latestTag: "Latest report",
      latestTitle: "The journey continues.",
      latestText: "Future performance updates are published on this page.",
      latestLink: "Read original report",
      evidenceEyebrow: "Transparency",
      evidenceTitle: "Real data. Open methodology.",
      dataTitle: "Performance data and comparison",
      dataMetric: "Metric",
      dataBaseline: "Baseline (approx.)",
      dataLatest: "Latest",
      dataClicks: "Clicks",
      dataImpressions: "Impressions",
      dataNote: "{days}-day comparison against a normalized eight-week baseline.",
      originalTitle: "Original report and published content",
      originalIntro: "First published on {date}. The figures and plans below are from that date.",
      ownershipTitle: "Ownership and attribution",
      ownershipText:
        "Image Studio and RepGet share an owner. The observed performance changes occurred during use of RepGet and do not establish that RepGet alone caused the growth. Results vary.",
      faqEyebrow: "Questions & answers",
      faqText: "The data, the process and what it means for your business.",
      ctaNote: "{trial}-day free trial · Cancel anytime",
    },
    ctaTitle: "Your business could be our next success story.",
    ctaBody: "Discover new growth opportunities with RepGet.",
    ctaPrimary: "Start free trial",
    faqTitle: "Frequently asked questions.",
    faq: [
      {
        q: "Are these numbers real?",
        a: "Yes. Search clicks, impressions and average positions are sourced from Image Studio's Google Search Console. Audit and content activity figures come from RepGet records.",
      },
      {
        q: "Why publish a case study after two weeks?",
        a: "The initial publication records the starting point before longer-term outcomes are known. Subsequent reports document progress and areas without improvement.",
      },
      {
        q: "Can I read the articles?",
        a: "Yes. {live} articles were live in the initial report: [see the original case study and article links](#original-report). The initial plan included {planned} articles.",
      },
      {
        q: "How were the growth percentages calculated?",
        a: "The latest {days}-day report is compared with an equivalent period estimated from the rounded weekly averages of the eight-week baseline, {from} to {to}: about {weekClicks} clicks and {weekImpressions} impressions a week. The published changes are approximately {clicksUp} for clicks and {impressionsUp} for impressions.",
      },
      {
        q: "What did RepGet do for Image Studio?",
        a: "The initial work included a website audit, research into {keywords} keywords, a {planned}-article plan, writing {written} articles in two weeks and monitoring {questions} AI search questions.",
      },
      {
        q: "Does this prove RepGet caused all the growth?",
        a: "No. The report measures changes during RepGet use, not a controlled experiment. Other factors can influence search performance.",
      },
      {
        q: "Is Image Studio an independent customer?",
        a: "Image Studio and RepGet share an owner. The relationship is disclosed so readers can evaluate the results in context.",
      },
      {
        q: "Did Image Studio already gain AI mentions?",
        a: "The initial Claude monitoring found no mentions in {checks} checks. The latest search report does not establish a later AI mention result.",
      },
      {
        q: "When will the next report be published?",
        a: "This case study was updated on {updated}. The next update is planned for {next}.",
      },
      {
        q: "Can my business achieve similar results?",
        a: "Results depend on your starting point, competition, website and execution. You can begin with a [free RepGet account](/sign-up) and assess your own opportunities; these results are not a guarantee.",
      },
    ],
  },

  es: {
    story: {
      motto: "Su marca. En todas partes.",
      location: "Italia / Todo el mundo",
      bannerAlt: "Fotografía de Image Studio: una mujer con un vestido de lunares, de pie en una lancha clásica en el lago de Como, con un hombre al volante",
      businessEyebrow: "El negocio",
      businessText: "Producción internacional de fotografía y cine. Un negocio creativo que gana visibilidad en los buscadores y en los canales digitales.",
      visitWebsite: "Visitar el sitio web",
      businessProfile: "Perfil del negocio",
      industryLabel: "Sector",
      industry: "Fotografía y cine",
      journeyLabel: "Recorrido de crecimiento",
      journey: "{month} – en curso",
      platformLabel: "Plataforma del sitio web",
      heroEyebrow: "Crecimiento en público / 01",
      heroTitle: "Un negocio creativo.",
      heroAccent: "Una presencia que crece.",
      heroText: "Cómo Image Studio multiplicó por más de dos sus clics orgánicos durante su recorrido de crecimiento con RepGet.",
      explore: "Ver los resultados",
      visitStudio: "Visitar Image Studio",
      heroNote: "Fotografía y cine · Italia · Desde {month}",
      reportLabel: "Informe de rendimiento",
      ongoing: "En curso",
      moreClicks: "Más clics orgánicos",
      baseline: "Punto de partida",
      latest: "Último periodo",
      clicks: "Clics orgánicos",
      impressions: "Impresiones en búsqueda",
      position: "Posición media",
      ctr: "Porcentaje de clics",
      reportSource: "Google Search Console · comparación de {days} días",
      reportPublished: "Publicado el {date}",
      menuTitle: "En esta historia",
      menu: {
        results: "Rendimiento",
        video: "Ver la historia",
        business: "El negocio",
        strategy: "Estrategia",
        journal: "Diario",
        evidence: "Datos y transparencia",
        faq: "Preguntas y respuestas",
      },
      menuCta: "Empiece su propio recorrido de crecimiento.",
      resultsEyebrow: "Los resultados",
      resultsTitle: "Crecimiento que se puede medir.",
      resultsText: "Último rendimiento publicado, de {days} días.",
      resultsTag: "Caso de estudio en curso",
      compareTitle: "Antes y en el último informe",
      compareBaseline: "Punto de partida normalizado (aprox.)",
      compareLatest: "Último periodo de {days} días",
      compareNote: "Los valores de partida son comparaciones aproximadas y normalizadas, no una serie de datos diarios.",
      videoEyebrow: "Ver la historia",
      videoTitle: "El recorrido de crecimiento, en vídeo.",
      videoText: "Vea en YouTube la historia de crecimiento de Image Studio.",
      videoName: "Vídeo de la historia de crecimiento de Image Studio",
      videoLink: "Ver en YouTube",
      strategyEyebrow: "El motor del crecimiento",
      strategyTitle: "De la estrategia a un crecimiento medible.",
      strategyText: "El trabajo detrás de los resultados publicados.",
      audit: { tag: "Auditoría", title: "Análisis del sitio web", text: "Puntuación inicial de salud del sitio web" },
      research: { tag: "Estudio", title: "Palabras clave", text: "Oportunidades de búsqueda investigadas" },
      plan: { tag: "Plan", title: "Estrategia de contenidos", text: "Artículos planificados" },
      create: { tag: "Creación", title: "Creación de contenidos", text: "Artículos escritos en las dos primeras semanas" },
      monitor: { tag: "Control", title: "Visibilidad en la IA", text: "Preguntas de búsqueda en IA en seguimiento" },
      strategyCta: "Cree su propia estrategia de crecimiento.",
      strategyLink: "Descubrir RepGet",
      journalEyebrow: "Crecimiento en público",
      journalTitle: "Cada hito. Cada paso.",
      begins: { title: "Empieza el recorrido", text: "Auditoría del sitio web, estudio de palabras clave y estrategia de contenidos." },
      engine: { title: "Arranca la creación de contenidos", text: "{written} artículos creados y seguimiento de la visibilidad en la IA en marcha." },
      doubled: { title: "Los clics orgánicos se multiplican por más de dos", text: "Las impresiones en búsqueda aumentan un {impressions}." },
      neutral: {
        heroAccent: "Su evolución, en público.",
        heroText: "Cómo han cambiado los clics orgánicos de Image Studio durante su recorrido de crecimiento con RepGet.",
        moreClicks: "Clics orgánicos frente al punto de partida",
        resultsTitle: "Resultados que se pueden medir.",
        strategyTitle: "De la estrategia a resultados medibles.",
        reportTitle: "El último informe de búsqueda",
        reportText: "Impresiones en búsqueda frente al punto de partida: {impressions}.",
      },
      readUpdate: "Leer la actualización completa",
      latestTag: "Último informe",
      latestTitle: "El recorrido continúa.",
      latestText: "Las próximas actualizaciones de rendimiento se publican en esta página.",
      latestLink: "Leer el informe original",
      evidenceEyebrow: "Transparencia",
      evidenceTitle: "Datos reales. Metodología abierta.",
      dataTitle: "Datos de rendimiento y comparación",
      dataMetric: "Métrica",
      dataBaseline: "Partida (aprox.)",
      dataLatest: "Último",
      dataClicks: "Clics",
      dataImpressions: "Impresiones",
      dataNote: "Comparación de {days} días con un punto de partida normalizado de ocho semanas.",
      originalTitle: "Informe original y contenido publicado",
      originalIntro: "Publicado por primera vez el {date}. Las cifras y los planes siguientes son de esa fecha.",
      ownershipTitle: "Propiedad y atribución",
      ownershipText:
        "Image Studio y RepGet tienen el mismo propietario. Los cambios de rendimiento observados se produjeron durante el uso de RepGet y no demuestran que RepGet, por sí solo, causara el crecimiento. Los resultados varían.",
      faqEyebrow: "Preguntas y respuestas",
      faqText: "Los datos, el proceso y lo que significan para su negocio.",
      ctaNote: "{trial} días de prueba gratuita · Cancele cuando quiera",
    },
    ctaTitle: "Su negocio podría ser nuestro próximo caso de éxito.",
    ctaBody: "Descubra nuevas oportunidades de crecimiento con RepGet.",
    ctaPrimary: "Empezar la prueba gratis",
    faqTitle: "Preguntas frecuentes.",
    faq: [
      {
        q: "¿Son reales estas cifras?",
        a: "Sí. Los clics, las impresiones y las posiciones medias proceden del Google Search Console de Image Studio. Las cifras de la auditoría y del trabajo de contenidos son registros de RepGet.",
      },
      {
        q: "¿Por qué publicar un caso de estudio a las dos semanas?",
        a: "La primera publicación deja constancia del punto de partida antes de conocer los resultados a más largo plazo. Los informes posteriores recogen los avances y también lo que no mejoró.",
      },
      {
        q: "¿Puedo leer los artículos?",
        a: "Sí. En el informe inicial había {live} artículos publicados: [vea el caso de estudio original y los enlaces a los artículos](#original-report). El plan inicial incluía {planned} artículos.",
      },
      {
        q: "¿Cómo se calcularon los porcentajes de crecimiento?",
        a: "El último informe de {days} días se compara con un periodo equivalente estimado a partir de las medias semanales redondeadas de las ocho semanas de partida, del {from} al {to}: unos {weekClicks} clics y {weekImpressions} impresiones por semana. Las variaciones publicadas son de aproximadamente {clicksUp} en clics y {impressionsUp} en impresiones.",
      },
      {
        q: "¿Qué hizo RepGet para Image Studio?",
        a: "El trabajo inicial incluyó una auditoría del sitio web, el estudio de {keywords} palabras clave, un plan de {planned} artículos, la redacción de {written} artículos en dos semanas y el seguimiento de {questions} preguntas de búsqueda en IA.",
      },
      {
        q: "¿Demuestra esto que RepGet causó todo el crecimiento?",
        a: "No. El informe mide los cambios durante el uso de RepGet; no es un experimento controlado. Otros factores pueden influir en el rendimiento en los buscadores.",
      },
      {
        q: "¿Es Image Studio un cliente independiente?",
        a: "Image Studio y RepGet tienen el mismo propietario. Lo indicamos para que los lectores puedan valorar los resultados en su contexto.",
      },
      {
        q: "¿Ha conseguido ya Image Studio menciones en la IA?",
        a: "El seguimiento inicial con Claude no encontró menciones en {checks} comprobaciones. El último informe de búsqueda no aporta un resultado posterior sobre menciones en la IA.",
      },
      {
        q: "¿Cuándo se publicará el próximo informe?",
        a: "Este caso de estudio se actualizó el {updated}. La próxima actualización está prevista para el {next}.",
      },
      {
        q: "¿Puede mi negocio conseguir resultados similares?",
        a: "Los resultados dependen de su punto de partida, la competencia, el sitio web y la ejecución. Puede empezar con una [cuenta gratuita de RepGet](/sign-up) y valorar sus propias oportunidades; estos resultados no son una garantía.",
      },
    ],
  },

  fr: {
    story: {
      motto: "Votre marque. Partout.",
      location: "Italie / Monde entier",
      bannerAlt: "Photographie d'Image Studio : une femme en robe à pois, debout dans un canot à moteur classique sur le lac de Côme, un homme au volant",
      businessEyebrow: "L'entreprise",
      businessText: "Production internationale de photographie et de film. Une entreprise créative qui développe sa visibilité dans la recherche et sur les canaux numériques.",
      visitWebsite: "Visiter le site",
      businessProfile: "Profil de l'entreprise",
      industryLabel: "Secteur",
      industry: "Photographie et film",
      journeyLabel: "Parcours de croissance",
      journey: "{month} – en cours",
      platformLabel: "Plateforme du site",
      heroEyebrow: "La croissance en public / 01",
      heroTitle: "Une entreprise créative.",
      heroAccent: "Une présence qui grandit.",
      heroText: "Comment Image Studio a plus que doublé ses clics organiques au cours de son parcours de croissance avec RepGet.",
      explore: "Découvrir les résultats",
      visitStudio: "Visiter Image Studio",
      heroNote: "Photographie et film · Italie · Depuis {month}",
      reportLabel: "Rapport de performance",
      ongoing: "En cours",
      moreClicks: "Plus de clics organiques",
      baseline: "Point de départ",
      latest: "Dernière période",
      clicks: "Clics organiques",
      impressions: "Impressions de recherche",
      position: "Position moyenne",
      ctr: "Taux de clics",
      reportSource: "Google Search Console · comparaison sur {days} jours",
      reportPublished: "Publié le {date}",
      menuTitle: "Dans cette étude",
      menu: {
        results: "Performance",
        video: "Voir la vidéo",
        business: "L'entreprise",
        strategy: "Stratégie",
        journal: "Journal",
        evidence: "Données et transparence",
        faq: "Questions et réponses",
      },
      menuCta: "Commencez votre propre parcours de croissance.",
      resultsEyebrow: "Les résultats",
      resultsTitle: "Une croissance mesurable.",
      resultsText: "Dernières performances publiées, sur {days} jours.",
      resultsTag: "Étude de cas en cours",
      compareTitle: "Avant et dans le dernier rapport",
      compareBaseline: "Point de départ normalisé (env.)",
      compareLatest: "Dernière période de {days} jours",
      compareNote: "Les valeurs de départ sont des comparaisons approximatives et normalisées, pas une série de données quotidiennes.",
      videoEyebrow: "Voir la vidéo",
      videoTitle: "Le parcours de croissance en vidéo.",
      videoText: "Regardez l'histoire de la croissance d'Image Studio sur YouTube.",
      videoName: "Vidéo sur la croissance d'Image Studio",
      videoLink: "Regarder sur YouTube",
      strategyEyebrow: "Le moteur de la croissance",
      strategyTitle: "De la stratégie à une croissance mesurable.",
      strategyText: "Le travail derrière les résultats publiés.",
      audit: { tag: "Audit", title: "Analyse du site", text: "Score de santé initial du site" },
      research: { tag: "Étude", title: "Recherche de mots-clés", text: "Opportunités de recherche étudiées" },
      plan: { tag: "Plan", title: "Stratégie de contenu", text: "Articles planifiés" },
      create: { tag: "Création", title: "Création de contenu", text: "Articles rédigés au cours des deux premières semaines" },
      monitor: { tag: "Suivi", title: "Visibilité dans l'IA", text: "Questions de recherche IA suivies" },
      strategyCta: "Construisez votre propre stratégie de croissance.",
      strategyLink: "Découvrir RepGet",
      journalEyebrow: "La croissance en public",
      journalTitle: "Chaque étape. Chaque avancée.",
      begins: { title: "Le parcours commence", text: "Audit du site, recherche de mots-clés et stratégie de contenu." },
      engine: { title: "La création de contenu démarre", text: "{written} articles créés et suivi de la visibilité dans l'IA mis en place." },
      doubled: { title: "Les clics organiques font plus que doubler", text: "Les impressions de recherche augmentent de {impressions}." },
      neutral: {
        heroAccent: "Son évolution, en public.",
        heroText: "Comment les clics organiques d'Image Studio ont évolué au cours de son parcours de croissance avec RepGet.",
        moreClicks: "Clics organiques par rapport au point de départ",
        resultsTitle: "Des résultats mesurables.",
        strategyTitle: "De la stratégie à des résultats mesurables.",
        reportTitle: "Le dernier rapport de recherche",
        reportText: "Impressions de recherche par rapport au point de départ : {impressions}.",
      },
      readUpdate: "Lire la mise à jour complète",
      latestTag: "Dernier rapport",
      latestTitle: "Le parcours continue.",
      latestText: "Les prochaines mises à jour des performances sont publiées sur cette page.",
      latestLink: "Lire le rapport d'origine",
      evidenceEyebrow: "Transparence",
      evidenceTitle: "Des données réelles. Une méthode ouverte.",
      dataTitle: "Données de performance et comparaison",
      dataMetric: "Indicateur",
      dataBaseline: "Départ (env.)",
      dataLatest: "Dernier",
      dataClicks: "Clics",
      dataImpressions: "Impressions",
      dataNote: "Comparaison sur {days} jours avec un point de départ normalisé de huit semaines.",
      originalTitle: "Rapport d'origine et contenus publiés",
      originalIntro: "Première publication le {date}. Les chiffres et les projets ci-dessous datent de ce jour.",
      ownershipTitle: "Propriété et attribution",
      ownershipText:
        "Image Studio et RepGet ont le même propriétaire. Les changements de performance observés ont eu lieu pendant l'utilisation de RepGet et n'établissent pas que RepGet soit, à lui seul, à l'origine de la croissance. Les résultats varient.",
      faqEyebrow: "Questions et réponses",
      faqText: "Les données, la démarche et ce qu'elles signifient pour votre entreprise.",
      ctaNote: "{trial} jours d’essai gratuit · Annulation à tout moment",
    },
    ctaTitle: "Votre entreprise pourrait être notre prochaine réussite.",
    ctaBody: "Découvrez de nouvelles opportunités de croissance avec RepGet.",
    ctaPrimary: "Commencer l’essai gratuit",
    faqTitle: "Questions fréquentes.",
    faq: [
      {
        q: "Ces chiffres sont-ils réels ?",
        a: "Oui. Les clics, les impressions et les positions moyennes proviennent du Google Search Console d'Image Studio. Les chiffres de l'audit et du travail de contenu sont les données de RepGet.",
      },
      {
        q: "Pourquoi publier une étude de cas au bout de deux semaines ?",
        a: "La première publication consigne le point de départ avant que les résultats à plus long terme soient connus. Les rapports suivants présentent les progrès, mais aussi ce qui ne s'est pas amélioré.",
      },
      {
        q: "Puis-je lire les articles ?",
        a: "Oui. {live} articles étaient en ligne dans le rapport initial : [voir l'étude de cas d'origine et les liens vers les articles](#original-report). Le plan initial comprenait {planned} articles.",
      },
      {
        q: "Comment les pourcentages de croissance ont-ils été calculés ?",
        a: "Le dernier rapport de {days} jours est comparé à une période équivalente, estimée à partir des moyennes hebdomadaires arrondies des huit semaines de départ, du {from} au {to} : environ {weekClicks} clics et {weekImpressions} impressions par semaine. Les variations publiées sont d'environ {clicksUp} pour les clics et {impressionsUp} pour les impressions.",
      },
      {
        q: "Qu'a fait RepGet pour Image Studio ?",
        a: "Le travail initial comprenait un audit du site, l'étude de {keywords} mots-clés, un plan de {planned} articles, la rédaction de {written} articles en deux semaines et le suivi de {questions} questions de recherche IA.",
      },
      {
        q: "Est-ce la preuve que RepGet est à l'origine de toute la croissance ?",
        a: "Non. Le rapport mesure les changements pendant l'utilisation de RepGet ; ce n'est pas une expérience contrôlée. D'autres facteurs peuvent influencer les performances dans la recherche.",
      },
      {
        q: "Image Studio est-il un client indépendant ?",
        a: "Image Studio et RepGet ont le même propriétaire. Nous l'indiquons pour que les lecteurs puissent évaluer les résultats dans leur contexte.",
      },
      {
        q: "Image Studio a-t-il déjà obtenu des mentions dans l'IA ?",
        a: "Le suivi initial avec Claude n'a relevé aucune mention sur {checks} vérifications. Le dernier rapport de recherche n'établit pas de résultat plus récent sur les mentions dans l'IA.",
      },
      {
        q: "Quand le prochain rapport sera-t-il publié ?",
        a: "Cette étude de cas a été mise à jour le {updated}. La prochaine mise à jour est prévue le {next}.",
      },
      {
        q: "Mon entreprise peut-elle obtenir des résultats similaires ?",
        a: "Les résultats dépendent de votre point de départ, de la concurrence, de votre site et de l'exécution. Vous pouvez commencer avec un [compte RepGet gratuit](/sign-up) et évaluer vos propres opportunités ; ces résultats ne sont pas une garantie.",
      },
    ],
  },

  it: {
    story: {
      motto: "Il Suo brand. Ovunque.",
      location: "Italia / Nel mondo",
      bannerAlt: "Fotografia di Image Studio: una donna con un abito a pois, in piedi su un motoscafo d'epoca sul lago di Como, con un uomo al volante",
      businessEyebrow: "L'attività",
      businessText: "Produzione fotografica e cinematografica internazionale. Un'attività creativa che costruisce la propria visibilità nella ricerca e sui canali digitali.",
      visitWebsite: "Visita il sito",
      businessProfile: "Profilo dell'attività",
      industryLabel: "Settore",
      industry: "Fotografia e film",
      journeyLabel: "Percorso di crescita",
      journey: "{month} – in corso",
      platformLabel: "Piattaforma del sito",
      heroEyebrow: "Crescita in pubblico / 01",
      heroTitle: "Un'attività creativa.",
      heroAccent: "Una presenza che cresce.",
      heroText: "Come Image Studio ha più che raddoppiato i clic organici durante il suo percorso di crescita con RepGet.",
      explore: "Scopra i risultati",
      visitStudio: "Visita Image Studio",
      heroNote: "Fotografia e film · Italia · Da {month}",
      reportLabel: "Report sulle prestazioni",
      ongoing: "In corso",
      moreClicks: "Più clic organici",
      baseline: "Punto di partenza",
      latest: "Ultimo periodo",
      clicks: "Clic organici",
      impressions: "Impressioni nella ricerca",
      position: "Posizione media",
      ctr: "Percentuale di clic",
      reportSource: "Google Search Console · confronto su {days} giorni",
      reportPublished: "Pubblicato il {date}",
      menuTitle: "In questa storia",
      menu: {
        results: "Prestazioni",
        video: "Guardi la storia",
        business: "L'attività",
        strategy: "Strategia",
        journal: "Diario",
        evidence: "Dati e trasparenza",
        faq: "Domande e risposte",
      },
      menuCta: "Inizi il Suo percorso di crescita.",
      resultsEyebrow: "I risultati",
      resultsTitle: "Una crescita che si può misurare.",
      resultsText: "Ultime prestazioni pubblicate, su {days} giorni.",
      resultsTag: "Caso di studio in corso",
      compareTitle: "Prima e nell'ultimo report",
      compareBaseline: "Punto di partenza normalizzato (circa)",
      compareLatest: "Ultimo periodo di {days} giorni",
      compareNote: "I valori di partenza sono confronti approssimativi e normalizzati, non una serie di dati giornalieri.",
      videoEyebrow: "Guardi la storia",
      videoTitle: "Il percorso di crescita in video.",
      videoText: "Guardi su YouTube la storia di crescita di Image Studio.",
      videoName: "Video sulla storia di crescita di Image Studio",
      videoLink: "Guarda su YouTube",
      strategyEyebrow: "Il motore della crescita",
      strategyTitle: "Dalla strategia a una crescita misurabile.",
      strategyText: "Il lavoro dietro ai risultati pubblicati.",
      audit: { tag: "Audit", title: "Analisi del sito", text: "Punteggio iniziale di salute del sito" },
      research: { tag: "Ricerca", title: "Scoperta delle parole chiave", text: "Opportunità di ricerca analizzate" },
      plan: { tag: "Piano", title: "Strategia dei contenuti", text: "Articoli pianificati" },
      create: { tag: "Creazione", title: "Creazione dei contenuti", text: "Articoli scritti nelle prime due settimane" },
      monitor: { tag: "Controllo", title: "Visibilità nell'IA", text: "Domande di ricerca nell'IA monitorate" },
      strategyCta: "Costruisca la Sua strategia di crescita.",
      strategyLink: "Scopra RepGet",
      journalEyebrow: "Crescita in pubblico",
      journalTitle: "Ogni traguardo. Ogni passo.",
      begins: { title: "Il percorso inizia", text: "Audit del sito, ricerca delle parole chiave e strategia dei contenuti." },
      engine: { title: "Parte la creazione dei contenuti", text: "{written} articoli creati e monitoraggio della visibilità nell'IA avviato." },
      doubled: { title: "I clic organici più che raddoppiano", text: "Le impressioni nella ricerca aumentano del {impressions}." },
      neutral: {
        heroAccent: "I suoi progressi, in pubblico.",
        heroText: "Come sono cambiati i clic organici di Image Studio durante il suo percorso di crescita con RepGet.",
        moreClicks: "Clic organici rispetto al punto di partenza",
        resultsTitle: "Risultati che si possono misurare.",
        strategyTitle: "Dalla strategia a risultati misurabili.",
        reportTitle: "L'ultimo report sulla ricerca",
        reportText: "Impressioni nella ricerca rispetto al punto di partenza: {impressions}.",
      },
      readUpdate: "Leggi l'aggiornamento completo",
      latestTag: "Ultimo report",
      latestTitle: "Il percorso continua.",
      latestText: "I prossimi aggiornamenti sulle prestazioni vengono pubblicati in questa pagina.",
      latestLink: "Leggi il report originale",
      evidenceEyebrow: "Trasparenza",
      evidenceTitle: "Dati reali. Metodo aperto.",
      dataTitle: "Dati sulle prestazioni e confronto",
      dataMetric: "Metrica",
      dataBaseline: "Partenza (circa)",
      dataLatest: "Ultimo",
      dataClicks: "Clic",
      dataImpressions: "Impressioni",
      dataNote: "Confronto su {days} giorni con un punto di partenza normalizzato di otto settimane.",
      originalTitle: "Report originale e contenuti pubblicati",
      originalIntro: "Pubblicato per la prima volta il {date}. I numeri e i programmi qui sotto sono di quella data.",
      ownershipTitle: "Proprietà e attribuzione",
      ownershipText:
        "Image Studio e RepGet hanno lo stesso proprietario. Le variazioni osservate sono avvenute durante l'uso di RepGet e non dimostrano che la crescita sia dovuta al solo RepGet. I risultati variano.",
      faqEyebrow: "Domande e risposte",
      faqText: "I dati, il processo e cosa significano per la Sua attività.",
      ctaNote: "{trial} giorni di prova gratuita · Disdica quando vuole",
    },
    ctaTitle: "La Sua attività potrebbe essere la nostra prossima storia di successo.",
    ctaBody: "Scopra nuove opportunità di crescita con RepGet.",
    ctaPrimary: "Inizi la prova gratuita",
    faqTitle: "Domande frequenti.",
    faq: [
      {
        q: "Questi numeri sono reali?",
        a: "Sì. I clic, le impressioni e le posizioni medie provengono dal Google Search Console di Image Studio. I numeri dell'audit e del lavoro sui contenuti sono dati di RepGet.",
      },
      {
        q: "Perché pubblicare un caso di studio dopo due settimane?",
        a: "La prima pubblicazione registra il punto di partenza prima che si conoscano i risultati a più lungo termine. I report successivi documentano i progressi e anche ciò che non è migliorato.",
      },
      {
        q: "Posso leggere gli articoli?",
        a: "Sì. Nel report iniziale {live} articoli erano già online: [veda il caso di studio originale e i link agli articoli](#original-report). Il piano iniziale comprendeva {planned} articoli.",
      },
      {
        q: "Come sono state calcolate le percentuali di crescita?",
        a: "L'ultimo report di {days} giorni è confrontato con un periodo equivalente, stimato dalle medie settimanali arrotondate delle otto settimane di partenza, dal {from} al {to}: circa {weekClicks} clic e {weekImpressions} impressioni a settimana. Le variazioni pubblicate sono di circa {clicksUp} per i clic e {impressionsUp} per le impressioni.",
      },
      {
        q: "Cosa ha fatto RepGet per Image Studio?",
        a: "Il lavoro iniziale comprendeva un audit del sito, lo studio di {keywords} parole chiave, un piano di {planned} articoli, la scrittura di {written} articoli in due settimane e il monitoraggio di {questions} domande di ricerca nell'IA.",
      },
      {
        q: "Questo dimostra che RepGet ha causato tutta la crescita?",
        a: "No. Il report misura le variazioni durante l'uso di RepGet; non è un esperimento controllato. Altri fattori possono influire sulle prestazioni nella ricerca.",
      },
      {
        q: "Image Studio è un cliente indipendente?",
        a: "Image Studio e RepGet hanno lo stesso proprietario. Lo dichiariamo perché i lettori possano valutare i risultati nel loro contesto.",
      },
      {
        q: "Image Studio ha già ottenuto menzioni nell'IA?",
        a: "Il monitoraggio iniziale con Claude non ha trovato menzioni in {checks} controlli. L'ultimo report sulla ricerca non fornisce un risultato più recente sulle menzioni nell'IA.",
      },
      {
        q: "Quando sarà pubblicato il prossimo report?",
        a: "Questo caso di studio è stato aggiornato il {updated}. Il prossimo aggiornamento è previsto per il {next}.",
      },
      {
        q: "La mia attività può ottenere risultati simili?",
        a: "I risultati dipendono dal punto di partenza, dalla concorrenza, dal sito e dall'esecuzione. Può iniziare con un [account RepGet gratuito](/sign-up) e valutare le Sue opportunità; questi risultati non sono una garanzia.",
      },
    ],
  },

  de: {
    story: {
      motto: "Ihre Marke. Überall.",
      location: "Italien / Weltweit",
      bannerAlt: "Fotografie von Image Studio: Eine Frau im gepunkteten Kleid steht in einem klassischen Motorboot auf dem Comer See, ein Mann sitzt am Steuer",
      businessEyebrow: "Das Unternehmen",
      businessText: "Internationale Foto- und Filmproduktion. Ein kreatives Unternehmen, das seine Sichtbarkeit in der Suche und auf digitalen Kanälen ausbaut.",
      visitWebsite: "Website besuchen",
      businessProfile: "Unternehmensprofil",
      industryLabel: "Branche",
      industry: "Fotografie und Film",
      journeyLabel: "Wachstumsweg",
      journey: "{month} – laufend",
      platformLabel: "Website-Plattform",
      heroEyebrow: "Wachstum öffentlich verfolgt / 01",
      heroTitle: "Ein kreatives Unternehmen.",
      heroAccent: "Eine wachsende Präsenz.",
      heroText: "Wie Image Studio seine organischen Klicks auf dem Wachstumsweg mit RepGet mehr als verdoppelt hat.",
      explore: "Ergebnisse ansehen",
      visitStudio: "Image Studio besuchen",
      heroNote: "Fotografie und Film · Italien · Seit {month}",
      reportLabel: "Leistungsbericht",
      ongoing: "Laufend",
      moreClicks: "Mehr organische Klicks",
      baseline: "Ausgangspunkt",
      latest: "Letzter Zeitraum",
      clicks: "Organische Klicks",
      impressions: "Impressionen in der Suche",
      position: "Ø Position",
      ctr: "Klickrate",
      reportSource: "Google Search Console · Vergleich über {days} Tage",
      reportPublished: "Veröffentlicht am {date}",
      menuTitle: "In dieser Fallstudie",
      menu: {
        results: "Leistung",
        video: "Die Geschichte im Video",
        business: "Das Unternehmen",
        strategy: "Wachstumsstrategie",
        journal: "Wachstumstagebuch",
        evidence: "Daten und Transparenz",
        faq: "Fragen und Antworten",
      },
      menuCta: "Beginnen Sie Ihren eigenen Wachstumsweg.",
      resultsEyebrow: "Die Ergebnisse",
      resultsTitle: "Wachstum, das Sie messen können.",
      resultsText: "Zuletzt berichtete Leistung über {days} Tage.",
      resultsTag: "Laufende Fallstudie",
      compareTitle: "Vorher und im letzten Bericht",
      compareBaseline: "Normalisierter Ausgangspunkt (ca.)",
      compareLatest: "Letzter Zeitraum von {days} Tagen",
      compareNote: "Die Ausgangswerte sind ungefähre, normalisierte Vergleichswerte, keine täglichen Zeitreihen.",
      videoEyebrow: "Die Geschichte im Video",
      videoTitle: "Der Wachstumsweg im Film.",
      videoText: "Sehen Sie die Wachstumsgeschichte von Image Studio auf YouTube.",
      videoName: "Video zur Wachstumsgeschichte von Image Studio",
      videoLink: "Auf YouTube ansehen",
      strategyEyebrow: "Der Wachstumsmotor",
      strategyTitle: "Von der Strategie zu messbarem Wachstum.",
      strategyText: "Die Arbeit hinter den berichteten Ergebnissen.",
      audit: { tag: "Audit", title: "Website-Analyse", text: "Anfänglicher Wert der Website-Gesundheit" },
      research: { tag: "Recherche", title: "Keyword-Recherche", text: "Recherchierte Suchchancen" },
      plan: { tag: "Plan", title: "Content-Strategie", text: "Geplante Artikel" },
      create: { tag: "Erstellung", title: "Content-Erstellung", text: "In den ersten zwei Wochen geschriebene Artikel" },
      monitor: { tag: "Kontrolle", title: "KI-Sichtbarkeit", text: "Beobachtete KI-Suchfragen" },
      strategyCta: "Entwickeln Sie Ihre eigene Wachstumsstrategie.",
      strategyLink: "RepGet entdecken",
      journalEyebrow: "Wachstum öffentlich verfolgt",
      journalTitle: "Jeder Meilenstein. Jeder Schritt.",
      begins: { title: "Der Weg beginnt", text: "Website-Audit, Keyword-Recherche und Content-Strategie." },
      engine: { title: "Die Content-Erstellung startet", text: "{written} Artikel erstellt und Beobachtung der KI-Sichtbarkeit eingerichtet." },
      doubled: { title: "Organische Klicks mehr als verdoppelt", text: "Die Impressionen in der Suche steigen um {impressions}." },
      neutral: {
        heroAccent: "Die Entwicklung, öffentlich.",
        heroText: "Wie sich die organischen Klicks von Image Studio auf dem Wachstumsweg mit RepGet verändert haben.",
        moreClicks: "Organische Klicks im Vergleich zum Ausgangswert",
        resultsTitle: "Ergebnisse, die Sie messen können.",
        strategyTitle: "Von der Strategie zu messbaren Ergebnissen.",
        reportTitle: "Der letzte Suchbericht",
        reportText: "Impressionen in der Suche im Vergleich zum Ausgangswert: {impressions}.",
      },
      readUpdate: "Das ganze Update lesen",
      latestTag: "Letzter Bericht",
      latestTitle: "Der Weg geht weiter.",
      latestText: "Künftige Updates zur Leistung erscheinen auf dieser Seite.",
      latestLink: "Ursprünglichen Bericht lesen",
      evidenceEyebrow: "Transparenz",
      evidenceTitle: "Echte Daten. Offene Methode.",
      dataTitle: "Leistungsdaten und Vergleich",
      dataMetric: "Kennzahl",
      dataBaseline: "Ausgangswert (ca.)",
      dataLatest: "Aktuell",
      dataClicks: "Klicks",
      dataImpressions: "Impressionen",
      dataNote: "Vergleich über {days} Tage mit einem normalisierten Ausgangspunkt aus acht Wochen.",
      originalTitle: "Ursprünglicher Bericht und veröffentlichte Inhalte",
      originalIntro: "Erstmals veröffentlicht am {date}. Die folgenden Zahlen und Pläne stammen von diesem Tag.",
      ownershipTitle: "Eigentum und Zuordnung",
      ownershipText:
        "Image Studio und RepGet haben denselben Inhaber. Die beobachteten Veränderungen traten während der Nutzung von RepGet auf und belegen nicht, dass RepGet allein das Wachstum verursacht hat. Ergebnisse können abweichen.",
      faqEyebrow: "Fragen und Antworten",
      faqText: "Die Daten, das Vorgehen und was das für Ihr Unternehmen bedeutet.",
      ctaNote: "{trial} Tage kostenlos testen · Jederzeit kündbar",
    },
    ctaTitle: "Ihr Unternehmen könnte unsere nächste Erfolgsgeschichte sein.",
    ctaBody: "Entdecken Sie neue Wachstumschancen mit RepGet.",
    ctaPrimary: "Kostenlos testen",
    faqTitle: "Häufige Fragen.",
    faq: [
      {
        q: "Sind diese Zahlen echt?",
        a: "Ja. Klicks, Impressionen und durchschnittliche Positionen stammen aus der Google Search Console von Image Studio. Die Zahlen zu Audit und Content-Arbeit sind Aufzeichnungen von RepGet.",
      },
      {
        q: "Warum eine Fallstudie nach zwei Wochen veröffentlichen?",
        a: "Die erste Veröffentlichung hält den Ausgangspunkt fest, bevor längerfristige Ergebnisse bekannt sind. Spätere Berichte dokumentieren Fortschritte und auch, was sich nicht verbessert hat.",
      },
      {
        q: "Kann ich die Artikel lesen?",
        a: "Ja. Im ersten Bericht waren {live} Artikel online: [zur ursprünglichen Fallstudie und den Links zu den Artikeln](#original-report). Der erste Plan umfasste {planned} Artikel.",
      },
      {
        q: "Wie wurden die Wachstumsprozente berechnet?",
        a: "Der letzte Bericht über {days} Tage wird mit einem gleich langen Zeitraum verglichen, geschätzt aus den gerundeten Wochendurchschnitten der acht Ausgangswochen ({from} bis {to}): etwa {weekClicks} Klicks und {weekImpressions} Impressionen pro Woche. Die veröffentlichten Veränderungen betragen rund {clicksUp} bei den Klicks und {impressionsUp} bei den Impressionen.",
      },
      {
        q: "Was hat RepGet für Image Studio getan?",
        a: "Zur ersten Arbeit gehörten ein Website-Audit, die Recherche von {keywords} Keywords, ein Plan für {planned} Artikel, {written} in zwei Wochen geschriebene Artikel und die Beobachtung von {questions} KI-Suchfragen.",
      },
      {
        q: "Beweist das, dass RepGet das gesamte Wachstum verursacht hat?",
        a: "Nein. Der Bericht misst Veränderungen während der Nutzung von RepGet; er ist kein kontrolliertes Experiment. Auch andere Faktoren können die Leistung in der Suche beeinflussen.",
      },
      {
        q: "Ist Image Studio ein unabhängiger Kunde?",
        a: "Image Studio und RepGet haben denselben Inhaber. Wir legen das offen, damit Leser die Ergebnisse im Zusammenhang bewerten können.",
      },
      {
        q: "Wurde Image Studio bereits von KI-Assistenten erwähnt?",
        a: "Die erste Beobachtung mit Claude ergab keine Erwähnung in {checks} Tests. Der letzte Suchbericht belegt kein späteres Ergebnis zu KI-Erwähnungen.",
      },
      {
        q: "Wann erscheint der nächste Bericht?",
        a: "Diese Fallstudie wurde am {updated} aktualisiert. Das nächste Update ist für den {next} geplant.",
      },
      {
        q: "Kann mein Unternehmen ähnliche Ergebnisse erzielen?",
        a: "Ergebnisse hängen von Ihrem Ausgangspunkt, dem Wettbewerb, der Website und der Umsetzung ab. Sie können mit einem [kostenlosen RepGet-Konto](/sign-up) beginnen und Ihre eigenen Chancen prüfen; diese Ergebnisse sind keine Garantie.",
      },
    ],
  },

  ro: {
    story: {
      motto: "Brandul dumneavoastră. Peste tot.",
      location: "Italia / În toată lumea",
      bannerAlt: "Fotografie Image Studio: o femeie într-o rochie cu buline, în picioare într-o barcă cu motor clasică pe lacul Como, cu un bărbat la volan",
      businessEyebrow: "Afacerea",
      businessText: "Producție internațională de fotografie și film. O afacere creativă care își construiește vizibilitatea în căutări și pe canalele digitale.",
      visitWebsite: "Vizitați site-ul",
      businessProfile: "Profilul afacerii",
      industryLabel: "Domeniu",
      industry: "Fotografie și film",
      journeyLabel: "Parcurs de creștere",
      journey: "{month} – în desfășurare",
      platformLabel: "Platforma site-ului",
      heroEyebrow: "Creștere la vedere / 01",
      heroTitle: "O afacere creativă.",
      heroAccent: "O prezență în creștere.",
      heroText: "Cum și-a mai mult decât dublat Image Studio clicurile organice în parcursul său de creștere cu RepGet.",
      explore: "Vedeți rezultatele",
      visitStudio: "Vizitați Image Studio",
      heroNote: "Fotografie și film · Italia · Din {month}",
      reportLabel: "Raport de performanță",
      ongoing: "În desfășurare",
      moreClicks: "Mai multe clicuri organice",
      baseline: "Punct de plecare",
      latest: "Ultima perioadă",
      clicks: "Clicuri organice",
      impressions: "Afișări în căutări",
      position: "Poziție medie",
      ctr: "Rată de clic",
      reportSource: "Google Search Console · comparație pe {days} de zile",
      reportPublished: "Publicat pe {date}",
      menuTitle: "În acest studiu",
      menu: {
        results: "Performanță",
        video: "Povestea în video",
        business: "Afacerea",
        strategy: "Strategie de creștere",
        journal: "Jurnal de creștere",
        evidence: "Date și transparență",
        faq: "Întrebări și răspunsuri",
      },
      menuCta: "Începeți propriul parcurs de creștere.",
      resultsEyebrow: "Rezultatele",
      resultsTitle: "Creștere pe care o puteți măsura.",
      resultsText: "Cele mai recente performanțe raportate, pe {days} de zile.",
      resultsTag: "Studiu de caz în desfășurare",
      compareTitle: "Înainte și în ultimul raport",
      compareBaseline: "Punct de plecare normalizat (aprox.)",
      compareLatest: "Ultima perioadă de {days} de zile",
      compareNote: "Valorile de plecare sunt comparații aproximative și normalizate, nu o serie de date zilnice.",
      videoEyebrow: "Povestea în video",
      videoTitle: "Parcursul de creștere, pe film.",
      videoText: "Urmăriți pe YouTube povestea de creștere a Image Studio.",
      videoName: "Videoclip despre povestea de creștere a Image Studio",
      videoLink: "Vedeți pe YouTube",
      strategyEyebrow: "Motorul creșterii",
      strategyTitle: "De la strategie la creștere măsurabilă.",
      strategyText: "Munca din spatele rezultatelor raportate.",
      audit: { tag: "Audit", title: "Analiza site-ului", text: "Scorul inițial de sănătate al site-ului" },
      research: { tag: "Cercetare", title: "Descoperirea cuvintelor-cheie", text: "Oportunități de căutare cercetate" },
      plan: { tag: "Plan", title: "Strategie de conținut", text: "Articole planificate" },
      create: { tag: "Creare", title: "Crearea conținutului", text: "Articole scrise în primele două săptămâni" },
      monitor: { tag: "Urmărire", title: "Vizibilitate în AI", text: "Întrebări de căutare AI urmărite" },
      strategyCta: "Construiți propria strategie de creștere.",
      strategyLink: "Descoperiți RepGet",
      journalEyebrow: "Creștere la vedere",
      journalTitle: "Fiecare reper. Fiecare pas.",
      begins: { title: "Parcursul începe", text: "Auditul site-ului, cercetarea cuvintelor-cheie și strategia de conținut." },
      engine: { title: "Pornește crearea de conținut", text: "{written} articole create și urmărirea vizibilității în AI pusă în funcțiune." },
      doubled: { title: "Clicurile organice se dublează și chiar mai mult", text: "Afișările în căutări cresc cu {impressions}." },
      neutral: {
        heroAccent: "Evoluția ei, în public.",
        heroText: "Cum s-au schimbat clicurile organice ale Image Studio în parcursul său de creștere cu RepGet.",
        moreClicks: "Clicuri organice față de punctul de plecare",
        resultsTitle: "Rezultate pe care le puteți măsura.",
        strategyTitle: "De la strategie la rezultate măsurabile.",
        reportTitle: "Cel mai recent raport de căutare",
        reportText: "Afișările în căutări față de punctul de plecare: {impressions}.",
      },
      readUpdate: "Citiți actualizarea completă",
      latestTag: "Ultimul raport",
      latestTitle: "Parcursul continuă.",
      latestText: "Următoarele actualizări de performanță sunt publicate pe această pagină.",
      latestLink: "Citiți raportul inițial",
      evidenceEyebrow: "Transparență",
      evidenceTitle: "Date reale. Metodă deschisă.",
      dataTitle: "Date de performanță și comparație",
      dataMetric: "Indicator",
      dataBaseline: "Plecare (aprox.)",
      dataLatest: "Ultima valoare",
      dataClicks: "Clicuri",
      dataImpressions: "Afișări",
      dataNote: "Comparație pe {days} de zile cu un punct de plecare normalizat, din opt săptămâni.",
      originalTitle: "Raportul inițial și conținutul publicat",
      originalIntro: "Publicat pentru prima dată pe {date}. Cifrele și planurile de mai jos sunt de la acea dată.",
      ownershipTitle: "Proprietate și atribuire",
      ownershipText:
        "Image Studio și RepGet au același proprietar. Schimbările de performanță observate au avut loc în timpul utilizării RepGet și nu dovedesc că doar RepGet a produs creșterea. Rezultatele variază.",
      faqEyebrow: "Întrebări și răspunsuri",
      faqText: "Datele, procesul și ce înseamnă pentru afacerea dumneavoastră.",
      ctaNote: "{trial} zile de probă gratuită · Anulați oricând",
    },
    ctaTitle: "Afacerea dumneavoastră ar putea fi următoarea noastră poveste de succes.",
    ctaBody: "Descoperiți noi oportunități de creștere cu RepGet.",
    ctaPrimary: "Încercați gratuit",
    faqTitle: "Întrebări frecvente.",
    faq: [
      {
        q: "Sunt reale aceste cifre?",
        a: "Da. Clicurile, afișările și pozițiile medii provin din Google Search Console al Image Studio. Cifrele pentru audit și pentru munca de conținut sunt din evidențele RepGet.",
      },
      {
        q: "De ce publicați un studiu de caz după două săptămâni?",
        a: "Prima publicare consemnează punctul de plecare înainte să se cunoască rezultatele pe termen mai lung. Rapoartele următoare prezintă progresul și ce nu s-a îmbunătățit.",
      },
      {
        q: "Pot citi articolele?",
        a: "Da. În raportul inițial erau publicate {live} articole: [vedeți studiul de caz inițial și linkurile către articole](#original-report). Planul inițial cuprindea {planned} de articole.",
      },
      {
        q: "Cum au fost calculate procentele de creștere?",
        a: "Ultimul raport, pe {days} de zile, este comparat cu o perioadă echivalentă, estimată din mediile săptămânale rotunjite ale celor opt săptămâni de plecare, {from} - {to}: aproximativ {weekClicks} de clicuri și {weekImpressions} de afișări pe săptămână. Variațiile publicate sunt de aproximativ {clicksUp} la clicuri și {impressionsUp} la afișări.",
      },
      {
        q: "Ce a făcut RepGet pentru Image Studio?",
        a: "Munca inițială a inclus un audit al site-ului, cercetarea a {keywords} de cuvinte-cheie, un plan de {planned} de articole, scrierea a {written} articole în două săptămâni și urmărirea a {questions} de întrebări de căutare AI.",
      },
      {
        q: "Dovedește acest lucru că RepGet a produs toată creșterea?",
        a: "Nu. Raportul măsoară schimbările din timpul utilizării RepGet; nu este un experiment controlat. Și alți factori pot influența performanța în căutări.",
      },
      {
        q: "Este Image Studio un client independent?",
        a: "Image Studio și RepGet au același proprietar. Precizăm acest lucru pentru ca cititorii să poată evalua rezultatele în context.",
      },
      {
        q: "A obținut deja Image Studio mențiuni în AI?",
        a: "Urmărirea inițială cu Claude nu a găsit mențiuni în {checks} de verificări. Cel mai recent raport de căutare nu stabilește un rezultat ulterior privind mențiunile în AI.",
      },
      {
        q: "Când va fi publicat următorul raport?",
        a: "Acest studiu de caz a fost actualizat pe {updated}. Următoarea actualizare este planificată pentru {next}.",
      },
      {
        q: "Poate afacerea mea să obțină rezultate similare?",
        a: "Rezultatele depind de punctul de plecare, de concurență, de site și de execuție. Puteți începe cu un [cont RepGet gratuit](/sign-up) și vă puteți evalua propriile oportunități; aceste rezultate nu sunt o garanție.",
      },
    ],
  },
};
