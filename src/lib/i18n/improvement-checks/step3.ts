import type { Locale } from "@/lib/i18n/config";
import type { Step3Kind } from "@/lib/opportunities/deep/step3/kinds";

import type { StepCopy } from "./types";

/**
 * Step 3 of the deeper checks (Google Search Console), six languages, formal
 * address. The numbers cover "the {days} days before our check", never "the
 * last {days} days": an improvement may be read weeks after it was found.
 * {count} is always the clicks. Large numbers stand behind a colon in
 * Romanian, where "de" would depend on the number.
 */
export const STEP3_COPY: Record<Locale, StepCopy<Step3Kind>> = {
  en: {
    kinds: {
      losing_visitors: "Pages that win back visitors from Google",
      search_not_clicked: "Google results people click on",
      almost_first_page: "Pages closer to Google's first page",
      unanswered_searches: "A page for what people search for",
      competing_pages: "One clear page for each search",
    },
    titles: {
      losing_visitors: "Pages that get fewer clicks from Google",
      search_not_clicked: "Seen on Google's first page, but rarely opened",
      almost_first_page: "Searches where you are just after Google's first page",
      unanswered_searches: "Searches your website has no page for",
      competing_pages: "Searches where two of your pages take turns",
    },
    notes: {
      clicks_fell: "Clicks from Google in the {days} days before our check: {after}. In the {days} days before that: {before}",
      shown_not_clicked: "Search “{search}”, at about place {place}: shown {impressions} times and opened once in the {days} days before our check|Search “{search}”, at about place {place}: shown {impressions} times and opened {count} times in the {days} days before our check",
      shown_not_clicked_many: "“{search}” and similar searches ({searches} in all): shown {impressions} times and opened once in the {days} days before our check|“{search}” and similar searches ({searches} in all): shown {impressions} times and opened {count} times in the {days} days before our check",
      place_and_shown: "At about place {place} in Google, shown {impressions} times in the {days} days before our check",
      shown_without_page: "Shown {impressions} times in the {days} days before our check, at about place {place}, with the page {page}",
      pages_take_turns: "Highest on {firstDays} days: {first} (about place {firstPlace}). Highest on {secondDays} days: {second} (about place {secondPlace})",
    },
  },
  es: {
    kinds: {
      losing_visitors: "Páginas que recuperan visitas de Google",
      search_not_clicked: "Resultados de Google en los que se hace clic",
      almost_first_page: "Páginas más cerca de la primera página de Google",
      unanswered_searches: "Una página para lo que la gente busca",
      competing_pages: "Una página clara para cada búsqueda",
    },
    titles: {
      losing_visitors: "Páginas que reciben menos clics desde Google",
      search_not_clicked: "Se ven en la primera página de Google, pero casi nadie las abre",
      almost_first_page: "Búsquedas en las que usted está justo después de la primera página de Google",
      unanswered_searches: "Búsquedas para las que su sitio web no tiene página",
      competing_pages: "Búsquedas en las que dos de sus páginas se turnan",
    },
    notes: {
      clicks_fell: "Clics desde Google en los {days} días anteriores a nuestra revisión: {after}. En los {days} días previos: {before}",
      shown_not_clicked: "Búsqueda «{search}», alrededor del puesto {place}: página mostrada {impressions} veces y abierta una vez en los {days} días anteriores a nuestra revisión|Búsqueda «{search}», alrededor del puesto {place}: página mostrada {impressions} veces y abierta {count} veces en los {days} días anteriores a nuestra revisión",
      shown_not_clicked_many: "«{search}» y búsquedas parecidas ({searches} en total): página mostrada {impressions} veces y abierta una vez en los {days} días anteriores a nuestra revisión|«{search}» y búsquedas parecidas ({searches} en total): página mostrada {impressions} veces y abierta {count} veces en los {days} días anteriores a nuestra revisión",
      place_and_shown: "Alrededor del puesto {place} en Google, página mostrada {impressions} veces en los {days} días anteriores a nuestra revisión",
      shown_without_page: "Su sitio web apareció {impressions} veces en los {days} días anteriores a nuestra revisión, alrededor del puesto {place}, con la página {page}",
      pages_take_turns: "Más arriba durante {firstDays} días: {first} (alrededor del puesto {firstPlace}). Más arriba durante {secondDays} días: {second} (alrededor del puesto {secondPlace})",
    },
  },
  fr: {
    kinds: {
      losing_visitors: "Des pages qui retrouvent leurs visites depuis Google",
      search_not_clicked: "Des résultats Google sur lesquels on clique",
      almost_first_page: "Des pages plus proches de la première page de Google",
      unanswered_searches: "Une page pour ce que les gens recherchent",
      competing_pages: "Une page claire pour chaque recherche",
    },
    titles: {
      losing_visitors: "Pages qui reçoivent moins de clics depuis Google",
      search_not_clicked: "Vues sur la première page de Google, mais rarement ouvertes",
      almost_first_page: "Recherches où vous êtes juste après la première page de Google",
      unanswered_searches: "Recherches pour lesquelles votre site n'a pas de page",
      competing_pages: "Recherches où deux de vos pages alternent",
    },
    notes: {
      clicks_fell: "Clics depuis Google pendant les {days} jours avant notre vérification : {after}. Pendant les {days} jours précédents : {before}",
      shown_not_clicked: "Recherche « {search} », vers la place {place} : page affichée {impressions} fois et ouverte une fois pendant les {days} jours avant notre vérification|Recherche « {search} », vers la place {place} : page affichée {impressions} fois et ouverte {count} fois pendant les {days} jours avant notre vérification",
      shown_not_clicked_many: "« {search} » et recherches proches ({searches} au total) : page affichée {impressions} fois et ouverte une fois pendant les {days} jours avant notre vérification|« {search} » et recherches proches ({searches} au total) : page affichée {impressions} fois et ouverte {count} fois pendant les {days} jours avant notre vérification",
      place_and_shown: "Vers la place {place} dans Google, page affichée {impressions} fois pendant les {days} jours avant notre vérification",
      shown_without_page: "Votre site est apparu {impressions} fois pendant les {days} jours avant notre vérification, vers la place {place}, avec la page {page}",
      pages_take_turns: "La mieux placée pendant {firstDays} jours : {first} (vers la place {firstPlace}). La mieux placée pendant {secondDays} jours : {second} (vers la place {secondPlace})",
    },
  },
  it: {
    kinds: {
      losing_visitors: "Pagine che recuperano visite da Google",
      search_not_clicked: "Risultati su Google che le persone aprono",
      almost_first_page: "Pagine più vicine alla prima pagina di Google",
      unanswered_searches: "Una pagina per ciò che le persone cercano",
      competing_pages: "Una pagina chiara per ogni ricerca",
    },
    titles: {
      losing_visitors: "Pagine che ricevono meno clic da Google",
      search_not_clicked: "Viste sulla prima pagina di Google, ma aperte di rado",
      almost_first_page: "Ricerche in cui Lei è subito dopo la prima pagina di Google",
      unanswered_searches: "Ricerche per cui il Suo sito non ha una pagina",
      competing_pages: "Ricerche in cui due Sue pagine si alternano",
    },
    notes: {
      clicks_fell: "Clic da Google nei {days} giorni prima del nostro controllo: {after}. Nei {days} giorni precedenti: {before}",
      shown_not_clicked: "Ricerca «{search}», intorno al posto {place}: pagina mostrata {impressions} volte e aperta una volta nei {days} giorni prima del nostro controllo|Ricerca «{search}», intorno al posto {place}: pagina mostrata {impressions} volte e aperta {count} volte nei {days} giorni prima del nostro controllo",
      shown_not_clicked_many: "«{search}» e ricerche simili ({searches} in tutto): pagina mostrata {impressions} volte e aperta una volta nei {days} giorni prima del nostro controllo|«{search}» e ricerche simili ({searches} in tutto): pagina mostrata {impressions} volte e aperta {count} volte nei {days} giorni prima del nostro controllo",
      place_and_shown: "Intorno al posto {place} su Google, pagina mostrata {impressions} volte nei {days} giorni prima del nostro controllo",
      shown_without_page: "Il Suo sito è apparso {impressions} volte nei {days} giorni prima del nostro controllo, intorno al posto {place}, con la pagina {page}",
      pages_take_turns: "Più in alto per {firstDays} giorni: {first} (intorno al posto {firstPlace}). Più in alto per {secondDays} giorni: {second} (intorno al posto {secondPlace})",
    },
  },
  de: {
    kinds: {
      losing_visitors: "Seiten, die wieder Besucher von Google gewinnen",
      search_not_clicked: "Google-Ergebnisse, die angeklickt werden",
      almost_first_page: "Seiten näher an der ersten Google-Seite",
      unanswered_searches: "Eine Seite für das, was Menschen suchen",
      competing_pages: "Eine klare Seite für jede Suche",
    },
    titles: {
      losing_visitors: "Seiten, die weniger Klicks von Google bekommen",
      search_not_clicked: "Auf der ersten Google-Seite zu sehen, aber selten geöffnet",
      almost_first_page: "Suchen, bei denen Sie knapp hinter der ersten Google-Seite stehen",
      unanswered_searches: "Suchen, für die Ihre Website keine Seite hat",
      competing_pages: "Suchen, bei denen sich zwei Ihrer Seiten abwechseln",
    },
    notes: {
      clicks_fell: "Klicks von Google in den {days} Tagen vor unserer Prüfung: {after}. In den {days} Tagen davor: {before}",
      shown_not_clicked: "Suche „{search}“, etwa Platz {place}: {impressions}-mal gezeigt und einmal geöffnet in den {days} Tagen vor unserer Prüfung|Suche „{search}“, etwa Platz {place}: {impressions}-mal gezeigt und {count}-mal geöffnet in den {days} Tagen vor unserer Prüfung",
      shown_not_clicked_many: "„{search}“ und ähnliche Suchen (insgesamt {searches}): {impressions}-mal gezeigt und einmal geöffnet in den {days} Tagen vor unserer Prüfung|„{search}“ und ähnliche Suchen (insgesamt {searches}): {impressions}-mal gezeigt und {count}-mal geöffnet in den {days} Tagen vor unserer Prüfung",
      place_and_shown: "Etwa Platz {place} bei Google, {impressions}-mal gezeigt in den {days} Tagen vor unserer Prüfung",
      shown_without_page: "Ihre Website wurde in den {days} Tagen vor unserer Prüfung {impressions}-mal gezeigt, etwa auf Platz {place}, mit der Seite {page}",
      pages_take_turns: "An {firstDays} Tagen weiter oben: {first} (etwa Platz {firstPlace}). An {secondDays} Tagen weiter oben: {second} (etwa Platz {secondPlace})",
    },
  },
  ro: {
    kinds: {
      losing_visitors: "Pagini care recuperează vizite din Google",
      search_not_clicked: "Rezultate în Google pe care oamenii le deschid",
      almost_first_page: "Pagini mai aproape de prima pagină din Google",
      unanswered_searches: "O pagină pentru ce caută oamenii",
      competing_pages: "O pagină clară pentru fiecare căutare",
    },
    titles: {
      losing_visitors: "Pagini care primesc mai puține clicuri din Google",
      search_not_clicked: "Văzute pe prima pagină din Google, dar deschise rar",
      almost_first_page: "Căutări în care sunteți imediat după prima pagină din Google",
      unanswered_searches: "Căutări pentru care site-ul dumneavoastră nu are o pagină",
      competing_pages: "Căutări în care două pagini ale dumneavoastră alternează",
    },
    notes: {
      clicks_fell: "Clicuri din Google în cele {days} de zile dinaintea verificării noastre: {after}. În cele {days} de zile de dinainte: {before}",
      shown_not_clicked: "Căutarea „{search}”, în jurul locului {place}. Afișări în cele {days} de zile dinaintea verificării noastre: {impressions}, din care {count} deschidere|Căutarea „{search}”, în jurul locului {place}. Afișări în cele {days} de zile dinaintea verificării noastre: {impressions}, din care {count} deschideri|Căutarea „{search}”, în jurul locului {place}. Afișări în cele {days} de zile dinaintea verificării noastre: {impressions}, din care {count} de deschideri",
      shown_not_clicked_many: "„{search}” și căutări asemănătoare (în total: {searches}). Afișări în cele {days} de zile dinaintea verificării noastre: {impressions}, din care {count} deschidere|„{search}” și căutări asemănătoare (în total: {searches}). Afișări în cele {days} de zile dinaintea verificării noastre: {impressions}, din care {count} deschideri|„{search}” și căutări asemănătoare (în total: {searches}). Afișări în cele {days} de zile dinaintea verificării noastre: {impressions}, din care {count} de deschideri",
      place_and_shown: "În jurul locului {place} în Google. Afișări în cele {days} de zile dinaintea verificării noastre: {impressions}",
      shown_without_page: "În jurul locului {place} în Google, cu pagina {page}. Afișări în cele {days} de zile dinaintea verificării noastre: {impressions}",
      pages_take_turns: "Zile în care {first} a fost mai sus: {firstDays} (în jurul locului {firstPlace}). Zile în care {second} a fost mai sus: {secondDays} (în jurul locului {secondPlace})",
    },
  },
};
