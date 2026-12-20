import type { Locale } from "@/lib/i18n/config";

/**
 * The REPGET notice on the plan screens (lib/billing/repget-offer.ts). Since
 * 2026-11-11 the discount is applied automatically, so the screens say it is
 * applied instead of asking for a code. Shown only while the offer is on.
 *
 * REPGET is the launch price (2026-11-11): 40% off the regular price on every
 * payment, so for it `{price}` is what each payment costs; for the win-back
 * offer it is the first payment. `{regular}` is the regular price of the plan
 * on screen.
 */
export type OfferCodeCopy = {
  /** Which discount the words are for: REPGET when absent, or the win-back offer (lib/billing/winback-offer.ts). */
  offer?: "winback";
  label: string;
  help: string;
  /** The monthly plan's discounted payment (the key names date from the first-payment-only offer). */
  firstMonth: string;
  /** The yearly plan's discounted payment. */
  firstYear: string;
};

export const OFFER_CODE: Record<Locale, OfferCodeCopy> = {
  en: {
    label: "REPGET 40% OFF applied",
    help: "Applied automatically at checkout on Starter, Grow and Scale, together with your free trial: 40% off regular price on every payment, monthly or yearly.",
    firstMonth: "Each monthly payment: {price} instead of {regular}.",
    firstYear: "Each yearly payment: {price} instead of {regular}.",
  },
  es: {
    label: "REPGET: 40 % de descuento aplicado",
    help: "Se aplica automáticamente al pagar en Starter, Grow y Scale, junto con su prueba gratuita: un 40 % de descuento sobre el precio normal en cada pago, mensual o anual.",
    firstMonth: "Cada pago mensual: {price} en lugar de {regular}.",
    firstYear: "Cada pago anual: {price} en lugar de {regular}.",
  },
  fr: {
    label: "REPGET : 40 % de réduction appliquée",
    help: "Appliquée automatiquement au paiement sur Starter, Grow et Scale, avec votre essai gratuit : 40 % de réduction sur le prix normal à chaque paiement, mensuel ou annuel.",
    firstMonth: "Chaque paiement mensuel : {price} au lieu de {regular}.",
    firstYear: "Chaque paiement annuel : {price} au lieu de {regular}.",
  },
  it: {
    label: "REPGET: sconto del 40% applicato",
    help: "Applicato automaticamente al pagamento su Starter, Grow e Scale, insieme alla prova gratuita: 40% di sconto sul prezzo normale a ogni pagamento, mensile o annuale.",
    firstMonth: "Ogni pagamento mensile: {price} invece di {regular}.",
    firstYear: "Ogni pagamento annuale: {price} invece di {regular}.",
  },
  de: {
    label: "REPGET: 40 % Rabatt angewendet",
    help: "Wird beim Bezahlen für Starter, Grow und Scale automatisch angewendet, zusammen mit Ihrer kostenlosen Testphase: 40 % Rabatt auf den regulären Preis bei jeder Zahlung, monatlich oder jährlich.",
    firstMonth: "Jede Monatszahlung: {price} statt {regular}.",
    firstYear: "Jede Jahreszahlung: {price} statt {regular}.",
  },
  ro: {
    label: "REPGET: reducere de 40% aplicată",
    help: "Se aplică automat la plată pentru Starter, Grow și Scale, împreună cu perioada de probă gratuită: 40% reducere din prețul obișnuit la fiecare plată, lunară sau anuală.",
    firstMonth: "Fiecare plată lunară: {price} în loc de {regular}.",
    firstYear: "Fiecare plată anuală: {price} în loc de {regular}.",
  },
};

/**
 * The win-back notice (lib/billing/winback-offer.ts): shown in its place for an
 * account that was sent the win-back email and has not used it, when REPGET
 * (which is bigger, and wins) does not apply. The figures are WINBACK_PERCENT_OFF and
 * WINBACK_BONUS_CREDITS.
 */
export const WINBACK_OFFER_CODE: Record<Locale, OfferCodeCopy> = {
  en: {
    offer: "winback",
    label: "Welcome back: 20% OFF applied",
    help: "Applied automatically at checkout on Starter, Grow and Scale: 20% off your first payment, monthly or yearly, plus 100 extra credits once that payment goes through. One use per account.",
    firstMonth: "Your first monthly payment: {price} instead of {regular}.",
    firstYear: "Your first yearly payment: {price} instead of {regular}.",
  },
  es: {
    offer: "winback",
    label: "Bienvenido de nuevo: 20 % de descuento aplicado",
    help: "Se aplica automáticamente al pagar en Starter, Grow y Scale: un 20 % de descuento en su primer pago, mensual o anual, y 100 créditos extra en cuanto se realice ese pago. Un uso por cuenta.",
    firstMonth: "Su primer pago mensual: {price} en lugar de {regular}.",
    firstYear: "Su primer pago anual: {price} en lugar de {regular}.",
  },
  fr: {
    offer: "winback",
    label: "Bon retour : 20 % de réduction appliquée",
    help: "Appliquée automatiquement au paiement sur Starter, Grow et Scale : 20 % de réduction sur votre premier paiement, mensuel ou annuel, et 100 crédits offerts dès que ce paiement est effectué. Une utilisation par compte.",
    firstMonth: "Votre premier paiement mensuel : {price} au lieu de {regular}.",
    firstYear: "Votre premier paiement annuel : {price} au lieu de {regular}.",
  },
  it: {
    offer: "winback",
    label: "Bentornato: sconto del 20% applicato",
    help: "Applicato automaticamente al pagamento su Starter, Grow e Scale: 20% di sconto sul primo pagamento, mensile o annuale, e 100 crediti extra non appena quel pagamento va a buon fine. Un utilizzo per account.",
    firstMonth: "Il Suo primo pagamento mensile: {price} invece di {regular}.",
    firstYear: "Il Suo primo pagamento annuale: {price} invece di {regular}.",
  },
  de: {
    offer: "winback",
    label: "Willkommen zurück: 20 % Rabatt angewendet",
    help: "Wird beim Bezahlen für Starter, Grow und Scale automatisch angewendet: 20 % Rabatt auf Ihre erste Zahlung, monatlich oder jährlich, und 100 zusätzliche Credits, sobald diese Zahlung eingegangen ist. Einmal pro Konto.",
    firstMonth: "Ihre erste Monatszahlung: {price} statt {regular}.",
    firstYear: "Ihre erste Jahreszahlung: {price} statt {regular}.",
  },
  ro: {
    offer: "winback",
    label: "Bine ați revenit: reducere de 20% aplicată",
    help: "Se aplică automat la plată pentru Starter, Grow și Scale: 20% reducere la prima plată, lunară sau anuală, plus 100 de credite în plus imediat ce plata este efectuată. O singură utilizare per cont.",
    firstMonth: "Prima plată lunară: {price} în loc de {regular}.",
    firstYear: "Prima plată anuală: {price} în loc de {regular}.",
  },
};
