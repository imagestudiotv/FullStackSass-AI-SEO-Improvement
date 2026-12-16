import type { Locale } from "@/lib/i18n/config";

/**
 * The public profile's dark header and its "Business in focus" (16 Dec 2026
 * ticket): the passport's words (also the ones written on the downloaded
 * picture, lib/club/passport.ts), the way back and the three starting
 * points. Formal address, like the rest of the Network.
 */
export type NetworkProfileDec17Copy = {
  back: string;
  /** Instead of `back`, on a profile opened from Search Network. */
  backToSearch: string;
  passport: { label: string; button: string; title: string; done: string; failed: string; identity: string; foot: string };
  focus: {
    title: string;
    text: string;
    discover: { title: string; text: string; link: string };
    progress: { title: string; text: string; link: string };
    /** `link`: the owner's own card, which leads to Meet Businesses; a visitor's has the Connect button. */
    work: { title: string; text: string; link: string };
  };
  /** Edit profile's "Open to"; its choices are worded by the search's copy (dec17-network-search.ts intents). */
  openTo: { label: string; hint: string };
};

export const NETWORK_PROFILE_DEC17_COPY: Record<Locale, NetworkProfileDec17Copy> = {
  en: {
    back: "Back to businesses",
    backToSearch: "Back to search",
    passport: {
      label: "RepGet Business Passport",
      button: "Passport",
      title: "Download business passport",
      done: "Business passport downloaded",
      failed: "The passport could not be made. Please try again.",
      identity: "Public business identity",
      foot: "Shareable business profile",
    },
    focus: {
      title: "Business in focus",
      text: "Get to know the business, beyond its profile.",
      discover: { title: "Discover what we do", text: "Services, products and expertise", link: "Explore" },
      progress: { title: "Progress & milestones", text: "Stories and achievements", link: "Discover" },
      work: { title: "Let's work together", text: "Start a new business connection", link: "Meet businesses" },
    },
    openTo: { label: "Open to", hint: "Helps businesses that suit you find you: Business Match and the search use it." },
  },
  es: {
    back: "Volver a las empresas",
    backToSearch: "Volver a la búsqueda",
    passport: {
      label: "Pasaporte de empresa RepGet",
      button: "Pasaporte",
      title: "Descargar el pasaporte de empresa",
      done: "Pasaporte de empresa descargado",
      failed: "No se ha podido crear el pasaporte. Inténtelo de nuevo.",
      identity: "Identidad pública de la empresa",
      foot: "Perfil de empresa para compartir",
    },
    focus: {
      title: "La empresa de cerca",
      text: "Conozca la empresa más allá de su perfil.",
      discover: { title: "Descubra lo que hacemos", text: "Servicios, productos y experiencia", link: "Explorar" },
      progress: { title: "Avances e hitos", text: "Historias y logros", link: "Descubrir" },
      work: { title: "Trabajemos juntos", text: "Inicie una nueva relación profesional", link: "Conocer empresas" },
    },
    openTo: { label: "Interesado en", hint: "Ayuda a que le encuentren las empresas adecuadas: lo usan «Empresas afines» y la búsqueda." },
  },
  fr: {
    back: "Retour aux entreprises",
    backToSearch: "Retour à la recherche",
    passport: {
      label: "Passeport d’entreprise RepGet",
      button: "Passeport",
      title: "Télécharger le passeport d’entreprise",
      done: "Passeport d’entreprise téléchargé",
      failed: "Le passeport n’a pas pu être créé. Veuillez réessayer.",
      identity: "Identité publique de l’entreprise",
      foot: "Profil d’entreprise à partager",
    },
    focus: {
      title: "L’entreprise de plus près",
      text: "Apprenez à connaître l’entreprise au-delà de son profil.",
      discover: { title: "Découvrez ce que nous faisons", text: "Services, produits et savoir-faire", link: "Explorer" },
      progress: { title: "Progrès et étapes clés", text: "Récits et réussites", link: "Découvrir" },
      work: { title: "Travaillons ensemble", text: "Nouez une nouvelle relation professionnelle", link: "Rencontrer des entreprises" },
    },
    openTo: { label: "Ouvert à", hint: "Aide les entreprises qui vous correspondent à vous trouver : « Entreprises complémentaires » et la recherche l’utilisent." },
  },
  it: {
    back: "Torna alle aziende",
    backToSearch: "Torna alla ricerca",
    passport: {
      label: "Passaporto aziendale RepGet",
      button: "Passaporto",
      title: "Scarica il passaporto aziendale",
      done: "Passaporto aziendale scaricato",
      failed: "Non è stato possibile creare il passaporto. Riprovi.",
      identity: "Identità pubblica dell’azienda",
      foot: "Profilo aziendale da condividere",
    },
    focus: {
      title: "L’azienda in primo piano",
      text: "Conosca l’azienda oltre il suo profilo.",
      discover: { title: "Scopra cosa facciamo", text: "Servizi, prodotti e competenze", link: "Esplora" },
      progress: { title: "Progressi e traguardi", text: "Storie e risultati", link: "Scopri" },
      work: { title: "Lavoriamo insieme", text: "Inizi una nuova relazione professionale", link: "Incontra le aziende" },
    },
    openTo: { label: "Interessato a", hint: "Aiuta le aziende adatte a trovarLa: lo usano “Aziende affini” e la ricerca." },
  },
  de: {
    back: "Zurück zu den Unternehmen",
    backToSearch: "Zurück zur Suche",
    passport: {
      label: "RepGet Unternehmenspass",
      button: "Pass",
      title: "Unternehmenspass herunterladen",
      done: "Unternehmenspass heruntergeladen",
      failed: "Der Pass konnte nicht erstellt werden. Bitte versuchen Sie es erneut.",
      identity: "Öffentliche Unternehmensidentität",
      foot: "Unternehmensprofil zum Teilen",
    },
    focus: {
      title: "Das Unternehmen im Fokus",
      text: "Lernen Sie das Unternehmen über sein Profil hinaus kennen.",
      discover: { title: "Entdecken Sie, was wir tun", text: "Leistungen, Produkte und Fachwissen", link: "Ansehen" },
      progress: { title: "Fortschritte und Meilensteine", text: "Geschichten und Erfolge", link: "Entdecken" },
      work: { title: "Arbeiten wir zusammen", text: "Beginnen Sie eine neue Geschäftsbeziehung", link: "Unternehmen kennenlernen" },
    },
    openTo: { label: "Offen für", hint: "Hilft passenden Unternehmen, Sie zu finden: „Passende Unternehmen“ und die Suche nutzen es." },
  },
  ro: {
    back: "Înapoi la afaceri",
    backToSearch: "Înapoi la căutare",
    passport: {
      label: "Pașaport de afaceri RepGet",
      button: "Pașaport",
      title: "Descărcați pașaportul de afaceri",
      done: "Pașaportul de afaceri a fost descărcat",
      failed: "Pașaportul nu a putut fi creat. Încercați din nou.",
      identity: "Identitatea publică a afacerii",
      foot: "Profil de afaceri de distribuit",
    },
    focus: {
      title: "Afacerea în prim-plan",
      text: "Cunoașteți afacerea dincolo de profilul ei.",
      discover: { title: "Descoperiți ce facem", text: "Servicii, produse și experiență", link: "Explorați" },
      progress: { title: "Progres și repere", text: "Povești și realizări", link: "Descoperiți" },
      work: { title: "Să lucrăm împreună", text: "Începeți o nouă legătură de afaceri", link: "Cunoașteți afaceri" },
    },
    openTo: { label: "Deschis la", hint: "Ajută afacerile potrivite să vă găsească: „Afaceri potrivite” și căutarea îl folosesc." },
  },
};
