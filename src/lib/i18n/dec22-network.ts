import type { Locale } from "./config";

/**
 * The Network's words of Daniel's 22 December 2026 ticket. Browser-safe.
 * Formal address and simple words, as the rest of the Network. "one|many"
 * (Romanian "one|few|other") templates are read by plural() (format.ts).
 */
export type Dec22NetworkCopy = {
  edit: {
    /** The server refused an edit after the window ({minutes}). */
    closed: string;
    /** Under "Edit post" in the post's menu ({n} minutes left). */
    left: string;
  };
  mention: {
    /** The suggestions list's name for screen readers. */
    list: string;
    searching: string;
    none: string;
    /** Under the text boxes that take mentions. */
    hint: string;
    /** The notification ({name}: the business that mentioned). */
    notice: string;
    inPost: string;
    inComment: string;
  };
  media: {
    /** The Photo format's field, when several items are allowed. */
    label: string;
    button: string;
    /** {max}: items in all; {videos}: NETWORK_POST_MAX_VIDEOS. */
    hint: string;
    /** The badge on a video's tile and in the feed. */
    video: string;
    uploadingVideo: string;
    /** {max}: NETWORK_POST_MAX_VIDEOS. */
    tooManyVideos: string;
    videoInvalid: string;
    /** The feed's video tile ({n} of {total}). */
    play: string;
    /** The lightbox's name for a video ({n}). */
    videoN: string;
    /** The tray's count ({n} of {max}). */
    count: string;
  };
  tag: {
    /** The post window's field. */
    label: string;
    hint: string;
    search: string;
    /** Remove {name} from the tags (the chip's x). */
    remove: string;
    /** {n}: TAGS_MAX. */
    full: string;
    /** "& {n} more" when more than 3 are tagged. */
    more: string;
    /** The post menu, for a tagged business. */
    removeMine: string;
    removed: string;
    /** The notification ({name}: the author). */
    notice: string;
    noticeText: string;
  };
};

export const DEC22_NETWORK_COPY: Record<Locale, Dec22NetworkCopy> = {
  en: {
    edit: {
      closed: "A post can be edited only in the first {minutes} minutes after it is published.",
      left: "You can edit it for 1 more minute.|You can edit it for {n} more minutes.",
    },
    mention: {
      list: "Businesses to mention",
      searching: "Searching…",
      none: "No business found.",
      hint: "Type @ and a business name to mention it.",
      notice: "{name} mentioned you",
      inPost: "In a post.",
      inComment: "In a comment.",
    },
    media: {
      label: "Select photos or videos",
      button: "Choose photos or videos",
      hint: "Up to {max} photos and videos, of which up to {videos} videos. Photos up to 20 MB (JPG, PNG, WebP or HEIC), videos up to 50 MB (MP4, MOV or WebM).",
      video: "Video",
      uploadingVideo: "Uploading the video…",
      tooManyVideos: "A post can have up to {max} videos.",
      videoInvalid: "Choose an MP4, MOV or WebM video of up to 50 MB.",
      play: "Play video {n} of {total}",
      videoN: "Video {n}",
      count: "{n}/{max} photos and videos",
    },
    tag: {
      label: "Tag businesses",
      hint: "The businesses you tag are shown beside your name and are told.",
      search: "Search a business",
      remove: "Remove {name}",
      full: "You can tag up to {n} businesses.",
      more: "{n} more",
      removeMine: "Remove my tag",
      removed: "Your tag was removed.",
      notice: "{name} tagged you in a post",
      noticeText: "Open the post to see it, or remove your tag from its menu.",
    },
  },
  es: {
    edit: {
      closed: "Una publicación solo se puede editar durante los primeros {minutes} minutos después de publicarla.",
      left: "Puede editarla durante 1 minuto más.|Puede editarla durante {n} minutos más.",
    },
    mention: {
      list: "Negocios para mencionar",
      searching: "Buscando…",
      none: "No se encontró ningún negocio.",
      hint: "Escriba @ y el nombre de un negocio para mencionarlo.",
      notice: "{name} le ha mencionado",
      inPost: "En una publicación.",
      inComment: "En un comentario.",
    },
    media: {
      label: "Seleccione fotos o vídeos",
      button: "Elegir fotos o vídeos",
      hint: "Hasta {max} fotos y vídeos, de ellos hasta {videos} vídeos. Fotos de hasta 20 MB (JPG, PNG, WebP o HEIC), vídeos de hasta 50 MB (MP4, MOV o WebM).",
      video: "Vídeo",
      uploadingVideo: "Subiendo el vídeo…",
      tooManyVideos: "Una publicación puede tener hasta {max} vídeos.",
      videoInvalid: "Elija un vídeo MP4, MOV o WebM de hasta 50 MB.",
      play: "Reproducir el vídeo {n} de {total}",
      videoN: "Vídeo {n}",
      count: "{n}/{max} fotos y vídeos",
    },
    tag: {
      label: "Etiquetar negocios",
      hint: "Los negocios que etiquete aparecen junto a su nombre y reciben un aviso.",
      search: "Busque un negocio",
      remove: "Quitar {name}",
      full: "Puede etiquetar hasta {n} negocios.",
      more: "{n} más",
      removeMine: "Quitar mi etiqueta",
      removed: "Se ha quitado su etiqueta.",
      notice: "{name} le ha etiquetado en una publicación",
      noticeText: "Abra la publicación para verla o quite su etiqueta desde su menú.",
    },
  },
  fr: {
    edit: {
      closed: "Une publication ne peut être modifiée que pendant les {minutes} premières minutes après sa publication.",
      left: "Vous pouvez encore la modifier pendant 1 minute.|Vous pouvez encore la modifier pendant {n} minutes.",
    },
    mention: {
      list: "Entreprises à mentionner",
      searching: "Recherche…",
      none: "Aucune entreprise trouvée.",
      hint: "Tapez @ et le nom d’une entreprise pour la mentionner.",
      notice: "{name} vous a mentionné",
      inPost: "Dans une publication.",
      inComment: "Dans un commentaire.",
    },
    media: {
      label: "Sélectionnez des photos ou des vidéos",
      button: "Choisir des photos ou des vidéos",
      hint: "Jusqu'à {max} photos et vidéos, dont {videos} vidéos au plus. Photos jusqu'à 20 Mo (JPG, PNG, WebP ou HEIC), vidéos jusqu'à 50 Mo (MP4, MOV ou WebM).",
      video: "Vidéo",
      uploadingVideo: "Envoi de la vidéo…",
      tooManyVideos: "Une publication peut contenir jusqu'à {max} vidéos.",
      videoInvalid: "Choisissez une vidéo MP4, MOV ou WebM de 50 Mo au plus.",
      play: "Lire la vidéo {n} sur {total}",
      videoN: "Vidéo {n}",
      count: "{n}/{max} photos et vidéos",
    },
    tag: {
      label: "Identifier des entreprises",
      hint: "Les entreprises que vous identifiez apparaissent à côté de votre nom et sont prévenues.",
      search: "Rechercher une entreprise",
      remove: "Retirer {name}",
      full: "Vous pouvez identifier jusqu’à {n} entreprises.",
      more: "{n} de plus",
      removeMine: "Retirer mon identification",
      removed: "Votre identification a été retirée.",
      notice: "{name} vous a identifié dans une publication",
      noticeText: "Ouvrez la publication pour la voir, ou retirez votre identification depuis son menu.",
    },
  },
  it: {
    edit: {
      closed: "Un post si può modificare solo nei primi {minutes} minuti dopo la pubblicazione.",
      left: "Può modificarlo ancora per 1 minuto.|Può modificarlo ancora per {n} minuti.",
    },
    mention: {
      list: "Attività da menzionare",
      searching: "Ricerca…",
      none: "Nessuna attività trovata.",
      hint: "Scriva @ e il nome di un’attività per menzionarla.",
      notice: "{name} l’ha menzionata",
      inPost: "In un post.",
      inComment: "In un commento.",
    },
    media: {
      label: "Selezioni foto o video",
      button: "Scegli foto o video",
      hint: "Fino a {max} foto e video, di cui al massimo {videos} video. Foto fino a 20 MB (JPG, PNG, WebP o HEIC), video fino a 50 MB (MP4, MOV o WebM).",
      video: "Video",
      uploadingVideo: "Caricamento del video…",
      tooManyVideos: "Un post può avere al massimo {max} video.",
      videoInvalid: "Scelga un video MP4, MOV o WebM fino a 50 MB.",
      play: "Riproduci il video {n} di {total}",
      videoN: "Video {n}",
      count: "{n}/{max} foto e video",
    },
    tag: {
      label: "Tagga attività",
      hint: "Le attività che tagga compaiono accanto al suo nome e ricevono un avviso.",
      search: "Cerchi un’attività",
      remove: "Rimuovi {name}",
      full: "Può taggare fino a {n} attività.",
      more: "altri {n}",
      removeMine: "Rimuovi il mio tag",
      removed: "Il suo tag è stato rimosso.",
      notice: "{name} l’ha taggata in un post",
      noticeText: "Apra il post per vederlo, oppure rimuova il suo tag dal menu del post.",
    },
  },
  de: {
    edit: {
      closed: "Ein Beitrag kann nur in den ersten {minutes} Minuten nach der Veröffentlichung bearbeitet werden.",
      left: "Sie können ihn noch 1 Minute lang bearbeiten.|Sie können ihn noch {n} Minuten lang bearbeiten.",
    },
    mention: {
      list: "Unternehmen zum Erwähnen",
      searching: "Suche…",
      none: "Kein Unternehmen gefunden.",
      hint: "Tippen Sie @ und den Namen eines Unternehmens, um es zu erwähnen.",
      notice: "{name} hat Sie erwähnt",
      inPost: "In einem Beitrag.",
      inComment: "In einem Kommentar.",
    },
    media: {
      label: "Fotos oder Videos auswählen",
      button: "Fotos oder Videos wählen",
      hint: "Bis zu {max} Fotos und Videos, davon höchstens {videos} Videos. Fotos bis 20 MB (JPG, PNG, WebP oder HEIC), Videos bis 50 MB (MP4, MOV oder WebM).",
      video: "Video",
      uploadingVideo: "Das Video wird hochgeladen…",
      tooManyVideos: "Ein Beitrag kann höchstens {max} Videos haben.",
      videoInvalid: "Wählen Sie ein MP4-, MOV- oder WebM-Video bis 50 MB.",
      play: "Video {n} von {total} abspielen",
      videoN: "Video {n}",
      count: "{n}/{max} Fotos und Videos",
    },
    tag: {
      label: "Unternehmen markieren",
      hint: "Die markierten Unternehmen stehen neben Ihrem Namen und werden benachrichtigt.",
      search: "Unternehmen suchen",
      remove: "{name} entfernen",
      full: "Sie können bis zu {n} Unternehmen markieren.",
      more: "{n} weitere",
      removeMine: "Meine Markierung entfernen",
      removed: "Ihre Markierung wurde entfernt.",
      notice: "{name} hat Sie in einem Beitrag markiert",
      noticeText: "Öffnen Sie den Beitrag, um ihn zu sehen, oder entfernen Sie Ihre Markierung über sein Menü.",
    },
  },
  ro: {
    edit: {
      closed: "O postare poate fi modificată doar în primele {minutes} minute după publicare.",
      left: "O mai puteți modifica încă 1 minut.|O mai puteți modifica încă {n} minute.|O mai puteți modifica încă {n} de minute.",
    },
    mention: {
      list: "Afaceri de menționat",
      searching: "Se caută…",
      none: "Nu s-a găsit nicio afacere.",
      hint: "Scrieți @ și numele unei afaceri pentru a o menționa.",
      notice: "{name} v-a menționat",
      inPost: "Într-o postare.",
      inComment: "Într-un comentariu.",
    },
    media: {
      label: "Selectați fotografii sau videoclipuri",
      button: "Alegeți fotografii sau videoclipuri",
      hint: "Până la {max} fotografii și videoclipuri, dintre care cel mult {videos} videoclipuri. Fotografii de până la 20 MB (JPG, PNG, WebP sau HEIC), videoclipuri de până la 50 MB (MP4, MOV sau WebM).",
      video: "Videoclip",
      uploadingVideo: "Se încarcă videoclipul…",
      tooManyVideos: "O postare poate avea cel mult {max} videoclipuri.",
      videoInvalid: "Alegeți un videoclip MP4, MOV sau WebM de cel mult 50 MB.",
      play: "Redați videoclipul {n} din {total}",
      videoN: "Videoclipul {n}",
      count: "{n}/{max} fotografii și videoclipuri",
    },
    tag: {
      label: "Etichetați afaceri",
      hint: "Afacerile pe care le etichetați apar lângă numele dvs. și sunt anunțate.",
      search: "Căutați o afacere",
      remove: "Eliminați {name}",
      full: "Puteți eticheta până la {n} afaceri.",
      more: "încă {n}",
      removeMine: "Eliminați eticheta mea",
      removed: "Eticheta dvs. a fost eliminată.",
      notice: "{name} v-a etichetat într-o postare",
      noticeText: "Deschideți postarea pentru a o vedea sau eliminați eticheta din meniul ei.",
    },
  },
};
