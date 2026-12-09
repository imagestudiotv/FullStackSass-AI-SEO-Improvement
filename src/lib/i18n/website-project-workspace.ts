import type { Locale } from "@/lib/i18n/config";
import type { ProjectTrack, SiteType } from "@/lib/website-projects/workspace-shared";

/**
 * The customer-facing words of the website project workspace (Dec 8 ticket):
 * stage and status names per track, website types, the errors the workspace
 * actions return, and the emails and in-app notices the customer gets when
 * the team writes or moves the project. Six languages, formal address, like
 * lib/i18n/website-projects.ts. {placeholders} are filled with format().
 *
 * One wallet: "credits" are the ordinary RepGet credits, never "service
 * credits" (client, 2026-12-08).
 */

/** One email: its subject, its heading (also the in-app notice's title) and its first line (also the notice's body). */
export type WorkspaceEmail = { subject: string; heading: string; body: string };

export type WorkspaceEmailKey = "message" | "file" | "quote" | "quoteReplaced" | "approval" | "progress" | "stage" | "handover" | "declined";

export type WorkspaceErrorKey =
  | "notFound"
  | "empty"
  | "tooLong"
  | "closed"
  | "fileType"
  | "fileSize"
  | "fileName"
  | "storage"
  | "uploadMissing"
  | "approvalClosed"
  | "feedbackEmpty"
  | "briefShort"
  | "nameMissing"
  | "siteType"
  | "domain"
  | "contactEmail"
  | "template";

export type WorkspaceCopy = {
  /** The team's name in the conversation. */
  teamName: string;
  stages: Record<ProjectTrack, string[]>;
  statuses: Record<ProjectTrack, string[]>;
  siteTypes: Record<SiteType, string>;
  errors: Record<WorkspaceErrorKey, string>;
  email: Record<WorkspaceEmailKey, WorkspaceEmail> & {
    /** The button. */
    open: string;
    /** Above the plain address under the button. */
    fallback: string;
    /** "Your website: {url}" */
    finalUrl: string;
    /** "Reason: {reason}" */
    reason: string;
    /** The small print: why this email, and where to answer. */
    note: string;
  };
};

const EN: WorkspaceCopy = {
  teamName: "RepGet Studio",
  stages: {
    creation: ["Brief received", "Proposal", "Design", "Development", "Final review", "Launched"],
    improvements: ["Request received", "Proposal", "Approved scope", "Implementation", "Verification", "Completed"],
  },
  statuses: {
    creation: ["New request", "Awaiting proposal / payment", "Design", "Development", "Final review", "Launched"],
    improvements: ["Under review", "Awaiting approval / payment", "Scope approved", "In progress", "Verification", "Completed"],
  },
  siteTypes: {
    business: "Business website",
    store: "Online store",
    personal: "Personal brand",
    portfolio: "Portfolio",
    landing: "Landing page",
    other: "Something unique",
    performance: "Speed & performance",
    technical: "Technical fixes",
    experience: "Design & mobile UX",
    seo: "SEO & visibility",
    conversion: "Conversion & enquiries",
    functionality: "Features & integrations",
    review: "General website review",
  },
  errors: {
    notFound: "This project was not found.",
    empty: "Write a message first.",
    tooLong: "Please keep it under 4,000 characters.",
    closed: "This project is closed. Please start a new request for further work.",
    fileType: "Only pictures, PDF, Word and ZIP files can be shared.",
    fileSize: "Files can be up to 10 MB.",
    fileName: "This file name cannot be used. Please rename the file and try again.",
    storage: "Files cannot be uploaded right now. Please try again later.",
    uploadMissing: "The file did not arrive. Please try again.",
    approvalClosed: "This review has already been answered.",
    feedbackEmpty: "Tell the team what you would like to change.",
    briefShort: "Please describe your idea in at least 20 characters.",
    nameMissing: "Please give your project a name.",
    siteType: "Please choose what the project is about.",
    domain: "Enter a website address like example.com.",
    contactEmail: "Enter a valid email address.",
    template: "This concept is not available.",
  },
  email: {
    message: { subject: "New message about {project}", heading: "Your project team replied", body: "{team} sent you a message about {project}:" },
    file: { subject: "New file for {project}", heading: "A file was shared with you", body: "{team} shared {file} in {project}." },
    quote: {
      subject: "Your proposal for {project} is ready",
      heading: "Your proposal is ready",
      body: "{title}: {credits}. Review the scope and accept it in your project workspace. Work begins once it is paid.",
    },
    quoteReplaced: {
      subject: "Your proposal for {project} was updated",
      heading: "Your proposal was updated",
      body: "The proposal is now {title}: {credits}. It replaces the previous version, which can no longer be paid.",
    },
    approval: {
      subject: "Your review is requested: {project}",
      heading: "Your review is requested",
      body: "{team} asks you to review \"{title}\" in {project}. Approve it or request changes in your project workspace.",
    },
    progress: { subject: "Update on {project}", heading: "New progress on your project", body: "{team} shared an update on {project}:" },
    stage: { subject: "{project}: {stage}", heading: "Your project moved to the next stage", body: "{project} is now at \"{stage}\"." },
    handover: { subject: "{project} is complete", heading: "Your project is complete", body: "{team} has completed {project}." },
    declined: {
      subject: "About your request: {project}",
      heading: "We cannot take on this project",
      body: "{team} cannot take on {project} as requested. Nothing was charged.",
    },
    open: "Open your project",
    fallback: "If the button does not work, copy this address into your browser:",
    finalUrl: "Your website: {url}",
    reason: "Reason: {reason}",
    note: "You receive this email because you have a website project with RepGet. Please reply in your project workspace rather than to this email.",
  },
};

const ES: WorkspaceCopy = {
  teamName: "RepGet Studio",
  stages: {
    creation: ["Briefing recibido", "Propuesta", "Diseño", "Desarrollo", "Revisión final", "Publicado"],
    improvements: ["Solicitud recibida", "Propuesta", "Alcance aprobado", "Implementación", "Verificación", "Completado"],
  },
  statuses: {
    creation: ["Nueva solicitud", "Esperando propuesta / pago", "Diseño", "Desarrollo", "Revisión final", "Publicado"],
    improvements: ["En revisión", "Esperando aprobación / pago", "Alcance aprobado", "En curso", "Verificación", "Completado"],
  },
  siteTypes: {
    business: "Web de empresa",
    store: "Tienda online",
    personal: "Marca personal",
    portfolio: "Portafolio",
    landing: "Landing page",
    other: "Algo único",
    performance: "Velocidad y rendimiento",
    technical: "Correcciones técnicas",
    experience: "Diseño y experiencia móvil",
    seo: "SEO y visibilidad",
    conversion: "Conversión y contactos",
    functionality: "Funciones e integraciones",
    review: "Revisión general del sitio",
  },
  errors: {
    notFound: "No se encontró este proyecto.",
    empty: "Escriba primero un mensaje.",
    tooLong: "Manténgalo por debajo de 4.000 caracteres.",
    closed: "Este proyecto está cerrado. Envíe una nueva solicitud para trabajo adicional.",
    fileType: "Solo se pueden compartir imágenes y archivos PDF, Word y ZIP.",
    fileSize: "Los archivos pueden tener hasta 10 MB.",
    fileName: "Este nombre de archivo no se puede usar. Cambie el nombre del archivo e inténtelo de nuevo.",
    storage: "Ahora no se pueden subir archivos. Inténtelo de nuevo más tarde.",
    uploadMissing: "El archivo no llegó. Inténtelo de nuevo.",
    approvalClosed: "Esta revisión ya tiene respuesta.",
    feedbackEmpty: "Indique al equipo qué desea cambiar.",
    briefShort: "Describa su idea con al menos 20 caracteres.",
    nameMissing: "Dé un nombre a su proyecto.",
    siteType: "Elija de qué trata el proyecto.",
    domain: "Introduzca una dirección web como ejemplo.com.",
    contactEmail: "Introduzca un correo electrónico válido.",
    template: "Este concepto no está disponible.",
  },
  email: {
    message: { subject: "Nuevo mensaje sobre {project}", heading: "Su equipo de proyecto ha respondido", body: "{team} le ha enviado un mensaje sobre {project}:" },
    file: { subject: "Nuevo archivo para {project}", heading: "Se ha compartido un archivo con usted", body: "{team} ha compartido {file} en {project}." },
    quote: {
      subject: "Su propuesta para {project} está lista",
      heading: "Su propuesta está lista",
      body: "{title}: {credits}. Revise el alcance y acéptelo en el espacio de su proyecto. El trabajo empieza cuando esté pagada.",
    },
    quoteReplaced: {
      subject: "Su propuesta para {project} se ha actualizado",
      heading: "Su propuesta se ha actualizado",
      body: "La propuesta es ahora {title}: {credits}. Sustituye a la versión anterior, que ya no se puede pagar.",
    },
    approval: {
      subject: "Se solicita su revisión: {project}",
      heading: "Se solicita su revisión",
      body: "{team} le pide que revise «{title}» en {project}. Apruébelo o solicite cambios en el espacio de su proyecto.",
    },
    progress: { subject: "Novedades de {project}", heading: "Nuevo avance en su proyecto", body: "{team} ha compartido una novedad sobre {project}:" },
    stage: { subject: "{project}: {stage}", heading: "Su proyecto ha pasado a la siguiente fase", body: "{project} está ahora en «{stage}»." },
    handover: { subject: "{project} está terminado", heading: "Su proyecto está terminado", body: "{team} ha terminado {project}." },
    declined: {
      subject: "Sobre su solicitud: {project}",
      heading: "No podemos asumir este proyecto",
      body: "{team} no puede asumir {project} tal como se solicitó. No se ha cobrado nada.",
    },
    open: "Abrir su proyecto",
    fallback: "Si el botón no funciona, copie esta dirección en su navegador:",
    finalUrl: "Su sitio web: {url}",
    reason: "Motivo: {reason}",
    note: "Recibe este correo porque tiene un proyecto web con RepGet. Responda en el espacio de su proyecto, no a este correo.",
  },
};

const FR: WorkspaceCopy = {
  teamName: "RepGet Studio",
  stages: {
    creation: ["Brief reçu", "Proposition", "Design", "Développement", "Revue finale", "En ligne"],
    improvements: ["Demande reçue", "Proposition", "Périmètre validé", "Mise en œuvre", "Vérification", "Terminé"],
  },
  statuses: {
    creation: ["Nouvelle demande", "En attente de proposition / paiement", "Design", "Développement", "Revue finale", "En ligne"],
    improvements: ["En cours d'examen", "En attente de validation / paiement", "Périmètre validé", "En cours", "Vérification", "Terminé"],
  },
  siteTypes: {
    business: "Site d'entreprise",
    store: "Boutique en ligne",
    personal: "Marque personnelle",
    portfolio: "Portfolio",
    landing: "Page d'atterrissage",
    other: "Un projet unique",
    performance: "Vitesse et performance",
    technical: "Corrections techniques",
    experience: "Design et expérience mobile",
    seo: "SEO et visibilité",
    conversion: "Conversion et demandes",
    functionality: "Fonctionnalités et intégrations",
    review: "Revue générale du site",
  },
  errors: {
    notFound: "Ce projet est introuvable.",
    empty: "Écrivez d'abord un message.",
    tooLong: "Merci de rester sous 4 000 caractères.",
    closed: "Ce projet est clôturé. Envoyez une nouvelle demande pour un travail supplémentaire.",
    fileType: "Seuls les images et les fichiers PDF, Word et ZIP peuvent être partagés.",
    fileSize: "Les fichiers peuvent faire jusqu'à 10 Mo.",
    fileName: "Ce nom de fichier ne peut pas être utilisé. Renommez le fichier et réessayez.",
    storage: "Les fichiers ne peuvent pas être envoyés pour le moment. Réessayez plus tard.",
    uploadMissing: "Le fichier n'est pas arrivé. Veuillez réessayer.",
    approvalClosed: "Cette revue a déjà reçu une réponse.",
    feedbackEmpty: "Indiquez à l'équipe ce que vous souhaitez modifier.",
    briefShort: "Décrivez votre idée en au moins 20 caractères.",
    nameMissing: "Donnez un nom à votre projet.",
    siteType: "Choisissez l'objet du projet.",
    domain: "Saisissez une adresse comme exemple.com.",
    contactEmail: "Saisissez une adresse e-mail valide.",
    template: "Ce concept n'est pas disponible.",
  },
  email: {
    message: { subject: "Nouveau message concernant {project}", heading: "Votre équipe projet a répondu", body: "{team} vous a envoyé un message concernant {project} :" },
    file: { subject: "Nouveau fichier pour {project}", heading: "Un fichier a été partagé avec vous", body: "{team} a partagé {file} dans {project}." },
    quote: {
      subject: "Votre proposition pour {project} est prête",
      heading: "Votre proposition est prête",
      body: "{title} : {credits}. Vérifiez le périmètre et acceptez-le dans l'espace de votre projet. Le travail commence une fois la proposition payée.",
    },
    quoteReplaced: {
      subject: "Votre proposition pour {project} a été mise à jour",
      heading: "Votre proposition a été mise à jour",
      body: "La proposition est désormais {title} : {credits}. Elle remplace la version précédente, qui ne peut plus être payée.",
    },
    approval: {
      subject: "Votre validation est demandée : {project}",
      heading: "Votre validation est demandée",
      body: "{team} vous demande de revoir « {title} » dans {project}. Validez-le ou demandez des modifications dans l'espace de votre projet.",
    },
    progress: { subject: "Point d'avancement : {project}", heading: "Votre projet avance", body: "{team} a partagé un point d'avancement sur {project} :" },
    stage: { subject: "{project} : {stage}", heading: "Votre projet passe à l'étape suivante", body: "{project} est maintenant à l'étape « {stage} »." },
    handover: { subject: "{project} est terminé", heading: "Votre projet est terminé", body: "{team} a terminé {project}." },
    declined: {
      subject: "À propos de votre demande : {project}",
      heading: "Nous ne pouvons pas prendre en charge ce projet",
      body: "{team} ne peut pas prendre en charge {project} tel que demandé. Rien n'a été facturé.",
    },
    open: "Ouvrir votre projet",
    fallback: "Si le bouton ne fonctionne pas, copiez cette adresse dans votre navigateur :",
    finalUrl: "Votre site : {url}",
    reason: "Motif : {reason}",
    note: "Vous recevez cet e-mail car vous avez un projet web avec RepGet. Merci de répondre dans l'espace de votre projet plutôt qu'à cet e-mail.",
  },
};

const IT: WorkspaceCopy = {
  teamName: "RepGet Studio",
  stages: {
    creation: ["Brief ricevuto", "Proposta", "Design", "Sviluppo", "Revisione finale", "Online"],
    improvements: ["Richiesta ricevuta", "Proposta", "Ambito approvato", "Implementazione", "Verifica", "Completato"],
  },
  statuses: {
    creation: ["Nuova richiesta", "In attesa di proposta / pagamento", "Design", "Sviluppo", "Revisione finale", "Online"],
    improvements: ["In esame", "In attesa di approvazione / pagamento", "Ambito approvato", "In corso", "Verifica", "Completato"],
  },
  siteTypes: {
    business: "Sito aziendale",
    store: "Negozio online",
    personal: "Personal brand",
    portfolio: "Portfolio",
    landing: "Landing page",
    other: "Qualcosa di unico",
    performance: "Velocità e prestazioni",
    technical: "Correzioni tecniche",
    experience: "Design e UX mobile",
    seo: "SEO e visibilità",
    conversion: "Conversioni e richieste",
    functionality: "Funzionalità e integrazioni",
    review: "Revisione generale del sito",
  },
  errors: {
    notFound: "Questo progetto non è stato trovato.",
    empty: "Scriva prima un messaggio.",
    tooLong: "Resti sotto i 4.000 caratteri.",
    closed: "Questo progetto è chiuso. Invii una nuova richiesta per ulteriore lavoro.",
    fileType: "Si possono condividere solo immagini e file PDF, Word e ZIP.",
    fileSize: "I file possono arrivare a 10 MB.",
    fileName: "Questo nome di file non può essere usato. Rinomini il file e riprovi.",
    storage: "Al momento non è possibile caricare file. Riprovi più tardi.",
    uploadMissing: "Il file non è arrivato. Riprovi.",
    approvalClosed: "A questa revisione è già stata data una risposta.",
    feedbackEmpty: "Dica al team cosa desidera cambiare.",
    briefShort: "Descriva la sua idea in almeno 20 caratteri.",
    nameMissing: "Dia un nome al suo progetto.",
    siteType: "Scelga di cosa tratta il progetto.",
    domain: "Inserisca un indirizzo come esempio.com.",
    contactEmail: "Inserisca un indirizzo email valido.",
    template: "Questo concept non è disponibile.",
  },
  email: {
    message: { subject: "Nuovo messaggio su {project}", heading: "Il team del suo progetto ha risposto", body: "{team} le ha inviato un messaggio su {project}:" },
    file: { subject: "Nuovo file per {project}", heading: "È stato condiviso un file con lei", body: "{team} ha condiviso {file} in {project}." },
    quote: {
      subject: "La sua proposta per {project} è pronta",
      heading: "La sua proposta è pronta",
      body: "{title}: {credits}. Controlli l'ambito e lo accetti nello spazio del suo progetto. Il lavoro inizia dopo il pagamento.",
    },
    quoteReplaced: {
      subject: "La sua proposta per {project} è stata aggiornata",
      heading: "La sua proposta è stata aggiornata",
      body: "La proposta ora è {title}: {credits}. Sostituisce la versione precedente, che non può più essere pagata.",
    },
    approval: {
      subject: "È richiesta la sua revisione: {project}",
      heading: "È richiesta la sua revisione",
      body: "{team} le chiede di rivedere «{title}» in {project}. Lo approvi o richieda modifiche nello spazio del suo progetto.",
    },
    progress: { subject: "Aggiornamento su {project}", heading: "Nuovi progressi sul suo progetto", body: "{team} ha condiviso un aggiornamento su {project}:" },
    stage: { subject: "{project}: {stage}", heading: "Il suo progetto è passato alla fase successiva", body: "{project} ora è in «{stage}»." },
    handover: { subject: "{project} è completato", heading: "Il suo progetto è completato", body: "{team} ha completato {project}." },
    declined: {
      subject: "Sulla sua richiesta: {project}",
      heading: "Non possiamo accettare questo progetto",
      body: "{team} non può accettare {project} così come richiesto. Non è stato addebitato nulla.",
    },
    open: "Apra il suo progetto",
    fallback: "Se il pulsante non funziona, copi questo indirizzo nel browser:",
    finalUrl: "Il suo sito: {url}",
    reason: "Motivo: {reason}",
    note: "Riceve questa email perché ha un progetto web con RepGet. Risponda nello spazio del suo progetto, non a questa email.",
  },
};

const DE: WorkspaceCopy = {
  teamName: "RepGet Studio",
  stages: {
    creation: ["Briefing erhalten", "Angebot", "Design", "Entwicklung", "Finale Prüfung", "Live"],
    improvements: ["Anfrage erhalten", "Angebot", "Umfang freigegeben", "Umsetzung", "Überprüfung", "Abgeschlossen"],
  },
  statuses: {
    creation: ["Neue Anfrage", "Wartet auf Angebot / Zahlung", "Design", "Entwicklung", "Finale Prüfung", "Live"],
    improvements: ["In Prüfung", "Wartet auf Freigabe / Zahlung", "Umfang freigegeben", "In Arbeit", "Überprüfung", "Abgeschlossen"],
  },
  siteTypes: {
    business: "Unternehmenswebsite",
    store: "Onlineshop",
    personal: "Personal Brand",
    portfolio: "Portfolio",
    landing: "Landingpage",
    other: "Etwas Einzigartiges",
    performance: "Geschwindigkeit & Performance",
    technical: "Technische Korrekturen",
    experience: "Design & mobile UX",
    seo: "SEO & Sichtbarkeit",
    conversion: "Conversion & Anfragen",
    functionality: "Funktionen & Integrationen",
    review: "Allgemeine Website-Prüfung",
  },
  errors: {
    notFound: "Dieses Projekt wurde nicht gefunden.",
    empty: "Schreiben Sie zuerst eine Nachricht.",
    tooLong: "Bitte bleiben Sie unter 4.000 Zeichen.",
    closed: "Dieses Projekt ist abgeschlossen. Senden Sie für weitere Arbeiten eine neue Anfrage.",
    fileType: "Es können nur Bilder sowie PDF-, Word- und ZIP-Dateien geteilt werden.",
    fileSize: "Dateien dürfen bis zu 10 MB groß sein.",
    fileName: "Dieser Dateiname kann nicht verwendet werden. Bitte benennen Sie die Datei um und versuchen Sie es erneut.",
    storage: "Dateien können gerade nicht hochgeladen werden. Bitte versuchen Sie es später erneut.",
    uploadMissing: "Die Datei ist nicht angekommen. Bitte versuchen Sie es erneut.",
    approvalClosed: "Diese Prüfung wurde bereits beantwortet.",
    feedbackEmpty: "Sagen Sie dem Team, was Sie ändern möchten.",
    briefShort: "Bitte beschreiben Sie Ihre Idee in mindestens 20 Zeichen.",
    nameMissing: "Bitte geben Sie Ihrem Projekt einen Namen.",
    siteType: "Bitte wählen Sie, worum es im Projekt geht.",
    domain: "Geben Sie eine Adresse wie beispiel.de ein.",
    contactEmail: "Geben Sie eine gültige E-Mail-Adresse ein.",
    template: "Dieses Konzept ist nicht verfügbar.",
  },
  email: {
    message: { subject: "Neue Nachricht zu {project}", heading: "Ihr Projektteam hat geantwortet", body: "{team} hat Ihnen eine Nachricht zu {project} geschickt:" },
    file: { subject: "Neue Datei für {project}", heading: "Eine Datei wurde mit Ihnen geteilt", body: "{team} hat {file} in {project} geteilt." },
    quote: {
      subject: "Ihr Angebot für {project} ist fertig",
      heading: "Ihr Angebot ist fertig",
      body: "{title}: {credits}. Prüfen Sie den Umfang und nehmen Sie das Angebot in Ihrem Projektbereich an. Die Arbeit beginnt nach der Zahlung.",
    },
    quoteReplaced: {
      subject: "Ihr Angebot für {project} wurde aktualisiert",
      heading: "Ihr Angebot wurde aktualisiert",
      body: "Das Angebot lautet jetzt {title}: {credits}. Es ersetzt die vorherige Version, die nicht mehr bezahlt werden kann.",
    },
    approval: {
      subject: "Ihre Freigabe wird benötigt: {project}",
      heading: "Ihre Freigabe wird benötigt",
      body: "{team} bittet Sie, „{title}“ in {project} zu prüfen. Geben Sie es frei oder fordern Sie Änderungen in Ihrem Projektbereich an.",
    },
    progress: { subject: "Neuigkeiten zu {project}", heading: "Neuer Fortschritt bei Ihrem Projekt", body: "{team} hat ein Update zu {project} geteilt:" },
    stage: { subject: "{project}: {stage}", heading: "Ihr Projekt ist in der nächsten Phase", body: "{project} ist jetzt in der Phase „{stage}“." },
    handover: { subject: "{project} ist abgeschlossen", heading: "Ihr Projekt ist abgeschlossen", body: "{team} hat {project} abgeschlossen." },
    declined: {
      subject: "Zu Ihrer Anfrage: {project}",
      heading: "Wir können dieses Projekt nicht übernehmen",
      body: "{team} kann {project} nicht wie angefragt übernehmen. Es wurde nichts berechnet.",
    },
    open: "Projekt öffnen",
    fallback: "Falls die Schaltfläche nicht funktioniert, kopieren Sie diese Adresse in Ihren Browser:",
    finalUrl: "Ihre Website: {url}",
    reason: "Grund: {reason}",
    note: "Sie erhalten diese E-Mail, weil Sie ein Website-Projekt bei RepGet haben. Bitte antworten Sie in Ihrem Projektbereich und nicht auf diese E-Mail.",
  },
};

const RO: WorkspaceCopy = {
  teamName: "RepGet Studio",
  stages: {
    creation: ["Brief primit", "Propunere", "Design", "Dezvoltare", "Revizuire finală", "Lansat"],
    improvements: ["Cerere primită", "Propunere", "Sferă aprobată", "Implementare", "Verificare", "Finalizat"],
  },
  statuses: {
    creation: ["Cerere nouă", "În așteptarea propunerii / plății", "Design", "Dezvoltare", "Revizuire finală", "Lansat"],
    improvements: ["În analiză", "În așteptarea aprobării / plății", "Sferă aprobată", "În lucru", "Verificare", "Finalizat"],
  },
  siteTypes: {
    business: "Site de prezentare",
    store: "Magazin online",
    personal: "Brand personal",
    portfolio: "Portofoliu",
    landing: "Landing page",
    other: "Ceva unic",
    performance: "Viteză și performanță",
    technical: "Remedieri tehnice",
    experience: "Design și UX mobil",
    seo: "SEO și vizibilitate",
    conversion: "Conversii și solicitări",
    functionality: "Funcționalități și integrări",
    review: "Analiză generală a site-ului",
  },
  errors: {
    notFound: "Acest proiect nu a fost găsit.",
    empty: "Scrieți mai întâi un mesaj.",
    tooLong: "Vă rugăm să rămâneți sub 4.000 de caractere.",
    closed: "Acest proiect este închis. Trimiteți o cerere nouă pentru lucrări suplimentare.",
    fileType: "Se pot trimite doar imagini și fișiere PDF, Word și ZIP.",
    fileSize: "Fișierele pot avea cel mult 10 MB.",
    fileName: "Acest nume de fișier nu poate fi folosit. Redenumiți fișierul și încercați din nou.",
    storage: "Momentan nu se pot încărca fișiere. Încercați din nou mai târziu.",
    uploadMissing: "Fișierul nu a ajuns. Încercați din nou.",
    approvalClosed: "Această revizuire are deja un răspuns.",
    feedbackEmpty: "Spuneți echipei ce doriți să schimbați.",
    briefShort: "Descrieți ideea în cel puțin 20 de caractere.",
    nameMissing: "Dați un nume proiectului.",
    siteType: "Alegeți despre ce este proiectul.",
    domain: "Introduceți o adresă precum exemplu.ro.",
    contactEmail: "Introduceți o adresă de email validă.",
    template: "Acest concept nu este disponibil.",
  },
  email: {
    message: { subject: "Mesaj nou despre {project}", heading: "Echipa proiectului v-a răspuns", body: "{team} v-a trimis un mesaj despre {project}:" },
    file: { subject: "Fișier nou pentru {project}", heading: "Un fișier a fost trimis pentru dumneavoastră", body: "{team} a trimis {file} în {project}." },
    quote: {
      subject: "Propunerea pentru {project} este gata",
      heading: "Propunerea dumneavoastră este gata",
      body: "{title}: {credits}. Verificați sfera de lucru și acceptați-o în spațiul proiectului. Lucrul începe după plată.",
    },
    quoteReplaced: {
      subject: "Propunerea pentru {project} a fost actualizată",
      heading: "Propunerea dumneavoastră a fost actualizată",
      body: "Propunerea este acum {title}: {credits}. Înlocuiește versiunea anterioară, care nu mai poate fi plătită.",
    },
    approval: {
      subject: "Vă rugăm să revizuiți: {project}",
      heading: "Vă rugăm să revizuiți",
      body: "{team} vă roagă să revizuiți „{title}” în {project}. Aprobați sau cereți modificări în spațiul proiectului.",
    },
    progress: { subject: "Noutăți despre {project}", heading: "Progres nou în proiectul dumneavoastră", body: "{team} a trimis o actualizare despre {project}:" },
    stage: { subject: "{project}: {stage}", heading: "Proiectul a trecut la etapa următoare", body: "{project} este acum în etapa „{stage}”." },
    handover: { subject: "{project} este finalizat", heading: "Proiectul dumneavoastră este finalizat", body: "{team} a finalizat {project}." },
    declined: {
      subject: "Despre cererea dumneavoastră: {project}",
      heading: "Nu putem prelua acest proiect",
      body: "{team} nu poate prelua {project} așa cum a fost cerut. Nu s-a perceput nimic.",
    },
    open: "Deschideți proiectul",
    fallback: "Dacă butonul nu funcționează, copiați această adresă în browser:",
    finalUrl: "Site-ul dumneavoastră: {url}",
    reason: "Motiv: {reason}",
    note: "Primiți acest email pentru că aveți un proiect web cu RepGet. Vă rugăm să răspundeți în spațiul proiectului, nu la acest email.",
  },
};

export const WEBSITE_PROJECT_WORKSPACE_COPY: Record<Locale, WorkspaceCopy> = { en: EN, es: ES, fr: FR, it: IT, de: DE, ro: RO };
