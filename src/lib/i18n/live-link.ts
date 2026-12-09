import type { Locale } from "@/lib/i18n/config";
import type { LiveLinkError } from "@/lib/indexing/live-link-errors";

/**
 * "Published it yourself? Paste the link" on an article's page
 * (components/articles/live-link.tsx, lib/indexing/live-link-actions.ts), in
 * the six languages, in the formal address the app uses. "{domain}" is the
 * website's domain, "{url}" the address found.
 */

export type LiveLinkCopy = {
  heading: string;
  help: string;
  label: string;
  placeholder: string;
  button: string;
  checking: string;
  success: string;
  successIndexing: string;
  successNoIndexing: string;
  errors: Record<LiveLinkError, string>;
};

export const LIVE_LINK_COPY: Record<Locale, LiveLinkCopy> = {
  en: {
    heading: "Published it yourself? Paste the link",
    help: "If you published this article on your website yourself, paste its public address. RepGet checks the page, then counts the article as live so it can be sent to Google for indexing.",
    label: "Public address of the article",
    placeholder: "https://{domain}/your-article/",
    button: "Check the link",
    checking: "Checking…",
    success: "Found it: the article is live at {url}.",
    successIndexing: "It will be sent to Google for indexing within two hours.",
    successNoIndexing: "Sending articles to Google for indexing is included in the paid plans.",
    errors: {
      other_site: "This address is not on {domain}. Paste the address of the article on your own website.",
      preview: "This is a preview or draft address. Publish the article, then paste the address your readers see.",
      missing: "This page does not exist yet. If you have just published it, wait a minute and try again.",
      unavailable: "Your website did not answer. Please try again in a few minutes.",
      refused: "This address cannot be checked. Paste the public address of the article on your website.",
      not_article: "This address is not a web page. Paste the address of the article itself.",
      noindex: "This page tells search engines not to index it (noindex). Remove that setting, then try again.",
      mismatch: "We found the page, but it is not this article: its title and headings do not match.",
      invalid: "Enter a full web address, for example https://{domain}/your-article/.",
      forbidden: "You have view-only access to this website.",
      not_found: "This article no longer exists.",
      already_live: "This article is already recorded as live.",
      not_ready: "This article is not ready to publish yet.",
    },
  },
  es: {
    heading: "¿Lo ha publicado usted mismo? Pegue el enlace",
    help: "Si ha publicado este artículo en su sitio web usted mismo, pegue su dirección pública. RepGet comprueba la página y después cuenta el artículo como publicado, para que pueda enviarse a Google para su indexación.",
    label: "Dirección pública del artículo",
    placeholder: "https://{domain}/su-articulo/",
    button: "Comprobar el enlace",
    checking: "Comprobando…",
    success: "Encontrado: el artículo está publicado en {url}.",
    successIndexing: "Se enviará a Google para su indexación en un plazo de dos horas.",
    successNoIndexing: "El envío de artículos a Google para su indexación está incluido en los planes de pago.",
    errors: {
      other_site: "Esta dirección no está en {domain}. Pegue la dirección del artículo en su propio sitio web.",
      preview: "Es una dirección de vista previa o de borrador. Publique el artículo y pegue la dirección que ven sus lectores.",
      missing: "Esta página todavía no existe. Si acaba de publicarla, espere un minuto y vuelva a intentarlo.",
      unavailable: "Su sitio web no respondió. Vuelva a intentarlo dentro de unos minutos.",
      refused: "Esta dirección no se puede comprobar. Pegue la dirección pública del artículo en su sitio web.",
      not_article: "Esta dirección no es una página web. Pegue la dirección del propio artículo.",
      noindex: "Esta página indica a los buscadores que no la indexen (noindex). Quite ese ajuste y vuelva a intentarlo.",
      mismatch: "Hemos encontrado la página, pero no es este artículo: su título y sus encabezados no coinciden.",
      invalid: "Introduzca una dirección web completa, por ejemplo https://{domain}/su-articulo/.",
      forbidden: "Solo tiene acceso de lectura a este sitio web.",
      not_found: "Este artículo ya no existe.",
      already_live: "Este artículo ya consta como publicado.",
      not_ready: "Este artículo todavía no está listo para publicarse.",
    },
  },
  fr: {
    heading: "Vous l’avez publié vous-même ? Collez le lien",
    help: "Si vous avez publié cet article vous-même sur votre site, collez son adresse publique. RepGet vérifie la page, puis considère l’article comme publié afin qu’il puisse être envoyé à Google pour indexation.",
    label: "Adresse publique de l’article",
    placeholder: "https://{domain}/votre-article/",
    button: "Vérifier le lien",
    checking: "Vérification…",
    success: "Trouvé : l’article est en ligne à l’adresse {url}.",
    successIndexing: "Il sera envoyé à Google pour indexation dans les deux heures.",
    successNoIndexing: "L’envoi des articles à Google pour indexation est inclus dans les formules payantes.",
    errors: {
      other_site: "Cette adresse n’est pas sur {domain}. Collez l’adresse de l’article sur votre propre site.",
      preview: "Il s’agit d’une adresse d’aperçu ou de brouillon. Publiez l’article, puis collez l’adresse que voient vos lecteurs.",
      missing: "Cette page n’existe pas encore. Si vous venez de la publier, attendez une minute et réessayez.",
      unavailable: "Votre site n’a pas répondu. Veuillez réessayer dans quelques minutes.",
      refused: "Cette adresse ne peut pas être vérifiée. Collez l’adresse publique de l’article sur votre site.",
      not_article: "Cette adresse n’est pas une page web. Collez l’adresse de l’article lui-même.",
      noindex: "Cette page demande aux moteurs de recherche de ne pas l’indexer (noindex). Retirez ce réglage, puis réessayez.",
      mismatch: "Nous avons trouvé la page, mais ce n’est pas cet article : son titre et ses intertitres ne correspondent pas.",
      invalid: "Saisissez une adresse web complète, par exemple https://{domain}/votre-article/.",
      forbidden: "Vous avez un accès en lecture seule à ce site.",
      not_found: "Cet article n’existe plus.",
      already_live: "Cet article est déjà enregistré comme publié.",
      not_ready: "Cet article n’est pas encore prêt à être publié.",
    },
  },
  it: {
    heading: "L’ha pubblicato Lei? Incolli il link",
    help: "Se ha pubblicato Lei questo articolo sul Suo sito, incolli il suo indirizzo pubblico. RepGet controlla la pagina e poi considera l’articolo pubblicato, così può essere inviato a Google per l’indicizzazione.",
    label: "Indirizzo pubblico dell’articolo",
    placeholder: "https://{domain}/il-suo-articolo/",
    button: "Controlla il link",
    checking: "Controllo in corso…",
    success: "Trovato: l’articolo è online all’indirizzo {url}.",
    successIndexing: "Sarà inviato a Google per l’indicizzazione entro due ore.",
    successNoIndexing: "L’invio degli articoli a Google per l’indicizzazione è incluso nei piani a pagamento.",
    errors: {
      other_site: "Questo indirizzo non è su {domain}. Incolli l’indirizzo dell’articolo sul Suo sito.",
      preview: "Questo è un indirizzo di anteprima o di bozza. Pubblichi l’articolo, poi incolli l’indirizzo che vedono i Suoi lettori.",
      missing: "Questa pagina non esiste ancora. Se l’ha appena pubblicata, attenda un minuto e riprovi.",
      unavailable: "Il Suo sito non ha risposto. Riprovi tra qualche minuto.",
      refused: "Questo indirizzo non può essere controllato. Incolli l’indirizzo pubblico dell’articolo sul Suo sito.",
      not_article: "Questo indirizzo non è una pagina web. Incolli l’indirizzo dell’articolo stesso.",
      noindex: "Questa pagina chiede ai motori di ricerca di non indicizzarla (noindex). Rimuova questa impostazione e riprovi.",
      mismatch: "Abbiamo trovato la pagina, ma non è questo articolo: titolo e intestazioni non corrispondono.",
      invalid: "Inserisca un indirizzo web completo, ad esempio https://{domain}/il-suo-articolo/.",
      forbidden: "Ha accesso in sola lettura a questo sito.",
      not_found: "Questo articolo non esiste più.",
      already_live: "Questo articolo risulta già pubblicato.",
      not_ready: "Questo articolo non è ancora pronto per la pubblicazione.",
    },
  },
  de: {
    heading: "Selbst veröffentlicht? Link einfügen",
    help: "Wenn Sie diesen Artikel selbst auf Ihrer Website veröffentlicht haben, fügen Sie seine öffentliche Adresse ein. RepGet prüft die Seite und zählt den Artikel dann als veröffentlicht, damit er zur Indexierung an Google gesendet werden kann.",
    label: "Öffentliche Adresse des Artikels",
    placeholder: "https://{domain}/ihr-artikel/",
    button: "Link prüfen",
    checking: "Wird geprüft…",
    success: "Gefunden: Der Artikel ist unter {url} online.",
    successIndexing: "Er wird innerhalb von zwei Stunden zur Indexierung an Google gesendet.",
    successNoIndexing: "Das Senden von Artikeln zur Indexierung an Google ist in den kostenpflichtigen Tarifen enthalten.",
    errors: {
      other_site: "Diese Adresse liegt nicht auf {domain}. Fügen Sie die Adresse des Artikels auf Ihrer eigenen Website ein.",
      preview: "Das ist eine Vorschau- oder Entwurfsadresse. Veröffentlichen Sie den Artikel und fügen Sie dann die Adresse ein, die Ihre Leser sehen.",
      missing: "Diese Seite existiert noch nicht. Wenn Sie sie gerade veröffentlicht haben, warten Sie eine Minute und versuchen Sie es erneut.",
      unavailable: "Ihre Website hat nicht geantwortet. Bitte versuchen Sie es in einigen Minuten erneut.",
      refused: "Diese Adresse kann nicht geprüft werden. Fügen Sie die öffentliche Adresse des Artikels auf Ihrer Website ein.",
      not_article: "Diese Adresse ist keine Webseite. Fügen Sie die Adresse des Artikels selbst ein.",
      noindex: "Diese Seite weist Suchmaschinen an, sie nicht zu indexieren (noindex). Entfernen Sie diese Einstellung und versuchen Sie es erneut.",
      mismatch: "Wir haben die Seite gefunden, aber es ist nicht dieser Artikel: Titel und Überschriften stimmen nicht überein.",
      invalid: "Geben Sie eine vollständige Webadresse ein, zum Beispiel https://{domain}/ihr-artikel/.",
      forbidden: "Sie haben für diese Website nur Lesezugriff.",
      not_found: "Dieser Artikel existiert nicht mehr.",
      already_live: "Dieser Artikel ist bereits als veröffentlicht erfasst.",
      not_ready: "Dieser Artikel ist noch nicht bereit zur Veröffentlichung.",
    },
  },
  ro: {
    heading: "L-ați publicat chiar dumneavoastră? Lipiți linkul",
    help: "Dacă ați publicat chiar dumneavoastră acest articol pe site, lipiți adresa lui publică. RepGet verifică pagina, apoi consideră articolul publicat, ca să poată fi trimis la Google pentru indexare.",
    label: "Adresa publică a articolului",
    placeholder: "https://{domain}/articolul-dumneavoastra/",
    button: "Verificați linkul",
    checking: "Se verifică…",
    success: "Găsit: articolul este online la {url}.",
    successIndexing: "Va fi trimis la Google pentru indexare în cel mult două ore.",
    successNoIndexing: "Trimiterea articolelor la Google pentru indexare este inclusă în planurile plătite.",
    errors: {
      other_site: "Această adresă nu este pe {domain}. Lipiți adresa articolului de pe propriul site.",
      preview: "Aceasta este o adresă de previzualizare sau de ciornă. Publicați articolul, apoi lipiți adresa pe care o văd cititorii.",
      missing: "Această pagină nu există încă. Dacă tocmai ați publicat-o, așteptați un minut și încercați din nou.",
      unavailable: "Site-ul dumneavoastră nu a răspuns. Vă rugăm să încercați din nou peste câteva minute.",
      refused: "Această adresă nu poate fi verificată. Lipiți adresa publică a articolului de pe site.",
      not_article: "Această adresă nu este o pagină web. Lipiți adresa articolului propriu-zis.",
      noindex: "Această pagină cere motoarelor de căutare să nu o indexeze (noindex). Eliminați această setare, apoi încercați din nou.",
      mismatch: "Am găsit pagina, dar nu este acest articol: titlul și subtitlurile nu se potrivesc.",
      invalid: "Introduceți o adresă web completă, de exemplu https://{domain}/articolul-dumneavoastra/.",
      forbidden: "Aveți doar acces de vizualizare la acest site.",
      not_found: "Acest articol nu mai există.",
      already_live: "Acest articol este deja înregistrat ca publicat.",
      not_ready: "Acest articol nu este încă gata de publicare.",
    },
  },
};

/** A copy string with its placeholders filled. */
export function fillLiveLink(text: string, values: { domain?: string; url?: string }): string {
  return text.replace(/\{domain\}/g, values.domain ?? "").replace(/\{url\}/g, values.url ?? "");
}
