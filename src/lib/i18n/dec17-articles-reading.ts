import type { Locale } from "@/lib/i18n/config";
import type { ReadProblem } from "@/lib/websites/crawl";

/**
 * Why RepGet could not read a website, and why its search figures are another
 * country's, on the Business settings page. The reasons are the fixed words
 * of lib/websites/crawl.ts and lib/providers/dataforseo-markets.ts. Each says
 * what the customer can do; none promises that another try will work.
 * Formal address. {language}, {country} and {place} are filled in by the page.
 */
export type ReadingCopy = {
  title: string;
  reasons: Record<ReadProblem, string>;
  marketTitle: string;
  marketBody: string;
};

export const READING_COPY: Record<Locale, ReadingCopy> = {
  en: {
    title: "Why your website could not be read",
    reasons: {
      blocked: "Your website refuses automated visitors. This is a security setting, and your website itself is fine. You can allow RepGet in your firewall or hosting settings, or fill in the details on this page yourself.",
      password: "Your website asks for a password. Please make it public and try again, or fill in the details on this page yourself.",
      not_answering: "Your website did not answer in time. Please check that it opens in a browser, then try again.",
      server_error: "Your website answered with an error. Please check that it opens in a browser, then try again.",
      not_found: "There is no page at the address you gave. Please check the address of your website.",
      not_a_page: "The address you gave does not open a web page. Please check the address of your website.",
      needs_browser: "Your homepage shows its text only after scripts have run, and RepGet reads pages without running them. Please check the details on this page and fill in what is missing.",
      too_little_text: "Your homepage has almost no text. Please check the details on this page and fill in what is missing.",
    },
    marketTitle: "Please check your market and language",
    marketBody: "There are no Google search figures in {language} for {country}. RepGet uses the figures for {place} instead, so they may not match your customers.",
  },
  es: {
    title: "Por qué no se ha podido leer su sitio web",
    reasons: {
      blocked: "Su sitio web rechaza a los visitantes automáticos. Es un ajuste de seguridad y su sitio funciona bien. Puede permitir el acceso de RepGet en su cortafuegos o en su alojamiento, o completar usted mismo los datos de esta página.",
      password: "Su sitio web pide una contraseña. Hágalo público e inténtelo de nuevo, o complete usted mismo los datos de esta página.",
      not_answering: "Su sitio web no ha respondido a tiempo. Compruebe que se abre en un navegador e inténtelo de nuevo.",
      server_error: "Su sitio web ha respondido con un error. Compruebe que se abre en un navegador e inténtelo de nuevo.",
      not_found: "No hay ninguna página en la dirección indicada. Compruebe la dirección de su sitio web.",
      not_a_page: "La dirección indicada no abre una página web. Compruebe la dirección de su sitio web.",
      needs_browser: "Su página de inicio solo muestra el texto después de ejecutar scripts, y RepGet lee las páginas sin ejecutarlos. Revise los datos de esta página y complete lo que falte.",
      too_little_text: "Su página de inicio casi no tiene texto. Revise los datos de esta página y complete lo que falte.",
    },
    marketTitle: "Revise su mercado y su idioma",
    marketBody: "No hay datos de búsqueda de Google en {language} para {country}. RepGet usa en su lugar los datos de {place}, que pueden no coincidir con sus clientes.",
  },
  fr: {
    title: "Pourquoi votre site n’a pas pu être lu",
    reasons: {
      blocked: "Votre site refuse les visiteurs automatiques. C’est un réglage de sécurité et votre site fonctionne bien. Vous pouvez autoriser RepGet dans votre pare-feu ou chez votre hébergeur, ou remplir vous-même les informations de cette page.",
      password: "Votre site demande un mot de passe. Rendez-le public puis réessayez, ou remplissez vous-même les informations de cette page.",
      not_answering: "Votre site n’a pas répondu à temps. Vérifiez qu’il s’ouvre dans un navigateur, puis réessayez.",
      server_error: "Votre site a répondu par une erreur. Vérifiez qu’il s’ouvre dans un navigateur, puis réessayez.",
      not_found: "Il n’y a pas de page à l’adresse indiquée. Vérifiez l’adresse de votre site.",
      not_a_page: "L’adresse indiquée n’ouvre pas une page web. Vérifiez l’adresse de votre site.",
      needs_browser: "Votre page d’accueil n’affiche son texte qu’après l’exécution de scripts, et RepGet lit les pages sans les exécuter. Vérifiez les informations de cette page et complétez ce qui manque.",
      too_little_text: "Votre page d’accueil ne contient presque pas de texte. Vérifiez les informations de cette page et complétez ce qui manque.",
    },
    marketTitle: "Vérifiez votre marché et votre langue",
    marketBody: "Il n’existe pas de chiffres de recherche Google en {language} pour {country}. RepGet utilise à la place ceux de {place} : ils peuvent ne pas correspondre à vos clients.",
  },
  it: {
    title: "Perché non è stato possibile leggere il Suo sito",
    reasons: {
      blocked: "Il Suo sito rifiuta i visitatori automatici. È un’impostazione di sicurezza e il sito funziona correttamente. Può consentire l’accesso a RepGet nel firewall o nell’hosting, oppure compilare Lei stesso i dati di questa pagina.",
      password: "Il Suo sito chiede una password. Lo renda pubblico e riprovi, oppure compili Lei stesso i dati di questa pagina.",
      not_answering: "Il Suo sito non ha risposto in tempo. Verifichi che si apra in un browser, poi riprovi.",
      server_error: "Il Suo sito ha risposto con un errore. Verifichi che si apra in un browser, poi riprovi.",
      not_found: "All’indirizzo indicato non c’è alcuna pagina. Verifichi l’indirizzo del Suo sito.",
      not_a_page: "L’indirizzo indicato non apre una pagina web. Verifichi l’indirizzo del Suo sito.",
      needs_browser: "La Sua home page mostra il testo solo dopo l’esecuzione di script, e RepGet legge le pagine senza eseguirli. Controlli i dati di questa pagina e completi ciò che manca.",
      too_little_text: "La Sua home page non contiene quasi testo. Controlli i dati di questa pagina e completi ciò che manca.",
    },
    marketTitle: "Controlli il mercato e la lingua",
    marketBody: "Non ci sono dati di ricerca Google in {language} per {country}. RepGet usa al loro posto i dati di {place}, che potrebbero non corrispondere ai Suoi clienti.",
  },
  de: {
    title: "Warum Ihre Website nicht gelesen werden konnte",
    reasons: {
      blocked: "Ihre Website weist automatische Besucher ab. Das ist eine Sicherheitseinstellung, Ihre Website selbst ist in Ordnung. Sie können RepGet in der Firewall oder beim Hosting zulassen oder die Angaben auf dieser Seite selbst ausfüllen.",
      password: "Ihre Website verlangt ein Passwort. Bitte machen Sie sie öffentlich und versuchen Sie es erneut, oder füllen Sie die Angaben auf dieser Seite selbst aus.",
      not_answering: "Ihre Website hat nicht rechtzeitig geantwortet. Bitte prüfen Sie, ob sie sich im Browser öffnet, und versuchen Sie es erneut.",
      server_error: "Ihre Website hat mit einem Fehler geantwortet. Bitte prüfen Sie, ob sie sich im Browser öffnet, und versuchen Sie es erneut.",
      not_found: "Unter der angegebenen Adresse gibt es keine Seite. Bitte prüfen Sie die Adresse Ihrer Website.",
      not_a_page: "Die angegebene Adresse öffnet keine Webseite. Bitte prüfen Sie die Adresse Ihrer Website.",
      needs_browser: "Ihre Startseite zeigt ihren Text erst, nachdem Skripte gelaufen sind, und RepGet liest Seiten, ohne sie auszuführen. Bitte prüfen Sie die Angaben auf dieser Seite und ergänzen Sie, was fehlt.",
      too_little_text: "Ihre Startseite enthält fast keinen Text. Bitte prüfen Sie die Angaben auf dieser Seite und ergänzen Sie, was fehlt.",
    },
    marketTitle: "Bitte prüfen Sie Markt und Sprache",
    marketBody: "Für {country} gibt es keine Google-Suchdaten in dieser Sprache: {language}. RepGet verwendet stattdessen die Daten für {place}. Sie passen möglicherweise nicht zu Ihren Kunden.",
  },
  ro: {
    title: "De ce nu a putut fi citit site-ul dumneavoastră",
    reasons: {
      blocked: "Site-ul dumneavoastră refuză vizitatorii automați. Este o setare de securitate, iar site-ul funcționează corect. Puteți permite accesul RepGet din firewall sau de la furnizorul de găzduire, ori puteți completa dumneavoastră datele de pe această pagină.",
      password: "Site-ul dumneavoastră cere o parolă. Vă rugăm să îl faceți public și să încercați din nou sau să completați dumneavoastră datele de pe această pagină.",
      not_answering: "Site-ul dumneavoastră nu a răspuns la timp. Vă rugăm să verificați dacă se deschide într-un browser, apoi să încercați din nou.",
      server_error: "Site-ul dumneavoastră a răspuns cu o eroare. Vă rugăm să verificați dacă se deschide într-un browser, apoi să încercați din nou.",
      not_found: "La adresa indicată nu există nicio pagină. Vă rugăm să verificați adresa site-ului.",
      not_a_page: "Adresa indicată nu deschide o pagină web. Vă rugăm să verificați adresa site-ului.",
      needs_browser: "Pagina principală își afișează textul abia după rularea unor scripturi, iar RepGet citește paginile fără să le ruleze. Vă rugăm să verificați datele de pe această pagină și să completați ce lipsește.",
      too_little_text: "Pagina principală aproape că nu are text. Vă rugăm să verificați datele de pe această pagină și să completați ce lipsește.",
    },
    marketTitle: "Vă rugăm să verificați piața și limba",
    marketBody: "Nu există date de căutare Google în limba aleasă ({language}) pentru {country}. RepGet folosește în schimb datele pentru {place}, care pot să nu corespundă clienților dumneavoastră.",
  },
};
