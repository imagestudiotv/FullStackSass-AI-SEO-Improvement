import type { Locale } from "@/lib/i18n/config";

/**
 * An article a Free limit stopped (lib/plans/free-plan.ts freePauseNotice):
 * which limit, and the first day it can be tried again. Says "you can try
 * again", never "it will be written": only websites on automatic writing are
 * tried again by RepGet itself. Formal address.
 */
export type FreePauseCopy = {
  title: string;
  /** {date}: the first day of the next month. */
  month: string;
  /** {date}: tomorrow. */
  day: string;
  /** That day has come. */
  over: string;
};

export const FREE_PAUSE_COPY: Record<Locale, FreePauseCopy> = {
  en: {
    title: "Free writing is paused",
    month: "This month's free AI budget for this website is used. You can try again from {date}, or upgrade to continue now.",
    day: "Today's AI budget for Free accounts is used. You can try again from {date}, or upgrade to continue now.",
    over: "The free AI budget was used up while this article was being written. You can try again now.",
  },
  es: {
    title: "La redacción gratuita está en pausa",
    month: "El presupuesto de IA gratuito de este mes para este sitio web se ha agotado. Puede volver a intentarlo a partir del {date}, o mejorar su plan para continuar ahora.",
    day: "El presupuesto de IA de hoy para las cuentas Free se ha agotado. Puede volver a intentarlo a partir del {date}, o mejorar su plan para continuar ahora.",
    over: "El presupuesto de IA gratuito se agotó mientras se escribía este artículo. Ya puede volver a intentarlo.",
  },
  fr: {
    title: "La rédaction gratuite est en pause",
    month: "Le budget IA gratuit de ce mois pour ce site est épuisé. Vous pourrez réessayer à partir du {date}, ou passer à un plan supérieur pour continuer dès maintenant.",
    day: "Le budget IA du jour pour les comptes Free est épuisé. Vous pourrez réessayer à partir du {date}, ou passer à un plan supérieur pour continuer dès maintenant.",
    over: "Le budget IA gratuit s'est épuisé pendant la rédaction de cet article. Vous pouvez réessayer maintenant.",
  },
  it: {
    title: "La scrittura gratuita è in pausa",
    month: "Il budget IA gratuito di questo mese per questo sito è esaurito. Può riprovare a partire dal {date}, o passare a un piano superiore per continuare subito.",
    day: "Il budget IA di oggi per gli account Free è esaurito. Può riprovare a partire dal {date}, o passare a un piano superiore per continuare subito.",
    over: "Il budget IA gratuito si è esaurito durante la scrittura di questo articolo. Ora può riprovare.",
  },
  de: {
    title: "Das kostenlose Schreiben ist pausiert",
    month: "Das kostenlose KI-Budget dieses Monats für diese Website ist aufgebraucht. Sie können es ab dem {date} erneut versuchen oder jetzt upgraden, um weiterzumachen.",
    day: "Das heutige KI-Budget für Free-Konten ist aufgebraucht. Sie können es ab dem {date} erneut versuchen oder jetzt upgraden, um weiterzumachen.",
    over: "Das kostenlose KI-Budget war aufgebraucht, während dieser Artikel geschrieben wurde. Sie können es jetzt erneut versuchen.",
  },
  ro: {
    title: "Scrierea gratuită este în pauză",
    month: "Bugetul AI gratuit din această lună pentru acest site a fost folosit. Puteți încerca din nou începând cu {date} sau puteți trece la un plan superior pentru a continua acum.",
    day: "Bugetul AI de azi pentru conturile Free a fost folosit. Puteți încerca din nou începând cu {date} sau puteți trece la un plan superior pentru a continua acum.",
    over: "Bugetul AI gratuit s-a terminat în timp ce acest articol era scris. Puteți încerca din nou acum.",
  },
};
