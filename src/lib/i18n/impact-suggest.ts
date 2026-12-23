import type { Locale } from "./config";

/**
 * "Suggest a publication" and "Send feedback" on a public Impact report
 * (Daniel, 23 December 2026), the owner's list of suggestions in the
 * dashboard, and the daily email about new ones (lib/impact/suggest.ts).
 * "one|many" templates are filled with plural() (Romanian: "one|few|other").
 */

export const SUGGEST_ERRORS = ["url", "short_link", "network", "email", "duplicate", "too_many", "busy", "closed", "full", "generic"] as const;
export type SuggestError = (typeof SUGGEST_ERRORS)[number];

export type SuggestCopy = {
  report: {
    suggest: string;
    feedback: string;
    title: string;
    intro: string;
    link: string;
    email: string;
    emailHint: string;
    submit: string;
    sending: string;
    thanks: string;
    another: string;
    close: string;
    feedbackTitle: string;
    feedbackIntro: string;
    errors: Record<SuggestError, string>;
  };
  dashboard: {
    title: string;
    text: string;
    from: string;
    anonymous: string;
    add: string;
    dismiss: string;
  };
  email: {
    subject: string;
    heading: string;
    body: string;
    button: string;
    note: string;
  };
};

const en: SuggestCopy = {
  report: {
    suggest: "Suggest a publication",
    feedback: "Send feedback",
    title: "Suggest a publication",
    intro: "Share a public article or social post. The campaign team will review it before adding it to this report.",
    link: "Publication link",
    email: "Your email (optional)",
    emailHint: "Only if you would like a reply. It is never shown in the report.",
    submit: "Submit for review",
    sending: "Sending…",
    thanks: "Thank you. The campaign team will review it before adding it to this report.",
    another: "Suggest another",
    close: "Close",
    feedbackTitle: "Send feedback",
    feedbackIntro: "An idea, a problem or a question about this report or RepGet Impact. We read every message.",
    errors: {
      url: "Enter the full public address of the article or post, starting with https://.",
      short_link: "This is a short link. Open the post and copy the full address from the browser.",
      network: "RepGet Network posts come into the report by themselves. Suggest a post or article from another website.",
      email: "Check the email address, or leave it empty.",
      duplicate: "This publication is already in the report or waiting for review. Thank you!",
      too_many: "You have sent several suggestions already. Please try again in an hour.",
      busy: "Many suggestions are arriving right now. Please try again in a few minutes.",
      closed: "This report does not take suggestions.",
      full: "This report cannot take more publications.",
      generic: "It was not sent. Please try again.",
    },
  },
  dashboard: {
    title: "Suggested by readers · {count}",
    text: "Links readers sent from the public report. They are in no number and not in the report until you add them.",
    from: "From {email}",
    anonymous: "No email left",
    add: "Add to report",
    dismiss: "Dismiss",
  },
  email: {
    subject: "{count} new suggestion for {project}|{count} new suggestions for {project}",
    heading: "New suggestions for your report",
    body: "Readers of {project} suggested {count} publication.|Readers of {project} suggested {count} publications.",
    button: "Review suggestions",
    note: "Suggestions stay out of the report until you add them. You get this email at most once a day.",
  },
};

const es: SuggestCopy = {
  report: {
    suggest: "Sugerir una publicación",
    feedback: "Enviar comentarios",
    title: "Sugerir una publicación",
    intro: "Comparte un artículo o una publicación en redes que sea pública. El equipo de la campaña la revisará antes de añadirla a este informe.",
    link: "Enlace de la publicación",
    email: "Tu email (opcional)",
    emailHint: "Solo si quieres una respuesta. Nunca se muestra en el informe.",
    submit: "Enviar para revisión",
    sending: "Enviando…",
    thanks: "Gracias. El equipo de la campaña la revisará antes de añadirla a este informe.",
    another: "Sugerir otra",
    close: "Cerrar",
    feedbackTitle: "Enviar comentarios",
    feedbackIntro: "Una idea, un problema o una pregunta sobre este informe o RepGet Impact. Leemos todos los mensajes.",
    errors: {
      url: "Escribe la dirección pública completa del artículo o la publicación, empezando por https://.",
      short_link: "Es un enlace corto. Abre la publicación y copia la dirección completa del navegador.",
      network: "Las publicaciones de RepGet Network entran solas en el informe. Sugiere una publicación o un artículo de otra web.",
      email: "Revisa el email o déjalo vacío.",
      duplicate: "Esta publicación ya está en el informe o pendiente de revisión. ¡Gracias!",
      too_many: "Ya has enviado varias sugerencias. Vuelve a intentarlo dentro de una hora.",
      busy: "Están llegando muchas sugerencias ahora mismo. Vuelve a intentarlo en unos minutos.",
      closed: "Este informe no acepta sugerencias.",
      full: "Este informe no admite más publicaciones.",
      generic: "No se ha enviado. Vuelve a intentarlo.",
    },
  },
  dashboard: {
    title: "Sugeridas por lectores · {count}",
    text: "Enlaces que los lectores enviaron desde el informe público. No cuentan en ninguna cifra ni aparecen en el informe hasta que los añadas.",
    from: "De {email}",
    anonymous: "Sin email",
    add: "Añadir al informe",
    dismiss: "Descartar",
  },
  email: {
    subject: "{count} nueva sugerencia para {project}|{count} nuevas sugerencias para {project}",
    heading: "Nuevas sugerencias para tu informe",
    body: "Los lectores de {project} sugirieron {count} publicación.|Los lectores de {project} sugirieron {count} publicaciones.",
    button: "Revisar sugerencias",
    note: "Las sugerencias no aparecen en el informe hasta que las añadas. Recibes este email como mucho una vez al día.",
  },
};

const fr: SuggestCopy = {
  report: {
    suggest: "Suggérer une publication",
    feedback: "Envoyer un avis",
    title: "Suggérer une publication",
    intro: "Partagez un article ou une publication publique sur les réseaux. L’équipe de la campagne la vérifiera avant de l’ajouter à ce rapport.",
    link: "Lien de la publication",
    email: "Votre e-mail (facultatif)",
    emailHint: "Seulement si vous souhaitez une réponse. Il n’apparaît jamais dans le rapport.",
    submit: "Envoyer pour vérification",
    sending: "Envoi…",
    thanks: "Merci. L’équipe de la campagne la vérifiera avant de l’ajouter à ce rapport.",
    another: "En suggérer une autre",
    close: "Fermer",
    feedbackTitle: "Envoyer un avis",
    feedbackIntro: "Une idée, un problème ou une question sur ce rapport ou sur RepGet Impact. Nous lisons chaque message.",
    errors: {
      url: "Saisissez l’adresse publique complète de l’article ou de la publication, commençant par https://.",
      short_link: "C’est un lien court. Ouvrez la publication et copiez l’adresse complète depuis le navigateur.",
      network: "Les publications de RepGet Network arrivent d’elles-mêmes dans le rapport. Suggérez une publication ou un article d’un autre site.",
      email: "Vérifiez l’adresse e-mail ou laissez-la vide.",
      duplicate: "Cette publication est déjà dans le rapport ou en attente de vérification. Merci !",
      too_many: "Vous avez déjà envoyé plusieurs suggestions. Réessayez dans une heure.",
      busy: "Beaucoup de suggestions arrivent en ce moment. Réessayez dans quelques minutes.",
      closed: "Ce rapport n’accepte pas de suggestions.",
      full: "Ce rapport ne peut plus recevoir de publications.",
      generic: "L’envoi n’a pas abouti. Réessayez.",
    },
  },
  dashboard: {
    title: "Suggérées par des lecteurs · {count}",
    text: "Des liens envoyés par des lecteurs depuis le rapport public. Ils ne comptent dans aucun chiffre et n’apparaissent pas dans le rapport tant que vous ne les ajoutez pas.",
    from: "De {email}",
    anonymous: "Aucun e-mail laissé",
    add: "Ajouter au rapport",
    dismiss: "Écarter",
  },
  email: {
    subject: "{count} nouvelle suggestion pour {project}|{count} nouvelles suggestions pour {project}",
    heading: "Nouvelles suggestions pour votre rapport",
    body: "Des lecteurs de {project} ont suggéré {count} publication.|Des lecteurs de {project} ont suggéré {count} publications.",
    button: "Voir les suggestions",
    note: "Les suggestions restent hors du rapport tant que vous ne les ajoutez pas. Vous recevez cet e-mail au plus une fois par jour.",
  },
};

const it: SuggestCopy = {
  report: {
    suggest: "Suggerisci una pubblicazione",
    feedback: "Invia un feedback",
    title: "Suggerisci una pubblicazione",
    intro: "Condividi un articolo o un post social pubblico. Il team della campagna lo verificherà prima di aggiungerlo a questo report.",
    link: "Link della pubblicazione",
    email: "La tua email (facoltativa)",
    emailHint: "Solo se desideri una risposta. Non viene mai mostrata nel report.",
    submit: "Invia per la verifica",
    sending: "Invio…",
    thanks: "Grazie. Il team della campagna la verificherà prima di aggiungerla a questo report.",
    another: "Suggeriscine un’altra",
    close: "Chiudi",
    feedbackTitle: "Invia un feedback",
    feedbackIntro: "Un’idea, un problema o una domanda su questo report o su RepGet Impact. Leggiamo ogni messaggio.",
    errors: {
      url: "Inserisci l’indirizzo pubblico completo dell’articolo o del post, che inizia con https://.",
      short_link: "È un link breve. Apri il post e copia l’indirizzo completo dal browser.",
      network: "I post di RepGet Network entrano da soli nel report. Suggerisci un post o un articolo di un altro sito.",
      email: "Controlla l’indirizzo email o lascialo vuoto.",
      duplicate: "Questa pubblicazione è già nel report o in attesa di verifica. Grazie!",
      too_many: "Hai già inviato diversi suggerimenti. Riprova tra un’ora.",
      busy: "Stanno arrivando molti suggerimenti in questo momento. Riprova tra qualche minuto.",
      closed: "Questo report non accetta suggerimenti.",
      full: "Questo report non può accogliere altre pubblicazioni.",
      generic: "Non è stato inviato. Riprova.",
    },
  },
  dashboard: {
    title: "Suggerite dai lettori · {count}",
    text: "Link inviati dai lettori dal report pubblico. Non rientrano in nessun numero e non compaiono nel report finché non li aggiungi.",
    from: "Da {email}",
    anonymous: "Nessuna email",
    add: "Aggiungi al report",
    dismiss: "Scarta",
  },
  email: {
    subject: "{count} nuovo suggerimento per {project}|{count} nuovi suggerimenti per {project}",
    heading: "Nuovi suggerimenti per il tuo report",
    body: "I lettori di {project} hanno suggerito {count} pubblicazione.|I lettori di {project} hanno suggerito {count} pubblicazioni.",
    button: "Vedi i suggerimenti",
    note: "I suggerimenti restano fuori dal report finché non li aggiungi. Ricevi questa email al massimo una volta al giorno.",
  },
};

const de: SuggestCopy = {
  report: {
    suggest: "Veröffentlichung vorschlagen",
    feedback: "Feedback senden",
    title: "Veröffentlichung vorschlagen",
    intro: "Teilen Sie einen öffentlichen Artikel oder Social-Media-Beitrag. Das Kampagnenteam prüft ihn, bevor er in diesen Bericht aufgenommen wird.",
    link: "Link zur Veröffentlichung",
    email: "Ihre E-Mail (optional)",
    emailHint: "Nur wenn Sie eine Antwort möchten. Sie wird nie im Bericht gezeigt.",
    submit: "Zur Prüfung senden",
    sending: "Wird gesendet…",
    thanks: "Danke. Das Kampagnenteam prüft den Vorschlag, bevor er in diesen Bericht aufgenommen wird.",
    another: "Weitere vorschlagen",
    close: "Schließen",
    feedbackTitle: "Feedback senden",
    feedbackIntro: "Eine Idee, ein Problem oder eine Frage zu diesem Bericht oder zu RepGet Impact. Wir lesen jede Nachricht.",
    errors: {
      url: "Geben Sie die vollständige öffentliche Adresse des Artikels oder Beitrags ein, beginnend mit https://.",
      short_link: "Das ist ein Kurzlink. Öffnen Sie den Beitrag und kopieren Sie die vollständige Adresse aus dem Browser.",
      network: "Beiträge im RepGet Network kommen von selbst in den Bericht. Schlagen Sie einen Beitrag oder Artikel von einer anderen Website vor.",
      email: "Prüfen Sie die E-Mail-Adresse oder lassen Sie das Feld leer.",
      duplicate: "Diese Veröffentlichung ist schon im Bericht oder wartet auf Prüfung. Danke!",
      too_many: "Sie haben bereits mehrere Vorschläge gesendet. Bitte versuchen Sie es in einer Stunde erneut.",
      busy: "Gerade kommen viele Vorschläge an. Bitte versuchen Sie es in ein paar Minuten erneut.",
      closed: "Dieser Bericht nimmt keine Vorschläge an.",
      full: "Dieser Bericht kann keine weiteren Veröffentlichungen aufnehmen.",
      generic: "Es wurde nicht gesendet. Bitte versuchen Sie es erneut.",
    },
  },
  dashboard: {
    title: "Von Lesern vorgeschlagen · {count}",
    text: "Links, die Leser aus dem öffentlichen Bericht gesendet haben. Sie zählen in keiner Zahl und erscheinen nicht im Bericht, bis Sie sie hinzufügen.",
    from: "Von {email}",
    anonymous: "Keine E-Mail angegeben",
    add: "Zum Bericht hinzufügen",
    dismiss: "Verwerfen",
  },
  email: {
    subject: "{count} neuer Vorschlag für {project}|{count} neue Vorschläge für {project}",
    heading: "Neue Vorschläge für Ihren Bericht",
    body: "Leser von {project} haben {count} Veröffentlichung vorgeschlagen.|Leser von {project} haben {count} Veröffentlichungen vorgeschlagen.",
    button: "Vorschläge ansehen",
    note: "Vorschläge bleiben aus dem Bericht, bis Sie sie hinzufügen. Diese E-Mail erhalten Sie höchstens einmal am Tag.",
  },
};

const ro: SuggestCopy = {
  report: {
    suggest: "Sugerează o publicație",
    feedback: "Trimite feedback",
    title: "Sugerează o publicație",
    intro: "Trimite un articol sau o postare publică de pe rețelele sociale. Echipa campaniei o va verifica înainte să o adauge în acest raport.",
    link: "Linkul publicației",
    email: "Emailul tău (opțional)",
    emailHint: "Doar dacă vrei un răspuns. Nu apare niciodată în raport.",
    submit: "Trimite spre verificare",
    sending: "Se trimite…",
    thanks: "Mulțumim. Echipa campaniei o va verifica înainte să o adauge în acest raport.",
    another: "Sugerează încă una",
    close: "Închide",
    feedbackTitle: "Trimite feedback",
    feedbackIntro: "O idee, o problemă sau o întrebare despre acest raport sau despre RepGet Impact. Citim fiecare mesaj.",
    errors: {
      url: "Scrie adresa publică completă a articolului sau a postării, care începe cu https://.",
      short_link: "Acesta este un link scurt. Deschide postarea și copiază adresa completă din browser.",
      network: "Postările din RepGet Network intră singure în raport. Sugerează o postare sau un articol de pe alt site.",
      email: "Verifică adresa de email sau las-o goală.",
      duplicate: "Această publicație este deja în raport sau așteaptă verificarea. Mulțumim!",
      too_many: "Ai trimis deja mai multe sugestii. Încearcă din nou peste o oră.",
      busy: "Sosesc multe sugestii chiar acum. Încearcă din nou peste câteva minute.",
      closed: "Acest raport nu primește sugestii.",
      full: "Acest raport nu mai poate primi publicații.",
      generic: "Nu s-a trimis. Încearcă din nou.",
    },
  },
  dashboard: {
    title: "Sugerate de cititori · {count}",
    text: "Linkuri trimise de cititori din raportul public. Nu intră în nicio cifră și nu apar în raport până nu le adaugi.",
    from: "De la {email}",
    anonymous: "Fără email",
    add: "Adaugă în raport",
    dismiss: "Respinge",
  },
  email: {
    subject: "{count} sugestie nouă pentru {project}|{count} sugestii noi pentru {project}|{count} de sugestii noi pentru {project}",
    heading: "Sugestii noi pentru raportul tău",
    body: "Cititorii raportului {project} au sugerat {count} publicație.|Cititorii raportului {project} au sugerat {count} publicații.|Cititorii raportului {project} au sugerat {count} de publicații.",
    button: "Vezi sugestiile",
    note: "Sugestiile rămân în afara raportului până le adaugi. Primești acest email cel mult o dată pe zi.",
  },
};

export const SUGGEST_COPY: Record<Locale, SuggestCopy> = { en, es, fr, it, de, ro };
