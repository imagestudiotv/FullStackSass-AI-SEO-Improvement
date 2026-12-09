import type { Locale } from "@/lib/i18n/config";
import type { ProjectTrack } from "@/lib/website-projects/workspace-shared";

/**
 * The customer's website project workspace (/website-projects, Dec 8 ticket:
 * the client view of repget-website-creation-v7.html and
 * repget-website-improvements-v3.html), in six languages. Stage, status and
 * type names and the server's errors are G1's (lib/i18n/website-project-workspace.ts);
 * these are the screen's own words. One wallet: "credits", never "service
 * credits". {placeholders} are filled with format(), "a|b" plurals with plural().
 */
type PerTrack = Record<ProjectTrack, string>;

export type WorkspaceUiCopy = {
  breadcrumb: string;
  crumb: string;
  title: PerTrack;
  subtitle: PerTrack;
  newProject: string;
  switchProject: string;
  tabs: { conversation: string; brief: string; files: string; proposals: string; milestones: string; pending: string };
  projectDetails: string;
  closeDetails: string;
  declined: string;
  /** "Project conversation · {date}" */
  chatDate: string;
  composer: {
    placeholder: string;
    attach: string;
    send: string;
    private: string;
    keys: string;
    uploading: string;
    /** The improvements chat's standing note (client, 2026-12-08). */
    passwords: string;
  };
  cards: {
    concept: PerTrack;
    /** "{name} · First visual direction" */
    conceptTitle: PerTrack;
    conceptBody: PerTrack;
    openConcept: PerTrack;
    download: PerTrack;
    proposal: string;
    paid: string;
    awaiting: string;
    replaced: string;
    /** "{count} credit|{count} credits" (ro: three forms) */
    credits: string;
    creditsWord: string;
    oneTime: string;
    paidNote: string;
    replacedNote: string;
    reviewPay: string;
    review: string;
    approved: string;
    changes: string;
    pending: string;
    reviewDefault: PerTrack;
    viewConcept: PerTrack;
    approve: string;
    requestChanges: string;
    yourAnswer: string;
    update: string;
    updateDefault: string;
    paymentTitle: string;
    /** "{credits} received. Work on your project can begin." */
    paymentBody: string;
    briefUpdated: string;
    handover: PerTrack;
    visit: string;
    downloadFile: string;
    fileGone: string;
  };
  brief: {
    title: string;
    body: string;
    name: string;
    type: PerTrack;
    idea: PerTrack;
    domain: PerTrack;
    requirements: string;
    toDecide: string;
    edit: string;
  };
  files: { title: string; attach: string; body: string; empty: string };
  proposals: { title: string; body: string; empty: string };
  milestones: { title: string; body: PerTrack; complete: string; current: string; upcoming: string };
  rail: {
    domainMissing: PerTrack;
    journey: string;
    concept: PerTrack;
    openConcept: PerTrack;
    team: string;
    teamRole: PerTrack;
    growTitle: string;
    growBody: PerTrack;
    growCta: string;
    declinedTitle: string;
  };
  pay: {
    title: string;
    required: string;
    balance: string;
    missing: string;
    note: string;
    cancel: string;
    /** "Accept & pay {credits}" */
    accept: string;
    /** "Buy {credits}" */
    buy: string;
    paid: string;
  };
  approval: { changesTitle: string; feedback: string; feedbackPlaceholder: string; send: string; approvedToast: string; sentToast: string };
  edit: { title: string; name: string; idea: PerTrack; domain: PerTrack; save: string; saved: string };
  preview: { title: PerTrack; body: PerTrack; close: string };
  locked: {
    /** "{tool} is locked" */
    title: string;
    body: PerTrack;
    back: string;
    cta: string;
    /** The sidebar heading above the projects link ("Website studio"). */
    studio: string;
    sideTitle: PerTrack;
    sideBody: PerTrack;
  };
  newProject_: {
    title: string;
    body: string;
    creation: [string, string];
    improvements: [string, string];
    redesign: [string, string];
    redesignName: string;
    redesignUrl: string;
    redesignBrief: string;
    redesignBriefPlaceholder: string;
    redesignSubmit: string;
    cancel: string;
  };
  empty: { title: string; body: string; creation: string; improvements: string };
  toasts: { sent: string; attached: string; claimed: string; claiming: string; created: string };
  cancel: string;
  close: string;
};

const en: WorkspaceUiCopy = {
  breadcrumb: "Workspace",
  crumb: "Website projects",
  title: { creation: "New Website Creation", improvements: "Website Improvements" },
  subtitle: {
    creation: "Your private space to create, collaborate and launch.",
    improvements: "Your private space to review, fix and improve your website.",
  },
  newProject: "New project",
  switchProject: "Project",
  tabs: { conversation: "Conversation", brief: "Brief", files: "Files", proposals: "Proposals", milestones: "Milestones", pending: "A proposal is waiting for you" },
  projectDetails: "Project details",
  closeDetails: "Close details",
  declined: "Declined",
  chatDate: "Project conversation · {date}",
  composer: {
    placeholder: "Message your project team...",
    attach: "Attach photos or documents",
    send: "Send",
    private: "Private project conversation",
    keys: "Enter to send · Shift + Enter for a new line",
    uploading: "Uploading...",
    passwords: "Never send passwords here. Add our team as a user on your site.",
  },
  cards: {
    concept: { creation: "Website concept", improvements: "Improvement review plan" },
    conceptTitle: { creation: "{name} · First visual direction", improvements: "{name} · Review checklist" },
    conceptBody: {
      creation: "A premium starting direction prepared from your brief. Our team can now refine the structure, style and functionality with you.",
      improvements: "The review checklist prepared from your request. Our team verifies every point before quoting any work.",
    },
    openConcept: { creation: "Open concept", improvements: "Open review plan" },
    download: { creation: "HTML", improvements: "Download" },
    proposal: "Proposal",
    paid: "Paid",
    awaiting: "Awaiting payment",
    replaced: "Replaced",
    credits: "{count} credit|{count} credits",
    creditsWord: "credits",
    oneTime: "One-time project payment. Review and accept before work begins.",
    paidNote: "Paid from your credits.",
    replacedNote: "Replaced by a newer proposal.",
    reviewPay: "Review & pay",
    review: "Review requested",
    approved: "Approved",
    changes: "Changes requested",
    pending: "Pending",
    reviewDefault: {
      creation: "Review the current concept and share your feedback.",
      improvements: "Review the proposed changes and share your feedback.",
    },
    viewConcept: { creation: "View concept", improvements: "View review plan" },
    approve: "Approve",
    requestChanges: "Request changes",
    yourAnswer: "Your answer: {answer}",
    update: "Project update",
    updateDefault: "Progress updated.",
    paymentTitle: "Payment received",
    paymentBody: "{credits} received. Work on your project can begin.",
    briefUpdated: "Project brief updated.",
    handover: { creation: "Website handover", improvements: "Project complete" },
    visit: "Visit website",
    downloadFile: "Download file",
    fileGone: "This file was removed.",
  },
  brief: {
    title: "Project brief",
    body: "The information submitted at the start of this project.",
    name: "Project name",
    type: { creation: "Website type", improvements: "Improvement focus" },
    idea: { creation: "Business idea", improvements: "Requested improvements" },
    domain: { creation: "Desired domain", improvements: "Existing website" },
    requirements: "Requirements",
    toDecide: "To be decided",
    edit: "Edit brief",
  },
  files: {
    title: "Project files",
    attach: "Attach",
    body: "Logos, photos, documents and website deliverables. Pictures, PDF, Word and ZIP, up to 10 MB each.",
    empty: "No files yet. Add your first project asset.",
  },
  proposals: {
    title: "Proposals & payments",
    body: "Review your custom scope, approve and pay with your RepGet credits.",
    empty: "No proposals yet. Your project team will send one here.",
  },
  milestones: {
    title: "Project milestones",
    body: {
      creation: "Follow your project from your first brief to launch.",
      improvements: "Follow your project from the initial request to verified completion.",
    },
    complete: "Complete",
    current: "Current",
    upcoming: "Upcoming",
  },
  rail: {
    domainMissing: { creation: "Domain to be decided", improvements: "Website not specified" },
    journey: "Project journey",
    concept: { creation: "First visual direction", improvements: "Review checklist" },
    openConcept: { creation: "Open first concept", improvements: "Open review plan" },
    team: "Your project team",
    teamRole: { creation: "Website studio", improvements: "Website improvements" },
    growTitle: "Ready to grow",
    growBody: {
      creation: "Your website is live. Explore RepGet's growth plans when you're ready.",
      improvements: "Your improvements are complete. Explore RepGet's growth plans when you're ready.",
    },
    growCta: "Explore growth plans",
    declinedTitle: "Request declined",
  },
  pay: {
    title: "Review your proposal",
    required: "Required credits",
    balance: "Your balance",
    missing: "Missing credits",
    note: "The credits come from your RepGet balance. If you are short, buy exactly the missing credits and come back to pay.",
    cancel: "Cancel",
    accept: "Accept & pay {credits}",
    buy: "Buy {credits}",
    paid: "Payment received. Your project moves to the next stage.",
  },
  approval: {
    changesTitle: "Request changes",
    feedback: "Your feedback",
    feedbackPlaceholder: "What would you like to change?",
    send: "Send feedback",
    approvedToast: "Approved. Your team has been told.",
    sentToast: "Feedback sent.",
  },
  edit: {
    title: "Edit project brief",
    name: "Project name",
    idea: { creation: "Your idea", improvements: "Requested improvements" },
    domain: { creation: "Desired domain (optional)", improvements: "Existing website (optional)" },
    save: "Save brief",
    saved: "Project brief saved.",
  },
  preview: {
    title: { creation: "Website concept", improvements: "Improvement review plan" },
    body: {
      creation: "Starting concept for {name}: a fixed starting design for this type of website, prepared from your brief. A draft, not a live website.",
      improvements: "Review checklist for {name}. Based on your request. No live audit has been performed.",
    },
    close: "Close",
  },
  locked: {
    title: "{tool} is locked",
    body: {
      creation:
        "This account is currently in Website Project mode. Your project conversation, files and payment tools are available. Unlock the full growth platform when your website is ready.",
      improvements:
        "This account is currently in Website Improvements mode. Your project conversation, files and payment tools are available. Unlock the full growth platform when you are ready.",
    },
    back: "Back to project",
    cta: "Explore growth plans",
    studio: "Website studio",
    sideTitle: { creation: "Website project access", improvements: "Improvement project access" },
    sideBody: {
      creation: "Growth tools unlock with a growth plan after launch.",
      improvements: "Growth tools remain available through an eligible growth plan.",
    },
  },
  newProject_: {
    title: "Start a new project",
    body: "Choose what you would like our team to do. Every project starts with a free conversation and one proposal.",
    creation: ["New website", "Turn an idea into a website, built by our team."],
    improvements: ["Website improvements", "Fix and improve a website you already have."],
    redesign: ["Website redesign", "A new design for your existing website. Design only, no technical repairs."],
    redesignName: "Project name",
    redesignUrl: "Existing website",
    redesignBrief: "What should the new design achieve?",
    redesignBriefPlaceholder: "What do you like, what feels dated, which websites do you admire?",
    redesignSubmit: "Request a redesign",
    cancel: "Cancel",
  },
  empty: {
    title: "No website projects yet",
    body: "Start with an idea for a new website, or ask us to improve the one you have. Your private project conversation opens straight away.",
    creation: "Create a website",
    improvements: "Improve my website",
  },
  toasts: {
    sent: "Message sent.",
    attached: "Attachments added to the project.",
    claimed: "Your project is ready. Your team will reply here.",
    claiming: "Saving your project...",
    created: "Your request was sent. Your team will reply here.",
  },
  cancel: "Cancel",
  close: "Close",
};

const es: WorkspaceUiCopy = {
  breadcrumb: "Espacio de trabajo",
  crumb: "Proyectos web",
  title: { creation: "Creación de un nuevo sitio web", improvements: "Mejoras del sitio web" },
  subtitle: {
    creation: "Su espacio privado para crear, colaborar y lanzar.",
    improvements: "Su espacio privado para revisar, corregir y mejorar su sitio web.",
  },
  newProject: "Nuevo proyecto",
  switchProject: "Proyecto",
  tabs: { conversation: "Conversación", brief: "Briefing", files: "Archivos", proposals: "Propuestas", milestones: "Hitos", pending: "Tiene una propuesta pendiente" },
  projectDetails: "Detalles del proyecto",
  closeDetails: "Cerrar detalles",
  declined: "Rechazado",
  chatDate: "Conversación del proyecto · {date}",
  composer: {
    placeholder: "Escriba a su equipo del proyecto...",
    attach: "Adjuntar fotos o documentos",
    send: "Enviar",
    private: "Conversación privada del proyecto",
    keys: "Intro para enviar · Mayús + Intro para una nueva línea",
    uploading: "Subiendo...",
    passwords: "Nunca envíe contraseñas aquí. Añada a nuestro equipo como usuario en su sitio.",
  },
  cards: {
    concept: { creation: "Concepto del sitio web", improvements: "Plan de revisión de mejoras" },
    conceptTitle: { creation: "{name} · Primera dirección visual", improvements: "{name} · Lista de revisión" },
    conceptBody: {
      creation: "Una dirección inicial premium preparada a partir de su briefing. Nuestro equipo puede ahora perfeccionar con usted la estructura, el estilo y la funcionalidad.",
      improvements: "La lista de revisión preparada a partir de su solicitud. Nuestro equipo verifica cada punto antes de presupuestar cualquier trabajo.",
    },
    openConcept: { creation: "Abrir concepto", improvements: "Abrir plan de revisión" },
    download: { creation: "HTML", improvements: "Descargar" },
    proposal: "Propuesta",
    paid: "Pagada",
    awaiting: "Pendiente de pago",
    replaced: "Sustituida",
    credits: "{count} crédito|{count} créditos",
    creditsWord: "créditos",
    oneTime: "Pago único del proyecto. Revise y acepte la propuesta antes de que empiece el trabajo.",
    paidNote: "Pagada con sus créditos.",
    replacedNote: "Sustituida por una propuesta más reciente.",
    reviewPay: "Revisar & pagar",
    review: "Revisión solicitada",
    approved: "Aprobado",
    changes: "Cambios solicitados",
    pending: "Pendiente",
    reviewDefault: {
      creation: "Revise el concepto actual y comparta sus comentarios.",
      improvements: "Revise los cambios propuestos y comparta sus comentarios.",
    },
    viewConcept: { creation: "Ver concepto", improvements: "Ver plan de revisión" },
    approve: "Aprobar",
    requestChanges: "Solicitar cambios",
    yourAnswer: "Su respuesta: {answer}",
    update: "Actualización del proyecto",
    updateDefault: "Progreso actualizado.",
    paymentTitle: "Pago recibido",
    paymentBody: "Hemos recibido {credits}. Ya puede comenzar el trabajo en su proyecto.",
    briefUpdated: "Briefing del proyecto actualizado.",
    handover: { creation: "Entrega del sitio web", improvements: "Proyecto completado" },
    visit: "Visitar el sitio web",
    downloadFile: "Descargar archivo",
    fileGone: "Este archivo se ha eliminado.",
  },
  brief: {
    title: "Briefing del proyecto",
    body: "La información enviada al inicio de este proyecto.",
    name: "Nombre del proyecto",
    type: { creation: "Tipo de sitio web", improvements: "Enfoque de la mejora" },
    idea: { creation: "Idea de negocio", improvements: "Mejoras solicitadas" },
    domain: { creation: "Dominio deseado", improvements: "Sitio web existente" },
    requirements: "Requisitos",
    toDecide: "Por decidir",
    edit: "Editar briefing",
  },
  files: {
    title: "Archivos del proyecto",
    attach: "Adjuntar",
    body: "Logotipos, fotos, documentos y entregables del sitio web. Imágenes, PDF, Word y ZIP, hasta 10 MB cada uno.",
    empty: "Aún no hay archivos. Añada el primer recurso de su proyecto.",
  },
  proposals: {
    title: "Propuestas & pagos",
    body: "Revise su alcance personalizado, apruébelo y pague con sus créditos de RepGet.",
    empty: "Aún no hay propuestas. Su equipo del proyecto le enviará una aquí.",
  },
  milestones: {
    title: "Hitos del proyecto",
    body: {
      creation: "Siga su proyecto desde el primer briefing hasta el lanzamiento.",
      improvements: "Siga su proyecto desde la solicitud inicial hasta la finalización verificada.",
    },
    complete: "Completado",
    current: "Actual",
    upcoming: "Próximo",
  },
  rail: {
    domainMissing: { creation: "Dominio por decidir", improvements: "Sitio web no especificado" },
    journey: "Recorrido del proyecto",
    concept: { creation: "Primera dirección visual", improvements: "Lista de revisión" },
    openConcept: { creation: "Abrir el primer concepto", improvements: "Abrir plan de revisión" },
    team: "Su equipo del proyecto",
    teamRole: { creation: "Estudio web", improvements: "Mejoras de sitios web" },
    growTitle: "Listo para crecer",
    growBody: {
      creation: "Su sitio web ya está publicado. Descubra los planes de crecimiento de RepGet cuando lo desee.",
      improvements: "Sus mejoras están completadas. Descubra los planes de crecimiento de RepGet cuando lo desee.",
    },
    growCta: "Ver planes de crecimiento",
    declinedTitle: "Solicitud rechazada",
  },
  pay: {
    title: "Revise su propuesta",
    required: "Créditos necesarios",
    balance: "Su saldo",
    missing: "Créditos que faltan",
    note: "Los créditos se descuentan de su saldo de RepGet. Si no tiene suficientes, compre exactamente los créditos que faltan y vuelva para pagar.",
    cancel: "Cancelar",
    accept: "Aceptar & pagar {credits}",
    buy: "Comprar {credits}",
    paid: "Pago recibido. Su proyecto pasa a la siguiente etapa.",
  },
  approval: {
    changesTitle: "Solicitar cambios",
    feedback: "Sus comentarios",
    feedbackPlaceholder: "¿Qué le gustaría cambiar?",
    send: "Enviar comentarios",
    approvedToast: "Aprobado. Su equipo ya ha sido informado.",
    sentToast: "Comentarios enviados.",
  },
  edit: {
    title: "Editar el briefing del proyecto",
    name: "Nombre del proyecto",
    idea: { creation: "Su idea", improvements: "Mejoras solicitadas" },
    domain: { creation: "Dominio deseado (opcional)", improvements: "Sitio web existente (opcional)" },
    save: "Guardar briefing",
    saved: "Briefing del proyecto guardado.",
  },
  preview: {
    title: { creation: "Concepto del sitio web", improvements: "Plan de revisión de mejoras" },
    body: {
      creation: "Concepto inicial para {name}: un diseño inicial fijo para este tipo de sitio web, preparado a partir de su briefing. Es un borrador, no un sitio web publicado.",
      improvements: "Lista de revisión para {name}. Basada en su solicitud. No se ha realizado ninguna auditoría en vivo.",
    },
    close: "Cerrar",
  },
  locked: {
    title: "{tool} está bloqueado",
    body: {
      creation:
        "Esta cuenta está actualmente en modo Proyecto web. Tiene a su disposición la conversación del proyecto, los archivos y las herramientas de pago. Desbloquee la plataforma de crecimiento completa cuando su sitio web esté listo.",
      improvements:
        "Esta cuenta está actualmente en modo Mejoras del sitio web. Tiene a su disposición la conversación del proyecto, los archivos y las herramientas de pago. Desbloquee la plataforma de crecimiento completa cuando lo desee.",
    },
    back: "Volver al proyecto",
    cta: "Ver planes de crecimiento",
    studio: "Estudio web",
    sideTitle: { creation: "Acceso al proyecto web", improvements: "Acceso al proyecto de mejoras" },
    sideBody: {
      creation: "Las herramientas de crecimiento se desbloquean con un plan de crecimiento tras el lanzamiento.",
      improvements: "Las herramientas de crecimiento siguen disponibles con un plan de crecimiento elegible.",
    },
  },
  newProject_: {
    title: "Iniciar un nuevo proyecto",
    body: "Elija qué desea que haga nuestro equipo. Cada proyecto empieza con una conversación gratuita y una propuesta.",
    creation: ["Nuevo sitio web", "Convierta una idea en un sitio web, creado por nuestro equipo."],
    improvements: ["Mejoras del sitio web", "Corrija y mejore el sitio web que ya tiene."],
    redesign: ["Rediseño del sitio web", "Un nuevo diseño para su sitio web actual. Solo diseño, sin reparaciones técnicas."],
    redesignName: "Nombre del proyecto",
    redesignUrl: "Sitio web existente",
    redesignBrief: "¿Qué debe conseguir el nuevo diseño?",
    redesignBriefPlaceholder: "¿Qué le gusta, qué le parece anticuado, qué sitios web admira?",
    redesignSubmit: "Solicitar un rediseño",
    cancel: "Cancelar",
  },
  empty: {
    title: "Aún no hay proyectos web",
    body: "Empiece con una idea para un nuevo sitio web o pídanos que mejoremos el que ya tiene. Su conversación privada del proyecto se abre de inmediato.",
    creation: "Crear un sitio web",
    improvements: "Mejorar mi sitio web",
  },
  toasts: {
    sent: "Mensaje enviado.",
    attached: "Archivos adjuntos añadidos al proyecto.",
    claimed: "Su proyecto está listo. Su equipo le responderá aquí.",
    claiming: "Guardando su proyecto...",
    created: "Su solicitud se ha enviado. Su equipo le responderá aquí.",
  },
  cancel: "Cancelar",
  close: "Cerrar",
};

const fr: WorkspaceUiCopy = {
  breadcrumb: "Espace de travail",
  crumb: "Projets de site web",
  title: { creation: "Création d'un nouveau site web", improvements: "Amélioration de site web" },
  subtitle: {
    creation: "Votre espace privé pour créer, collaborer et lancer.",
    improvements: "Votre espace privé pour examiner, corriger et améliorer votre site web.",
  },
  newProject: "Nouveau projet",
  switchProject: "Projet",
  tabs: { conversation: "Conversation", brief: "Brief", files: "Fichiers", proposals: "Propositions", milestones: "Étapes", pending: "Une proposition vous attend" },
  projectDetails: "Détails du projet",
  closeDetails: "Fermer les détails",
  declined: "Refusé",
  chatDate: "Conversation du projet · {date}",
  composer: {
    placeholder: "Écrivez à l'équipe de votre projet...",
    attach: "Joindre des photos ou des documents",
    send: "Envoyer",
    private: "Conversation de projet privée",
    keys: "Entrée pour envoyer · Maj + Entrée pour une nouvelle ligne",
    uploading: "Envoi en cours...",
    passwords: "N'envoyez jamais de mots de passe ici. Ajoutez notre équipe comme utilisateur sur votre site.",
  },
  cards: {
    concept: { creation: "Concept du site web", improvements: "Plan d'examen des améliorations" },
    conceptTitle: { creation: "{name} · Première direction visuelle", improvements: "{name} · Liste de contrôle" },
    conceptBody: {
      creation: "Une direction de départ premium préparée à partir de votre brief. Notre équipe peut désormais affiner avec vous la structure, le style et les fonctionnalités.",
      improvements: "La liste de contrôle préparée à partir de votre demande. Notre équipe vérifie chaque point avant de chiffrer tout travail.",
    },
    openConcept: { creation: "Ouvrir le concept", improvements: "Ouvrir le plan d'examen" },
    download: { creation: "HTML", improvements: "Télécharger" },
    proposal: "Proposition",
    paid: "Payée",
    awaiting: "En attente de paiement",
    replaced: "Remplacée",
    credits: "{count} crédit|{count} crédits",
    creditsWord: "crédits",
    oneTime: "Paiement unique du projet. Examinez et acceptez la proposition avant le début des travaux.",
    paidNote: "Payée avec vos crédits.",
    replacedNote: "Remplacée par une proposition plus récente.",
    reviewPay: "Vérifier & payer",
    review: "Avis demandé",
    approved: "Approuvé",
    changes: "Modifications demandées",
    pending: "En attente",
    reviewDefault: {
      creation: "Examinez le concept actuel et donnez-nous votre avis.",
      improvements: "Examinez les modifications proposées et donnez-nous votre avis.",
    },
    viewConcept: { creation: "Voir le concept", improvements: "Voir le plan d'examen" },
    approve: "Approuver",
    requestChanges: "Demander des modifications",
    yourAnswer: "Votre réponse : {answer}",
    update: "Mise à jour du projet",
    updateDefault: "Avancement mis à jour.",
    paymentTitle: "Paiement reçu",
    paymentBody: "Nous avons reçu {credits}. Les travaux sur votre projet peuvent commencer.",
    briefUpdated: "Brief du projet mis à jour.",
    handover: { creation: "Livraison du site web", improvements: "Projet terminé" },
    visit: "Visiter le site web",
    downloadFile: "Télécharger le fichier",
    fileGone: "Ce fichier a été supprimé.",
  },
  brief: {
    title: "Brief du projet",
    body: "Les informations fournies au début de ce projet.",
    name: "Nom du projet",
    type: { creation: "Type de site web", improvements: "Axe d'amélioration" },
    idea: { creation: "Idée d'entreprise", improvements: "Améliorations demandées" },
    domain: { creation: "Domaine souhaité", improvements: "Site web existant" },
    requirements: "Exigences",
    toDecide: "À définir",
    edit: "Modifier le brief",
  },
  files: {
    title: "Fichiers du projet",
    attach: "Joindre",
    body: "Logos, photos, documents et livrables du site web. Images, PDF, Word et ZIP, jusqu'à 10 Mo chacun.",
    empty: "Aucun fichier pour l'instant. Ajoutez le premier élément de votre projet.",
  },
  proposals: {
    title: "Propositions & paiements",
    body: "Examinez votre périmètre sur mesure, approuvez-le et payez avec vos crédits RepGet.",
    empty: "Aucune proposition pour l'instant. L'équipe de votre projet vous en enverra une ici.",
  },
  milestones: {
    title: "Étapes du projet",
    body: {
      creation: "Suivez votre projet de votre premier brief jusqu'au lancement.",
      improvements: "Suivez votre projet de la demande initiale jusqu'à l'achèvement vérifié.",
    },
    complete: "Terminée",
    current: "En cours",
    upcoming: "À venir",
  },
  rail: {
    domainMissing: { creation: "Domaine à définir", improvements: "Site web non précisé" },
    journey: "Parcours du projet",
    concept: { creation: "Première direction visuelle", improvements: "Liste de contrôle" },
    openConcept: { creation: "Ouvrir le premier concept", improvements: "Ouvrir le plan d'examen" },
    team: "L'équipe de votre projet",
    teamRole: { creation: "Studio web", improvements: "Amélioration de sites web" },
    growTitle: "Prêt à grandir",
    growBody: {
      creation: "Votre site web est en ligne. Découvrez les offres de croissance RepGet quand vous le souhaitez.",
      improvements: "Vos améliorations sont terminées. Découvrez les offres de croissance RepGet quand vous le souhaitez.",
    },
    growCta: "Découvrir les offres de croissance",
    declinedTitle: "Demande refusée",
  },
  pay: {
    title: "Examinez votre proposition",
    required: "Crédits nécessaires",
    balance: "Votre solde",
    missing: "Crédits manquants",
    note: "Les crédits sont prélevés sur votre solde RepGet. S'il vous en manque, achetez exactement les crédits manquants, puis revenez payer.",
    cancel: "Annuler",
    accept: "Accepter & payer {credits}",
    buy: "Acheter {credits}",
    paid: "Paiement reçu. Votre projet passe à l'étape suivante.",
  },
  approval: {
    changesTitle: "Demander des modifications",
    feedback: "Votre avis",
    feedbackPlaceholder: "Que souhaitez-vous modifier ?",
    send: "Envoyer mon avis",
    approvedToast: "Approuvé. Votre équipe a été prévenue.",
    sentToast: "Avis envoyé.",
  },
  edit: {
    title: "Modifier le brief du projet",
    name: "Nom du projet",
    idea: { creation: "Votre idée", improvements: "Améliorations demandées" },
    domain: { creation: "Domaine souhaité (facultatif)", improvements: "Site web existant (facultatif)" },
    save: "Enregistrer le brief",
    saved: "Brief du projet enregistré.",
  },
  preview: {
    title: { creation: "Concept du site web", improvements: "Plan d'examen des améliorations" },
    body: {
      creation: "Concept de départ pour {name} : un design de départ fixe pour ce type de site web, préparé à partir de votre brief. Une ébauche, pas un site web en ligne.",
      improvements: "Liste de contrôle pour {name}. Basée sur votre demande. Aucun audit en direct n'a été effectué.",
    },
    close: "Fermer",
  },
  locked: {
    title: "{tool} est verrouillé",
    body: {
      creation:
        "Ce compte est actuellement en mode Projet de site web. La conversation de votre projet, vos fichiers et les outils de paiement sont disponibles. Débloquez la plateforme de croissance complète lorsque votre site web sera prêt.",
      improvements:
        "Ce compte est actuellement en mode Amélioration de site web. La conversation de votre projet, vos fichiers et les outils de paiement sont disponibles. Débloquez la plateforme de croissance complète lorsque vous le souhaitez.",
    },
    back: "Retour au projet",
    cta: "Découvrir les offres de croissance",
    studio: "Studio web",
    sideTitle: { creation: "Accès au projet de site web", improvements: "Accès au projet d'amélioration" },
    sideBody: {
      creation: "Les outils de croissance se débloquent avec une offre de croissance après le lancement.",
      improvements: "Les outils de croissance restent disponibles avec une offre de croissance éligible.",
    },
  },
  newProject_: {
    title: "Démarrer un nouveau projet",
    body: "Choisissez ce que vous souhaitez confier à notre équipe. Chaque projet commence par une conversation gratuite et une proposition.",
    creation: ["Nouveau site web", "Transformez une idée en site web, réalisé par notre équipe."],
    improvements: ["Amélioration de site web", "Corrigez et améliorez le site web que vous avez déjà."],
    redesign: ["Refonte de site web", "Un nouveau design pour votre site web existant. Design uniquement, sans réparations techniques."],
    redesignName: "Nom du projet",
    redesignUrl: "Site web existant",
    redesignBrief: "Que doit apporter le nouveau design ?",
    redesignBriefPlaceholder: "Qu'aimez-vous, qu'est-ce qui vous semble daté, quels sites web admirez-vous ?",
    redesignSubmit: "Demander une refonte",
    cancel: "Annuler",
  },
  empty: {
    title: "Aucun projet de site web pour l'instant",
    body: "Commencez par une idée de nouveau site web, ou demandez-nous d'améliorer celui que vous avez. La conversation privée de votre projet s'ouvre immédiatement.",
    creation: "Créer un site web",
    improvements: "Améliorer mon site web",
  },
  toasts: {
    sent: "Message envoyé.",
    attached: "Pièces jointes ajoutées au projet.",
    claimed: "Votre projet est prêt. Votre équipe vous répondra ici.",
    claiming: "Enregistrement de votre projet...",
    created: "Votre demande a été envoyée. Votre équipe vous répondra ici.",
  },
  cancel: "Annuler",
  close: "Fermer",
};

const it: WorkspaceUiCopy = {
  breadcrumb: "Area di lavoro",
  crumb: "Progetti di siti web",
  title: { creation: "Creazione di un nuovo sito web", improvements: "Miglioramenti del sito web" },
  subtitle: {
    creation: "Il Suo spazio privato per creare, collaborare e lanciare.",
    improvements: "Il Suo spazio privato per verificare, correggere e migliorare il Suo sito web.",
  },
  newProject: "Nuovo progetto",
  switchProject: "Progetto",
  tabs: { conversation: "Conversazione", brief: "Brief", files: "File", proposals: "Proposte", milestones: "Tappe", pending: "C'è una proposta in attesa" },
  projectDetails: "Dettagli del progetto",
  closeDetails: "Chiudi dettagli",
  declined: "Rifiutato",
  chatDate: "Conversazione del progetto · {date}",
  composer: {
    placeholder: "Scriva al team del Suo progetto...",
    attach: "Allega foto o documenti",
    send: "Invia",
    private: "Conversazione privata del progetto",
    keys: "Invio per inviare · Maiusc + Invio per andare a capo",
    uploading: "Caricamento...",
    passwords: "Non invii mai password qui. Aggiunga il nostro team come utente sul Suo sito.",
  },
  cards: {
    concept: { creation: "Concept del sito web", improvements: "Piano di verifica dei miglioramenti" },
    conceptTitle: { creation: "{name} · Prima direzione visiva", improvements: "{name} · Checklist di verifica" },
    conceptBody: {
      creation: "Una direzione iniziale premium preparata a partire dal Suo brief. Ora il nostro team può perfezionare con Lei struttura, stile e funzionalità.",
      improvements: "La checklist di verifica preparata a partire dalla Sua richiesta. Il nostro team verifica ogni punto prima di preventivare qualsiasi lavoro.",
    },
    openConcept: { creation: "Apri il concept", improvements: "Apri il piano di verifica" },
    download: { creation: "HTML", improvements: "Scarica" },
    proposal: "Proposta",
    paid: "Pagata",
    awaiting: "In attesa di pagamento",
    replaced: "Sostituita",
    credits: "{count} credito|{count} crediti",
    creditsWord: "crediti",
    oneTime: "Pagamento unico del progetto. Esamini e accetti la proposta prima che inizi il lavoro.",
    paidNote: "Pagata con i Suoi crediti.",
    replacedNote: "Sostituita da una proposta più recente.",
    reviewPay: "Verifica & paga",
    review: "Verifica richiesta",
    approved: "Approvato",
    changes: "Modifiche richieste",
    pending: "In attesa",
    reviewDefault: {
      creation: "Esamini il concept attuale e ci dia il Suo parere.",
      improvements: "Esamini le modifiche proposte e ci dia il Suo parere.",
    },
    viewConcept: { creation: "Vedi il concept", improvements: "Vedi il piano di verifica" },
    approve: "Approva",
    requestChanges: "Richiedi modifiche",
    yourAnswer: "La Sua risposta: {answer}",
    update: "Aggiornamento del progetto",
    updateDefault: "Avanzamento aggiornato.",
    paymentTitle: "Pagamento ricevuto",
    paymentBody: "Abbiamo ricevuto {credits}. Il lavoro sul Suo progetto può iniziare.",
    briefUpdated: "Brief del progetto aggiornato.",
    handover: { creation: "Consegna del sito web", improvements: "Progetto completato" },
    visit: "Visita il sito web",
    downloadFile: "Scarica il file",
    fileGone: "Questo file è stato rimosso.",
  },
  brief: {
    title: "Brief del progetto",
    body: "Le informazioni inviate all'inizio di questo progetto.",
    name: "Nome del progetto",
    type: { creation: "Tipo di sito web", improvements: "Obiettivo del miglioramento" },
    idea: { creation: "Idea di business", improvements: "Miglioramenti richiesti" },
    domain: { creation: "Dominio desiderato", improvements: "Sito web esistente" },
    requirements: "Requisiti",
    toDecide: "Da decidere",
    edit: "Modifica il brief",
  },
  files: {
    title: "File del progetto",
    attach: "Allega",
    body: "Loghi, foto, documenti e materiali del sito web. Immagini, PDF, Word e ZIP, fino a 10 MB ciascuno.",
    empty: "Ancora nessun file. Aggiunga il primo materiale del Suo progetto.",
  },
  proposals: {
    title: "Proposte & pagamenti",
    body: "Esamini il Suo perimetro su misura, lo approvi e paghi con i Suoi crediti RepGet.",
    empty: "Ancora nessuna proposta. Il team del Suo progetto Gliene invierà una qui.",
  },
  milestones: {
    title: "Tappe del progetto",
    body: {
      creation: "Segua il Suo progetto dal primo brief fino al lancio.",
      improvements: "Segua il Suo progetto dalla richiesta iniziale fino al completamento verificato.",
    },
    complete: "Completata",
    current: "In corso",
    upcoming: "Prossima",
  },
  rail: {
    domainMissing: { creation: "Dominio da decidere", improvements: "Sito web non indicato" },
    journey: "Percorso del progetto",
    concept: { creation: "Prima direzione visiva", improvements: "Checklist di verifica" },
    openConcept: { creation: "Apri il primo concept", improvements: "Apri il piano di verifica" },
    team: "Il team del Suo progetto",
    teamRole: { creation: "Studio web", improvements: "Miglioramenti di siti web" },
    growTitle: "Pronto a crescere",
    growBody: {
      creation: "Il Suo sito web è online. Scopra i piani di crescita di RepGet quando desidera.",
      improvements: "I Suoi miglioramenti sono completati. Scopra i piani di crescita di RepGet quando desidera.",
    },
    growCta: "Scopri i piani di crescita",
    declinedTitle: "Richiesta rifiutata",
  },
  pay: {
    title: "Esamini la Sua proposta",
    required: "Crediti necessari",
    balance: "Il Suo saldo",
    missing: "Crediti mancanti",
    note: "I crediti vengono scalati dal Suo saldo RepGet. Se non bastano, acquisti esattamente i crediti mancanti e torni a pagare.",
    cancel: "Annulla",
    accept: "Accetta & paga {credits}",
    buy: "Acquista {credits}",
    paid: "Pagamento ricevuto. Il Suo progetto passa alla fase successiva.",
  },
  approval: {
    changesTitle: "Richiedi modifiche",
    feedback: "Il Suo parere",
    feedbackPlaceholder: "Che cosa desidera modificare?",
    send: "Invia il parere",
    approvedToast: "Approvato. Il Suo team è stato avvisato.",
    sentToast: "Parere inviato.",
  },
  edit: {
    title: "Modifica il brief del progetto",
    name: "Nome del progetto",
    idea: { creation: "La Sua idea", improvements: "Miglioramenti richiesti" },
    domain: { creation: "Dominio desiderato (facoltativo)", improvements: "Sito web esistente (facoltativo)" },
    save: "Salva il brief",
    saved: "Brief del progetto salvato.",
  },
  preview: {
    title: { creation: "Concept del sito web", improvements: "Piano di verifica dei miglioramenti" },
    body: {
      creation: "Concept iniziale per {name}: un design di partenza fisso per questo tipo di sito web, preparato a partire dal Suo brief. Una bozza, non un sito web online.",
      improvements: "Checklist di verifica per {name}. Basata sulla Sua richiesta. Non è stato eseguito alcun audit dal vivo.",
    },
    close: "Chiudi",
  },
  locked: {
    title: "{tool} è bloccato",
    body: {
      creation:
        "Questo account è attualmente in modalità Progetto sito web. La conversazione del progetto, i file e gli strumenti di pagamento sono disponibili. Sblocchi la piattaforma di crescita completa quando il Suo sito web sarà pronto.",
      improvements:
        "Questo account è attualmente in modalità Miglioramenti del sito web. La conversazione del progetto, i file e gli strumenti di pagamento sono disponibili. Sblocchi la piattaforma di crescita completa quando desidera.",
    },
    back: "Torna al progetto",
    cta: "Scopri i piani di crescita",
    studio: "Studio web",
    sideTitle: { creation: "Accesso al progetto del sito web", improvements: "Accesso al progetto di miglioramento" },
    sideBody: {
      creation: "Gli strumenti di crescita si sbloccano con un piano di crescita dopo il lancio.",
      improvements: "Gli strumenti di crescita restano disponibili con un piano di crescita idoneo.",
    },
  },
  newProject_: {
    title: "Avvia un nuovo progetto",
    body: "Scelga che cosa desidera affidare al nostro team. Ogni progetto inizia con una conversazione gratuita e una proposta.",
    creation: ["Nuovo sito web", "Trasformi un'idea in un sito web, realizzato dal nostro team."],
    improvements: ["Miglioramenti del sito web", "Correzioni e miglioramenti per il sito web che ha già."],
    redesign: ["Restyling del sito web", "Un nuovo design per il Suo sito web esistente. Solo design, nessuna riparazione tecnica."],
    redesignName: "Nome del progetto",
    redesignUrl: "Sito web esistente",
    redesignBrief: "Che cosa deve ottenere il nuovo design?",
    redesignBriefPlaceholder: "Che cosa Le piace, che cosa sembra datato, quali siti web ammira?",
    redesignSubmit: "Richiedi un restyling",
    cancel: "Annulla",
  },
  empty: {
    title: "Ancora nessun progetto di sito web",
    body: "Inizi con un'idea per un nuovo sito web, oppure ci chieda di migliorare quello che ha. La conversazione privata del Suo progetto si apre subito.",
    creation: "Crea un sito web",
    improvements: "Migliora il mio sito web",
  },
  toasts: {
    sent: "Messaggio inviato.",
    attached: "Allegati aggiunti al progetto.",
    claimed: "Il Suo progetto è pronto. Il Suo team Le risponderà qui.",
    claiming: "Salvataggio del progetto...",
    created: "La Sua richiesta è stata inviata. Il Suo team Le risponderà qui.",
  },
  cancel: "Annulla",
  close: "Chiudi",
};

const de: WorkspaceUiCopy = {
  breadcrumb: "Arbeitsbereich",
  crumb: "Website-Projekte",
  title: { creation: "Neue Website erstellen", improvements: "Website-Verbesserungen" },
  subtitle: {
    creation: "Ihr privater Bereich zum Erstellen, Zusammenarbeiten und Starten.",
    improvements: "Ihr privater Bereich zum Prüfen, Korrigieren und Verbessern Ihrer Website.",
  },
  newProject: "Neues Projekt",
  switchProject: "Projekt",
  tabs: { conversation: "Unterhaltung", brief: "Briefing", files: "Dateien", proposals: "Angebote", milestones: "Meilensteine", pending: "Ein Angebot wartet auf Sie" },
  projectDetails: "Projektdetails",
  closeDetails: "Details schließen",
  declined: "Abgelehnt",
  chatDate: "Projektunterhaltung · {date}",
  composer: {
    placeholder: "Nachricht an Ihr Projektteam...",
    attach: "Fotos oder Dokumente anhängen",
    send: "Senden",
    private: "Private Projektunterhaltung",
    keys: "Enter zum Senden · Umschalt + Enter für eine neue Zeile",
    uploading: "Wird hochgeladen...",
    passwords: "Senden Sie hier niemals Passwörter. Fügen Sie unser Team als Benutzer auf Ihrer Website hinzu.",
  },
  cards: {
    concept: { creation: "Website-Konzept", improvements: "Prüfplan für Verbesserungen" },
    conceptTitle: { creation: "{name} · Erste visuelle Richtung", improvements: "{name} · Prüfliste" },
    conceptBody: {
      creation: "Eine hochwertige Ausgangsrichtung, erstellt auf Grundlage Ihres Briefings. Unser Team kann jetzt gemeinsam mit Ihnen Struktur, Stil und Funktionen verfeinern.",
      improvements: "Die Prüfliste, erstellt auf Grundlage Ihrer Anfrage. Unser Team prüft jeden Punkt, bevor es ein Angebot für Arbeiten erstellt.",
    },
    openConcept: { creation: "Konzept öffnen", improvements: "Prüfplan öffnen" },
    download: { creation: "HTML", improvements: "Herunterladen" },
    proposal: "Angebot",
    paid: "Bezahlt",
    awaiting: "Zahlung ausstehend",
    replaced: "Ersetzt",
    credits: "{count} Credit|{count} Credits",
    creditsWord: "Credits",
    oneTime: "Einmalige Projektzahlung. Prüfen und akzeptieren Sie das Angebot, bevor die Arbeit beginnt.",
    paidNote: "Mit Ihren Credits bezahlt.",
    replacedNote: "Durch ein neueres Angebot ersetzt.",
    reviewPay: "Prüfen & bezahlen",
    review: "Prüfung angefordert",
    approved: "Freigegeben",
    changes: "Änderungen angefordert",
    pending: "Ausstehend",
    reviewDefault: {
      creation: "Prüfen Sie das aktuelle Konzept und teilen Sie uns Ihr Feedback mit.",
      improvements: "Prüfen Sie die vorgeschlagenen Änderungen und teilen Sie uns Ihr Feedback mit.",
    },
    viewConcept: { creation: "Konzept ansehen", improvements: "Prüfplan ansehen" },
    approve: "Freigeben",
    requestChanges: "Änderungen anfordern",
    yourAnswer: "Ihre Antwort: {answer}",
    update: "Projekt-Update",
    updateDefault: "Fortschritt aktualisiert.",
    paymentTitle: "Zahlung erhalten",
    paymentBody: "{credits} erhalten. Die Arbeit an Ihrem Projekt kann beginnen.",
    briefUpdated: "Projektbriefing aktualisiert.",
    handover: { creation: "Website-Übergabe", improvements: "Projekt abgeschlossen" },
    visit: "Website besuchen",
    downloadFile: "Datei herunterladen",
    fileGone: "Diese Datei wurde entfernt.",
  },
  brief: {
    title: "Projektbriefing",
    body: "Die Angaben, die zu Beginn dieses Projekts übermittelt wurden.",
    name: "Projektname",
    type: { creation: "Website-Typ", improvements: "Schwerpunkt der Verbesserung" },
    idea: { creation: "Geschäftsidee", improvements: "Gewünschte Verbesserungen" },
    domain: { creation: "Gewünschte Domain", improvements: "Bestehende Website" },
    requirements: "Anforderungen",
    toDecide: "Noch offen",
    edit: "Briefing bearbeiten",
  },
  files: {
    title: "Projektdateien",
    attach: "Anhängen",
    body: "Logos, Fotos, Dokumente und Website-Lieferungen. Bilder, PDF, Word und ZIP, jeweils bis zu 10 MB.",
    empty: "Noch keine Dateien. Fügen Sie die erste Datei Ihres Projekts hinzu.",
  },
  proposals: {
    title: "Angebote & Zahlungen",
    body: "Prüfen Sie Ihren individuellen Leistungsumfang, geben Sie ihn frei und bezahlen Sie mit Ihren RepGet-Credits.",
    empty: "Noch keine Angebote. Ihr Projektteam sendet Ihnen hier eines.",
  },
  milestones: {
    title: "Projektmeilensteine",
    body: {
      creation: "Verfolgen Sie Ihr Projekt vom ersten Briefing bis zum Launch.",
      improvements: "Verfolgen Sie Ihr Projekt von der ersten Anfrage bis zum geprüften Abschluss.",
    },
    complete: "Abgeschlossen",
    current: "Aktuell",
    upcoming: "Demnächst",
  },
  rail: {
    domainMissing: { creation: "Domain noch offen", improvements: "Website nicht angegeben" },
    journey: "Projektverlauf",
    concept: { creation: "Erste visuelle Richtung", improvements: "Prüfliste" },
    openConcept: { creation: "Erstes Konzept öffnen", improvements: "Prüfplan öffnen" },
    team: "Ihr Projektteam",
    teamRole: { creation: "Website-Studio", improvements: "Website-Verbesserungen" },
    growTitle: "Bereit zu wachsen",
    growBody: {
      creation: "Ihre Website ist live. Entdecken Sie die Wachstumspläne von RepGet, wann immer Sie möchten.",
      improvements: "Ihre Verbesserungen sind abgeschlossen. Entdecken Sie die Wachstumspläne von RepGet, wann immer Sie möchten.",
    },
    growCta: "Wachstumspläne entdecken",
    declinedTitle: "Anfrage abgelehnt",
  },
  pay: {
    title: "Prüfen Sie Ihr Angebot",
    required: "Benötigte Credits",
    balance: "Ihr Guthaben",
    missing: "Fehlende Credits",
    note: "Die Credits werden von Ihrem RepGet-Guthaben abgebucht. Reicht es nicht, kaufen Sie genau die fehlenden Credits und kehren Sie zum Bezahlen zurück.",
    cancel: "Abbrechen",
    accept: "Akzeptieren & {credits} bezahlen",
    buy: "{credits} kaufen",
    paid: "Zahlung erhalten. Ihr Projekt geht in die nächste Phase.",
  },
  approval: {
    changesTitle: "Änderungen anfordern",
    feedback: "Ihr Feedback",
    feedbackPlaceholder: "Was möchten Sie ändern?",
    send: "Feedback senden",
    approvedToast: "Freigegeben. Ihr Team wurde informiert.",
    sentToast: "Feedback gesendet.",
  },
  edit: {
    title: "Projektbriefing bearbeiten",
    name: "Projektname",
    idea: { creation: "Ihre Idee", improvements: "Gewünschte Verbesserungen" },
    domain: { creation: "Gewünschte Domain (optional)", improvements: "Bestehende Website (optional)" },
    save: "Briefing speichern",
    saved: "Projektbriefing gespeichert.",
  },
  preview: {
    title: { creation: "Website-Konzept", improvements: "Prüfplan für Verbesserungen" },
    body: {
      creation: "Ausgangskonzept für {name}: ein festes Ausgangsdesign für diese Art von Website, erstellt auf Grundlage Ihres Briefings. Ein Entwurf, keine Live-Website.",
      improvements: "Prüfliste für {name}. Basierend auf Ihrer Anfrage. Es wurde kein Live-Audit durchgeführt.",
    },
    close: "Schließen",
  },
  locked: {
    title: "{tool} ist gesperrt",
    body: {
      creation:
        "Dieses Konto befindet sich derzeit im Modus Website-Projekt. Ihre Projektunterhaltung, Dateien und Zahlungsfunktionen stehen Ihnen zur Verfügung. Schalten Sie die vollständige Wachstumsplattform frei, sobald Ihre Website fertig ist.",
      improvements:
        "Dieses Konto befindet sich derzeit im Modus Website-Verbesserungen. Ihre Projektunterhaltung, Dateien und Zahlungsfunktionen stehen Ihnen zur Verfügung. Schalten Sie die vollständige Wachstumsplattform frei, sobald Sie bereit sind.",
    },
    back: "Zurück zum Projekt",
    cta: "Wachstumspläne entdecken",
    studio: "Website-Studio",
    sideTitle: { creation: "Zugang zum Website-Projekt", improvements: "Zugang zum Verbesserungsprojekt" },
    sideBody: {
      creation: "Die Wachstumstools werden nach dem Launch mit einem Wachstumsplan freigeschaltet.",
      improvements: "Die Wachstumstools bleiben mit einem berechtigten Wachstumsplan verfügbar.",
    },
  },
  newProject_: {
    title: "Neues Projekt starten",
    body: "Wählen Sie aus, was unser Team für Sie tun soll. Jedes Projekt beginnt mit einem kostenlosen Gespräch und einem Angebot.",
    creation: ["Neue Website", "Aus Ihrer Idee wird eine Website, erstellt von unserem Team."],
    improvements: ["Website-Verbesserungen", "Ihre bestehende Website korrigieren und verbessern."],
    redesign: ["Website-Redesign", "Ein neues Design für Ihre bestehende Website. Nur Design, keine technischen Reparaturen."],
    redesignName: "Projektname",
    redesignUrl: "Bestehende Website",
    redesignBrief: "Was soll das neue Design erreichen?",
    redesignBriefPlaceholder: "Was gefällt Ihnen, was wirkt veraltet, welche Websites bewundern Sie?",
    redesignSubmit: "Redesign anfragen",
    cancel: "Abbrechen",
  },
  empty: {
    title: "Noch keine Website-Projekte",
    body: "Beginnen Sie mit einer Idee für eine neue Website oder bitten Sie uns, Ihre bestehende zu verbessern. Ihre private Projektunterhaltung öffnet sich sofort.",
    creation: "Website erstellen",
    improvements: "Meine Website verbessern",
  },
  toasts: {
    sent: "Nachricht gesendet.",
    attached: "Anhänge zum Projekt hinzugefügt.",
    claimed: "Ihr Projekt ist bereit. Ihr Team antwortet Ihnen hier.",
    claiming: "Ihr Projekt wird gespeichert...",
    created: "Ihre Anfrage wurde gesendet. Ihr Team antwortet Ihnen hier.",
  },
  cancel: "Abbrechen",
  close: "Schließen",
};

const ro: WorkspaceUiCopy = {
  breadcrumb: "Spațiu de lucru",
  crumb: "Proiecte de site",
  title: { creation: "Creare site nou", improvements: "Îmbunătățiri site" },
  subtitle: {
    creation: "Spațiul dumneavoastră privat pentru a crea, a colabora și a lansa.",
    improvements: "Spațiul dumneavoastră privat pentru a verifica, a repara și a îmbunătăți site-ul.",
  },
  newProject: "Proiect nou",
  switchProject: "Proiect",
  tabs: { conversation: "Conversație", brief: "Brief", files: "Fișiere", proposals: "Propuneri", milestones: "Etape", pending: "Vă așteaptă o propunere" },
  projectDetails: "Detalii proiect",
  closeDetails: "Închideți detaliile",
  declined: "Refuzat",
  chatDate: "Conversația proiectului · {date}",
  composer: {
    placeholder: "Scrieți echipei proiectului...",
    attach: "Atașați fotografii sau documente",
    send: "Trimiteți",
    private: "Conversație privată a proiectului",
    keys: "Enter pentru a trimite · Shift + Enter pentru un rând nou",
    uploading: "Se încarcă...",
    passwords: "Nu trimiteți niciodată parole aici. Adăugați echipa noastră ca utilizator pe site-ul dumneavoastră.",
  },
  cards: {
    concept: { creation: "Concept site", improvements: "Plan de verificare a îmbunătățirilor" },
    conceptTitle: { creation: "{name} · Prima direcție vizuală", improvements: "{name} · Listă de verificare" },
    conceptBody: {
      creation: "O direcție de pornire premium, pregătită pe baza brief-ului dumneavoastră. Echipa noastră poate rafina acum împreună cu dumneavoastră structura, stilul și funcționalitatea.",
      improvements: "Lista de verificare pregătită pe baza solicitării dumneavoastră. Echipa noastră verifică fiecare punct înainte de a estima costul oricărei lucrări.",
    },
    openConcept: { creation: "Deschideți conceptul", improvements: "Deschideți planul de verificare" },
    download: { creation: "HTML", improvements: "Descărcați" },
    proposal: "Propunere",
    paid: "Plătită",
    awaiting: "În așteptarea plății",
    replaced: "Înlocuită",
    credits: "{count} credit|{count} credite|{count} de credite",
    creditsWord: "credite",
    oneTime: "Plată unică pentru proiect. Verificați și acceptați propunerea înainte de începerea lucrului.",
    paidNote: "Plătită din creditele dumneavoastră.",
    replacedNote: "Înlocuită de o propunere mai nouă.",
    reviewPay: "Verificați & plătiți",
    review: "Verificare solicitată",
    approved: "Aprobat",
    changes: "Modificări solicitate",
    pending: "În așteptare",
    reviewDefault: {
      creation: "Verificați conceptul actual și spuneți-ne părerea dumneavoastră.",
      improvements: "Verificați modificările propuse și spuneți-ne părerea dumneavoastră.",
    },
    viewConcept: { creation: "Vedeți conceptul", improvements: "Vedeți planul de verificare" },
    approve: "Aprobați",
    requestChanges: "Solicitați modificări",
    yourAnswer: "Răspunsul dumneavoastră: {answer}",
    update: "Actualizare proiect",
    updateDefault: "Progres actualizat.",
    paymentTitle: "Plată primită",
    paymentBody: "Am primit {credits}. Lucrul la proiectul dumneavoastră poate începe.",
    briefUpdated: "Brief-ul proiectului a fost actualizat.",
    handover: { creation: "Predarea site-ului", improvements: "Proiect finalizat" },
    visit: "Vizitați site-ul",
    downloadFile: "Descărcați fișierul",
    fileGone: "Acest fișier a fost eliminat.",
  },
  brief: {
    title: "Brief-ul proiectului",
    body: "Informațiile trimise la începutul acestui proiect.",
    name: "Numele proiectului",
    type: { creation: "Tipul site-ului", improvements: "Direcția îmbunătățirii" },
    idea: { creation: "Ideea de afacere", improvements: "Îmbunătățiri solicitate" },
    domain: { creation: "Domeniul dorit", improvements: "Site-ul existent" },
    requirements: "Cerințe",
    toDecide: "De stabilit",
    edit: "Editați brief-ul",
  },
  files: {
    title: "Fișierele proiectului",
    attach: "Atașați",
    body: "Logouri, fotografii, documente și livrabile pentru site. Imagini, PDF, Word și ZIP, de până la 10 MB fiecare.",
    empty: "Încă nu există fișiere. Adăugați primul material al proiectului.",
  },
  proposals: {
    title: "Propuneri & plăți",
    body: "Verificați oferta personalizată, aprobați-o și plătiți cu creditele dumneavoastră RepGet.",
    empty: "Încă nu există propuneri. Echipa proiectului vă va trimite una aici.",
  },
  milestones: {
    title: "Etapele proiectului",
    body: {
      creation: "Urmăriți proiectul de la primul brief până la lansare.",
      improvements: "Urmăriți proiectul de la solicitarea inițială până la finalizarea verificată.",
    },
    complete: "Finalizată",
    current: "Curentă",
    upcoming: "Urmează",
  },
  rail: {
    domainMissing: { creation: "Domeniu de stabilit", improvements: "Site nespecificat" },
    journey: "Parcursul proiectului",
    concept: { creation: "Prima direcție vizuală", improvements: "Listă de verificare" },
    openConcept: { creation: "Deschideți primul concept", improvements: "Deschideți planul de verificare" },
    team: "Echipa proiectului dumneavoastră",
    teamRole: { creation: "Studio de site-uri", improvements: "Îmbunătățiri de site-uri" },
    growTitle: "Gata de creștere",
    growBody: {
      creation: "Site-ul dumneavoastră este online. Descoperiți planurile de creștere RepGet oricând doriți.",
      improvements: "Îmbunătățirile sunt finalizate. Descoperiți planurile de creștere RepGet oricând doriți.",
    },
    growCta: "Descoperiți planurile de creștere",
    declinedTitle: "Solicitare refuzată",
  },
  pay: {
    title: "Verificați propunerea",
    required: "Credite necesare",
    balance: "Soldul dumneavoastră",
    missing: "Credite lipsă",
    note: "Creditele se scad din soldul dumneavoastră RepGet. Dacă nu ajung, cumpărați exact creditele lipsă și reveniți pentru plată.",
    cancel: "Anulați",
    accept: "Acceptați & plătiți {credits}",
    buy: "Cumpărați {credits}",
    paid: "Plată primită. Proiectul dumneavoastră trece la etapa următoare.",
  },
  approval: {
    changesTitle: "Solicitați modificări",
    feedback: "Părerea dumneavoastră",
    feedbackPlaceholder: "Ce doriți să modificați?",
    send: "Trimiteți părerea",
    approvedToast: "Aprobat. Echipa dumneavoastră a fost anunțată.",
    sentToast: "Părere trimisă.",
  },
  edit: {
    title: "Editați brief-ul proiectului",
    name: "Numele proiectului",
    idea: { creation: "Ideea dumneavoastră", improvements: "Îmbunătățiri solicitate" },
    domain: { creation: "Domeniul dorit (opțional)", improvements: "Site-ul existent (opțional)" },
    save: "Salvați brief-ul",
    saved: "Brief-ul proiectului a fost salvat.",
  },
  preview: {
    title: { creation: "Concept site", improvements: "Plan de verificare a îmbunătățirilor" },
    body: {
      creation: "Concept de pornire pentru {name}: un design de pornire fix pentru acest tip de site, pregătit pe baza brief-ului dumneavoastră. O schiță, nu un site publicat.",
      improvements: "Listă de verificare pentru {name}. Pe baza solicitării dumneavoastră. Nu a fost efectuat niciun audit live.",
    },
    close: "Închideți",
  },
  locked: {
    title: "{tool} este blocat",
    body: {
      creation:
        "Acest cont este momentan în modul Proiect de site. Conversația proiectului, fișierele și instrumentele de plată sunt disponibile. Deblocați platforma completă de creștere când site-ul dumneavoastră este gata.",
      improvements:
        "Acest cont este momentan în modul Îmbunătățiri site. Conversația proiectului, fișierele și instrumentele de plată sunt disponibile. Deblocați platforma completă de creștere oricând doriți.",
    },
    back: "Înapoi la proiect",
    cta: "Descoperiți planurile de creștere",
    studio: "Studio web",
    sideTitle: { creation: "Acces la proiectul de site", improvements: "Acces la proiectul de îmbunătățire" },
    sideBody: {
      creation: "Instrumentele de creștere se deblochează cu un plan de creștere după lansare.",
      improvements: "Instrumentele de creștere rămân disponibile printr-un plan de creștere eligibil.",
    },
  },
  newProject_: {
    title: "Începeți un proiect nou",
    body: "Alegeți ce doriți să facă echipa noastră. Fiecare proiect începe cu o conversație gratuită și o propunere.",
    creation: ["Site nou", "Transformați o idee într-un site, construit de echipa noastră."],
    improvements: ["Îmbunătățiri site", "Reparați și îmbunătățiți site-ul pe care îl aveți deja."],
    redesign: ["Redesign site", "Un design nou pentru site-ul dumneavoastră existent. Doar design, fără reparații tehnice."],
    redesignName: "Numele proiectului",
    redesignUrl: "Site-ul existent",
    redesignBrief: "Ce ar trebui să obțină noul design?",
    redesignBriefPlaceholder: "Ce vă place, ce pare depășit, ce site-uri admirați?",
    redesignSubmit: "Solicitați un redesign",
    cancel: "Anulați",
  },
  empty: {
    title: "Încă nu aveți proiecte de site",
    body: "Începeți cu o idee pentru un site nou sau cereți-ne să îl îmbunătățim pe cel existent. Conversația privată a proiectului se deschide imediat.",
    creation: "Creați un site",
    improvements: "Îmbunătățiți-mi site-ul",
  },
  toasts: {
    sent: "Mesaj trimis.",
    attached: "Atașamentele au fost adăugate la proiect.",
    claimed: "Proiectul dumneavoastră este gata. Echipa vă va răspunde aici.",
    claiming: "Se salvează proiectul...",
    created: "Solicitarea dumneavoastră a fost trimisă. Echipa vă va răspunde aici.",
  },
  cancel: "Anulați",
  close: "Închideți",
};

export const WORKSPACE_UI_COPY: Record<Locale, WorkspaceUiCopy> = { en, es, fr, it, de, ro };
