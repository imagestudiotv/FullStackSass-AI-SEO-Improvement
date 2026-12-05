import type { Locale } from "@/lib/i18n/config";

/**
 * The Network's three lifecycle emails (docs/network.md), in the six
 * languages, formal address like every lifecycle email. Merged into
 * LIFECYCLE_COPY (lib/email/lifecycle-copy.ts), whose test checks every
 * language has every sentence with the same {placeholders}.
 *
 * - network_profile_live (essential): a business is now public; one-click hide.
 * - network_upvote (tips): the day's new upvotes.
 * - network_dofollow_offer (tips): day 2 for non-paid owners - how to get a dofollow link.
 */

export type NetworkEmailCopy = {
  network_profile_live: { subject: string; heading: string; preheader: string; body: string; details: string; hide: string; hideLink: string; button: string };
  network_upvote: { subjectOne: string; subjectMany: string; heading: string; preheader: string; bodyOne: string; bodyMany: string; next: string; button: string };
  network_dofollow_offer: { subject: string; heading: string; preheader: string; body: string; waysIntro: string; plan: string; badge: string; button: string };
};

export const NETWORK_EMAIL_COPY: Record<Locale, NetworkEmailCopy> = {
  en: {
    network_profile_live: {
      subject: "Your business is now on the RepGet Network",
      heading: "Your business has a public profile",
      preheader: "{name} is listed on the RepGet Network.",
      body: "We created a free public profile for {name} on the RepGet Network, the community where businesses get discovered, upvoted and connected.",
      details: "It shows business information only: the name, the website, a short description and the logo. You can edit it in your dashboard at any time.",
      hide: "Prefer not to be listed? Hide your profile with one click, and show it again whenever you like.",
      hideLink: "Hide my profile:",
      button: "View your profile",
    },
    network_upvote: {
      subjectOne: "{name} received a new upvote",
      subjectMany: "{name} received {count} new upvotes",
      heading: "New upvotes for {name}",
      preheader: "Your business is getting noticed on the RepGet Network.",
      bodyOne: "{name} received a new upvote on the RepGet Network. It now has {total} in total.",
      bodyMany: "{name} received {count} new upvotes on the RepGet Network. It now has {total} in total.",
      next: "Members see the most upvoted businesses first. A complete profile and a few posts bring more.",
      button: "See your profile",
    },
    network_dofollow_offer: {
      subject: "Get a dofollow link for {name}",
      heading: "Make your Network link dofollow",
      preheader: "A dofollow link from RepGet passes authority to {domain}.",
      body: "Your RepGet Network profile links to {domain} with a nofollow link, like every Free profile. A dofollow link passes authority to your website and helps it rank.",
      waysIntro: "Two ways to get one:",
      plan: "Upgrade to a paid plan (Grow or Scale): your link becomes dofollow and your profile is listed first.",
      badge: "Add a link to RepGet on your website: we check it every week, and your link stays dofollow while it is there.",
      button: "See your options",
    },
  },
  es: {
    network_profile_live: {
      subject: "Su empresa ya está en la Red de RepGet",
      heading: "Su empresa tiene un perfil público",
      preheader: "{name} aparece en la Red de RepGet.",
      body: "Hemos creado un perfil público gratuito para {name} en la Red de RepGet, la comunidad donde las empresas se dan a conocer, reciben votos y se conectan.",
      details: "Solo muestra información de la empresa: el nombre, el sitio web, una breve descripción y el logotipo. Puede editarlo en su panel en cualquier momento.",
      hide: "¿Prefiere no aparecer? Oculte su perfil con un clic y vuelva a mostrarlo cuando quiera.",
      hideLink: "Ocultar mi perfil:",
      button: "Ver su perfil",
    },
    network_upvote: {
      subjectOne: "{name} ha recibido un nuevo voto",
      subjectMany: "{name} ha recibido {count} nuevos votos",
      heading: "Nuevos votos para {name}",
      preheader: "Su empresa está llamando la atención en la Red de RepGet.",
      bodyOne: "{name} ha recibido un nuevo voto en la Red de RepGet. Ya suma {total} en total.",
      bodyMany: "{name} ha recibido {count} nuevos votos en la Red de RepGet. Ya suma {total} en total.",
      next: "Los miembros ven primero las empresas más votadas. Un perfil completo y algunas publicaciones le darán más.",
      button: "Ver su perfil",
    },
    network_dofollow_offer: {
      subject: "Consiga un enlace dofollow para {name}",
      heading: "Convierta su enlace de la Red en dofollow",
      preheader: "Un enlace dofollow de RepGet transmite autoridad a {domain}.",
      body: "Su perfil en la Red de RepGet enlaza a {domain} con un enlace nofollow, como todos los perfiles gratuitos. Un enlace dofollow transmite autoridad a su sitio web y le ayuda a posicionarse.",
      waysIntro: "Dos formas de conseguirlo:",
      plan: "Pase a un plan de pago (Grow o Scale): su enlace pasa a ser dofollow y su perfil aparece primero.",
      badge: "Añada un enlace a RepGet en su sitio web: lo comprobamos cada semana y su enlace sigue siendo dofollow mientras esté ahí.",
      button: "Ver sus opciones",
    },
  },
  fr: {
    network_profile_live: {
      subject: "Votre entreprise est désormais sur le Réseau RepGet",
      heading: "Votre entreprise a un profil public",
      preheader: "{name} figure sur le Réseau RepGet.",
      body: "Nous avons créé un profil public gratuit pour {name} sur le Réseau RepGet, la communauté où les entreprises se font découvrir, reçoivent des votes et se connectent.",
      details: "Il n'affiche que des informations sur l'entreprise : le nom, le site web, une courte description et le logo. Vous pouvez le modifier à tout moment depuis votre tableau de bord.",
      hide: "Vous préférez ne pas y figurer ? Masquez votre profil en un clic, et affichez-le de nouveau quand vous le souhaitez.",
      hideLink: "Masquer mon profil :",
      button: "Voir votre profil",
    },
    network_upvote: {
      subjectOne: "{name} a reçu un nouveau vote",
      subjectMany: "{name} a reçu {count} nouveaux votes",
      heading: "Nouveaux votes pour {name}",
      preheader: "Votre entreprise se fait remarquer sur le Réseau RepGet.",
      bodyOne: "{name} a reçu un nouveau vote sur le Réseau RepGet. Elle en compte désormais {total} au total.",
      bodyMany: "{name} a reçu {count} nouveaux votes sur le Réseau RepGet. Elle en compte désormais {total} au total.",
      next: "Les membres voient d'abord les entreprises les plus votées. Un profil complet et quelques publications vous en apporteront davantage.",
      button: "Voir votre profil",
    },
    network_dofollow_offer: {
      subject: "Obtenez un lien dofollow pour {name}",
      heading: "Rendez votre lien du Réseau dofollow",
      preheader: "Un lien dofollow de RepGet transmet de l'autorité à {domain}.",
      body: "Votre profil sur le Réseau RepGet renvoie vers {domain} avec un lien nofollow, comme tous les profils gratuits. Un lien dofollow transmet de l'autorité à votre site web et l'aide à se positionner.",
      waysIntro: "Deux façons de l'obtenir :",
      plan: "Passez à un forfait payant (Grow ou Scale) : votre lien devient dofollow et votre profil apparaît en premier.",
      badge: "Ajoutez un lien vers RepGet sur votre site web : nous le vérifions chaque semaine, et votre lien reste dofollow tant qu'il y est.",
      button: "Voir vos options",
    },
  },
  it: {
    network_profile_live: {
      subject: "La Sua attività è ora sul Network di RepGet",
      heading: "La Sua attività ha un profilo pubblico",
      preheader: "{name} è presente sul Network di RepGet.",
      body: "Abbiamo creato un profilo pubblico gratuito per {name} sul Network di RepGet, la community dove le attività si fanno scoprire, ricevono voti e si mettono in contatto.",
      details: "Mostra solo informazioni sull'attività: il nome, il sito web, una breve descrizione e il logo. Può modificarlo in qualsiasi momento dalla Sua dashboard.",
      hide: "Preferisce non comparire? Nasconda il Suo profilo con un clic e lo mostri di nuovo quando vuole.",
      hideLink: "Nascondi il mio profilo:",
      button: "Vedi il Suo profilo",
    },
    network_upvote: {
      subjectOne: "{name} ha ricevuto un nuovo voto",
      subjectMany: "{name} ha ricevuto {count} nuovi voti",
      heading: "Nuovi voti per {name}",
      preheader: "La Sua attività si sta facendo notare sul Network di RepGet.",
      bodyOne: "{name} ha ricevuto un nuovo voto sul Network di RepGet. Ora ne ha {total} in totale.",
      bodyMany: "{name} ha ricevuto {count} nuovi voti sul Network di RepGet. Ora ne ha {total} in totale.",
      next: "I membri vedono per prime le attività più votate. Un profilo completo e qualche post Le porteranno altri voti.",
      button: "Vedi il Suo profilo",
    },
    network_dofollow_offer: {
      subject: "Ottenga un link dofollow per {name}",
      heading: "Renda dofollow il Suo link nel Network",
      preheader: "Un link dofollow da RepGet trasmette autorevolezza a {domain}.",
      body: "Il Suo profilo sul Network di RepGet rimanda a {domain} con un link nofollow, come tutti i profili gratuiti. Un link dofollow trasmette autorevolezza al Suo sito web e lo aiuta a posizionarsi.",
      waysIntro: "Due modi per ottenerlo:",
      plan: "Passi a un piano a pagamento (Grow o Scale): il Suo link diventa dofollow e il Suo profilo compare per primo.",
      badge: "Aggiunga un link a RepGet sul Suo sito web: lo controlliamo ogni settimana e il Suo link resta dofollow finché c'è.",
      button: "Vedi le opzioni",
    },
  },
  de: {
    network_profile_live: {
      subject: "Ihr Unternehmen ist jetzt im RepGet Netzwerk",
      heading: "Ihr Unternehmen hat ein öffentliches Profil",
      preheader: "{name} ist im RepGet Netzwerk gelistet.",
      body: "Wir haben für {name} ein kostenloses öffentliches Profil im RepGet Netzwerk erstellt, der Community, in der Unternehmen entdeckt werden, Upvotes erhalten und sich vernetzen.",
      details: "Es zeigt nur Unternehmensangaben: den Namen, die Website, eine kurze Beschreibung und das Logo. Sie können es jederzeit in Ihrem Dashboard bearbeiten.",
      hide: "Sie möchten lieber nicht gelistet sein? Blenden Sie Ihr Profil mit einem Klick aus und zeigen Sie es jederzeit wieder an.",
      hideLink: "Mein Profil ausblenden:",
      button: "Ihr Profil ansehen",
    },
    network_upvote: {
      subjectOne: "{name} hat ein neues Upvote erhalten",
      subjectMany: "{name} hat {count} neue Upvotes erhalten",
      heading: "Neue Upvotes für {name}",
      preheader: "Ihr Unternehmen wird im RepGet Netzwerk wahrgenommen.",
      bodyOne: "{name} hat ein neues Upvote im RepGet Netzwerk erhalten. Insgesamt sind es jetzt {total}.",
      bodyMany: "{name} hat {count} neue Upvotes im RepGet Netzwerk erhalten. Insgesamt sind es jetzt {total}.",
      next: "Mitglieder sehen die Unternehmen mit den meisten Upvotes zuerst. Ein vollständiges Profil und einige Beiträge bringen Ihnen mehr.",
      button: "Ihr Profil ansehen",
    },
    network_dofollow_offer: {
      subject: "Holen Sie sich einen Dofollow-Link für {name}",
      heading: "Machen Sie Ihren Netzwerk-Link zu einem Dofollow-Link",
      preheader: "Ein Dofollow-Link von RepGet gibt {domain} Autorität weiter.",
      body: "Ihr Profil im RepGet Netzwerk verlinkt {domain} mit einem Nofollow-Link, wie jedes kostenlose Profil. Ein Dofollow-Link gibt Ihrer Website Autorität weiter und hilft ihr beim Ranking.",
      waysIntro: "Zwei Wege dorthin:",
      plan: "Wechseln Sie zu einem kostenpflichtigen Tarif (Grow oder Scale): Ihr Link wird dofollow und Ihr Profil wird zuerst angezeigt.",
      badge: "Setzen Sie auf Ihrer Website einen Link zu RepGet: Wir prüfen ihn jede Woche, und Ihr Link bleibt dofollow, solange er dort ist.",
      button: "Ihre Möglichkeiten ansehen",
    },
  },
  ro: {
    network_profile_live: {
      subject: "Afacerea dumneavoastră este acum în Rețeaua RepGet",
      heading: "Afacerea dumneavoastră are un profil public",
      preheader: "{name} apare în Rețeaua RepGet.",
      body: "Am creat un profil public gratuit pentru {name} în Rețeaua RepGet, comunitatea în care afacerile sunt descoperite, primesc voturi și se conectează.",
      details: "Afișează doar informații despre afacere: numele, site-ul, o scurtă descriere și logoul. Îl puteți edita oricând din panoul de control.",
      hide: "Preferați să nu apăreți? Ascundeți profilul cu un singur clic și afișați-l din nou oricând doriți.",
      hideLink: "Ascunde profilul meu:",
      button: "Vedeți profilul",
    },
    network_upvote: {
      subjectOne: "{name} a primit un vot nou",
      subjectMany: "{name} a primit {count} voturi noi",
      heading: "Voturi noi pentru {name}",
      preheader: "Afacerea dumneavoastră este observată în Rețeaua RepGet.",
      bodyOne: "{name} a primit un vot nou în Rețeaua RepGet. Acum are {total} în total.",
      bodyMany: "{name} a primit {count} voturi noi în Rețeaua RepGet. Acum are {total} în total.",
      next: "Membrii văd mai întâi afacerile cu cele mai multe voturi. Un profil complet și câteva postări vă aduc mai multe.",
      button: "Vedeți profilul",
    },
    network_dofollow_offer: {
      subject: "Obțineți un link dofollow pentru {name}",
      heading: "Transformați linkul din Rețea în dofollow",
      preheader: "Un link dofollow de la RepGet transmite autoritate către {domain}.",
      body: "Profilul dumneavoastră din Rețeaua RepGet trimite către {domain} printr-un link nofollow, ca orice profil gratuit. Un link dofollow transmite autoritate site-ului dumneavoastră și îl ajută să se poziționeze.",
      waysIntro: "Două moduri de a-l obține:",
      plan: "Treceți la un plan plătit (Grow sau Scale): linkul devine dofollow și profilul apare primul.",
      badge: "Adăugați pe site un link către RepGet: îl verificăm în fiecare săptămână, iar linkul rămâne dofollow cât timp este acolo.",
      button: "Vedeți opțiunile",
    },
  },
};
