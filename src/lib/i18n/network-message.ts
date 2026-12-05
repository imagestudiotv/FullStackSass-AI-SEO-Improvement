import type { Locale } from "@/lib/i18n/config";

/**
 * The Network's in-place message modal (the design's contactModal and
 * messageQuotaMarkup), used on profiles, Explore cards and post cards
 * (components/network/message-modal.tsx). Small and separate so the
 * client button carries only these words.
 */
export type MessageModalCopy = {
  message: string;
  title: string;
  quota: string;
  freePlan: string;
  paidPlan: string;
  /** A named plan, as the messages page says it: "Pro plan", "Grow plan" (design messageQuotaMarkup "{plan} plan"). */
  planFormat: string;
  resets: string;
  getMore: string;
  label: string;
  placeholder: string;
  send: string;
  limitReached: string;
  upgrade: string;
  sent: string;
  own: string;
  noProfile: string;
  addWebsite: string;
  loading: string;
  openConversation: string;
  cancel: string;
  close: string;
  errors: { recipient: string; self: string; empty: string; too_long: string; limit: string; no_profile: string; generic: string };
};

export const MESSAGE_MODAL_COPY: Record<Locale, MessageModalCopy> = {
  en: {
    message: "Message",
    title: "Message {name}",
    quota: "{remaining} of {limit} messages left today",
    freePlan: "Free plan",
    paidPlan: "Paid plan",
    planFormat: "{plan} plan",
    resets: "Resets at midnight (UTC)",
    getMore: "Get 30/day",
    label: "Your message",
    placeholder: "Introduce yourself and explain why you are getting in touch.",
    send: "Send message",
    limitReached: "You have reached today's limit.",
    upgrade: "Upgrade for 30 messages per day",
    sent: "Message sent",
    own: "This is your own profile.",
    noProfile: "Add a website to get your Network profile first.",
    addWebsite: "Add a website",
    loading: "Loading…",
    openConversation: "Open conversation",
    cancel: "Cancel",
    close: "Close",
    errors: {
      recipient: "This profile cannot receive messages.",
      self: "You cannot message your own profile.",
      empty: "Write a message first.",
      too_long: "Messages can be up to 2000 characters.",
      limit: "You have reached today's limit.",
      no_profile: "Add a website to get your Network profile first.",
      generic: "Something went wrong. Please try again.",
    },
  },
  es: {
    message: "Mensaje",
    title: "Enviar un mensaje a {name}",
    quota: "Le quedan {remaining} de {limit} mensajes hoy",
    freePlan: "Plan Free",
    paidPlan: "Plan de pago",
    planFormat: "Plan {plan}",
    resets: "Se reinicia a medianoche (UTC)",
    getMore: "Obtenga 30/día",
    label: "Su mensaje",
    placeholder: "Preséntese y explique por qué se pone en contacto.",
    send: "Enviar mensaje",
    limitReached: "Ha alcanzado el límite de hoy.",
    upgrade: "Mejore su plan para enviar 30 mensajes al día",
    sent: "Mensaje enviado",
    own: "Este es su propio perfil.",
    noProfile: "Añada primero un sitio web para obtener su perfil en la Network.",
    addWebsite: "Añadir un sitio web",
    loading: "Cargando…",
    openConversation: "Abrir conversación",
    cancel: "Cancelar",
    close: "Cerrar",
    errors: {
      recipient: "Este perfil no puede recibir mensajes.",
      self: "No puede enviarse mensajes a su propio perfil.",
      empty: "Escriba primero un mensaje.",
      too_long: "Los mensajes pueden tener hasta 2000 caracteres.",
      limit: "Ha alcanzado el límite de hoy.",
      no_profile: "Añada primero un sitio web para obtener su perfil en la Network.",
      generic: "Algo ha fallado. Inténtelo de nuevo.",
    },
  },
  fr: {
    message: "Message",
    title: "Envoyer un message à {name}",
    quota: "Il vous reste {remaining} messages sur {limit} aujourd'hui",
    freePlan: "Formule Free",
    paidPlan: "Formule payante",
    planFormat: "Offre {plan}",
    resets: "Remise à zéro à minuit (UTC)",
    getMore: "Passer à 30/jour",
    label: "Votre message",
    placeholder: "Présentez-vous et expliquez pourquoi vous prenez contact.",
    send: "Envoyer le message",
    limitReached: "Vous avez atteint la limite du jour.",
    upgrade: "Passez à une formule supérieure pour 30 messages par jour",
    sent: "Message envoyé",
    own: "Il s'agit de votre propre profil.",
    noProfile: "Ajoutez d'abord un site web pour obtenir votre profil Network.",
    addWebsite: "Ajouter un site web",
    loading: "Chargement…",
    openConversation: "Ouvrir la conversation",
    cancel: "Annuler",
    close: "Fermer",
    errors: {
      recipient: "Ce profil ne peut pas recevoir de messages.",
      self: "Vous ne pouvez pas écrire à votre propre profil.",
      empty: "Écrivez d'abord un message.",
      too_long: "Les messages peuvent compter jusqu'à 2000 caractères.",
      limit: "Vous avez atteint la limite du jour.",
      no_profile: "Ajoutez d'abord un site web pour obtenir votre profil Network.",
      generic: "Une erreur s'est produite. Veuillez réessayer.",
    },
  },
  it: {
    message: "Messaggio",
    title: "Scrivi a {name}",
    quota: "Le restano {remaining} messaggi su {limit} oggi",
    freePlan: "Piano Free",
    paidPlan: "Piano a pagamento",
    planFormat: "Piano {plan}",
    resets: "Si azzera a mezzanotte (UTC)",
    getMore: "Passa a 30/giorno",
    label: "Il suo messaggio",
    placeholder: "Si presenti e spieghi perché vuole mettersi in contatto.",
    send: "Invia messaggio",
    limitReached: "Ha raggiunto il limite di oggi.",
    upgrade: "Passi a un piano superiore per 30 messaggi al giorno",
    sent: "Messaggio inviato",
    own: "Questo è il suo profilo.",
    noProfile: "Aggiunga prima un sito web per avere il suo profilo nel Network.",
    addWebsite: "Aggiungi un sito web",
    loading: "Caricamento…",
    openConversation: "Apri la conversazione",
    cancel: "Annulla",
    close: "Chiudi",
    errors: {
      recipient: "Questo profilo non può ricevere messaggi.",
      self: "Non può scrivere al suo profilo.",
      empty: "Scriva prima un messaggio.",
      too_long: "I messaggi possono avere fino a 2000 caratteri.",
      limit: "Ha raggiunto il limite di oggi.",
      no_profile: "Aggiunga prima un sito web per avere il suo profilo nel Network.",
      generic: "Qualcosa è andato storto. Riprovi.",
    },
  },
  de: {
    message: "Nachricht",
    title: "Nachricht an {name}",
    quota: "Noch {remaining} von {limit} Nachrichten heute",
    freePlan: "Free-Tarif",
    paidPlan: "Bezahlter Tarif",
    planFormat: "Tarif {plan}",
    resets: "Wird um Mitternacht (UTC) zurückgesetzt",
    getMore: "30/Tag erhalten",
    label: "Ihre Nachricht",
    placeholder: "Stellen Sie sich vor und erklären Sie, warum Sie sich melden.",
    send: "Nachricht senden",
    limitReached: "Sie haben das heutige Limit erreicht.",
    upgrade: "Upgrade für 30 Nachrichten pro Tag",
    sent: "Nachricht gesendet",
    own: "Das ist Ihr eigenes Profil.",
    noProfile: "Fügen Sie zuerst eine Website hinzu, um Ihr Network-Profil zu erhalten.",
    addWebsite: "Website hinzufügen",
    loading: "Wird geladen…",
    openConversation: "Unterhaltung öffnen",
    cancel: "Abbrechen",
    close: "Schließen",
    errors: {
      recipient: "Dieses Profil kann keine Nachrichten empfangen.",
      self: "Sie können Ihrem eigenen Profil nicht schreiben.",
      empty: "Schreiben Sie zuerst eine Nachricht.",
      too_long: "Nachrichten dürfen bis zu 2000 Zeichen lang sein.",
      limit: "Sie haben das heutige Limit erreicht.",
      no_profile: "Fügen Sie zuerst eine Website hinzu, um Ihr Network-Profil zu erhalten.",
      generic: "Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut.",
    },
  },
  ro: {
    message: "Mesaj",
    title: "Trimiteți un mesaj către {name}",
    quota: "Vă mai rămân {remaining} din {limit} mesaje astăzi",
    freePlan: "Plan Free",
    paidPlan: "Plan plătit",
    planFormat: "Planul {plan}",
    resets: "Se resetează la miezul nopții (UTC)",
    getMore: "Obțineți 30/zi",
    label: "Mesajul dvs.",
    placeholder: "Prezentați-vă și explicați de ce luați legătura.",
    send: "Trimiteți mesajul",
    limitReached: "Ați atins limita de astăzi.",
    upgrade: "Treceți la un plan superior pentru 30 de mesaje pe zi",
    sent: "Mesaj trimis",
    own: "Acesta este propriul dvs. profil.",
    noProfile: "Adăugați mai întâi un site web pentru a primi profilul în Network.",
    addWebsite: "Adăugați un site web",
    loading: "Se încarcă…",
    openConversation: "Deschideți conversația",
    cancel: "Anulează",
    close: "Închideți",
    errors: {
      recipient: "Acest profil nu poate primi mesaje.",
      self: "Nu vă puteți trimite mesaje propriului profil.",
      empty: "Scrieți mai întâi un mesaj.",
      too_long: "Mesajele pot avea cel mult 2000 de caractere.",
      limit: "Ați atins limita de astăzi.",
      no_profile: "Adăugați mai întâi un site web pentru a primi profilul în Network.",
      generic: "Ceva nu a funcționat. Încercați din nou.",
    },
  },
};
