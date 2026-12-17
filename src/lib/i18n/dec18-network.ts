import type { Locale } from "@/lib/i18n/config";

/**
 * The words of the 18 Dec 2026 ticket, formal address:
 *  - DEC18_NETWORK_COPY: one account with several Network profiles (the post
 *    menu and Delete naming the author, "Commenting as", the line on one's
 *    other profiles' pages);
 *  - DEC18_BLOG_COPY: replies and "Commenting as" in the blog's comments
 *    (COMMENTS_COPY[locale].thread, lib/i18n/blog-engagement.ts).
 * Placeholder: {name}, a business or a person.
 */
export type Dec18NetworkCopy = {
  post: { edit: string; delete: string; author: string };
  comments: { as: string; choose: string; delete: string };
  feedback: { delete: string };
  profile: { yours: string; actAs: string };
};

export type Dec18BlogCopy = {
  as: string;
  /** The chooser's label for screen readers. */
  choose: string;
  reply: string;
  replyTo: string;
  postReply: string;
  /** In place of a removed comment that has replies. */
  removed: string;
  errors: { profile: string; parent: string };
};

export const DEC18_NETWORK_COPY: Record<Locale, Dec18NetworkCopy> = {
  en: {
    post: { edit: "Edit post by {name}", delete: "Delete post by {name}", author: "This post is by {name}." },
    comments: { as: "Commenting as", choose: "Choose the profile that comments", delete: "Delete comment by {name}" },
    feedback: { delete: "Delete feedback by {name}" },
    profile: { yours: "This is one of your profiles. To edit it, act as {name}.", actAs: "Act as {name}" },
  },
  es: {
    post: { edit: "Editar la publicación de {name}", delete: "Eliminar la publicación de {name}", author: "Esta publicación es de {name}." },
    comments: { as: "Comenta como", choose: "Elija el perfil que comenta", delete: "Eliminar el comentario de {name}" },
    feedback: { delete: "Eliminar la opinión de {name}" },
    profile: { yours: "Este es uno de sus perfiles. Para editarlo, actúe como {name}.", actAs: "Actuar como {name}" },
  },
  fr: {
    post: { edit: "Modifier la publication de {name}", delete: "Supprimer la publication de {name}", author: "Cette publication est de {name}." },
    comments: { as: "Vous commentez en tant que", choose: "Choisissez le profil qui commente", delete: "Supprimer le commentaire de {name}" },
    feedback: { delete: "Supprimer l'avis de {name}" },
    profile: { yours: "C'est l'un de vos profils. Pour le modifier, agissez en tant que {name}.", actAs: "Agir en tant que {name}" },
  },
  it: {
    post: { edit: "Modifica il post di {name}", delete: "Elimina il post di {name}", author: "Questo post è di {name}." },
    comments: { as: "Commenta come", choose: "Scelga il profilo che commenta", delete: "Elimina il commento di {name}" },
    feedback: { delete: "Elimina il feedback di {name}" },
    profile: { yours: "Questo è uno dei Suoi profili. Per modificarlo, agisca come {name}.", actAs: "Agisci come {name}" },
  },
  de: {
    post: { edit: "Beitrag von {name} bearbeiten", delete: "Beitrag von {name} löschen", author: "Dieser Beitrag ist von {name}." },
    comments: { as: "Sie kommentieren als", choose: "Wählen Sie das Profil, das kommentiert", delete: "Kommentar von {name} löschen" },
    feedback: { delete: "Feedback von {name} löschen" },
    profile: { yours: "Dies ist eines Ihrer Profile. Um es zu bearbeiten, handeln Sie als {name}.", actAs: "Als {name} handeln" },
  },
  ro: {
    post: { edit: "Editați postarea de la {name}", delete: "Ștergeți postarea de la {name}", author: "Această postare este de la {name}." },
    comments: { as: "Comentați ca", choose: "Alegeți profilul care comentează", delete: "Ștergeți comentariul de la {name}" },
    feedback: { delete: "Ștergeți feedbackul de la {name}" },
    profile: { yours: "Acesta este unul dintre profilurile dumneavoastră. Pentru a-l edita, acționați ca {name}.", actAs: "Acționați ca {name}" },
  },
};

export const DEC18_BLOG_COPY: Record<Locale, Dec18BlogCopy> = {
  en: {
    as: "Commenting as",
    choose: "Choose who comments",
    reply: "Reply",
    replyTo: "Reply to {name}…",
    postReply: "Post reply",
    removed: "This comment was removed.",
    errors: { profile: "You cannot comment as this profile. Please choose another one.", parent: "The comment you are replying to is no longer there." },
  },
  es: {
    as: "Comenta como",
    choose: "Elija quién comenta",
    reply: "Responder",
    replyTo: "Responder a {name}…",
    postReply: "Publicar respuesta",
    removed: "Este comentario se ha retirado.",
    errors: { profile: "No puede comentar como este perfil. Elija otro.", parent: "El comentario al que responde ya no está disponible." },
  },
  fr: {
    as: "Vous commentez en tant que",
    choose: "Choisissez qui commente",
    reply: "Répondre",
    replyTo: "Répondre à {name}…",
    postReply: "Publier la réponse",
    removed: "Ce commentaire a été retiré.",
    errors: { profile: "Vous ne pouvez pas commenter avec ce profil. Veuillez en choisir un autre.", parent: "Le commentaire auquel vous répondez n'est plus disponible." },
  },
  it: {
    as: "Commenta come",
    choose: "Scelga chi commenta",
    reply: "Rispondi",
    replyTo: "Risponda a {name}…",
    postReply: "Pubblica risposta",
    removed: "Questo commento è stato rimosso.",
    errors: { profile: "Non può commentare con questo profilo. Ne scelga un altro.", parent: "Il commento a cui risponde non è più disponibile." },
  },
  de: {
    as: "Sie kommentieren als",
    choose: "Wählen Sie, wer kommentiert",
    reply: "Antworten",
    replyTo: "{name} antworten…",
    postReply: "Antwort veröffentlichen",
    removed: "Dieser Kommentar wurde entfernt.",
    errors: { profile: "Mit diesem Profil können Sie nicht kommentieren. Bitte wählen Sie ein anderes.", parent: "Der Kommentar, auf den Sie antworten, ist nicht mehr vorhanden." },
  },
  ro: {
    as: "Comentați ca",
    choose: "Alegeți cine comentează",
    reply: "Răspundeți",
    replyTo: "Răspundeți la comentariul de la {name}…",
    postReply: "Publicați răspunsul",
    removed: "Acest comentariu a fost eliminat.",
    errors: { profile: "Nu puteți comenta ca acest profil. Alegeți altul.", parent: "Comentariul la care răspundeți nu mai este disponibil." },
  },
};
