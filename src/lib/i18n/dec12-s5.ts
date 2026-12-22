import type { Locale } from "./config";

/**
 * The words of the social formats work (Daniel's ticket of 2026-12-12;
 * lib/social/capabilities.ts): the Pin's alt text and board in Review &
 * publish, the slideshow Short for YouTube, and the notes on how slides go to
 * X, Bluesky, Threads and LinkedIn. {placeholders} are filled with format().
 */
export type SocialFormatsCopy = {
  alt: {
    label: string;
    help: string;
    /** On a Bluesky video's tab: the same text goes with it (videoAlt). */
    blueskyHelp: string;
    suggested: string;
    saved: string;
    count: string;
    problems: { empty: string; too_long: string; has_link: string };
  };
  board: {
    label: string;
    help: string;
    loading: string;
    none: string;
    saved: string;
    failed: string;
  };
  slideshow: {
    title: string;
    body: string;
    make: string;
    making: string;
    download: string;
    failed: string;
  };
  /** How slides go to a platform, shown in its tab and under Auto publish. */
  slides: { x: string; bluesky: string; pinterest: string; threads: string; linkedin: string; youtube: string };
  failed: string;
  /**
   * The codes only these parts answer (lib/video/publish-actions.ts
   * PublishError): the videos page's copy check (videos/shared.tsx) counts
   * them, with alt.problems, as worded.
   */
  errors: { not_available: string; slideshow_failed: string; slideshow_busy: string };
};

export const SOCIAL_FORMATS_COPY: Record<Locale, SocialFormatsCopy> = {
  en: {
    alt: {
      label: "Alt text",
      help: "Describes the Pin's picture for people who use screen readers. It is sent with the Pin.",
      blueskyHelp: "Sent with the Bluesky video for people who use screen readers - the same text as the Pin's.",
      suggested: "Written from the title: describe what the picture shows.",
      saved: "Alt text saved",
      count: "{count} / {max} characters",
      problems: {
        empty: "Write a short description of the picture.",
        too_long: "Pinterest takes at most 500 characters.",
        has_link: "Describe the picture without a link.",
      },
    },
    board: {
      label: "Board",
      help: "Every Pin RepGet posts goes to this board, until you choose another one.",
      loading: "Loading your boards…",
      none: "No boards found. Create one on Pinterest, then open this window again.",
      saved: "Board saved",
      failed: "The board could not be saved. Try again.",
    },
    slideshow: {
      title: "Slideshow video for YouTube Shorts",
      body: "YouTube takes no picture posts, so the slides become a short video: {seconds} seconds a slide, 1080×1920.",
      make: "Make the slideshow video",
      making: "Making the slideshow… about a minute",
      download: "Download slideshow video",
      failed: "The slideshow video could not be made. Try again in a few minutes.",
    },
    slides: {
      x: "X takes 4 pictures a post. Automatic publishing posts slides 1–4 and the rest as replies in a thread. By hand: post the first 4, then reply with the next ones.",
      bluesky: "Bluesky takes 4 pictures a post. Slides 1–4 go in the post; add slides 5–{count} yourself in a reply.",
      pinterest: "Pinterest takes 5 pictures in one carousel Pin. Slides 1–5 go in the Pin; post slides 6–{count} yourself as another Pin if you want them there.",
      threads: "Threads takes up to 10 pictures in one post.",
      linkedin: "LinkedIn shows the slides as one post with several pictures (up to 10).",
      youtube: "YouTube takes no picture posts from apps, so it gets the slides as a short slideshow video.",
    },
    failed: "This did not work. Try again.",
    errors: {
      not_available: "This is not switched on yet.",
      slideshow_failed: "The slideshow video could not be made. Try again in a few minutes.",
      slideshow_busy: "The slideshow video is being made. Try again in a minute.",
    },
  },
  es: {
    alt: {
      label: "Texto alternativo",
      help: "Describe la imagen del Pin para quienes usan lectores de pantalla. Se envía con el Pin.",
      blueskyHelp: "Se envía con el vídeo de Bluesky para quienes usan lectores de pantalla: el mismo texto que el del Pin.",
      suggested: "Escrito a partir del título: describe lo que muestra la imagen.",
      saved: "Texto alternativo guardado",
      count: "{count} / {max} caracteres",
      problems: {
        empty: "Escribe una breve descripción de la imagen.",
        too_long: "Pinterest admite como máximo 500 caracteres.",
        has_link: "Describe la imagen sin incluir un enlace.",
      },
    },
    board: {
      label: "Tablero",
      help: "Todos los Pines que publica RepGet van a este tablero, hasta que elijas otro.",
      loading: "Cargando tus tableros…",
      none: "No se encontraron tableros. Crea uno en Pinterest y vuelve a abrir esta ventana.",
      saved: "Tablero guardado",
      failed: "No se pudo guardar el tablero. Inténtalo de nuevo.",
    },
    slideshow: {
      title: "Vídeo de diapositivas para YouTube Shorts",
      body: "YouTube no admite publicaciones de imágenes, así que las diapositivas se convierten en un vídeo corto: {seconds} segundos por diapositiva, 1080×1920.",
      make: "Crear el vídeo de diapositivas",
      making: "Creando el vídeo… alrededor de un minuto",
      download: "Descargar el vídeo de diapositivas",
      failed: "No se pudo crear el vídeo de diapositivas. Inténtalo de nuevo en unos minutos.",
    },
    slides: {
      x: "X admite 4 imágenes por publicación. La publicación automática sube las diapositivas 1–4 y el resto como respuestas en un hilo. A mano: publica las 4 primeras y responde con las siguientes.",
      bluesky: "Bluesky admite 4 imágenes por publicación. Las diapositivas 1–4 van en la publicación; añade tú las diapositivas 5–{count} en una respuesta.",
      pinterest: "Pinterest admite 5 imágenes en un Pin carrusel. Las diapositivas 1–5 van en el Pin; si quieres, publica tú las diapositivas 6–{count} en otro Pin.",
      threads: "Threads admite hasta 10 imágenes en una publicación.",
      linkedin: "LinkedIn muestra las diapositivas como una publicación con varias imágenes (hasta 10).",
      youtube: "YouTube no admite publicaciones de imágenes desde aplicaciones, así que recibe las diapositivas como un vídeo corto.",
    },
    failed: "No ha funcionado. Inténtalo de nuevo.",
    errors: {
      not_available: "Esta función aún no está activada.",
      slideshow_failed: "No se pudo crear el vídeo de diapositivas. Inténtalo de nuevo en unos minutos.",
      slideshow_busy: "El vídeo de diapositivas se está creando. Inténtalo de nuevo en un minuto.",
    },
  },
  fr: {
    alt: {
      label: "Texte alternatif",
      help: "Décrit l'image de l'Épingle pour les personnes qui utilisent un lecteur d'écran. Il est envoyé avec l'Épingle.",
      blueskyHelp: "Envoyé avec la vidéo Bluesky pour les personnes qui utilisent un lecteur d'écran : le même texte que celui de l'Épingle.",
      suggested: "Rédigé à partir du titre : décrivez ce que montre l'image.",
      saved: "Texte alternatif enregistré",
      count: "{count} / {max} caractères",
      problems: {
        empty: "Rédigez une courte description de l'image.",
        too_long: "Pinterest accepte au maximum 500 caractères.",
        has_link: "Décrivez l'image sans lien.",
      },
    },
    board: {
      label: "Tableau",
      help: "Toutes les Épingles que RepGet publie vont sur ce tableau, jusqu'à ce que vous en choisissiez un autre.",
      loading: "Chargement de vos tableaux…",
      none: "Aucun tableau trouvé. Créez-en un sur Pinterest, puis rouvrez cette fenêtre.",
      saved: "Tableau enregistré",
      failed: "Le tableau n'a pas pu être enregistré. Réessayez.",
    },
    slideshow: {
      title: "Vidéo diaporama pour YouTube Shorts",
      body: "YouTube n'accepte pas les publications d'images : les diapositives deviennent donc une courte vidéo, {seconds} secondes par diapositive, en 1080×1920.",
      make: "Créer la vidéo diaporama",
      making: "Création du diaporama… environ une minute",
      download: "Télécharger la vidéo diaporama",
      failed: "La vidéo diaporama n'a pas pu être créée. Réessayez dans quelques minutes.",
    },
    slides: {
      x: "X accepte 4 images par publication. La publication automatique poste les diapositives 1 à 4 et les suivantes en réponses dans un fil. À la main : publiez les 4 premières, puis répondez avec les suivantes.",
      bluesky: "Bluesky accepte 4 images par publication. Les diapositives 1 à 4 vont dans la publication ; ajoutez vous-même les diapositives 5 à {count} dans une réponse.",
      pinterest: "Pinterest accepte 5 images dans une épingle carrousel. Les diapositives 1 à 5 vont dans l'épingle ; si vous le souhaitez, publiez vous-même les diapositives 6 à {count} dans une autre épingle.",
      threads: "Threads accepte jusqu'à 10 images dans une publication.",
      linkedin: "LinkedIn affiche les diapositives comme une publication avec plusieurs images (10 au maximum).",
      youtube: "YouTube n'accepte pas les publications d'images depuis des applications : il reçoit les diapositives sous forme de courte vidéo.",
    },
    failed: "Cela n'a pas fonctionné. Réessayez.",
    errors: {
      not_available: "Cette fonction n'est pas encore activée.",
      slideshow_failed: "La vidéo diaporama n'a pas pu être créée. Réessayez dans quelques minutes.",
      slideshow_busy: "La vidéo diaporama est en cours de création. Réessayez dans une minute.",
    },
  },
  it: {
    alt: {
      label: "Testo alternativo",
      help: "Descrive l'immagine del Pin per chi usa uno screen reader. Viene inviato con il Pin.",
      blueskyHelp: "Inviato con il video su Bluesky per chi usa uno screen reader: lo stesso testo del Pin.",
      suggested: "Scritto a partire dal titolo: descrivi cosa mostra l'immagine.",
      saved: "Testo alternativo salvato",
      count: "{count} / {max} caratteri",
      problems: {
        empty: "Scrivi una breve descrizione dell'immagine.",
        too_long: "Pinterest accetta al massimo 500 caratteri.",
        has_link: "Descrivi l'immagine senza inserire un link.",
      },
    },
    board: {
      label: "Bacheca",
      help: "Tutti i Pin che RepGet pubblica vanno in questa bacheca, finché non ne scegli un'altra.",
      loading: "Caricamento delle tue bacheche…",
      none: "Nessuna bacheca trovata. Creane una su Pinterest, poi riapri questa finestra.",
      saved: "Bacheca salvata",
      failed: "Non è stato possibile salvare la bacheca. Riprova.",
    },
    slideshow: {
      title: "Video slideshow per YouTube Shorts",
      body: "YouTube non accetta post con immagini, quindi le slide diventano un breve video: {seconds} secondi per slide, 1080×1920.",
      make: "Crea il video slideshow",
      making: "Creazione dello slideshow… circa un minuto",
      download: "Scarica il video slideshow",
      failed: "Non è stato possibile creare il video slideshow. Riprova tra qualche minuto.",
    },
    slides: {
      x: "X accetta 4 immagini per post. La pubblicazione automatica pubblica le slide 1–4 e le altre come risposte in un thread. A mano: pubblica le prime 4, poi rispondi con le successive.",
      bluesky: "Bluesky accetta 4 immagini per post. Le slide 1–4 vanno nel post; aggiungi tu le slide 5–{count} in una risposta.",
      pinterest: "Pinterest accetta 5 immagini in un Pin carosello. Le slide 1–5 vanno nel Pin; se vuoi, pubblica tu le slide 6–{count} in un altro Pin.",
      threads: "Threads accetta fino a 10 immagini in un post.",
      linkedin: "LinkedIn mostra le slide come un unico post con più immagini (fino a 10).",
      youtube: "YouTube non accetta post di immagini dalle app, quindi riceve le slide come un breve video.",
    },
    failed: "Non ha funzionato. Riprova.",
    errors: {
      not_available: "Questa funzione non è ancora attiva.",
      slideshow_failed: "Non è stato possibile creare il video slideshow. Riprova tra qualche minuto.",
      slideshow_busy: "Il video slideshow è in preparazione. Riprova tra un minuto.",
    },
  },
  de: {
    alt: {
      label: "Alternativtext",
      help: "Beschreibt das Bild des Pins für Menschen, die einen Screenreader nutzen. Er wird mit dem Pin gesendet.",
      blueskyHelp: "Wird mit dem Bluesky-Video für Menschen gesendet, die einen Screenreader nutzen - derselbe Text wie beim Pin.",
      suggested: "Aus dem Titel geschrieben: Beschreibe, was das Bild zeigt.",
      saved: "Alternativtext gespeichert",
      count: "{count} / {max} Zeichen",
      problems: {
        empty: "Schreibe eine kurze Beschreibung des Bildes.",
        too_long: "Pinterest erlaubt höchstens 500 Zeichen.",
        has_link: "Beschreibe das Bild ohne Link.",
      },
    },
    board: {
      label: "Pinnwand",
      help: "Jeder Pin, den RepGet postet, landet auf dieser Pinnwand, bis du eine andere wählst.",
      loading: "Deine Pinnwände werden geladen…",
      none: "Keine Pinnwände gefunden. Lege auf Pinterest eine an und öffne dieses Fenster dann erneut.",
      saved: "Pinnwand gespeichert",
      failed: "Die Pinnwand konnte nicht gespeichert werden. Versuche es noch einmal.",
    },
    slideshow: {
      title: "Diashow-Video für YouTube Shorts",
      body: "YouTube nimmt keine Bildbeiträge an, daher werden die Folien zu einem kurzen Video: {seconds} Sekunden pro Folie, 1080×1920.",
      make: "Diashow-Video erstellen",
      making: "Die Diashow wird erstellt… etwa eine Minute",
      download: "Diashow-Video herunterladen",
      failed: "Das Diashow-Video konnte nicht erstellt werden. Versuche es in ein paar Minuten noch einmal.",
    },
    slides: {
      x: "X nimmt 4 Bilder pro Beitrag. Die automatische Veröffentlichung postet die Folien 1–4 und den Rest als Antworten in einem Thread. Von Hand: Poste die ersten 4 und antworte dann mit den nächsten.",
      bluesky: "Bluesky nimmt 4 Bilder pro Beitrag. Die Folien 1–4 kommen in den Beitrag; die Folien 5–{count} fügst du selbst in einer Antwort hinzu.",
      pinterest: "Pinterest nimmt 5 Bilder in einem Karussell-Pin. Die Folien 1–5 kommen in den Pin; die Folien 6–{count} kannst du selbst als weiteren Pin posten.",
      threads: "Threads nimmt bis zu 10 Bilder in einem Beitrag.",
      linkedin: "LinkedIn zeigt die Folien als einen Beitrag mit mehreren Bildern (bis zu 10).",
      youtube: "YouTube nimmt von Apps keine Bildbeiträge an und erhält die Folien daher als kurzes Diashow-Video.",
    },
    failed: "Das hat nicht funktioniert. Versuche es noch einmal.",
    errors: {
      not_available: "Diese Funktion ist noch nicht eingeschaltet.",
      slideshow_failed: "Das Diashow-Video konnte nicht erstellt werden. Versuche es in ein paar Minuten noch einmal.",
      slideshow_busy: "Das Diashow-Video wird gerade erstellt. Versuche es in einer Minute noch einmal.",
    },
  },
  ro: {
    alt: {
      label: "Text alternativ",
      help: "Descrie imaginea Pinului pentru persoanele care folosesc cititoare de ecran. Se trimite împreună cu Pinul.",
      blueskyHelp: "Se trimite cu videoclipul de pe Bluesky pentru persoanele care folosesc cititoare de ecran - același text ca la Pin.",
      suggested: "Scris pornind de la titlu: descrie ce arată imaginea.",
      saved: "Textul alternativ a fost salvat",
      count: "{count} / {max} caractere",
      problems: {
        empty: "Scrie o scurtă descriere a imaginii.",
        too_long: "Pinterest acceptă cel mult 500 de caractere.",
        has_link: "Descrie imaginea fără link.",
      },
    },
    board: {
      label: "Panou",
      help: "Toate Pinurile pe care le postează RepGet ajung pe acest panou, până când alegi altul.",
      loading: "Se încarcă panourile tale…",
      none: "Nu am găsit niciun panou. Creează unul pe Pinterest, apoi redeschide această fereastră.",
      saved: "Panoul a fost salvat",
      failed: "Panoul nu a putut fi salvat. Încearcă din nou.",
    },
    slideshow: {
      title: "Video de prezentare pentru YouTube Shorts",
      body: "YouTube nu acceptă postări cu imagini, așa că slide-urile devin un video scurt: {seconds} secunde pe slide, 1080×1920.",
      make: "Creează videoul de prezentare",
      making: "Se creează prezentarea… aproximativ un minut",
      download: "Descarcă videoul de prezentare",
      failed: "Videoul de prezentare nu a putut fi creat. Încearcă din nou peste câteva minute.",
    },
    slides: {
      x: "X acceptă 4 imagini pe postare. Publicarea automată postează slide-urile 1–4, iar restul ca răspunsuri într-un fir. Manual: postează primele 4, apoi răspunde cu următoarele.",
      bluesky: "Bluesky acceptă 4 imagini pe postare. Slide-urile 1–4 intră în postare; adaugă tu slide-urile 5–{count} într-un răspuns.",
      pinterest: "Pinterest acceptă 5 imagini într-un Pin carusel. Slide-urile 1–5 intră în Pin; dacă vrei, postează tu slide-urile 6–{count} într-un alt Pin.",
      threads: "Threads acceptă până la 10 imagini într-o postare.",
      linkedin: "LinkedIn afișează slide-urile ca o singură postare cu mai multe imagini (până la 10).",
      youtube: "YouTube nu acceptă postări cu imagini din aplicații, așa că primește slide-urile ca un videoclip scurt.",
    },
    failed: "Nu a funcționat. Încearcă din nou.",
    errors: {
      not_available: "Această funcție nu este încă activată.",
      slideshow_failed: "Videoul de prezentare nu a putut fi creat. Încearcă din nou peste câteva minute.",
      slideshow_busy: "Videoul de prezentare se creează acum. Încearcă din nou peste un minut.",
    },
  },
};
