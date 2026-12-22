import type { Locale } from "./config";

/**
 * "RepGet Network" as a place to publish in Review & publish (client, 22 Dec
 * 2026; lib/video/network-share.ts). {placeholders} are filled with format().
 */
export type NetworkShareCopy = {
  title: string;
  /** With a profile: what one click does. {name}: the business profile. */
  body: string;
  post: string;
  posting: string;
  /** Done. */
  posted: string;
  view: string;
  /** Slides with the Network's one-photo rule (Admin switch off). */
  firstSlideOnly: string;
  /** After posting: {count} slides were left out. */
  trimmed: string;
  /** No profile yet. */
  joinBody: string;
  join: string;
  errors: { no_profile: string; rate: string; hidden: string; not_ready: string; already_shared: string; too_long: string; generic: string };
};

export const NETWORK_SHARE_COPY: Record<Locale, NetworkShareCopy> = {
  en: {
    title: "RepGet Network",
    body: "Post it on {name}, your business profile on RepGet Network, where other businesses see it.",
    post: "Post on RepGet Network",
    posting: "Posting…",
    posted: "Posted on RepGet Network",
    view: "View post",
    firstSlideOnly: "The Network takes one photo a post for now, so the first slide is posted.",
    trimmed: "{count} slides were left out: the Network takes fewer photos a post.",
    joinBody: "Your business has no profile on RepGet Network yet. Join for free to post there too.",
    join: "Join RepGet Network",
    errors: {
      no_profile: "This website has no profile on RepGet Network you can post as.",
      rate: "Your profile has posted its posts for today on RepGet Network. Try again tomorrow.",
      hidden: "Your RepGet Network profile is hidden. Show it again to post.",
      not_ready: "This post is still being made.",
      already_shared: "It is already on RepGet Network.",
      too_long: "The text is too long for RepGet Network (3,000 characters at most).",
      generic: "It could not be posted on RepGet Network. Try again.",
    },
  },
  es: {
    title: "RepGet Network",
    body: "Publícalo en {name}, tu perfil de empresa en RepGet Network, donde lo ven otras empresas.",
    post: "Publicar en RepGet Network",
    posting: "Publicando…",
    posted: "Publicado en RepGet Network",
    view: "Ver publicación",
    firstSlideOnly: "Por ahora la Network admite una foto por publicación, así que se publica la primera diapositiva.",
    trimmed: "Se dejaron fuera {count} diapositivas: la Network admite menos fotos por publicación.",
    joinBody: "Tu empresa aún no tiene perfil en RepGet Network. Únete gratis para publicar también allí.",
    join: "Unirse a RepGet Network",
    errors: {
      no_profile: "Este sitio web no tiene un perfil en RepGet Network con el que puedas publicar.",
      rate: "Tu perfil ya ha hecho sus publicaciones de hoy en RepGet Network. Inténtalo mañana.",
      hidden: "Tu perfil de RepGet Network está oculto. Vuelve a mostrarlo para publicar.",
      not_ready: "Esta publicación aún se está creando.",
      already_shared: "Ya está en RepGet Network.",
      too_long: "El texto es demasiado largo para RepGet Network (3.000 caracteres como máximo).",
      generic: "No se pudo publicar en RepGet Network. Inténtalo de nuevo.",
    },
  },
  fr: {
    title: "RepGet Network",
    body: "Publiez-le sur {name}, votre profil d'entreprise sur RepGet Network, où d'autres entreprises le voient.",
    post: "Publier sur RepGet Network",
    posting: "Publication…",
    posted: "Publié sur RepGet Network",
    view: "Voir la publication",
    firstSlideOnly: "Pour l'instant, le Network accepte une photo par publication : la première diapositive est publiée.",
    trimmed: "{count} diapositives ont été laissées de côté : le Network accepte moins de photos par publication.",
    joinBody: "Votre entreprise n'a pas encore de profil sur RepGet Network. Rejoignez-le gratuitement pour y publier aussi.",
    join: "Rejoindre RepGet Network",
    errors: {
      no_profile: "Ce site n'a pas de profil RepGet Network avec lequel vous pouvez publier.",
      rate: "Votre profil a déjà fait ses publications du jour sur RepGet Network. Réessayez demain.",
      hidden: "Votre profil RepGet Network est masqué. Affichez-le de nouveau pour publier.",
      not_ready: "Cette publication est encore en cours de création.",
      already_shared: "Elle est déjà sur RepGet Network.",
      too_long: "Le texte est trop long pour RepGet Network (3 000 caractères au maximum).",
      generic: "La publication sur RepGet Network a échoué. Réessayez.",
    },
  },
  it: {
    title: "RepGet Network",
    body: "Pubblicalo su {name}, il tuo profilo aziendale su RepGet Network, dove lo vedono altre aziende.",
    post: "Pubblica su RepGet Network",
    posting: "Pubblicazione…",
    posted: "Pubblicato su RepGet Network",
    view: "Vedi il post",
    firstSlideOnly: "Per ora il Network accetta una foto per post, quindi viene pubblicata la prima slide.",
    trimmed: "{count} slide sono state escluse: il Network accetta meno foto per post.",
    joinBody: "La tua azienda non ha ancora un profilo su RepGet Network. Iscriviti gratis per pubblicare anche lì.",
    join: "Iscriviti a RepGet Network",
    errors: {
      no_profile: "Questo sito non ha un profilo RepGet Network con cui puoi pubblicare.",
      rate: "Il tuo profilo ha già pubblicato i post di oggi su RepGet Network. Riprova domani.",
      hidden: "Il tuo profilo RepGet Network è nascosto. Rendilo di nuovo visibile per pubblicare.",
      not_ready: "Questo post è ancora in preparazione.",
      already_shared: "È già su RepGet Network.",
      too_long: "Il testo è troppo lungo per RepGet Network (al massimo 3.000 caratteri).",
      generic: "Non è stato possibile pubblicare su RepGet Network. Riprova.",
    },
  },
  de: {
    title: "RepGet Network",
    body: "Poste es auf {name}, deinem Unternehmensprofil im RepGet Network, wo andere Unternehmen es sehen.",
    post: "Im RepGet Network posten",
    posting: "Wird gepostet…",
    posted: "Im RepGet Network gepostet",
    view: "Beitrag ansehen",
    firstSlideOnly: "Das Network nimmt vorerst ein Foto pro Beitrag, daher wird die erste Folie gepostet.",
    trimmed: "{count} Folien wurden weggelassen: Das Network nimmt weniger Fotos pro Beitrag.",
    joinBody: "Dein Unternehmen hat noch kein Profil im RepGet Network. Tritt kostenlos bei, um auch dort zu posten.",
    join: "RepGet Network beitreten",
    errors: {
      no_profile: "Diese Website hat kein RepGet-Network-Profil, mit dem du posten kannst.",
      rate: "Dein Profil hat heute schon seine Beiträge im RepGet Network gepostet. Versuche es morgen wieder.",
      hidden: "Dein RepGet-Network-Profil ist ausgeblendet. Blende es wieder ein, um zu posten.",
      not_ready: "Dieser Beitrag wird noch erstellt.",
      already_shared: "Er ist schon im RepGet Network.",
      too_long: "Der Text ist zu lang für das RepGet Network (höchstens 3.000 Zeichen).",
      generic: "Posten im RepGet Network hat nicht geklappt. Versuche es noch einmal.",
    },
  },
  ro: {
    title: "RepGet Network",
    body: "Postează-l pe {name}, profilul afacerii tale din RepGet Network, unde îl văd și alte afaceri.",
    post: "Postează în RepGet Network",
    posting: "Se postează…",
    posted: "Postat în RepGet Network",
    view: "Vezi postarea",
    firstSlideOnly: "Deocamdată Network acceptă o fotografie pe postare, așa că se postează primul slide.",
    trimmed: "{count} slide-uri au fost lăsate deoparte: Network acceptă mai puține fotografii pe postare.",
    joinBody: "Afacerea ta nu are încă profil în RepGet Network. Alătură-te gratuit ca să postezi și acolo.",
    join: "Alătură-te RepGet Network",
    errors: {
      no_profile: "Acest site nu are un profil RepGet Network cu care să poți posta.",
      rate: "Profilul tău a făcut deja postările de azi în RepGet Network. Încearcă mâine.",
      hidden: "Profilul tău RepGet Network este ascuns. Afișează-l din nou ca să postezi.",
      not_ready: "Această postare încă se pregătește.",
      already_shared: "Este deja în RepGet Network.",
      too_long: "Textul este prea lung pentru RepGet Network (cel mult 3.000 de caractere).",
      generic: "Nu s-a putut posta în RepGet Network. Încearcă din nou.",
    },
  },
};
