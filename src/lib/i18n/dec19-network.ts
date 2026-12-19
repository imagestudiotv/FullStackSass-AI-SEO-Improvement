import type { Locale } from "./config";

/**
 * The Network's words of the 19 December 2026 ticket: choosing several
 * photos at once, and a video's cover. Browser-safe. Formal address and
 * simple words, as the rest of the Network. "one|many" (Romanian
 * "one|few|other") templates are read by plural() (format.ts).
 */
export type Dec19NetworkCopy = {
  photos: {
    /** The field's name when a post may carry several photos. */
    label: string;
    several: string;
    /** For a computer with a mouse only (hidden on phones). */
    severalKeys: string;
    /** Said before the limit ("A post can have up to 10 photos."). */
    leftOut: string;
  };
  cover: {
    title: string;
    hint: string;
    moment: string;
    upload: string;
    reset: string;
    automatic: string;
    chosenMoment: string;
    chosenPicture: string;
    alt: string;
    /** The browser cannot draw the video. */
    noFrame: string;
    failed: string;
  };
};

export const DEC19_NETWORK_COPY: Record<Locale, Dec19NetworkCopy> = {
  en: {
    photos: {
      label: "Select photos",
      several: "You can choose several photos at once.",
      severalKeys: "Hold Ctrl (⌘ on a Mac) while you click them, or drop or paste them here.",
      leftOut: "1 photo was not added.|{n} photos were not added.",
    },
    cover: {
      title: "Video cover",
      hint: "The picture people see before they play the video. Move the slider to a moment you like, or upload your own picture.",
      moment: "Moment of the video",
      upload: "Upload a picture",
      reset: "Use the automatic cover",
      automatic: "Automatic cover",
      chosenMoment: "Cover from the video",
      chosenPicture: "Your own picture",
      alt: "The cover of the video",
      noFrame: "This browser cannot take a picture from the video. Please upload a picture as the cover.",
      failed: "The cover could not be saved. Please try again.",
    },
  },
  es: {
    photos: {
      label: "Elija las fotos",
      several: "Puede elegir varias fotos a la vez.",
      severalKeys: "Mantenga pulsada la tecla Ctrl (⌘ en un Mac) mientras hace clic en ellas, o arrástrelas o péguelas aquí.",
      leftOut: "No se ha añadido 1 foto.|No se han añadido {n} fotos.",
    },
    cover: {
      title: "Portada del vídeo",
      hint: "La imagen que se ve antes de reproducir el vídeo. Mueva el control hasta el momento que le guste o suba su propia imagen.",
      moment: "Momento del vídeo",
      upload: "Subir una imagen",
      reset: "Usar la portada automática",
      automatic: "Portada automática",
      chosenMoment: "Portada tomada del vídeo",
      chosenPicture: "Su propia imagen",
      alt: "La portada del vídeo",
      noFrame: "Este navegador no puede tomar una imagen del vídeo. Suba una imagen como portada.",
      failed: "No se ha podido guardar la portada. Inténtelo de nuevo.",
    },
  },
  fr: {
    photos: {
      label: "Choisissez des photos",
      several: "Vous pouvez choisir plusieurs photos à la fois.",
      severalKeys: "Maintenez la touche Ctrl (⌘ sur un Mac) en cliquant dessus, ou déposez-les ou collez-les ici.",
      leftOut: "1 photo n’a pas été ajoutée.|{n} photos n’ont pas été ajoutées.",
    },
    cover: {
      title: "Couverture de la vidéo",
      hint: "L’image que l’on voit avant de lancer la vidéo. Déplacez le curseur jusqu’au moment qui vous plaît ou importez votre propre image.",
      moment: "Moment de la vidéo",
      upload: "Importer une image",
      reset: "Utiliser la couverture automatique",
      automatic: "Couverture automatique",
      chosenMoment: "Couverture tirée de la vidéo",
      chosenPicture: "Votre propre image",
      alt: "La couverture de la vidéo",
      noFrame: "Ce navigateur ne peut pas prendre une image de la vidéo. Importez une image comme couverture.",
      failed: "La couverture n’a pas pu être enregistrée. Réessayez.",
    },
  },
  it: {
    photos: {
      label: "Scelga le foto",
      several: "Può scegliere più foto insieme.",
      severalKeys: "Tenga premuto Ctrl (⌘ su Mac) mentre fa clic sulle foto, oppure le trascini o le incolli qui.",
      leftOut: "1 foto non è stata aggiunta.|{n} foto non sono state aggiunte.",
    },
    cover: {
      title: "Copertina del video",
      hint: "L’immagine che si vede prima di avviare il video. Sposti il cursore sul momento che preferisce o carichi una Sua immagine.",
      moment: "Momento del video",
      upload: "Carica un’immagine",
      reset: "Usa la copertina automatica",
      automatic: "Copertina automatica",
      chosenMoment: "Copertina presa dal video",
      chosenPicture: "La Sua immagine",
      alt: "La copertina del video",
      noFrame: "Questo browser non riesce a prendere un’immagine dal video. Carichi un’immagine come copertina.",
      failed: "Non è stato possibile salvare la copertina. Riprovi.",
    },
  },
  de: {
    photos: {
      label: "Fotos auswählen",
      several: "Sie können mehrere Fotos auf einmal wählen.",
      severalKeys: "Halten Sie beim Anklicken die Strg-Taste (⌘ am Mac) gedrückt, oder ziehen Sie die Fotos hierher oder fügen Sie sie hier ein.",
      leftOut: "1 Foto wurde nicht hinzugefügt.|{n} Fotos wurden nicht hinzugefügt.",
    },
    cover: {
      title: "Titelbild des Videos",
      hint: "Das Bild, das man vor dem Abspielen sieht. Schieben Sie den Regler zu einem Moment, der Ihnen gefällt, oder laden Sie ein eigenes Bild hoch.",
      moment: "Moment im Video",
      upload: "Bild hochladen",
      reset: "Automatisches Titelbild verwenden",
      automatic: "Automatisches Titelbild",
      chosenMoment: "Titelbild aus dem Video",
      chosenPicture: "Ihr eigenes Bild",
      alt: "Das Titelbild des Videos",
      noFrame: "Dieser Browser kann kein Bild aus dem Video nehmen. Bitte laden Sie ein Bild als Titelbild hoch.",
      failed: "Das Titelbild konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.",
    },
  },
  ro: {
    photos: {
      label: "Alegeți fotografiile",
      several: "Puteți alege mai multe fotografii deodată.",
      severalKeys: "Țineți apăsată tasta Ctrl (⌘ pe Mac) în timp ce faceți clic pe ele sau trageți-le ori lipiți-le aici.",
      leftOut: "O fotografie nu a fost adăugată.|{n} fotografii nu au fost adăugate.|{n} de fotografii nu au fost adăugate.",
    },
    cover: {
      title: "Coperta videoclipului",
      hint: "Imaginea care se vede înainte de pornirea videoclipului. Mutați cursorul la momentul care vă place sau încărcați propria imagine.",
      moment: "Momentul din videoclip",
      upload: "Încărcați o imagine",
      reset: "Folosiți coperta automată",
      automatic: "Copertă automată",
      chosenMoment: "Copertă luată din videoclip",
      chosenPicture: "Imaginea dumneavoastră",
      alt: "Coperta videoclipului",
      noFrame: "Acest browser nu poate lua o imagine din videoclip. Încărcați o imagine drept copertă.",
      failed: "Coperta nu a putut fi salvată. Încercați din nou.",
    },
  },
};
