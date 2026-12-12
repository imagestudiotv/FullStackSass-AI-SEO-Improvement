import type { Locale } from "@/lib/i18n/config";
import type { CustomerLinkStatus } from "@/lib/backlinks/v2/customer-status";

/**
 * Backlink matching v2, customer copy (Dec 12 ticket, stream S8): each
 * partner link's status with its dates on Earned Backlinks and Hosted links
 * (components/reports/link-status-steps.tsx), in the six app languages and
 * the formal address the app uses. "{date}" is a formatted date.
 */

export type LinkStatusCopy = {
  /** Accessible name of the steps list. */
  label: string;
  status: Record<CustomerLinkStatus, string>;
  /** "Pending · 3 Dec" - the step and when it was reached. */
  stepAt: string;
  lastChecked: string;
  /** Received links: the host removed it and a replacement is on its way. */
  removedReceived: string;
  /** Hosted links: it is no longer on the customer's own page. */
  removedGiven: string;
  replaced: string;
};

export const LINK_STATUS_COPY: Record<Locale, LinkStatusCopy> = {
  en: {
    label: "Link status",
    status: { pending: "Pending", placed: "Placed", verified: "Verified", removed: "Removed", replaced: "Replaced" },
    stepAt: "{step} · {date}",
    lastChecked: "Last checked {date}",
    removedReceived: "The partner website removed this link. Our team is placing a replacement.",
    removedGiven: "This link is no longer on your page.",
    replaced: "A replacement link was placed on {date}.",
  },
  es: {
    label: "Estado del enlace",
    status: { pending: "Pendiente", placed: "Colocado", verified: "Verificado", removed: "Eliminado", replaced: "Sustituido" },
    stepAt: "{step} · {date}",
    lastChecked: "Última comprobación: {date}",
    removedReceived: "El sitio web asociado ha eliminado este enlace. Nuestro equipo está colocando uno de sustitución.",
    removedGiven: "Este enlace ya no está en su página.",
    replaced: "Se colocó un enlace de sustitución el {date}.",
  },
  fr: {
    label: "Statut du lien",
    status: { pending: "En attente", placed: "Placé", verified: "Vérifié", removed: "Supprimé", replaced: "Remplacé" },
    stepAt: "{step} · {date}",
    lastChecked: "Dernière vérification : {date}",
    removedReceived: "Le site partenaire a supprimé ce lien. Notre équipe en place un nouveau pour le remplacer.",
    removedGiven: "Ce lien ne figure plus sur votre page.",
    replaced: "Un lien de remplacement a été placé le {date}.",
  },
  it: {
    label: "Stato del link",
    status: { pending: "In attesa", placed: "Inserito", verified: "Verificato", removed: "Rimosso", replaced: "Sostituito" },
    stepAt: "{step} · {date}",
    lastChecked: "Ultimo controllo: {date}",
    removedReceived: "Il sito partner ha rimosso questo link. Il nostro team sta inserendo un link sostitutivo.",
    removedGiven: "Questo link non è più presente nella sua pagina.",
    replaced: "Il {date} è stato inserito un link sostitutivo.",
  },
  de: {
    label: "Linkstatus",
    status: { pending: "Ausstehend", placed: "Platziert", verified: "Bestätigt", removed: "Entfernt", replaced: "Ersetzt" },
    stepAt: "{step} · {date}",
    lastChecked: "Zuletzt geprüft: {date}",
    removedReceived: "Die Partner-Website hat diesen Link entfernt. Unser Team platziert einen Ersatzlink.",
    removedGiven: "Dieser Link befindet sich nicht mehr auf Ihrer Seite.",
    replaced: "Am {date} wurde ein Ersatzlink platziert.",
  },
  ro: {
    label: "Starea linkului",
    status: { pending: "În așteptare", placed: "Plasat", verified: "Verificat", removed: "Eliminat", replaced: "Înlocuit" },
    stepAt: "{step} · {date}",
    lastChecked: "Ultima verificare: {date}",
    removedReceived: "Site-ul partener a eliminat acest link. Echipa noastră plasează un link de înlocuire.",
    removedGiven: "Acest link nu mai este pe pagina dumneavoastră.",
    replaced: "Un link de înlocuire a fost plasat pe {date}.",
  },
};
