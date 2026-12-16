import type { Locale } from "@/lib/i18n/config";

/**
 * "What you sell" on the Business settings page: the list the topics are
 * checked against, which the page had no field for, and the notice for a
 * website RepGet could not read, whose details are a guess
 * (lib/keywords/fallback-profile.ts). Formal address.
 */
export type ProfileOffersCopy = {
  title: string;
  help: string;
  label: string;
  hint: string;
  placeholder: string;
  save: string;
  /** The button while the details are a guess: the same save, and a confirmation. */
  confirm: string;
  saving: string;
  saved: string;
  empty: string;
  failed: string;
  guessTitle: string;
  guessBody: string;
};

export const PROFILE_OFFERS_COPY: Record<Locale, ProfileOffersCopy> = {
  en: {
    title: "What you sell",
    help: "Your main products and services. New topics are checked against this list.",
    label: "Products and services",
    hint: "One per line.",
    placeholder: "Party platters\nOffice catering",
    save: "Save list",
    confirm: "These details are right",
    saving: "Saving…",
    saved: "Saved.",
    empty: "Please enter at least one product or service.",
    failed: "The list could not be saved. Please try again.",
    guessTitle: "Please check these details",
    guessBody: "RepGet could not read your website, so the details on this page are a guess from its address and from Google searches. Please check your industry, market, language and what you sell, and correct what is wrong.",
  },
  es: {
    title: "Qué vende",
    help: "Sus productos y servicios principales. Los temas nuevos se comprueban con esta lista.",
    label: "Productos y servicios",
    hint: "Uno por línea.",
    placeholder: "Bandejas para fiestas\nCatering para oficinas",
    save: "Guardar la lista",
    confirm: "Estos datos son correctos",
    saving: "Guardando…",
    saved: "Guardado.",
    empty: "Indique al menos un producto o servicio.",
    failed: "No se ha podido guardar la lista. Inténtelo de nuevo.",
    guessTitle: "Compruebe estos datos",
    guessBody: "RepGet no ha podido leer su sitio web, por lo que los datos de esta página son una suposición a partir de su dirección y de búsquedas en Google. Compruebe el sector, el mercado, el idioma y lo que vende, y corrija lo que no sea correcto.",
  },
  fr: {
    title: "Ce que vous vendez",
    help: "Vos principaux produits et services. Les nouveaux sujets sont vérifiés à partir de cette liste.",
    label: "Produits et services",
    hint: "Un par ligne.",
    placeholder: "Plateaux de fête\nTraiteur pour bureaux",
    save: "Enregistrer la liste",
    confirm: "Ces informations sont correctes",
    saving: "Enregistrement…",
    saved: "Enregistré.",
    empty: "Veuillez saisir au moins un produit ou service.",
    failed: "La liste n’a pas pu être enregistrée. Veuillez réessayer.",
    guessTitle: "Veuillez vérifier ces informations",
    guessBody: "RepGet n’a pas pu lire votre site web. Les informations de cette page sont donc une supposition, faite à partir de son adresse et de recherches Google. Veuillez vérifier votre secteur, votre marché, la langue et ce que vous vendez, et corriger ce qui est inexact.",
  },
  it: {
    title: "Che cosa vende",
    help: "I suoi principali prodotti e servizi. I nuovi argomenti vengono verificati con questo elenco.",
    label: "Prodotti e servizi",
    hint: "Uno per riga.",
    placeholder: "Vassoi per feste\nCatering per uffici",
    save: "Salva l’elenco",
    confirm: "Questi dati sono corretti",
    saving: "Salvataggio…",
    saved: "Salvato.",
    empty: "Inserisca almeno un prodotto o servizio.",
    failed: "Non è stato possibile salvare l’elenco. Riprovi.",
    guessTitle: "Controlli questi dati",
    guessBody: "RepGet non è riuscito a leggere il suo sito web, quindi i dati di questa pagina sono un’ipotesi basata sul suo indirizzo e sulle ricerche Google. Controlli il settore, il mercato, la lingua e che cosa vende, e corregga ciò che non è esatto.",
  },
  de: {
    title: "Was Sie verkaufen",
    help: "Ihre wichtigsten Produkte und Leistungen. Neue Themen werden mit dieser Liste abgeglichen.",
    label: "Produkte und Leistungen",
    hint: "Ein Eintrag pro Zeile.",
    placeholder: "Partyplatten\nCatering für Büros",
    save: "Liste speichern",
    confirm: "Diese Angaben stimmen",
    saving: "Wird gespeichert…",
    saved: "Gespeichert.",
    empty: "Bitte geben Sie mindestens ein Produkt oder eine Leistung ein.",
    failed: "Die Liste konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.",
    guessTitle: "Bitte prüfen Sie diese Angaben",
    guessBody: "RepGet konnte Ihre Website nicht lesen. Die Angaben auf dieser Seite sind deshalb eine Vermutung anhand der Adresse und von Google-Suchanfragen. Bitte prüfen Sie Branche, Markt, Sprache und was Sie verkaufen, und korrigieren Sie, was nicht stimmt.",
  },
  ro: {
    title: "Ce vindeți",
    help: "Principalele dumneavoastră produse și servicii. Subiectele noi sunt verificate după această listă.",
    label: "Produse și servicii",
    hint: "Câte unul pe rând.",
    placeholder: "Platouri pentru petreceri\nCatering pentru birouri",
    save: "Salvați lista",
    confirm: "Aceste date sunt corecte",
    saving: "Se salvează…",
    saved: "Salvat.",
    empty: "Introduceți cel puțin un produs sau un serviciu.",
    failed: "Lista nu a putut fi salvată. Încercați din nou.",
    guessTitle: "Verificați aceste date",
    guessBody: "RepGet nu a putut citi site-ul dumneavoastră, așa că datele de pe această pagină sunt o presupunere, pornind de la adresa lui și de la căutări Google. Verificați domeniul de activitate, piața, limba și ce vindeți și corectați ce nu este exact.",
  },
};
