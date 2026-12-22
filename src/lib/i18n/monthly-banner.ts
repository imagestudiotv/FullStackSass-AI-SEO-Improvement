import type { Locale } from "@/lib/i18n/config";

/**
 * The monthly banner (client, 22 Dec 2026; docs/monthly-banner.md): its page in the app and its email. Six
 * languages, formal address like the rest of the app (usted / vous / Lei / Sie / dumneavoastră). {placeholders} go
 * through format() (lib/i18n/format.ts). Plain and friendly, and true: the banner is made from the website's own
 * name, colours and words, it costs nothing and it is theirs to use. No promise of results.
 */

export type MonthlyBannerEmailCopy = {
  monthly_banner: {
    /** {brand}: the business's name; {month}: "January 2027". */
    subject: string;
    preheader: string;
    intro: string;
    sizes: string;
    ideas: string;
    pictureAlt: string;
    button: string;
  };
};

export type MonthlyBannerPageCopy = {
  title: string;
  description: string;
  /** {month} */
  thisMonth: string;
  earlier: string;
  wide: string;
  square: string;
  download: string;
  /** {brand} {month}: the picture's alt text. */
  alt: string;
  ideas: string;
  wordsNote: string;
  settingsLink: string;
  emptyTitle: string;
  /** When the monthly banners are switched on. */
  emptyBody: string;
  emptyBodyOff: string;
  ownerOnly: string;
};

export const MONTHLY_BANNER_EMAIL_COPY: Record<Locale, MonthlyBannerEmailCopy> = {
  en: {
    monthly_banner: {
      subject: "A banner for {brand}, for {month}",
      preheader: "Made from your website, sized for LinkedIn, X and Facebook. It is yours, free.",
      intro: "Here is a banner we made for {brand} from your website: your name, your colours and your own words.",
      sizes: "It comes in two sizes: one for LinkedIn, X and Facebook, and a square one for Instagram. It is yours to use, free.",
      ideas: "Post it on your social pages, add it to a newsletter or use it as a cover picture. A new one comes each month.",
      pictureAlt: "The banner for {brand}",
      button: "See and download your banner",
    },
  },
  es: {
    monthly_banner: {
      subject: "Un banner para {brand}, de {month}",
      preheader: "Hecho a partir de su sitio web, con el tamaño para LinkedIn, X y Facebook. Es suyo, gratis.",
      intro: "Aquí tiene un banner que hemos hecho para {brand} a partir de su sitio web: su nombre, sus colores y sus propias palabras.",
      sizes: "Viene en dos tamaños: uno para LinkedIn, X y Facebook, y otro cuadrado para Instagram. Es suyo para usarlo, gratis.",
      ideas: "Publíquelo en sus redes sociales, añádalo a un boletín o úselo como imagen de portada. Cada mes llega uno nuevo.",
      pictureAlt: "El banner de {brand}",
      button: "Ver y descargar su banner",
    },
  },
  fr: {
    monthly_banner: {
      subject: "Une bannière pour {brand}, pour {month}",
      preheader: "Faite à partir de votre site, au format LinkedIn, X et Facebook. Elle est à vous, gratuitement.",
      intro: "Voici une bannière que nous avons faite pour {brand} à partir de votre site : votre nom, vos couleurs et vos propres mots.",
      sizes: "Elle existe en deux formats : un pour LinkedIn, X et Facebook, et un carré pour Instagram. Elle est à vous, gratuitement.",
      ideas: "Publiez-la sur vos réseaux sociaux, ajoutez-la à une newsletter ou utilisez-la comme image de couverture. Une nouvelle arrive chaque mois.",
      pictureAlt: "La bannière de {brand}",
      button: "Voir et télécharger votre bannière",
    },
  },
  it: {
    monthly_banner: {
      subject: "Un banner per {brand}, per {month}",
      preheader: "Creato dal suo sito, nel formato per LinkedIn, X e Facebook. È suo, gratis.",
      intro: "Ecco un banner che abbiamo creato per {brand} dal suo sito: il suo nome, i suoi colori e le sue parole.",
      sizes: "È in due formati: uno per LinkedIn, X e Facebook, e uno quadrato per Instagram. È suo da usare, gratis.",
      ideas: "Lo pubblichi sui suoi social, lo aggiunga a una newsletter o lo usi come immagine di copertina. Ne arriva uno nuovo ogni mese.",
      pictureAlt: "Il banner di {brand}",
      button: "Veda e scarichi il suo banner",
    },
  },
  de: {
    monthly_banner: {
      subject: "Ein Banner für {brand}, für {month}",
      preheader: "Aus Ihrer Website erstellt, im Format für LinkedIn, X und Facebook. Es gehört Ihnen, kostenlos.",
      intro: "Hier ist ein Banner, das wir für {brand} aus Ihrer Website erstellt haben: Ihr Name, Ihre Farben und Ihre eigenen Worte.",
      sizes: "Es gibt zwei Formate: eines für LinkedIn, X und Facebook und ein quadratisches für Instagram. Sie dürfen es frei verwenden, kostenlos.",
      ideas: "Posten Sie es auf Ihren Social-Media-Seiten, nutzen Sie es in einem Newsletter oder als Titelbild. Jeden Monat kommt ein neues.",
      pictureAlt: "Das Banner für {brand}",
      button: "Banner ansehen und herunterladen",
    },
  },
  ro: {
    monthly_banner: {
      subject: "Un banner pentru {brand}, pentru {month}",
      preheader: "Făcut din site-ul dumneavoastră, la dimensiunea pentru LinkedIn, X și Facebook. Este al dumneavoastră, gratuit.",
      intro: "Iată un banner pe care l-am făcut pentru {brand} din site-ul dumneavoastră: numele, culorile și propriile cuvinte.",
      sizes: "Are două dimensiuni: una pentru LinkedIn, X și Facebook și una pătrată pentru Instagram. Îl puteți folosi liber, gratuit.",
      ideas: "Publicați-l pe paginile sociale, adăugați-l într-un newsletter sau folosiți-l ca imagine de copertă. În fiecare lună vine unul nou.",
      pictureAlt: "Bannerul pentru {brand}",
      button: "Vedeți și descărcați bannerul",
    },
  },
};

export const MONTHLY_BANNER_PAGE_COPY: Record<Locale, MonthlyBannerPageCopy> = {
  en: {
    title: "Your monthly banner",
    description: "{domain} · A banner made from your website each month. Free to use.",
    thisMonth: "Your banner for {month}",
    earlier: "Earlier months",
    wide: "LinkedIn, X and Facebook · 1200 × 675",
    square: "Square, for Instagram · 1080 × 1080",
    download: "Download",
    alt: "The banner for {brand}, {month}",
    ideas: "Post it on your social pages, add it to a newsletter or use it as a cover picture.",
    wordsNote: "The words come from your website. To choose them yourself, set the headline and line of your article banners in Article settings: the next monthly banner uses them.",
    settingsLink: "Open Article settings",
    emptyTitle: "No banner yet",
    emptyBody: "RepGet makes one at the start of each month from your website's name, colours and words, and emails it to you.",
    emptyBodyOff: "No banner has been made for this website yet.",
    ownerOnly: "Only the website's owner sees its monthly banners.",
  },
  es: {
    title: "Su banner mensual",
    description: "{domain} · Un banner hecho a partir de su sitio web cada mes. Gratis.",
    thisMonth: "Su banner de {month}",
    earlier: "Meses anteriores",
    wide: "LinkedIn, X y Facebook · 1200 × 675",
    square: "Cuadrado, para Instagram · 1080 × 1080",
    download: "Descargar",
    alt: "El banner de {brand}, {month}",
    ideas: "Publíquelo en sus redes sociales, añádalo a un boletín o úselo como imagen de portada.",
    wordsNote: "Las palabras salen de su sitio web. Para elegirlas usted, escriba el titular y la línea de sus banners en Ajustes de artículos: el próximo banner mensual las usará.",
    settingsLink: "Abrir Ajustes de artículos",
    emptyTitle: "Aún no hay banner",
    emptyBody: "RepGet hace uno al principio de cada mes con el nombre, los colores y las palabras de su sitio web, y se lo envía por correo.",
    emptyBodyOff: "Aún no se ha hecho ningún banner para este sitio web.",
    ownerOnly: "Solo el propietario del sitio web ve sus banners mensuales.",
  },
  fr: {
    title: "Votre bannière du mois",
    description: "{domain} · Une bannière faite à partir de votre site chaque mois. Gratuite.",
    thisMonth: "Votre bannière de {month}",
    earlier: "Mois précédents",
    wide: "LinkedIn, X et Facebook · 1200 × 675",
    square: "Carrée, pour Instagram · 1080 × 1080",
    download: "Télécharger",
    alt: "La bannière de {brand}, {month}",
    ideas: "Publiez-la sur vos réseaux sociaux, ajoutez-la à une newsletter ou utilisez-la comme image de couverture.",
    wordsNote: "Les mots viennent de votre site. Pour les choisir vous-même, indiquez le titre et la ligne de vos bannières dans les Paramètres des articles : la prochaine bannière du mois les utilisera.",
    settingsLink: "Ouvrir les Paramètres des articles",
    emptyTitle: "Pas encore de bannière",
    emptyBody: "RepGet en fait une au début de chaque mois avec le nom, les couleurs et les mots de votre site, et vous l'envoie par e-mail.",
    emptyBodyOff: "Aucune bannière n'a encore été faite pour ce site.",
    ownerOnly: "Seul le propriétaire du site voit ses bannières du mois.",
  },
  it: {
    title: "Il suo banner del mese",
    description: "{domain} · Un banner creato dal suo sito ogni mese. Gratis.",
    thisMonth: "Il suo banner di {month}",
    earlier: "Mesi precedenti",
    wide: "LinkedIn, X e Facebook · 1200 × 675",
    square: "Quadrato, per Instagram · 1080 × 1080",
    download: "Scarica",
    alt: "Il banner di {brand}, {month}",
    ideas: "Lo pubblichi sui suoi social, lo aggiunga a una newsletter o lo usi come immagine di copertina.",
    wordsNote: "Le parole vengono dal suo sito. Per sceglierle lei, scriva il titolo e la riga dei suoi banner nelle Impostazioni articoli: il prossimo banner del mese le userà.",
    settingsLink: "Apri Impostazioni articoli",
    emptyTitle: "Ancora nessun banner",
    emptyBody: "RepGet ne crea uno all'inizio di ogni mese con il nome, i colori e le parole del suo sito, e glielo invia per email.",
    emptyBodyOff: "Per questo sito non è ancora stato creato nessun banner.",
    ownerOnly: "Solo il proprietario del sito vede i suoi banner del mese.",
  },
  de: {
    title: "Ihr Banner des Monats",
    description: "{domain} · Jeden Monat ein Banner aus Ihrer Website. Kostenlos.",
    thisMonth: "Ihr Banner für {month}",
    earlier: "Frühere Monate",
    wide: "LinkedIn, X und Facebook · 1200 × 675",
    square: "Quadratisch, für Instagram · 1080 × 1080",
    download: "Herunterladen",
    alt: "Das Banner für {brand}, {month}",
    ideas: "Posten Sie es auf Ihren Social-Media-Seiten, nutzen Sie es in einem Newsletter oder als Titelbild.",
    wordsNote: "Die Worte stammen von Ihrer Website. Um sie selbst zu wählen, tragen Sie Überschrift und Zeile Ihrer Banner in den Artikeleinstellungen ein: Das nächste Monatsbanner verwendet sie.",
    settingsLink: "Artikeleinstellungen öffnen",
    emptyTitle: "Noch kein Banner",
    emptyBody: "RepGet erstellt zu Beginn jedes Monats eines aus Name, Farben und Worten Ihrer Website und schickt es Ihnen per E-Mail.",
    emptyBodyOff: "Für diese Website wurde noch kein Banner erstellt.",
    ownerOnly: "Nur der Inhaber der Website sieht ihre Monatsbanner.",
  },
  ro: {
    title: "Bannerul dumneavoastră lunar",
    description: "{domain} · Un banner făcut din site-ul dumneavoastră în fiecare lună. Gratuit.",
    thisMonth: "Bannerul dumneavoastră pentru {month}",
    earlier: "Lunile anterioare",
    wide: "LinkedIn, X și Facebook · 1200 × 675",
    square: "Pătrat, pentru Instagram · 1080 × 1080",
    download: "Descărcați",
    alt: "Bannerul pentru {brand}, {month}",
    ideas: "Publicați-l pe paginile sociale, adăugați-l într-un newsletter sau folosiți-l ca imagine de copertă.",
    wordsNote: "Cuvintele vin din site-ul dumneavoastră. Pentru a le alege chiar dumneavoastră, scrieți titlul și rândul bannerelor în Setări articole: următorul banner lunar le va folosi.",
    settingsLink: "Deschideți Setări articole",
    emptyTitle: "Încă nu există un banner",
    emptyBody: "RepGet face unul la începutul fiecărei luni din numele, culorile și cuvintele site-ului dumneavoastră și vi-l trimite pe email.",
    emptyBodyOff: "Pentru acest site nu a fost făcut încă niciun banner.",
    ownerOnly: "Doar proprietarul site-ului vede bannerele lunare.",
  },
};

export function monthlyBannerPageCopy(locale: Locale): MonthlyBannerPageCopy {
  return MONTHLY_BANNER_PAGE_COPY[locale] ?? MONTHLY_BANNER_PAGE_COPY.en;
}
