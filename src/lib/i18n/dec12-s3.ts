import type { Locale } from "@/lib/i18n/config";

/**
 * The Network's words added by Daniel's 12 Dec 2026 ticket, in their own
 * module so the client parts carry only these:
 *  - `photos`: several photos per post in the composer (pick, drop, order, alt text, progress);
 *  - `gallery`: the feed's photo layout and its lightbox;
 *  - `links`: Edit profile's "Additional website pages" and "Social network links";
 *  - `images`: the logo and cover in Edit profile, and the reframe (crop) editor;
 *  - `join`: the visitors' left card (Daniel's mockup repget-network-sidebar-redesign-v3.html, its English words as written);
 *  - `mobile`: the visitors' phone bar;
 *  - `comments`: the upvote of one's own comment;
 *  - `dofollow`: the website-link state of RepGet's own profiles.
 * Placeholders: {n}, {total}, {max}, {percent}, {limit}, {left}, {free}, {pro}, {label}.
 */
export type Dec12NetworkCopy = {
  photos: {
    add: string;
    drop: string;
    count: string;
    tooMany: string;
    invalid: string;
    noMix: string;
    unreadable: string;
    alt: string;
    altPlaceholder: string;
    photoN: string;
    moveEarlier: string;
    moveLater: string;
    remove: string;
    uploading: string;
    failed: string;
    retry: string;
    reorderHint: string;
  };
  gallery: { label: string; open: string; more: string; close: string; previous: string; next: string; counter: string; photo: string };
  links: {
    tabPages: string;
    tabSocials: string;
    pagesTitle: string;
    pagesHint: string;
    pageName: string;
    pageNamePh: string;
    pageUrl: string;
    pageUrlPh: string;
    add: string;
    remove: string;
    limitNote: string;
    limitReached: string;
    badUrl: string;
    noName: string;
    socialsTitle: string;
    socialsHint: string;
    socialInvalid: string;
  };
  images: {
    title: string;
    hint: string;
    logo: string;
    cover: string;
    choose: string;
    change: string;
    reposition: string;
    remove: string;
    none: string;
    cropCover: string;
    cropLogo: string;
    cropHelp: string;
    frame: string;
    zoom: string;
    zoomIn: string;
    zoomOut: string;
    phone: string;
    reset: string;
    save: string;
    cancel: string;
    saving: string;
    saved: string;
    removed: string;
    bad: string;
    failed: string;
  };
  join: { eyebrow: string; title: string; body: string; urlDomain: string; urlHandle: string; cta: string; free: string; member: string; signIn: string };
  mobile: { label: string; feed: string; explore: string; join: string; search: string; signIn: string };
  comments: { own: string; count: string; countOne: string };
  dofollow: { team: string };
};

export const DEC12_NETWORK_COPY: Record<Locale, Dec12NetworkCopy> = {
  en: {
    photos: {
      add: "Add photos",
      drop: "Drop photos here",
      count: "{n}/{max} photos",
      tooMany: "A post can have 1 photo.|A post can have up to {max} photos.",
      invalid: "Choose JPG, PNG, WebP or HEIC images up to 20 MB each.",
      noMix: "A post has photos or one video, not both.",
      unreadable: "This photo could not be read. Try another one.",
      alt: "Alt text (optional)",
      altPlaceholder: "Describe the photo for people who cannot see it",
      photoN: "Photo {n} of {total}",
      moveEarlier: "Move photo {n} earlier",
      moveLater: "Move photo {n} later",
      remove: "Remove photo {n}",
      uploading: "Uploading {percent}%",
      failed: "Upload failed",
      retry: "Try again",
      reorderHint: "Drag the photos to change their order.",
    },
    gallery: { label: "Photos", open: "Open photo {n} of {total}", more: "{n} more photos", close: "Close", previous: "Previous photo", next: "Next photo", counter: "{n} / {total}", photo: "Photo {n}" },
    links: {
      tabPages: "Website pages",
      tabSocials: "Social networks",
      pagesTitle: "Additional website pages",
      pagesHint: "Paste one or more addresses (one per line works too). The page name is filled in from the address; you can change it.",
      pageName: "Page name",
      pageNamePh: "Our services",
      pageUrl: "Page address",
      pageUrlPh: "https://yourwebsite.com/page",
      add: "Add a page",
      remove: "Remove this page",
      limitNote: "Free profiles have {free} links, Pro profiles {pro} (the website counts as one). {left} left.",
      limitReached: "Your plan allows {limit} links (the website counts as one). Remove one to add another.",
      badUrl: "Check the address of page {n}.",
      noName: "Give page {n} a name.",
      socialsTitle: "Social network links",
      socialsHint: "Paste the address of each profile. They appear as buttons on your public profile.",
      socialInvalid: "This is not a {label} address.",
    },
    images: {
      title: "Logo and cover",
      hint: "JPG, PNG, WebP or GIF up to 10 MB. After choosing, drag and zoom to frame it.",
      logo: "Logo",
      cover: "Cover image",
      choose: "Choose image",
      change: "Change",
      reposition: "Reposition",
      remove: "Remove",
      none: "No image yet",
      cropCover: "Frame your cover",
      cropLogo: "Frame your logo",
      cropHelp: "Drag the picture to move it and use the slider to zoom. With the keyboard: arrow keys move it, + and - zoom.",
      frame: "Picture frame: arrow keys move the picture, + and - zoom",
      zoom: "Zoom",
      zoomIn: "Zoom in",
      zoomOut: "Zoom out",
      phone: "Visible on phones",
      reset: "Reset",
      save: "Save",
      cancel: "Cancel",
      saving: "Saving...",
      saved: "Image saved.",
      removed: "Image removed.",
      bad: "Choose a JPG, PNG, WebP or GIF image up to 10 MB.",
      failed: "The image could not be saved. Please try again.",
    },
    join: {
      eyebrow: "RepGet Network",
      title: "Your business deserves to be discovered.",
      body: "Get your own public business profile, increase your visibility and connect with new opportunities.",
      urlDomain: "repget.com/",
      urlHandle: "@yourbusiness",
      cta: "Create my free profile",
      free: "Free. No subscription required.",
      member: "Already a member?",
      signIn: "Sign in",
    },
    mobile: { label: "Network", feed: "Feed", explore: "Explore", join: "Join free", search: "Search", signIn: "Sign in" },
    comments: { own: "You can't upvote your own comment", count: "{n} upvotes", countOne: "1 upvote" },
    dofollow: { team: "Dofollow. RepGet's own profiles always link with dofollow." },
  },
  es: {
    photos: {
      add: "Añadir fotos",
      drop: "Suelte las fotos aquí",
      count: "{n}/{max} fotos",
      tooMany: "Una publicación puede tener 1 foto.|Una publicación puede tener hasta {max} fotos.",
      invalid: "Elija imágenes JPG, PNG, WebP o HEIC de hasta 20 MB cada una.",
      noMix: "Una publicación lleva fotos o un vídeo, no ambos.",
      unreadable: "No se ha podido leer esta foto. Pruebe con otra.",
      alt: "Texto alternativo (opcional)",
      altPlaceholder: "Describa la foto para quien no puede verla",
      photoN: "Foto {n} de {total}",
      moveEarlier: "Mover la foto {n} antes",
      moveLater: "Mover la foto {n} después",
      remove: "Quitar la foto {n}",
      uploading: "Subiendo {percent}%",
      failed: "Error al subir",
      retry: "Reintentar",
      reorderHint: "Arrastre las fotos para cambiar su orden.",
    },
    gallery: { label: "Fotos", open: "Abrir la foto {n} de {total}", more: "{n} fotos más", close: "Cerrar", previous: "Foto anterior", next: "Foto siguiente", counter: "{n} / {total}", photo: "Foto {n}" },
    links: {
      tabPages: "Páginas web",
      tabSocials: "Redes sociales",
      pagesTitle: "Páginas web adicionales",
      pagesHint: "Pegue una o varias direcciones (también una por línea). El nombre de la página se rellena a partir de la dirección; puede cambiarlo.",
      pageName: "Nombre de la página",
      pageNamePh: "Nuestros servicios",
      pageUrl: "Dirección de la página",
      pageUrlPh: "https://susitioweb.com/pagina",
      add: "Añadir una página",
      remove: "Quitar esta página",
      limitNote: "Los perfiles Free tienen {free} enlaces y los Pro {pro} (el sitio web cuenta como uno). Quedan {left}.",
      limitReached: "Su plan permite {limit} enlaces (el sitio web cuenta como uno). Quite uno para añadir otro.",
      badUrl: "Revise la dirección de la página {n}.",
      noName: "Ponga un nombre a la página {n}.",
      socialsTitle: "Enlaces a redes sociales",
      socialsHint: "Pegue la dirección de cada perfil. Aparecen como botones en su perfil público.",
      socialInvalid: "Esta no es una dirección de {label}.",
    },
    images: {
      title: "Logotipo y portada",
      hint: "JPG, PNG, WebP o GIF de hasta 10 MB. Después de elegirla, arrastre y amplíe para encuadrarla.",
      logo: "Logotipo",
      cover: "Imagen de portada",
      choose: "Elegir imagen",
      change: "Cambiar",
      reposition: "Reencuadrar",
      remove: "Quitar",
      none: "Aún no hay imagen",
      cropCover: "Encuadre su portada",
      cropLogo: "Encuadre su logotipo",
      cropHelp: "Arrastre la imagen para moverla y use el control para ampliarla. Con el teclado: las flechas la mueven, + y - amplían.",
      frame: "Marco de la imagen: las flechas mueven la imagen, + y - amplían",
      zoom: "Zoom",
      zoomIn: "Ampliar",
      zoomOut: "Reducir",
      phone: "Visible en móviles",
      reset: "Restablecer",
      save: "Guardar",
      cancel: "Cancelar",
      saving: "Guardando...",
      saved: "Imagen guardada.",
      removed: "Imagen quitada.",
      bad: "Elija una imagen JPG, PNG, WebP o GIF de hasta 10 MB.",
      failed: "No se ha podido guardar la imagen. Inténtelo de nuevo.",
    },
    join: {
      eyebrow: "RepGet Network",
      title: "Su negocio merece ser descubierto.",
      body: "Consiga su propio perfil público de empresa, aumente su visibilidad y conecte con nuevas oportunidades.",
      urlDomain: "repget.com/",
      urlHandle: "@sunegocio",
      cta: "Crear mi perfil gratuito",
      free: "Gratis. Sin suscripción.",
      member: "¿Ya es miembro?",
      signIn: "Iniciar sesión",
    },
    mobile: { label: "Red", feed: "Inicio", explore: "Explorar", join: "Únase gratis", search: "Buscar", signIn: "Entrar" },
    comments: { own: "No puede votar su propio comentario", count: "{n} votos", countOne: "1 voto" },
    dofollow: { team: "Dofollow. Los perfiles propios de RepGet siempre enlazan con dofollow." },
  },
  fr: {
    photos: {
      add: "Ajouter des photos",
      drop: "Déposez les photos ici",
      count: "{n}/{max} photos",
      tooMany: "Une publication peut contenir 1 photo.|Une publication peut contenir jusqu'à {max} photos.",
      invalid: "Choisissez des images JPG, PNG, WebP ou HEIC de 20 Mo maximum chacune.",
      noMix: "Une publication contient des photos ou une vidéo, pas les deux.",
      unreadable: "Cette photo n'a pas pu être lue. Essayez-en une autre.",
      alt: "Texte alternatif (facultatif)",
      altPlaceholder: "Décrivez la photo pour les personnes qui ne peuvent pas la voir",
      photoN: "Photo {n} sur {total}",
      moveEarlier: "Avancer la photo {n}",
      moveLater: "Reculer la photo {n}",
      remove: "Retirer la photo {n}",
      uploading: "Envoi {percent} %",
      failed: "Échec de l'envoi",
      retry: "Réessayer",
      reorderHint: "Faites glisser les photos pour changer leur ordre.",
    },
    gallery: { label: "Photos", open: "Ouvrir la photo {n} sur {total}", more: "{n} photos de plus", close: "Fermer", previous: "Photo précédente", next: "Photo suivante", counter: "{n} / {total}", photo: "Photo {n}" },
    links: {
      tabPages: "Pages du site",
      tabSocials: "Réseaux sociaux",
      pagesTitle: "Pages web supplémentaires",
      pagesHint: "Collez une ou plusieurs adresses (une par ligne aussi). Le nom de la page est déduit de l'adresse ; vous pouvez le modifier.",
      pageName: "Nom de la page",
      pageNamePh: "Nos services",
      pageUrl: "Adresse de la page",
      pageUrlPh: "https://votresite.com/page",
      add: "Ajouter une page",
      remove: "Retirer cette page",
      limitNote: "Les profils Free ont {free} liens, les profils Pro {pro} (le site web compte pour un). Il en reste {left}.",
      limitReached: "Votre offre permet {limit} liens (le site web compte pour un). Retirez-en un pour en ajouter un autre.",
      badUrl: "Vérifiez l'adresse de la page {n}.",
      noName: "Donnez un nom à la page {n}.",
      socialsTitle: "Liens vers les réseaux sociaux",
      socialsHint: "Collez l'adresse de chaque profil. Ils apparaissent comme des boutons sur votre profil public.",
      socialInvalid: "Ce n'est pas une adresse {label}.",
    },
    images: {
      title: "Logo et couverture",
      hint: "JPG, PNG, WebP ou GIF jusqu'à 10 Mo. Après le choix, faites glisser et zoomez pour la cadrer.",
      logo: "Logo",
      cover: "Image de couverture",
      choose: "Choisir une image",
      change: "Changer",
      reposition: "Recadrer",
      remove: "Retirer",
      none: "Pas encore d'image",
      cropCover: "Cadrez votre couverture",
      cropLogo: "Cadrez votre logo",
      cropHelp: "Faites glisser l'image pour la déplacer et utilisez le curseur pour zoomer. Au clavier : les flèches la déplacent, + et - zooment.",
      frame: "Cadre de l'image : les flèches déplacent l'image, + et - zooment",
      zoom: "Zoom",
      zoomIn: "Zoomer",
      zoomOut: "Dézoomer",
      phone: "Visible sur mobile",
      reset: "Réinitialiser",
      save: "Enregistrer",
      cancel: "Annuler",
      saving: "Enregistrement...",
      saved: "Image enregistrée.",
      removed: "Image retirée.",
      bad: "Choisissez une image JPG, PNG, WebP ou GIF de 10 Mo maximum.",
      failed: "L'image n'a pas pu être enregistrée. Veuillez réessayer.",
    },
    join: {
      eyebrow: "RepGet Network",
      title: "Votre entreprise mérite d'être découverte.",
      body: "Obtenez votre propre profil public d'entreprise, gagnez en visibilité et saisissez de nouvelles opportunités.",
      urlDomain: "repget.com/",
      urlHandle: "@votreentreprise",
      cta: "Créer mon profil gratuit",
      free: "Gratuit. Sans abonnement.",
      member: "Déjà membre ?",
      signIn: "Se connecter",
    },
    mobile: { label: "Réseau", feed: "Fil", explore: "Explorer", join: "Rejoindre", search: "Rechercher", signIn: "Connexion" },
    comments: { own: "Vous ne pouvez pas voter pour votre propre commentaire", count: "{n} votes", countOne: "1 vote" },
    dofollow: { team: "Dofollow. Les profils de RepGet renvoient toujours en dofollow." },
  },
  it: {
    photos: {
      add: "Aggiungi foto",
      drop: "Rilasci qui le foto",
      count: "{n}/{max} foto",
      tooMany: "Un post può avere 1 foto.|Un post può avere fino a {max} foto.",
      invalid: "Scelga immagini JPG, PNG, WebP o HEIC fino a 20 MB ciascuna.",
      noMix: "Un post contiene foto oppure un video, non entrambi.",
      unreadable: "Non è stato possibile leggere questa foto. Ne provi un'altra.",
      alt: "Testo alternativo (facoltativo)",
      altPlaceholder: "Descriva la foto per chi non può vederla",
      photoN: "Foto {n} di {total}",
      moveEarlier: "Sposta prima la foto {n}",
      moveLater: "Sposta dopo la foto {n}",
      remove: "Rimuovi la foto {n}",
      uploading: "Caricamento {percent}%",
      failed: "Caricamento non riuscito",
      retry: "Riprova",
      reorderHint: "Trascini le foto per cambiarne l'ordine.",
    },
    gallery: { label: "Foto", open: "Apri la foto {n} di {total}", more: "Altre {n} foto", close: "Chiudi", previous: "Foto precedente", next: "Foto successiva", counter: "{n} / {total}", photo: "Foto {n}" },
    links: {
      tabPages: "Pagine del sito",
      tabSocials: "Social network",
      pagesTitle: "Pagine web aggiuntive",
      pagesHint: "Incolli uno o più indirizzi (anche uno per riga). Il nome della pagina viene ricavato dall'indirizzo; può modificarlo.",
      pageName: "Nome della pagina",
      pageNamePh: "I nostri servizi",
      pageUrl: "Indirizzo della pagina",
      pageUrlPh: "https://ilsuosito.com/pagina",
      add: "Aggiungi una pagina",
      remove: "Rimuovi questa pagina",
      limitNote: "I profili Free hanno {free} link, i profili Pro {pro} (il sito conta come uno). Ne restano {left}.",
      limitReached: "Il suo piano consente {limit} link (il sito conta come uno). Ne rimuova uno per aggiungerne un altro.",
      badUrl: "Controlli l'indirizzo della pagina {n}.",
      noName: "Dia un nome alla pagina {n}.",
      socialsTitle: "Link ai social network",
      socialsHint: "Incolli l'indirizzo di ogni profilo. Compaiono come pulsanti sul suo profilo pubblico.",
      socialInvalid: "Questo non è un indirizzo {label}.",
    },
    images: {
      title: "Logo e copertina",
      hint: "JPG, PNG, WebP o GIF fino a 10 MB. Dopo la scelta, trascini e usi lo zoom per inquadrarla.",
      logo: "Logo",
      cover: "Immagine di copertina",
      choose: "Scegli immagine",
      change: "Cambia",
      reposition: "Riposiziona",
      remove: "Rimuovi",
      none: "Nessuna immagine",
      cropCover: "Inquadri la copertina",
      cropLogo: "Inquadri il logo",
      cropHelp: "Trascini l'immagine per spostarla e usi il cursore per lo zoom. Da tastiera: le frecce la spostano, + e - regolano lo zoom.",
      frame: "Cornice dell'immagine: le frecce spostano l'immagine, + e - regolano lo zoom",
      zoom: "Zoom",
      zoomIn: "Ingrandisci",
      zoomOut: "Riduci",
      phone: "Visibile da telefono",
      reset: "Ripristina",
      save: "Salva",
      cancel: "Annulla",
      saving: "Salvataggio...",
      saved: "Immagine salvata.",
      removed: "Immagine rimossa.",
      bad: "Scelga un'immagine JPG, PNG, WebP o GIF fino a 10 MB.",
      failed: "Non è stato possibile salvare l'immagine. Riprovi.",
    },
    join: {
      eyebrow: "RepGet Network",
      title: "La sua attività merita di essere scoperta.",
      body: "Ottenga il suo profilo aziendale pubblico, aumenti la sua visibilità e si apra a nuove opportunità.",
      urlDomain: "repget.com/",
      urlHandle: "@lasuaattivita",
      cta: "Crea il mio profilo gratuito",
      free: "Gratis. Nessun abbonamento richiesto.",
      member: "È già membro?",
      signIn: "Accedi",
    },
    mobile: { label: "Network", feed: "Feed", explore: "Esplora", join: "Iscriviti", search: "Cerca", signIn: "Accedi" },
    comments: { own: "Non può votare il suo commento", count: "{n} voti", countOne: "1 voto" },
    dofollow: { team: "Dofollow. I profili di RepGet hanno sempre link dofollow." },
  },
  de: {
    photos: {
      add: "Fotos hinzufügen",
      drop: "Fotos hier ablegen",
      count: "{n}/{max} Fotos",
      tooMany: "Ein Beitrag kann 1 Foto haben.|Ein Beitrag kann bis zu {max} Fotos haben.",
      invalid: "Wählen Sie JPG-, PNG-, WebP- oder HEIC-Bilder mit jeweils höchstens 20 MB.",
      noMix: "Ein Beitrag hat Fotos oder ein Video, nicht beides.",
      unreadable: "Dieses Foto konnte nicht gelesen werden. Versuchen Sie ein anderes.",
      alt: "Alternativtext (optional)",
      altPlaceholder: "Beschreiben Sie das Foto für Menschen, die es nicht sehen können",
      photoN: "Foto {n} von {total}",
      moveEarlier: "Foto {n} nach vorne",
      moveLater: "Foto {n} nach hinten",
      remove: "Foto {n} entfernen",
      uploading: "Hochladen {percent} %",
      failed: "Hochladen fehlgeschlagen",
      retry: "Erneut versuchen",
      reorderHint: "Ziehen Sie die Fotos, um ihre Reihenfolge zu ändern.",
    },
    gallery: { label: "Fotos", open: "Foto {n} von {total} öffnen", more: "{n} weitere Fotos", close: "Schließen", previous: "Vorheriges Foto", next: "Nächstes Foto", counter: "{n} / {total}", photo: "Foto {n}" },
    links: {
      tabPages: "Webseiten",
      tabSocials: "Soziale Netzwerke",
      pagesTitle: "Weitere Webseiten",
      pagesHint: "Fügen Sie eine oder mehrere Adressen ein (auch eine pro Zeile). Der Seitenname wird aus der Adresse übernommen; Sie können ihn ändern.",
      pageName: "Seitenname",
      pageNamePh: "Unsere Leistungen",
      pageUrl: "Seitenadresse",
      pageUrlPh: "https://ihrewebsite.de/seite",
      add: "Seite hinzufügen",
      remove: "Diese Seite entfernen",
      limitNote: "Free-Profile haben {free} Links, Pro-Profile {pro} (die Website zählt als einer). Noch {left}.",
      limitReached: "Ihr Tarif erlaubt {limit} Links (die Website zählt als einer). Entfernen Sie einen, um einen weiteren hinzuzufügen.",
      badUrl: "Prüfen Sie die Adresse von Seite {n}.",
      noName: "Geben Sie Seite {n} einen Namen.",
      socialsTitle: "Links zu sozialen Netzwerken",
      socialsHint: "Fügen Sie die Adresse jedes Profils ein. Sie erscheinen als Schaltflächen auf Ihrem öffentlichen Profil.",
      socialInvalid: "Das ist keine {label}-Adresse.",
    },
    images: {
      title: "Logo und Titelbild",
      hint: "JPG, PNG, WebP oder GIF bis 10 MB. Nach der Auswahl ziehen und zoomen Sie, um den Ausschnitt zu wählen.",
      logo: "Logo",
      cover: "Titelbild",
      choose: "Bild auswählen",
      change: "Ändern",
      reposition: "Ausschnitt ändern",
      remove: "Entfernen",
      none: "Noch kein Bild",
      cropCover: "Titelbild ausrichten",
      cropLogo: "Logo ausrichten",
      cropHelp: "Ziehen Sie das Bild, um es zu verschieben, und zoomen Sie mit dem Regler. Mit der Tastatur: Pfeiltasten verschieben, + und - zoomen.",
      frame: "Bildrahmen: Pfeiltasten verschieben das Bild, + und - zoomen",
      zoom: "Zoom",
      zoomIn: "Vergrößern",
      zoomOut: "Verkleinern",
      phone: "Auf dem Handy sichtbar",
      reset: "Zurücksetzen",
      save: "Speichern",
      cancel: "Abbrechen",
      saving: "Wird gespeichert...",
      saved: "Bild gespeichert.",
      removed: "Bild entfernt.",
      bad: "Wählen Sie ein JPG-, PNG-, WebP- oder GIF-Bild bis 10 MB.",
      failed: "Das Bild konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.",
    },
    join: {
      eyebrow: "RepGet Network",
      title: "Ihr Unternehmen verdient es, entdeckt zu werden.",
      body: "Erhalten Sie Ihr eigenes öffentliches Unternehmensprofil, steigern Sie Ihre Sichtbarkeit und finden Sie neue Möglichkeiten.",
      urlDomain: "repget.com/",
      urlHandle: "@ihrunternehmen",
      cta: "Mein kostenloses Profil erstellen",
      free: "Kostenlos. Kein Abo erforderlich.",
      member: "Bereits Mitglied?",
      signIn: "Anmelden",
    },
    mobile: { label: "Netzwerk", feed: "Feed", explore: "Entdecken", join: "Beitreten", search: "Suchen", signIn: "Anmelden" },
    comments: { own: "Sie können Ihren eigenen Kommentar nicht positiv bewerten", count: "{n} Upvotes", countOne: "1 Upvote" },
    dofollow: { team: "Dofollow. RepGets eigene Profile verlinken immer mit dofollow." },
  },
  ro: {
    photos: {
      add: "Adăugați fotografii",
      drop: "Plasați fotografiile aici",
      count: "{n}/{max} fotografii",
      tooMany: "O postare poate avea o singură fotografie.|O postare poate avea cel mult {max} fotografii.|O postare poate avea cel mult {max} de fotografii.",
      invalid: "Alegeți imagini JPG, PNG, WebP sau HEIC de cel mult 20 MB fiecare.",
      noMix: "O postare are fotografii sau un videoclip, nu ambele.",
      unreadable: "Această fotografie nu a putut fi citită. Încercați alta.",
      alt: "Text alternativ (opțional)",
      altPlaceholder: "Descrieți fotografia pentru cei care nu o pot vedea",
      photoN: "Fotografia {n} din {total}",
      moveEarlier: "Mutați fotografia {n} mai devreme",
      moveLater: "Mutați fotografia {n} mai târziu",
      remove: "Eliminați fotografia {n}",
      uploading: "Se încarcă {percent}%",
      failed: "Încărcarea a eșuat",
      retry: "Încercați din nou",
      reorderHint: "Trageți fotografiile pentru a le schimba ordinea.",
    },
    gallery: { label: "Fotografii", open: "Deschideți fotografia {n} din {total}", more: "Încă {n} fotografii", close: "Închideți", previous: "Fotografia anterioară", next: "Fotografia următoare", counter: "{n} / {total}", photo: "Fotografia {n}" },
    links: {
      tabPages: "Pagini web",
      tabSocials: "Rețele sociale",
      pagesTitle: "Pagini web suplimentare",
      pagesHint: "Lipiți una sau mai multe adrese (și câte una pe rând). Numele paginii se completează din adresă; îl puteți schimba.",
      pageName: "Numele paginii",
      pageNamePh: "Serviciile noastre",
      pageUrl: "Adresa paginii",
      pageUrlPh: "https://site-ul-dvs.ro/pagina",
      add: "Adăugați o pagină",
      remove: "Eliminați această pagină",
      limitNote: "Profilurile Free au {free} linkuri, cele Pro {pro} (site-ul contează ca unul). Mai rămân {left}.",
      limitReached: "Planul dvs. permite {limit} linkuri (site-ul contează ca unul). Eliminați unul pentru a adăuga altul.",
      badUrl: "Verificați adresa paginii {n}.",
      noName: "Dați un nume paginii {n}.",
      socialsTitle: "Linkuri către rețele sociale",
      socialsHint: "Lipiți adresa fiecărui profil. Apar ca butoane pe profilul dvs. public.",
      socialInvalid: "Aceasta nu este o adresă {label}.",
    },
    images: {
      title: "Logo și copertă",
      hint: "JPG, PNG, WebP sau GIF de cel mult 10 MB. După alegere, trageți și măriți pentru a o încadra.",
      logo: "Logo",
      cover: "Imagine de copertă",
      choose: "Alegeți imaginea",
      change: "Schimbați",
      reposition: "Repoziționați",
      remove: "Eliminați",
      none: "Încă nu există imagine",
      cropCover: "Încadrați coperta",
      cropLogo: "Încadrați logo-ul",
      cropHelp: "Trageți imaginea pentru a o muta și folosiți cursorul pentru zoom. De la tastatură: săgețile o mută, + și - fac zoom.",
      frame: "Cadrul imaginii: săgețile mută imaginea, + și - fac zoom",
      zoom: "Zoom",
      zoomIn: "Măriți",
      zoomOut: "Micșorați",
      phone: "Vizibil pe telefon",
      reset: "Resetați",
      save: "Salvați",
      cancel: "Anulați",
      saving: "Se salvează...",
      saved: "Imagine salvată.",
      removed: "Imagine eliminată.",
      bad: "Alegeți o imagine JPG, PNG, WebP sau GIF de cel mult 10 MB.",
      failed: "Imaginea nu a putut fi salvată. Încercați din nou.",
    },
    join: {
      eyebrow: "RepGet Network",
      title: "Afacerea dvs. merită să fie descoperită.",
      body: "Obțineți propriul profil public de afacere, creșteți-vă vizibilitatea și conectați-vă la noi oportunități.",
      urlDomain: "repget.com/",
      urlHandle: "@afacereadvs",
      cta: "Creați-mi profilul gratuit",
      free: "Gratuit. Fără abonament.",
      member: "Sunteți deja membru?",
      signIn: "Conectați-vă",
    },
    mobile: { label: "Rețea", feed: "Flux", explore: "Explorați", join: "Înscriere", search: "Căutare", signIn: "Conectare" },
    comments: { own: "Nu vă puteți vota propriul comentariu", count: "{n} voturi", countOne: "1 vot" },
    dofollow: { team: "Dofollow. Profilurile RepGet au întotdeauna linkuri dofollow." },
  },
};
