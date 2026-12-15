import type { Locale } from "@/lib/i18n/config";
import type { OpportunityKind } from "@/lib/opportunities/shared";
import { deepKindNames } from "@/lib/i18n/improvement-checks";

/**
 * Website improvement opportunities (Daniel, 12 Dec ticket): the dashboard
 * card, the in-app Website improvements page, the sidebar badge, the bell
 * notice, the website project it opens and the email. Six languages, formal
 * address like the rest of the app (usted / vous / Lei / Sie /
 * dumneavoastră). {placeholders} go through format() (lib/i18n/format.ts).
 *
 * The words never mention audits or scores (Daniel: "No audits, scores or
 * lengthy reports. Create curiosity").
 */

export type ImprovementsCopy = {
  /** Short names of what is added or fixed ("A blog section"). */
  kinds: Record<OpportunityKind, string>;
  nav: { badge: string; badgeLabel: string };
  card: {
    eyebrow: string;
    cta: string;
    remind: string;
    dismiss: string;
    remindedToast: string;
    dismissedToast: string;
    error: string;
  };
  page: {
    eyebrow: string;
    title: string;
    description: string;
    found: string;
    benefits: string;
    primary: string;
    ask: string;
    remind: string;
    dismiss: string;
    stopAll: string;
    stopAllConfirm: string;
    price: string;
    priceDays: string;
    requested: string;
    openConversation: string;
    customTitle: string;
    customBody: string;
    customName: string;
    customPlaceholder: string;
    customSubmit: string;
    emptyTitle: string;
    emptyBody: string;
    noWebsiteTitle: string;
    noWebsiteBody: string;
    addWebsite: string;
    sharedSite: string;
    askTitle: string;
    askBody: string;
    askPlaceholder: string;
    askSend: string;
    cancel: string;
    opening: string;
    previewOnly: string;
    ribbon: string;
    /** Above the example reviews of a preview. */
    exampleReviews: string;
    page: string;
    errors: { generic: string; notFound: string; owner: string; tooShort: string };
  };
  notice: { title: string; fixedTitle: string; fixedBody: string };
  project: {
    name: string;
    intro: string;
    found: string;
    suggested: string;
    benefits: string;
    page: string;
    want: string;
    customName: string;
  };
};

export const DEC12_S4_COPY: Record<Locale, ImprovementsCopy> = {
  en: {
    kinds: {
      ...deepKindNames("en"),
      no_blog: "A blog section",
      stale_blog: "Fresh blog articles",
      no_contact: "A contact form",
      no_booking: "Online booking",
      no_testimonials: "Customer reviews",
      no_faq: "A questions and answers section",
      single_language: "A second language",
      mobile_issues: "A phone-friendly layout",
      slow_mobile: "A faster website on phones",
      broken_pages: "Fixed broken pages",
      missing_service_pages: "A page for each service",
      no_lead_capture: "A way to keep visitors in touch",
      no_cta: "A clear call to action",
    },
    nav: { badge: "{count} new", badgeLabel: "{count} new website improvement|{count} new website improvements" },
    card: {
      eyebrow: "Website improvement for {domain}",
      cta: "See the improvement",
      remind: "Remind me later",
      dismiss: "Not interested",
      remindedToast: "We will remind you in 7 days.",
      dismissedToast: "Got it. We will not show this one again.",
      error: "That did not work. Please try again.",
    },
    page: {
      eyebrow: "Add-ons",
      title: "Website improvements",
      description: "{domain} · Personalised improvements found by RepGet",
      found: "Found on {date}",
      benefits: "What you get",
      primary: "I want this on my website",
      ask: "Ask a question",
      remind: "Remind me later",
      dismiss: "Not interested",
      stopAll: "Stop suggestions for this website",
      stopAllConfirm: "We will not suggest improvements for {domain} any more. You can still ask for one below.",
      price: "From €{price}",
      priceDays: "From €{price} · delivered in {days} days",
      requested: "You asked for this improvement. Our team replies in your conversation.",
      openConversation: "Open the conversation",
      customTitle: "Something else in mind?",
      customBody: "Tell us what you would like to change on {domain}. Our team replies in a private conversation here, with a quote.",
      customName: "Custom improvement",
      customPlaceholder: "For example: a new page for our offers, a faster checkout, a gallery of our work…",
      customSubmit: "Request this improvement",
      emptyTitle: "No improvements to show right now",
      emptyBody: "RepGet looks at {domain} regularly and shows you here what would win you more customers, with a preview on your own website.",
      noWebsiteTitle: "Add your website first",
      noWebsiteBody: "Website improvements are found on your own website. Add it, and RepGet starts looking.",
      addWebsite: "Add your website",
      sharedSite: "Improvements are offered to the website's owner.",
      askTitle: "Ask our team",
      askBody: "Your question opens a private conversation with our website team about this improvement.",
      askPlaceholder: "Your question…",
      askSend: "Send question",
      cancel: "Cancel",
      opening: "Opening your conversation…",
      previewOnly: "Preview of the improvement",
      ribbon: "Preview",
      exampleReviews: "Example reviews. Your customers' own words go here.",
      page: "Page",
      errors: {
        generic: "That did not work. Please try again.",
        notFound: "This improvement is no longer available.",
        owner: "Only the website's owner can ask for this.",
        tooShort: "Please write a little more (at least 20 characters).",
      },
    },
    notice: {
      title: "We found an improvement for {domain}",
      fixedTitle: "Nice work: {thing} on {domain} looks sorted",
      fixedBody: "We checked {domain} again and this improvement is already in place.",
    },
    project: {
      name: "{thing} for {domain}",
      intro: "I would like RepGet to do this improvement on {domain}.",
      found: "What RepGet found: {text}",
      suggested: "Suggested: {text}",
      benefits: "Why: {text}",
      page: "Page: {url}",
      want: "I want this on my website.",
      customName: "Custom improvement for {domain}",
    },
  },
  es: {
    kinds: {
      ...deepKindNames("es"),
      no_blog: "Una sección de blog",
      stale_blog: "Artículos nuevos en el blog",
      no_contact: "Un formulario de contacto",
      no_booking: "Reservas online",
      no_testimonials: "Opiniones de clientes",
      no_faq: "Una sección de preguntas frecuentes",
      single_language: "Un segundo idioma",
      mobile_issues: "Un diseño adaptado al móvil",
      slow_mobile: "Una web más rápida en el móvil",
      broken_pages: "Páginas rotas reparadas",
      missing_service_pages: "Una página para cada servicio",
      no_lead_capture: "Una forma de mantener el contacto con las visitas",
      no_cta: "Una llamada a la acción clara",
    },
    nav: { badge: "{count} nueva", badgeLabel: "{count} nueva mejora para su web|{count} nuevas mejoras para su web" },
    card: {
      eyebrow: "Mejora para {domain}",
      cta: "Ver la mejora",
      remind: "Recordármelo más tarde",
      dismiss: "No me interesa",
      remindedToast: "Se lo recordaremos dentro de 7 días.",
      dismissedToast: "Entendido. No volveremos a mostrar esta.",
      error: "No ha funcionado. Inténtelo de nuevo.",
    },
    page: {
      eyebrow: "Complementos",
      title: "Mejoras para su web",
      description: "{domain} · Mejoras personalizadas encontradas por RepGet",
      found: "Encontrada el {date}",
      benefits: "Lo que usted gana",
      primary: "Quiero esto en mi web",
      ask: "Hacer una pregunta",
      remind: "Recordármelo más tarde",
      dismiss: "No me interesa",
      stopAll: "No sugerir más mejoras para esta web",
      stopAllConfirm: "Dejaremos de sugerir mejoras para {domain}. Puede seguir pidiendo una más abajo.",
      price: "Desde {price} €",
      priceDays: "Desde {price} € · entrega en {days} días",
      requested: "Ha solicitado esta mejora. Nuestro equipo le responde en su conversación.",
      openConversation: "Abrir la conversación",
      customTitle: "¿Tiene otra idea?",
      customBody: "Cuéntenos qué le gustaría cambiar en {domain}. Nuestro equipo le responde aquí, en una conversación privada, con un presupuesto.",
      customName: "Mejora a medida",
      customPlaceholder: "Por ejemplo: una página nueva para sus ofertas, un pago más rápido, una galería de sus trabajos…",
      customSubmit: "Solicitar esta mejora",
      emptyTitle: "No hay mejoras que mostrar por ahora",
      emptyBody: "RepGet revisa {domain} con regularidad y le muestra aquí lo que le traería más clientes, con una vista previa en su propia web.",
      noWebsiteTitle: "Primero añada su web",
      noWebsiteBody: "Las mejoras se buscan en su propia web. Añádala y RepGet empezará a revisarla.",
      addWebsite: "Añadir su web",
      sharedSite: "Las mejoras se ofrecen al propietario de la web.",
      askTitle: "Pregunte a nuestro equipo",
      askBody: "Su pregunta abre una conversación privada con nuestro equipo web sobre esta mejora.",
      askPlaceholder: "Su pregunta…",
      askSend: "Enviar pregunta",
      cancel: "Cancelar",
      opening: "Abriendo su conversación…",
      previewOnly: "Vista previa de la mejora",
      ribbon: "Vista previa",
      exampleReviews: "Reseñas de ejemplo. Aquí irán las palabras de sus clientes.",
      page: "Página",
      errors: {
        generic: "No ha funcionado. Inténtelo de nuevo.",
        notFound: "Esta mejora ya no está disponible.",
        owner: "Solo el propietario de la web puede solicitarla.",
        tooShort: "Escriba un poco más (al menos 20 caracteres).",
      },
    },
    notice: {
      title: "Hemos encontrado una mejora para {domain}",
      fixedTitle: "Buen trabajo: {thing} en {domain} ya está resuelto",
      fixedBody: "Hemos vuelto a revisar {domain} y esta mejora ya está hecha.",
    },
    project: {
      name: "{thing} para {domain}",
      intro: "Me gustaría que RepGet hiciera esta mejora en {domain}.",
      found: "Lo que RepGet encontró: {text}",
      suggested: "Propuesta: {text}",
      benefits: "Por qué: {text}",
      page: "Página: {url}",
      want: "Quiero esto en mi web.",
      customName: "Mejora a medida para {domain}",
    },
  },
  fr: {
    kinds: {
      ...deepKindNames("fr"),
      no_blog: "Une rubrique blog",
      stale_blog: "De nouveaux articles de blog",
      no_contact: "Un formulaire de contact",
      no_booking: "La réservation en ligne",
      no_testimonials: "Des avis clients",
      no_faq: "Une rubrique questions-réponses",
      single_language: "Une deuxième langue",
      mobile_issues: "Une mise en page adaptée au mobile",
      slow_mobile: "Un site plus rapide sur mobile",
      broken_pages: "Des pages cassées réparées",
      missing_service_pages: "Une page pour chaque service",
      no_lead_capture: "Un moyen de garder le contact avec les visiteurs",
      no_cta: "Un appel à l'action clair",
    },
    nav: { badge: "{count} nouvelle", badgeLabel: "{count} nouvelle amélioration pour votre site|{count} nouvelles améliorations pour votre site" },
    card: {
      eyebrow: "Amélioration pour {domain}",
      cta: "Voir l'amélioration",
      remind: "Me le rappeler plus tard",
      dismiss: "Pas intéressé",
      remindedToast: "Nous vous le rappellerons dans 7 jours.",
      dismissedToast: "C'est noté. Nous ne la montrerons plus.",
      error: "Cela n'a pas fonctionné. Veuillez réessayer.",
    },
    page: {
      eyebrow: "Options",
      title: "Améliorations de votre site",
      description: "{domain} · Des améliorations personnalisées trouvées par RepGet",
      found: "Trouvée le {date}",
      benefits: "Ce que vous y gagnez",
      primary: "Je veux ceci sur mon site",
      ask: "Poser une question",
      remind: "Me le rappeler plus tard",
      dismiss: "Pas intéressé",
      stopAll: "Ne plus suggérer d'améliorations pour ce site",
      stopAllConfirm: "Nous ne suggérerons plus d'améliorations pour {domain}. Vous pouvez toujours en demander une ci-dessous.",
      price: "À partir de {price} €",
      priceDays: "À partir de {price} € · livré en {days} jours",
      requested: "Vous avez demandé cette amélioration. Notre équipe vous répond dans votre conversation.",
      openConversation: "Ouvrir la conversation",
      customTitle: "Vous avez une autre idée ?",
      customBody: "Dites-nous ce que vous aimeriez changer sur {domain}. Notre équipe vous répond ici, dans une conversation privée, avec un devis.",
      customName: "Amélioration sur mesure",
      customPlaceholder: "Par exemple : une nouvelle page pour vos offres, un paiement plus rapide, une galerie de vos réalisations…",
      customSubmit: "Demander cette amélioration",
      emptyTitle: "Aucune amélioration à afficher pour le moment",
      emptyBody: "RepGet examine {domain} régulièrement et vous montre ici ce qui vous apporterait plus de clients, avec un aperçu sur votre propre site.",
      noWebsiteTitle: "Ajoutez d'abord votre site",
      noWebsiteBody: "Les améliorations sont trouvées sur votre propre site. Ajoutez-le et RepGet commence à l'examiner.",
      addWebsite: "Ajouter votre site",
      sharedSite: "Les améliorations sont proposées au propriétaire du site.",
      askTitle: "Demandez à notre équipe",
      askBody: "Votre question ouvre une conversation privée avec notre équipe web au sujet de cette amélioration.",
      askPlaceholder: "Votre question…",
      askSend: "Envoyer la question",
      cancel: "Annuler",
      opening: "Ouverture de votre conversation…",
      previewOnly: "Aperçu de l'amélioration",
      ribbon: "Aperçu",
      exampleReviews: "Exemples d’avis. Les mots de vos clients viendront ici.",
      page: "Page",
      errors: {
        generic: "Cela n'a pas fonctionné. Veuillez réessayer.",
        notFound: "Cette amélioration n'est plus disponible.",
        owner: "Seul le propriétaire du site peut la demander.",
        tooShort: "Merci d'en écrire un peu plus (au moins 20 caractères).",
      },
    },
    notice: {
      title: "Nous avons trouvé une amélioration pour {domain}",
      fixedTitle: "Bravo : {thing} sur {domain} semble réglé",
      fixedBody: "Nous avons réexaminé {domain} et cette amélioration est déjà en place.",
    },
    project: {
      name: "{thing} pour {domain}",
      intro: "J'aimerais que RepGet réalise cette amélioration sur {domain}.",
      found: "Ce que RepGet a trouvé : {text}",
      suggested: "Proposition : {text}",
      benefits: "Pourquoi : {text}",
      page: "Page : {url}",
      want: "Je veux ceci sur mon site.",
      customName: "Amélioration sur mesure pour {domain}",
    },
  },
  it: {
    kinds: {
      ...deepKindNames("it"),
      no_blog: "Una sezione blog",
      stale_blog: "Nuovi articoli sul blog",
      no_contact: "Un modulo di contatto",
      no_booking: "Le prenotazioni online",
      no_testimonials: "Le recensioni dei clienti",
      no_faq: "Una sezione di domande frequenti",
      single_language: "Una seconda lingua",
      mobile_issues: "Un layout adatto allo smartphone",
      slow_mobile: "Un sito più veloce sullo smartphone",
      broken_pages: "Pagine non funzionanti riparate",
      missing_service_pages: "Una pagina per ogni servizio",
      no_lead_capture: "Un modo per restare in contatto con i visitatori",
      no_cta: "Un invito all'azione chiaro",
    },
    nav: { badge: "{count} nuovo", badgeLabel: "{count} nuovo miglioramento per il sito|{count} nuovi miglioramenti per il sito" },
    card: {
      eyebrow: "Miglioramento per {domain}",
      cta: "Vedi il miglioramento",
      remind: "Ricordamelo più tardi",
      dismiss: "Non mi interessa",
      remindedToast: "Glielo ricorderemo tra 7 giorni.",
      dismissedToast: "Ricevuto. Non lo mostreremo più.",
      error: "Non ha funzionato. Riprovi.",
    },
    page: {
      eyebrow: "Componenti aggiuntivi",
      title: "Miglioramenti del sito",
      description: "{domain} · Miglioramenti personalizzati trovati da RepGet",
      found: "Trovato il {date}",
      benefits: "Cosa ottiene",
      primary: "Voglio questo sul mio sito",
      ask: "Fai una domanda",
      remind: "Ricordamelo più tardi",
      dismiss: "Non mi interessa",
      stopAll: "Non suggerire più miglioramenti per questo sito",
      stopAllConfirm: "Non suggeriremo più miglioramenti per {domain}. Può sempre richiederne uno qui sotto.",
      price: "Da {price} €",
      priceDays: "Da {price} € · consegna in {days} giorni",
      requested: "Ha richiesto questo miglioramento. Il nostro team le risponde nella conversazione.",
      openConversation: "Apri la conversazione",
      customTitle: "Ha in mente qualcos'altro?",
      customBody: "Ci dica cosa vorrebbe cambiare su {domain}. Il nostro team le risponde qui, in una conversazione privata, con un preventivo.",
      customName: "Miglioramento su misura",
      customPlaceholder: "Per esempio: una nuova pagina per le offerte, un pagamento più veloce, una galleria dei lavori…",
      customSubmit: "Richiedi questo miglioramento",
      emptyTitle: "Nessun miglioramento da mostrare al momento",
      emptyBody: "RepGet controlla {domain} regolarmente e le mostra qui cosa le porterebbe più clienti, con un'anteprima sul suo sito.",
      noWebsiteTitle: "Prima aggiunga il suo sito",
      noWebsiteBody: "I miglioramenti vengono trovati sul suo sito. Lo aggiunga e RepGet inizia a controllarlo.",
      addWebsite: "Aggiungi il sito",
      sharedSite: "I miglioramenti vengono proposti al proprietario del sito.",
      askTitle: "Chieda al nostro team",
      askBody: "La sua domanda apre una conversazione privata con il nostro team web su questo miglioramento.",
      askPlaceholder: "La sua domanda…",
      askSend: "Invia la domanda",
      cancel: "Annulla",
      opening: "Apertura della conversazione…",
      previewOnly: "Anteprima del miglioramento",
      ribbon: "Anteprima",
      exampleReviews: "Recensioni di esempio. Qui andranno le parole dei Suoi clienti.",
      page: "Pagina",
      errors: {
        generic: "Non ha funzionato. Riprovi.",
        notFound: "Questo miglioramento non è più disponibile.",
        owner: "Solo il proprietario del sito può richiederlo.",
        tooShort: "Scriva qualcosa in più (almeno 20 caratteri).",
      },
    },
    notice: {
      title: "Abbiamo trovato un miglioramento per {domain}",
      fixedTitle: "Ottimo lavoro: {thing} su {domain} sembra risolto",
      fixedBody: "Abbiamo ricontrollato {domain} e questo miglioramento è già presente.",
    },
    project: {
      name: "{thing} per {domain}",
      intro: "Vorrei che RepGet realizzasse questo miglioramento su {domain}.",
      found: "Cosa ha trovato RepGet: {text}",
      suggested: "Proposta: {text}",
      benefits: "Perché: {text}",
      page: "Pagina: {url}",
      want: "Voglio questo sul mio sito.",
      customName: "Miglioramento su misura per {domain}",
    },
  },
  de: {
    kinds: {
      ...deepKindNames("de"),
      no_blog: "Ein Blog-Bereich",
      stale_blog: "Neue Blogartikel",
      no_contact: "Ein Kontaktformular",
      no_booking: "Online-Buchung",
      no_testimonials: "Kundenbewertungen",
      no_faq: "Ein Bereich mit häufigen Fragen",
      single_language: "Eine zweite Sprache",
      mobile_issues: "Ein handyfreundliches Layout",
      slow_mobile: "Eine schnellere Website auf dem Handy",
      broken_pages: "Reparierte defekte Seiten",
      missing_service_pages: "Eine eigene Seite für jede Leistung",
      no_lead_capture: "Eine Möglichkeit, mit Besuchern in Kontakt zu bleiben",
      no_cta: "Ein klarer Handlungsaufruf",
    },
    nav: { badge: "{count} neu", badgeLabel: "{count} neue Verbesserung für Ihre Website|{count} neue Verbesserungen für Ihre Website" },
    card: {
      eyebrow: "Verbesserung für {domain}",
      cta: "Verbesserung ansehen",
      remind: "Später erinnern",
      dismiss: "Kein Interesse",
      remindedToast: "Wir erinnern Sie in 7 Tagen daran.",
      dismissedToast: "Verstanden. Wir zeigen diese nicht mehr an.",
      error: "Das hat nicht geklappt. Bitte versuchen Sie es erneut.",
    },
    page: {
      eyebrow: "Zusatzleistungen",
      title: "Website-Verbesserungen",
      description: "{domain} · Persönliche Verbesserungen, gefunden von RepGet",
      found: "Gefunden am {date}",
      benefits: "Was Sie davon haben",
      primary: "Das möchte ich auf meiner Website",
      ask: "Eine Frage stellen",
      remind: "Später erinnern",
      dismiss: "Kein Interesse",
      stopAll: "Keine Vorschläge mehr für diese Website",
      stopAllConfirm: "Wir schlagen für {domain} keine Verbesserungen mehr vor. Unten können Sie weiterhin eine anfragen.",
      price: "Ab {price} €",
      priceDays: "Ab {price} € · geliefert in {days} Tagen",
      requested: "Sie haben diese Verbesserung angefragt. Unser Team antwortet Ihnen in Ihrem Gespräch.",
      openConversation: "Gespräch öffnen",
      customTitle: "Haben Sie etwas anderes im Sinn?",
      customBody: "Sagen Sie uns, was Sie auf {domain} ändern möchten. Unser Team antwortet Ihnen hier in einem privaten Gespräch, mit einem Angebot.",
      customName: "Individuelle Verbesserung",
      customPlaceholder: "Zum Beispiel: eine neue Seite für Ihre Angebote, ein schnellerer Bestellvorgang, eine Galerie Ihrer Arbeiten…",
      customSubmit: "Diese Verbesserung anfragen",
      emptyTitle: "Im Moment keine Verbesserungen",
      emptyBody: "RepGet sieht sich {domain} regelmäßig an und zeigt Ihnen hier, was Ihnen mehr Kunden bringen würde, mit einer Vorschau auf Ihrer eigenen Website.",
      noWebsiteTitle: "Fügen Sie zuerst Ihre Website hinzu",
      noWebsiteBody: "Verbesserungen werden auf Ihrer eigenen Website gefunden. Fügen Sie sie hinzu, und RepGet beginnt mit der Suche.",
      addWebsite: "Website hinzufügen",
      sharedSite: "Verbesserungen werden dem Inhaber der Website angeboten.",
      askTitle: "Fragen Sie unser Team",
      askBody: "Ihre Frage eröffnet ein privates Gespräch mit unserem Website-Team zu dieser Verbesserung.",
      askPlaceholder: "Ihre Frage…",
      askSend: "Frage senden",
      cancel: "Abbrechen",
      opening: "Ihr Gespräch wird geöffnet…",
      previewOnly: "Vorschau der Verbesserung",
      ribbon: "Vorschau",
      exampleReviews: "Beispielbewertungen. Hier stehen später die Worte Ihrer Kunden.",
      page: "Seite",
      errors: {
        generic: "Das hat nicht geklappt. Bitte versuchen Sie es erneut.",
        notFound: "Diese Verbesserung ist nicht mehr verfügbar.",
        owner: "Nur der Inhaber der Website kann sie anfragen.",
        tooShort: "Bitte schreiben Sie etwas mehr (mindestens 20 Zeichen).",
      },
    },
    notice: {
      title: "Wir haben eine Verbesserung für {domain} gefunden",
      fixedTitle: "Gut gemacht: {thing} auf {domain} ist erledigt",
      fixedBody: "Wir haben {domain} erneut geprüft, und diese Verbesserung ist bereits umgesetzt.",
    },
    project: {
      name: "{thing} für {domain}",
      intro: "Ich möchte, dass RepGet diese Verbesserung auf {domain} umsetzt.",
      found: "Was RepGet gefunden hat: {text}",
      suggested: "Vorschlag: {text}",
      benefits: "Warum: {text}",
      page: "Seite: {url}",
      want: "Das möchte ich auf meiner Website.",
      customName: "Individuelle Verbesserung für {domain}",
    },
  },
  ro: {
    kinds: {
      ...deepKindNames("ro"),
      no_blog: "O secțiune de blog",
      stale_blog: "Articole noi pe blog",
      no_contact: "Un formular de contact",
      no_booking: "Rezervări online",
      no_testimonials: "Recenzii de la clienți",
      no_faq: "O secțiune de întrebări frecvente",
      single_language: "O a doua limbă",
      mobile_issues: "Un aspect potrivit pentru telefon",
      slow_mobile: "Un site mai rapid pe telefon",
      broken_pages: "Pagini nefuncționale reparate",
      missing_service_pages: "O pagină pentru fiecare serviciu",
      no_lead_capture: "O modalitate de a păstra legătura cu vizitatorii",
      no_cta: "Un îndemn clar la acțiune",
    },
    nav: {
      badge: "{count} nou",
      badgeLabel: "{count} îmbunătățire nouă pentru site|{count} îmbunătățiri noi pentru site|{count} de îmbunătățiri noi pentru site",
    },
    card: {
      eyebrow: "Îmbunătățire pentru {domain}",
      cta: "Vedeți îmbunătățirea",
      remind: "Amintiți-mi mai târziu",
      dismiss: "Nu mă interesează",
      remindedToast: "Vă vom aminti peste 7 zile.",
      dismissedToast: "Am înțeles. Nu o vom mai afișa.",
      error: "Nu a funcționat. Vă rugăm să încercați din nou.",
    },
    page: {
      eyebrow: "Suplimente",
      title: "Îmbunătățiri pentru site",
      description: "{domain} · Îmbunătățiri personalizate găsite de RepGet",
      found: "Găsită pe {date}",
      benefits: "Ce câștigați",
      primary: "Vreau asta pe site-ul meu",
      ask: "Puneți o întrebare",
      remind: "Amintiți-mi mai târziu",
      dismiss: "Nu mă interesează",
      stopAll: "Nu mai sugerați îmbunătățiri pentru acest site",
      stopAllConfirm: "Nu vom mai sugera îmbunătățiri pentru {domain}. Puteți cere în continuare una mai jos.",
      price: "De la {price} €",
      priceDays: "De la {price} € · livrare în {days} zile",
      requested: "Ați cerut această îmbunătățire. Echipa noastră vă răspunde în conversația dumneavoastră.",
      openConversation: "Deschideți conversația",
      customTitle: "Aveți altceva în minte?",
      customBody: "Spuneți-ne ce ați dori să schimbați pe {domain}. Echipa noastră vă răspunde aici, într-o conversație privată, cu o ofertă de preț.",
      customName: "Îmbunătățire personalizată",
      customPlaceholder: "De exemplu: o pagină nouă pentru oferte, o plată mai rapidă, o galerie cu lucrările dumneavoastră…",
      customSubmit: "Cereți această îmbunătățire",
      emptyTitle: "Nicio îmbunătățire de afișat deocamdată",
      emptyBody: "RepGet verifică regulat {domain} și vă arată aici ce v-ar aduce mai mulți clienți, cu o previzualizare pe propriul site.",
      noWebsiteTitle: "Adăugați mai întâi site-ul",
      noWebsiteBody: "Îmbunătățirile sunt găsite pe propriul site. Adăugați-l, iar RepGet începe să îl verifice.",
      addWebsite: "Adăugați site-ul",
      sharedSite: "Îmbunătățirile sunt oferite proprietarului site-ului.",
      askTitle: "Întrebați echipa noastră",
      askBody: "Întrebarea dumneavoastră deschide o conversație privată cu echipa noastră web despre această îmbunătățire.",
      askPlaceholder: "Întrebarea dumneavoastră…",
      askSend: "Trimiteți întrebarea",
      cancel: "Anulați",
      opening: "Se deschide conversația…",
      previewOnly: "Previzualizarea îmbunătățirii",
      ribbon: "Previzualizare",
      exampleReviews: "Recenzii de exemplu. Aici vor fi cuvintele clienților dumneavoastră.",
      page: "Pagina",
      errors: {
        generic: "Nu a funcționat. Vă rugăm să încercați din nou.",
        notFound: "Această îmbunătățire nu mai este disponibilă.",
        owner: "Doar proprietarul site-ului o poate cere.",
        tooShort: "Vă rugăm să scrieți puțin mai mult (cel puțin 20 de caractere).",
      },
    },
    notice: {
      title: "Am găsit o îmbunătățire pentru {domain}",
      fixedTitle: "Bravo: {thing} pe {domain} pare rezolvat",
      fixedBody: "Am verificat din nou {domain}, iar această îmbunătățire este deja făcută.",
    },
    project: {
      name: "{thing} pentru {domain}",
      intro: "Aș dori ca RepGet să facă această îmbunătățire pe {domain}.",
      found: "Ce a găsit RepGet: {text}",
      suggested: "Propunere: {text}",
      benefits: "De ce: {text}",
      page: "Pagina: {url}",
      want: "Vreau asta pe site-ul meu.",
      customName: "Îmbunătățire personalizată pentru {domain}",
    },
  },
};

/**
 * The email (lifecycle kind "website_opportunity"), merged into LIFECYCLE_COPY
 * like the Network's. Daniel, 15 Dec: "a clean email" - one problem, its
 * proof (the words around it are in improvement-proof.ts) and one button.
 */
export type OpportunityEmailCopy = {
  /** more: {count} further lines of the proof, left out of the email. */
  website_opportunity: { subject: string; preheader: string; intro: string; more: string; solution: string; button: string };
};

export const OPPORTUNITY_EMAIL_COPY: Record<Locale, OpportunityEmailCopy> = {
  en: {
    website_opportunity: {
      subject: "{headline}",
      preheader: "{problem}",
      intro: "We looked at {domain} the way your visitors see it, and found this:",
      more: "And {count} more, shown in your dashboard.",
      solution: "How we fix it",
      button: "See the proof and the fix",
    },
  },
  es: {
    website_opportunity: {
      subject: "{headline}",
      preheader: "{problem}",
      intro: "Hemos visto {domain} como lo ven sus visitantes y hemos encontrado esto:",
      more: "Y {count} más, en su panel.",
      solution: "Cómo lo solucionamos",
      button: "Ver la prueba y la solución",
    },
  },
  fr: {
    website_opportunity: {
      subject: "{headline}",
      preheader: "{problem}",
      intro: "Nous avons regardé {domain} comme le voient vos visiteurs, et voici ce que nous avons trouvé :",
      more: "Et {count} de plus, dans votre tableau de bord.",
      solution: "Comment nous le corrigeons",
      button: "Voir la preuve et la solution",
    },
  },
  it: {
    website_opportunity: {
      subject: "{headline}",
      preheader: "{problem}",
      intro: "Abbiamo guardato {domain} come lo vedono i suoi visitatori e abbiamo trovato questo:",
      more: "E altri {count}, nella sua dashboard.",
      solution: "Come lo risolviamo",
      button: "Veda la prova e la soluzione",
    },
  },
  de: {
    website_opportunity: {
      subject: "{headline}",
      preheader: "{problem}",
      intro: "Wir haben uns {domain} so angesehen, wie Ihre Besucher es sehen, und Folgendes gefunden:",
      more: "Und {count} weitere, in Ihrem Dashboard.",
      solution: "So beheben wir es",
      button: "Nachweis und Lösung ansehen",
    },
  },
  ro: {
    website_opportunity: {
      subject: "{headline}",
      preheader: "{problem}",
      intro: "Am privit {domain} așa cum îl văd vizitatorii dumneavoastră și am găsit următorul lucru:",
      more: "Și încă {count}, în panoul dumneavoastră.",
      solution: "Cum rezolvăm",
      button: "Vedeți dovada și soluția",
    },
  },
};

export function improvementsCopy(locale: Locale): ImprovementsCopy {
  return DEC12_S4_COPY[locale] ?? DEC12_S4_COPY.en;
}
