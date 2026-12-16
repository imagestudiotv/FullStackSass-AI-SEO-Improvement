import type { Locale } from "./config";

/**
 * The words of the social posting work of 2026-12-16 (Daniel: alt text,
 * board and slides on more networks, also when posting by hand):
 * the copy buttons and board reminder for a Pin posted by hand, publishing a
 * Pin straight to its board, the networks slides go to, and why a set of
 * slides came back. {placeholders} are filled with format().
 */
export type SocialReadyCopy = {
  pin: {
    copyTitle: string;
    copyAlt: string;
    copyDescription: string;
    link: string;
    linkHelp: string;
    copyLink: string;
  };
  board: {
    /** Without a connected account: the name typed by the customer. */
    typedHelp: string;
    typedPlaceholder: string;
    cleared: string;
    /** Beside "Open Pinterest". */
    remind: string;
    remindNone: string;
    /** In Account settings. */
    settingsHelp: string;
    card: string;
  };
  /** The connected account: RepGet can post the Pin itself. */
  publish: { title: string; body: string; bodyNoBoard: string; action: string; toBoard: string; sent: string };
  slides: {
    /** Settings: the networks slides go to automatically. */
    title: string;
    body: string;
    youtubeLabel: string;
    youtubeHelp: string;
    tiktok: string;
  };
  /** Settings: Threads and Bluesky take videos too. */
  newNetworks: string;
  /** The publishing window, when nothing is ticked. */
  pick: string;
  /** An account paused after three refusals in a row nobody could read (lib/social/streak.ts). */
  checkAccount: string;
  /** Notes left on a video, and the codes a destination can have (lib/video/destinations.ts). */
  notes: { slides_no_tiktok: string; slides_no_network: string; unconfirmed: string; not_chosen: string };
};

export const SOCIAL_READY_COPY: Record<Locale, SocialReadyCopy> = {
  en: {
    pin: {
      copyTitle: "Copy title",
      copyAlt: "Copy alt text",
      copyDescription: "Copy description",
      link: "Link",
      linkHelp: "Paste it in Pinterest's Link field, so people can open your page from the Pin.",
      copyLink: "Copy link",
    },
    board: {
      typedHelp: "The board you post to by hand. RepGet remembers it for this website and reminds you here.",
      typedPlaceholder: "For example: Social",
      cleared: "Board removed",
      remind: "On Pinterest, choose the board: {board}",
      remindNone: "On Pinterest, choose the board before you publish.",
      settingsHelp: "Every Pin RepGet posts for this website goes to this board, until you choose another one.",
      card: "Board: {board}",
    },
    publish: {
      title: "RepGet can post this Pin for you",
      body: "It goes straight to your board \"{board}\", with the title, description, link and alt text.",
      bodyNoBoard: "Choose a board above, and the Pin goes straight to it, with the title, description, link and alt text.",
      action: "Publish with RepGet",
      toBoard: "Publish to \"{board}\"",
      sent: "Your Pin is on its way to the board \"{board}\".",
    },
    slides: {
      title: "Also send slides to",
      body: "Slides go to Instagram and Facebook when you tick them above. Tick here the other networks that should get your slides automatically. Until you do, nothing is posted there by itself.",
      youtubeLabel: "YouTube (as a short video)",
      youtubeHelp: "YouTube takes no picture posts from apps like RepGet, so it gets the slides as a short slideshow video.",
      tiktok: "RepGet does not send slides to TikTok. Videos still go there.",
    },
    newNetworks: "New: videos can also go to Threads and Bluesky. Tick them to use them.",
    pick: "Choose at least one network for this post.",
    checkAccount: "{platform} refused the last 3 posts without saying why, so automatic posting is paused. Please open your account on {platform} and check that everything is in order, then turn automatic posting on again here.",
    notes: {
      slides_no_tiktok: "RepGet no longer sends slides to TikTok, so this post was not published. Choose another network for it, or post it by hand.",
      slides_no_network: "No connected network is ticked for slides, so this post was not published. Choose one here, or tick it in Settings.",
      unconfirmed: "One network did not confirm this post. It may already be online: check your account before you publish it again.",
      not_chosen: "This network is not ticked for slides.",
    },
  },
  es: {
    pin: {
      copyTitle: "Copiar título",
      copyAlt: "Copiar texto alternativo",
      copyDescription: "Copiar descripción",
      link: "Enlace",
      linkHelp: "Pégalo en el campo Enlace de Pinterest para que la gente pueda abrir tu página desde el Pin.",
      copyLink: "Copiar enlace",
    },
    board: {
      typedHelp: "El tablero en el que publicas a mano. RepGet lo recuerda para este sitio web y te lo indica aquí.",
      typedPlaceholder: "Por ejemplo: Social",
      cleared: "Tablero quitado",
      remind: "En Pinterest, elige el tablero: {board}",
      remindNone: "En Pinterest, elige el tablero antes de publicar.",
      settingsHelp: "Todos los Pines que RepGet publica para este sitio web van a este tablero, hasta que elijas otro.",
      card: "Tablero: {board}",
    },
    publish: {
      title: "RepGet puede publicar este Pin por ti",
      body: "Va directamente a tu tablero «{board}», con el título, la descripción, el enlace y el texto alternativo.",
      bodyNoBoard: "Elige un tablero arriba y el Pin irá directamente a él, con el título, la descripción, el enlace y el texto alternativo.",
      action: "Publicar con RepGet",
      toBoard: "Publicar en «{board}»",
      sent: "Tu Pin va de camino al tablero «{board}».",
    },
    slides: {
      title: "Enviar también las diapositivas a",
      body: "Las diapositivas van a Instagram y Facebook si los marcas arriba. Marca aquí las demás redes que deben recibir tus diapositivas automáticamente. Hasta entonces, no se publica nada allí por sí solo.",
      youtubeLabel: "YouTube (como vídeo corto)",
      youtubeHelp: "YouTube no admite publicaciones de imágenes desde aplicaciones como RepGet, así que recibe las diapositivas como un vídeo corto.",
      tiktok: "RepGet no envía diapositivas a TikTok. Los vídeos sí se siguen enviando.",
    },
    newNetworks: "Novedad: los vídeos también pueden ir a Threads y Bluesky. Márcalos para usarlos.",
    pick: "Elige al menos una red para esta publicación.",
    checkAccount: "{platform} rechazó las 3 últimas publicaciones sin decir por qué, así que la publicación automática está en pausa. Abre tu cuenta en {platform}, comprueba que todo esté en orden y vuelve a activar aquí la publicación automática.",
    notes: {
      slides_no_tiktok: "RepGet ya no envía diapositivas a TikTok, por eso esta publicación no se publicó. Elige otra red para ella o publícala a mano.",
      slides_no_network: "No hay ninguna red conectada marcada para diapositivas, por eso esta publicación no se publicó. Elige una aquí o márcala en Ajustes.",
      unconfirmed: "Una red no confirmó esta publicación. Puede que ya esté en línea: revisa tu cuenta antes de publicarla de nuevo.",
      not_chosen: "Esta red no está marcada para diapositivas.",
    },
  },
  fr: {
    pin: {
      copyTitle: "Copier le titre",
      copyAlt: "Copier le texte alternatif",
      copyDescription: "Copier la description",
      link: "Lien",
      linkHelp: "Collez-le dans le champ Lien de Pinterest pour que l'on puisse ouvrir votre page depuis l'Épingle.",
      copyLink: "Copier le lien",
    },
    board: {
      typedHelp: "Le tableau sur lequel vous publiez à la main. RepGet s'en souvient pour ce site et vous le rappelle ici.",
      typedPlaceholder: "Par exemple : Social",
      cleared: "Tableau retiré",
      remind: "Sur Pinterest, choisissez le tableau : {board}",
      remindNone: "Sur Pinterest, choisissez le tableau avant de publier.",
      settingsHelp: "Toutes les Épingles que RepGet publie pour ce site vont sur ce tableau, jusqu'à ce que vous en choisissiez un autre.",
      card: "Tableau : {board}",
    },
    publish: {
      title: "RepGet peut publier cette Épingle pour vous",
      body: "Elle va directement sur votre tableau « {board} », avec le titre, la description, le lien et le texte alternatif.",
      bodyNoBoard: "Choisissez un tableau ci-dessus : l'Épingle y va directement, avec le titre, la description, le lien et le texte alternatif.",
      action: "Publier avec RepGet",
      toBoard: "Publier sur « {board} »",
      sent: "Votre Épingle est en route vers le tableau « {board} ».",
    },
    slides: {
      title: "Envoyer aussi les diapositives vers",
      body: "Les diapositives vont sur Instagram et Facebook si vous les cochez ci-dessus. Cochez ici les autres réseaux qui doivent recevoir vos diapositives automatiquement. D'ici là, rien n'y est publié tout seul.",
      youtubeLabel: "YouTube (en courte vidéo)",
      youtubeHelp: "YouTube n'accepte pas les publications d'images depuis des applications comme RepGet : il reçoit donc les diapositives sous forme de courte vidéo.",
      tiktok: "RepGet n'envoie pas de diapositives sur TikTok. Les vidéos y vont toujours.",
    },
    newNetworks: "Nouveau : les vidéos peuvent aussi aller sur Threads et Bluesky. Cochez-les pour les utiliser.",
    pick: "Choisissez au moins un réseau pour cette publication.",
    checkAccount: "{platform} a refusé les 3 dernières publications sans dire pourquoi : la publication automatique est donc en pause. Ouvrez votre compte sur {platform}, vérifiez que tout est en ordre, puis réactivez ici la publication automatique.",
    notes: {
      slides_no_tiktok: "RepGet n'envoie plus de diapositives sur TikTok : cette publication n'a donc pas été publiée. Choisissez un autre réseau ou publiez-la à la main.",
      slides_no_network: "Aucun réseau connecté n'est coché pour les diapositives : cette publication n'a donc pas été publiée. Choisissez-en un ici ou cochez-le dans les Paramètres.",
      unconfirmed: "Un réseau n'a pas confirmé cette publication. Elle est peut-être déjà en ligne : vérifiez votre compte avant de la publier à nouveau.",
      not_chosen: "Ce réseau n'est pas coché pour les diapositives.",
    },
  },
  it: {
    pin: {
      copyTitle: "Copia titolo",
      copyAlt: "Copia testo alternativo",
      copyDescription: "Copia descrizione",
      link: "Collegamento",
      linkHelp: "Incollalo nel campo Link di Pinterest, così le persone possono aprire la tua pagina dal Pin.",
      copyLink: "Copia link",
    },
    board: {
      typedHelp: "La bacheca in cui pubblichi a mano. RepGet la ricorda per questo sito e te la indica qui.",
      typedPlaceholder: "Per esempio: Social",
      cleared: "Bacheca rimossa",
      remind: "Su Pinterest, scegli la bacheca: {board}",
      remindNone: "Su Pinterest, scegli la bacheca prima di pubblicare.",
      settingsHelp: "Tutti i Pin che RepGet pubblica per questo sito vanno in questa bacheca, finché non ne scegli un'altra.",
      card: "Bacheca: {board}",
    },
    publish: {
      title: "RepGet può pubblicare questo Pin per te",
      body: "Va direttamente nella tua bacheca \"{board}\", con titolo, descrizione, link e testo alternativo.",
      bodyNoBoard: "Scegli una bacheca qui sopra e il Pin andrà direttamente lì, con titolo, descrizione, link e testo alternativo.",
      action: "Pubblica con RepGet",
      toBoard: "Pubblica in \"{board}\"",
      sent: "Il tuo Pin sta per arrivare nella bacheca \"{board}\".",
    },
    slides: {
      title: "Invia le slide anche a",
      body: "Le slide vanno su Instagram e Facebook se li selezioni qui sopra. Seleziona qui le altre reti che devono ricevere le tue slide automaticamente. Fino ad allora, lì non viene pubblicato nulla da solo.",
      youtubeLabel: "YouTube (come breve video)",
      youtubeHelp: "YouTube non accetta post di immagini da app come RepGet, quindi riceve le slide come un breve video.",
      tiktok: "RepGet non invia slide a TikTok. I video continuano ad andarci.",
    },
    newNetworks: "Novità: i video possono andare anche su Threads e Bluesky. Selezionali per usarli.",
    pick: "Scegli almeno una rete per questo post.",
    checkAccount: "{platform} ha rifiutato gli ultimi 3 post senza dire perché, quindi la pubblicazione automatica è in pausa. Apri il tuo account su {platform}, controlla che sia tutto a posto e poi riattiva qui la pubblicazione automatica.",
    notes: {
      slides_no_tiktok: "RepGet non invia più slide a TikTok, quindi questo post non è stato pubblicato. Scegli un'altra rete o pubblicalo a mano.",
      slides_no_network: "Nessuna rete collegata è selezionata per le slide, quindi questo post non è stato pubblicato. Scegline una qui o selezionala nelle Impostazioni.",
      unconfirmed: "Una rete non ha confermato questo post. Potrebbe essere già online: controlla il tuo account prima di pubblicarlo di nuovo.",
      not_chosen: "Questa rete non è selezionata per le slide.",
    },
  },
  de: {
    pin: {
      copyTitle: "Titel kopieren",
      copyAlt: "Alternativtext kopieren",
      copyDescription: "Beschreibung kopieren",
      link: "Link",
      linkHelp: "Füge ihn bei Pinterest in das Feld „Link“ ein, damit man deine Seite vom Pin aus öffnen kann.",
      copyLink: "Link kopieren",
    },
    board: {
      typedHelp: "Die Pinnwand, auf der du von Hand postest. RepGet merkt sie sich für diese Website und erinnert dich hier daran.",
      typedPlaceholder: "Zum Beispiel: Social",
      cleared: "Pinnwand entfernt",
      remind: "Wähle bei Pinterest die Pinnwand: {board}",
      remindNone: "Wähle bei Pinterest die Pinnwand, bevor du veröffentlichst.",
      settingsHelp: "Jeder Pin, den RepGet für diese Website postet, landet auf dieser Pinnwand, bis du eine andere wählst.",
      card: "Pinnwand: {board}",
    },
    publish: {
      title: "RepGet kann diesen Pin für dich posten",
      body: "Er geht direkt auf deine Pinnwand „{board}“, mit Titel, Beschreibung, Link und Alternativtext.",
      bodyNoBoard: "Wähle oben eine Pinnwand, dann geht der Pin direkt dorthin, mit Titel, Beschreibung, Link und Alternativtext.",
      action: "Mit RepGet veröffentlichen",
      toBoard: "Auf „{board}“ veröffentlichen",
      sent: "Dein Pin ist unterwegs zur Pinnwand „{board}“.",
    },
    slides: {
      title: "Folien auch senden an",
      body: "Folien gehen an Instagram und Facebook, wenn du sie oben auswählst. Wähle hier die weiteren Netzwerke, die deine Folien automatisch bekommen sollen. Bis dahin wird dort nichts von selbst gepostet.",
      youtubeLabel: "YouTube (als kurzes Video)",
      youtubeHelp: "YouTube nimmt von Apps wie RepGet keine Bildbeiträge an und erhält die Folien daher als kurzes Diashow-Video.",
      tiktok: "RepGet sendet keine Folien an TikTok. Videos gehen weiterhin dorthin.",
    },
    newNetworks: "Neu: Videos können auch an Threads und Bluesky gehen. Wähle sie aus, um sie zu nutzen.",
    pick: "Wähle mindestens ein Netzwerk für diesen Beitrag.",
    checkAccount: "{platform} hat die letzten 3 Beiträge ohne Angabe von Gründen abgelehnt, deshalb ist die automatische Veröffentlichung pausiert. Öffne dein Konto bei {platform}, prüfe, ob alles in Ordnung ist, und schalte die automatische Veröffentlichung hier wieder ein.",
    notes: {
      slides_no_tiktok: "RepGet sendet keine Folien mehr an TikTok, daher wurde dieser Beitrag nicht veröffentlicht. Wähle ein anderes Netzwerk dafür oder poste ihn von Hand.",
      slides_no_network: "Für Folien ist kein verbundenes Netzwerk ausgewählt, daher wurde dieser Beitrag nicht veröffentlicht. Wähle hier eines oder in den Einstellungen.",
      unconfirmed: "Ein Netzwerk hat diesen Beitrag nicht bestätigt. Er ist vielleicht schon online: Sieh in deinem Konto nach, bevor du ihn erneut veröffentlichst.",
      not_chosen: "Dieses Netzwerk ist nicht für Folien ausgewählt.",
    },
  },
  ro: {
    pin: {
      copyTitle: "Copiază titlul",
      copyAlt: "Copiază textul alternativ",
      copyDescription: "Copiază descrierea",
      link: "Link",
      linkHelp: "Lipește-l în câmpul Link de pe Pinterest, ca oamenii să îți poată deschide pagina din Pin.",
      copyLink: "Copiază linkul",
    },
    board: {
      typedHelp: "Panoul pe care postezi manual. RepGet îl ține minte pentru acest site și ți-l amintește aici.",
      typedPlaceholder: "De exemplu: Social",
      cleared: "Panoul a fost șters",
      remind: "Pe Pinterest, alege panoul: {board}",
      remindNone: "Pe Pinterest, alege panoul înainte să publici.",
      settingsHelp: "Toate Pinurile pe care RepGet le postează pentru acest site ajung pe acest panou, până când alegi altul.",
      card: "Panou: {board}",
    },
    publish: {
      title: "RepGet poate posta acest Pin pentru tine",
      body: "Ajunge direct pe panoul tău „{board}”, cu titlu, descriere, link și text alternativ.",
      bodyNoBoard: "Alege un panou mai sus și Pinul ajunge direct pe el, cu titlu, descriere, link și text alternativ.",
      action: "Publică cu RepGet",
      toBoard: "Publică pe „{board}”",
      sent: "Pinul tău este în drum spre panoul „{board}”.",
    },
    slides: {
      title: "Trimite slide-urile și pe",
      body: "Slide-urile merg pe Instagram și Facebook dacă le bifezi mai sus. Bifează aici celelalte rețele care să primească automat slide-urile tale. Până atunci, acolo nu se postează nimic de la sine.",
      youtubeLabel: "YouTube (ca videoclip scurt)",
      youtubeHelp: "YouTube nu acceptă postări cu imagini din aplicații ca RepGet, așa că primește slide-urile ca un videoclip scurt.",
      tiktok: "RepGet nu trimite slide-uri pe TikTok. Videoclipurile ajung în continuare acolo.",
    },
    newNetworks: "Nou: videoclipurile pot merge și pe Threads și Bluesky. Bifează-le ca să le folosești.",
    pick: "Alege cel puțin o rețea pentru această postare.",
    checkAccount: "{platform} a refuzat ultimele 3 postări fără să spună de ce, așa că postarea automată este în pauză. Deschide-ți contul pe {platform}, verifică dacă totul este în regulă și apoi repornește aici postarea automată.",
    notes: {
      slides_no_tiktok: "RepGet nu mai trimite slide-uri pe TikTok, așa că această postare nu a fost publicată. Alege altă rețea pentru ea sau posteaz-o manual.",
      slides_no_network: "Nicio rețea conectată nu este bifată pentru slide-uri, așa că această postare nu a fost publicată. Alege una aici sau bifeaz-o în Setări.",
      unconfirmed: "O rețea nu a confirmat această postare. Este posibil să fie deja online: verifică-ți contul înainte să o publici din nou.",
      not_chosen: "Această rețea nu este bifată pentru slide-uri.",
    },
  },
};
