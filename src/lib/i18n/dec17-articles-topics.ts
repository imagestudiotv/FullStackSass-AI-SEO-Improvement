import type { Locale } from "@/lib/i18n/config";

/**
 * Why keyword research ended without a new content plan, for the bell
 * (inngest/functions/research-keywords.ts), on the safer article rules: only
 * topics checked against the business are planned, so a run can end with
 * none. Says what happened and what to do. Formal address.
 */
type Notice = { title: string; body: string };
export type TopicNotices = {
  /** The check did not answer, after every retry. */
  notChecked: Notice;
  /** The profile says too little to check anything against. */
  thinProfile: Notice;
  /** Everything was checked, and nothing fits. */
  noneFit: Notice;
  /** Topics fit, but there is nothing new to plan on them. */
  nothingNew: Notice;
  /** A new website's first plan: the research failed, also on the last try RepGet makes by itself. */
  failed: Notice;
};

const en: TopicNotices = {
  notChecked: {
    title: "Your new topics could not be checked",
    body: "RepGet checks that every topic fits your business before planning it, and that check did not work this time. No new topics were planned. Please build the plan again later from the content plan page.",
  },
  thinProfile: {
    title: "Please tell us what your business offers",
    body: "RepGet does not know enough about your business to choose fitting topics, so none were planned. Add your industry and your services to the website's profile, then build the content plan again.",
  },
  noneFit: {
    title: "No fitting topics were found",
    body: "None of the search terms found fit what your business offers, so nothing new was planned. Check the services in your website's profile, or add your own search terms, then build the content plan again.",
  },
  nothingNew: {
    title: "No new topics were planned",
    body: "The search terms were refreshed, but there was no new topic to plan. You can add your own search terms and build the content plan again.",
  },
  failed: {
    title: "Your content plan could not be created",
    body: "RepGet tried several times, but the search term research did not finish, so you have no content plan yet. You can start it again from the content plan page. If it fails again, please contact support.",
  },
};

const es: TopicNotices = {
  notChecked: {
    title: "No se han podido comprobar los temas nuevos",
    body: "RepGet comprueba que cada tema encaja con su empresa antes de planificarlo, y esta vez la comprobación no ha funcionado. No se ha planificado ningún tema nuevo. Vuelva a crear el plan más tarde desde la página del plan de contenidos.",
  },
  thinProfile: {
    title: "Indíquenos qué ofrece su empresa",
    body: "RepGet no sabe lo suficiente sobre su empresa para elegir temas adecuados, por lo que no se ha planificado ninguno. Añada su sector y sus servicios al perfil del sitio web y vuelva a crear el plan de contenidos.",
  },
  noneFit: {
    title: "No se han encontrado temas adecuados",
    body: "Ninguno de los términos de búsqueda encontrados encaja con lo que ofrece su empresa, por lo que no se ha planificado nada nuevo. Revise los servicios en el perfil de su sitio web o añada sus propios términos de búsqueda y vuelva a crear el plan.",
  },
  nothingNew: {
    title: "No se han planificado temas nuevos",
    body: "Los términos de búsqueda se han actualizado, pero no había ningún tema nuevo que planificar. Puede añadir sus propios términos de búsqueda y volver a crear el plan de contenidos.",
  },
  failed: {
    title: "No se ha podido crear su plan de contenidos",
    body: "RepGet lo ha intentado varias veces, pero la búsqueda de términos no ha terminado, por lo que aún no tiene un plan de contenidos. Puede iniciarla de nuevo desde la página del plan de contenidos. Si vuelve a fallar, contacte con soporte.",
  },
};

const fr: TopicNotices = {
  notChecked: {
    title: "Vos nouveaux sujets n'ont pas pu être vérifiés",
    body: "RepGet vérifie que chaque sujet correspond à votre entreprise avant de le planifier, et cette vérification n'a pas fonctionné cette fois. Aucun nouveau sujet n'a été planifié. Veuillez recréer le plan plus tard depuis la page du plan de contenu.",
  },
  thinProfile: {
    title: "Indiquez-nous ce que propose votre entreprise",
    body: "RepGet n'en sait pas assez sur votre entreprise pour choisir des sujets adaptés : aucun n'a donc été planifié. Ajoutez votre secteur et vos services au profil du site web, puis recréez le plan de contenu.",
  },
  noneFit: {
    title: "Aucun sujet adapté n'a été trouvé",
    body: "Aucun des termes de recherche trouvés ne correspond à ce que propose votre entreprise : rien de nouveau n'a été planifié. Vérifiez les services dans le profil de votre site web ou ajoutez vos propres termes de recherche, puis recréez le plan.",
  },
  nothingNew: {
    title: "Aucun nouveau sujet n'a été planifié",
    body: "Les termes de recherche ont été actualisés, mais il n'y avait aucun nouveau sujet à planifier. Vous pouvez ajouter vos propres termes de recherche et recréer le plan de contenu.",
  },
  failed: {
    title: "Votre plan de contenu n'a pas pu être créé",
    body: "RepGet a essayé plusieurs fois, mais la recherche de termes n'a pas abouti : vous n'avez donc pas encore de plan de contenu. Vous pouvez la relancer depuis la page du plan de contenu. En cas de nouvel échec, veuillez contacter le support.",
  },
};

const it: TopicNotices = {
  notChecked: {
    title: "Non è stato possibile verificare i nuovi argomenti",
    body: "RepGet verifica che ogni argomento sia adatto alla Sua azienda prima di pianificarlo, e questa volta la verifica non ha funzionato. Non è stato pianificato alcun nuovo argomento. La preghiamo di creare di nuovo il piano più tardi dalla pagina del piano dei contenuti.",
  },
  thinProfile: {
    title: "Ci indichi che cosa offre la Sua azienda",
    body: "RepGet non sa abbastanza della Sua azienda per scegliere argomenti adatti, quindi non ne è stato pianificato nessuno. Aggiunga il settore e i servizi al profilo del sito web, poi crei di nuovo il piano dei contenuti.",
  },
  noneFit: {
    title: "Non sono stati trovati argomenti adatti",
    body: "Nessuno dei termini di ricerca trovati corrisponde a ciò che offre la Sua azienda, quindi non è stato pianificato nulla di nuovo. Controlli i servizi nel profilo del sito web o aggiunga i Suoi termini di ricerca, poi crei di nuovo il piano.",
  },
  nothingNew: {
    title: "Non sono stati pianificati nuovi argomenti",
    body: "I termini di ricerca sono stati aggiornati, ma non c'era alcun nuovo argomento da pianificare. Può aggiungere i Suoi termini di ricerca e creare di nuovo il piano dei contenuti.",
  },
  failed: {
    title: "Non è stato possibile creare il Suo piano dei contenuti",
    body: "RepGet ha provato più volte, ma la ricerca dei termini non è terminata, quindi non ha ancora un piano dei contenuti. Può avviarla di nuovo dalla pagina del piano dei contenuti. Se non riesce di nuovo, contatti l'assistenza.",
  },
};

const de: TopicNotices = {
  notChecked: {
    title: "Ihre neuen Themen konnten nicht geprüft werden",
    body: "RepGet prüft vor dem Planen, ob jedes Thema zu Ihrem Unternehmen passt. Diese Prüfung hat diesmal nicht funktioniert, deshalb wurden keine neuen Themen geplant. Bitte erstellen Sie den Plan später auf der Seite des Inhaltsplans erneut.",
  },
  thinProfile: {
    title: "Bitte teilen Sie uns mit, was Ihr Unternehmen anbietet",
    body: "RepGet weiß noch zu wenig über Ihr Unternehmen, um passende Themen auszuwählen, deshalb wurden keine geplant. Ergänzen Sie Ihre Branche und Ihre Leistungen im Profil der Website und erstellen Sie den Inhaltsplan dann erneut.",
  },
  noneFit: {
    title: "Es wurden keine passenden Themen gefunden",
    body: "Keiner der gefundenen Suchbegriffe passt zum Angebot Ihres Unternehmens, deshalb wurde nichts Neues geplant. Prüfen Sie die Leistungen im Profil Ihrer Website oder fügen Sie eigene Suchbegriffe hinzu und erstellen Sie den Plan dann erneut.",
  },
  nothingNew: {
    title: "Es wurden keine neuen Themen geplant",
    body: "Die Suchbegriffe wurden aktualisiert, es gab aber kein neues Thema zu planen. Sie können eigene Suchbegriffe hinzufügen und den Inhaltsplan erneut erstellen.",
  },
  failed: {
    title: "Ihr Inhaltsplan konnte nicht erstellt werden",
    body: "RepGet hat es mehrmals versucht, aber die Recherche der Suchbegriffe wurde nicht abgeschlossen. Deshalb haben Sie noch keinen Inhaltsplan. Sie können die Recherche auf der Seite des Inhaltsplans erneut starten. Schlägt sie wieder fehl, wenden Sie sich bitte an den Support.",
  },
};

const ro: TopicNotices = {
  notChecked: {
    title: "Subiectele noi nu au putut fi verificate",
    body: "RepGet verifică dacă fiecare subiect se potrivește afacerii dumneavoastră înainte de a-l planifica, iar de data aceasta verificarea nu a funcționat. Nu a fost planificat niciun subiect nou. Vă rugăm să creați din nou planul mai târziu, din pagina planului de conținut.",
  },
  thinProfile: {
    title: "Spuneți-ne ce oferă afacerea dumneavoastră",
    body: "RepGet nu știe destule despre afacerea dumneavoastră ca să aleagă subiecte potrivite, așa că nu a planificat niciunul. Adăugați domeniul și serviciile în profilul site-ului, apoi creați din nou planul de conținut.",
  },
  noneFit: {
    title: "Nu au fost găsite subiecte potrivite",
    body: "Niciunul dintre termenii de căutare găsiți nu se potrivește cu ce oferă afacerea dumneavoastră, așa că nu a fost planificat nimic nou. Verificați serviciile din profilul site-ului sau adăugați propriii termeni de căutare, apoi creați din nou planul.",
  },
  nothingNew: {
    title: "Nu au fost planificate subiecte noi",
    body: "Termenii de căutare au fost actualizați, dar nu a existat niciun subiect nou de planificat. Puteți adăuga propriii termeni de căutare și puteți crea din nou planul de conținut.",
  },
  failed: {
    title: "Planul dumneavoastră de conținut nu a putut fi creat",
    body: "RepGet a încercat de mai multe ori, dar cercetarea termenilor de căutare nu s-a încheiat, așa că nu aveți încă un plan de conținut. O puteți porni din nou din pagina planului de conținut. Dacă eșuează din nou, vă rugăm să contactați asistența.",
  },
};

export const TOPIC_NOTICES: Record<Locale, TopicNotices> = { en, es, fr, it, de, ro };
