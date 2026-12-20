import type { Locale } from "@/lib/i18n/config";
import type { GrantBlock } from "@/lib/plans/grants";
import type { RewardId } from "@/lib/points/config";

/**
 * The words of the points box, of spending points on Grow, and of the free
 * Grow period's end (19 December 2026; docs/points.md), in every language.
 * Formal address throughout, as in the rest of the Network. Every amount is
 * filled in from lib/points/config.ts, so no number is written here.
 * Product names (RepGet, Grow, Network, Business Pro) stay in English.
 * "one|many" templates: lib/i18n/format.ts plural (Romanian: three forms).
 */
export type PointsCopy = {
  title: string;
  lead: string;
  /** "{count} point|{count} points" */
  count: string;
  /** Under the number, before the next reward: {missing} points, {reward}. */
  next: string;
  ready: string;
  open: string;
  close: string;
  week: {
    title: string;
    day: string;
    today: string;
    done: string;
    /** {points} for coming back tomorrow. */
    tomorrow: string;
    restart: string;
    earned: string;
  };
  tasks: {
    title: string;
    note: string;
    support: string;
    supportCount: string;
    contribute: string;
    share: string;
    shareHint: string;
    doneLabel: string;
  };
  invite: { title: string; body: string; copy: string; copied: string; noProfile: string };
  rewards: {
    title: string;
    names: Record<RewardId, string>;
    cost: string;
    use: string;
    missing: string;
    /** Grow is already on one of the account's websites: {domain}, {date}. */
    running: string;
  };
  proGives: string;
  apart: string;
  email: { title: string; body: string; send: string; label: string; confirm: string; again: string; sent: string; failed: string; invalid: string; expired: string };
  error: string;
  retry: string;
  celebrate: { title: string; body: string };
  redeem: {
    title: string;
    body: string;
    which: string;
    confirm: string;
    cancel: string;
    working: string;
    doneTitle: string;
    doneBody: string;
    openDashboard: string;
    noWebsite: string;
    addWebsite: string;
    errors: Record<GrantBlock | "off" | "unconfirmed" | "points" | "month" | "unknown" | "signin" | "generic", string>;
  };
  ending: { title: string; body: string; plans: string; points: string };
  notification: { title: string; text: string };
};

const en: PointsCopy = {
  title: "Your points",
  lead: "Take part in the Network and swap your points for free Grow.",
  count: "{count} point|{count} points",
  next: "{missing} more for {reward}",
  ready: "You have enough for {reward}",
  open: "Open my points",
  close: "Close",
  week: {
    title: "7 days in a row",
    day: "Day {n}",
    today: "Today",
    done: "done",
    tomorrow: "Come back tomorrow for +{points}.",
    restart: "Miss a day and it starts again at day 1.",
    earned: "+{points} for coming back today",
  },
  tasks: {
    title: "Today's tasks",
    note: "New every day at 00:00 UTC.",
    support: "Upvote or follow {target} businesses",
    supportCount: "{count} of {target}",
    contribute: "Write a post or a comment",
    share: "Share your link and have someone open it",
    shareHint: "Copy my link",
    doneLabel: "Done",
  },
  invite: {
    title: "Invite a business",
    body: "It joins with a real website, you get {points} points.",
    copy: "Copy link",
    copied: "Link copied",
    noProfile: "Your link is ready once your business profile is visible.",
  },
  rewards: {
    title: "Swap for Grow",
    names: { week: "1 week of Grow", month: "1 month of Grow" },
    cost: "{points} points",
    use: "Use my points",
    missing: "{count} to go",
    running: "Grow is on for {domain} until {date}.",
  },
  proGives: "What Pro gives",
  apart: "Points are only for free Grow. Your credits are separate.",
  email: {
    title: "Confirm your email to start earning",
    body: "We send a 6-digit code to {email}.",
    send: "Send me the code",
    label: "6-digit code",
    confirm: "Confirm",
    again: "Send again",
    sent: "Code sent to {email}.",
    failed: "The code could not be sent. Please try again.",
    invalid: "That code is not right. Please check it.",
    expired: "That code has expired. Please ask for a new one.",
  },
  error: "Your points could not be loaded.",
  retry: "Try again",
  celebrate: { title: "You did it!", body: "{reward} is yours. Use it whenever you like." },
  redeem: {
    title: "Use {points} points?",
    body: "{domain} gets Grow for {days} days, starting now. No card, and it stops by itself.",
    which: "For which website?",
    confirm: "Start Grow now",
    cancel: "Not now",
    working: "Starting…",
    doneTitle: "Grow is on!",
    doneBody: "{domain} has every Grow tool until {date}.",
    openDashboard: "Open my dashboard",
    noWebsite: "Add your website first, then use your points for it.",
    addWebsite: "Add my website",
    errors: {
      not_found: "This website could not be found in your account.",
      agency: "This website already has every tool.",
      paid: "{domain} already has a paid plan. Your points stay yours.",
      trial: "{domain} is in its free trial. Use your points once the trial is over.",
      running: "Free Grow is already running on {domain}. Use your points when it ends.",
      domain: "This website already has Grow in another account.",
      unavailable: "Grow cannot be started right now. Your points stay yours.",
      month: "This month's free Grow weeks are all taken. Your points stay yours: the next ones open on {date}.",
      points: "You do not have enough points yet.",
      unconfirmed: "Please confirm your email first.",
      off: "Points are switched off at the moment.",
      unknown: "This reward does not exist.",
      signin: "Please sign in again.",
      generic: "Something went wrong. No points were used.",
    },
  },
  ending: {
    title: "Your free Grow on {domain} ends on {date}.",
    body: "After that the Grow tools are locked again. Nothing is deleted.",
    plans: "See the plans",
    points: "My points",
  },
  notification: { title: "Your free Grow ends soon", text: "It runs until {date}. Nothing is deleted: keep Grow with a plan, or collect more points." },
};

const es: PointsCopy = {
  title: "Sus puntos",
  lead: "Participe en la Network y cambie sus puntos por Grow gratis.",
  count: "{count} punto|{count} puntos",
  next: "{missing} más para {reward}",
  ready: "Ya tiene suficientes para {reward}",
  open: "Abrir mis puntos",
  close: "Cerrar",
  week: {
    title: "7 días seguidos",
    day: "Día {n}",
    today: "Hoy",
    done: "hecho",
    tomorrow: "Vuelva mañana y gane +{points}.",
    restart: "Si falta un día, vuelve a empezar en el día 1.",
    earned: "+{points} por volver hoy",
  },
  tasks: {
    title: "Tareas de hoy",
    note: "Nuevas cada día a las 00:00 UTC.",
    support: "Vote o siga a {target} empresas",
    supportCount: "{count} de {target}",
    contribute: "Escriba una publicación o un comentario",
    share: "Comparta su enlace y que alguien lo abra",
    shareHint: "Copiar mi enlace",
    doneLabel: "Hecho",
  },
  invite: {
    title: "Invite a una empresa",
    body: "Se une con un sitio web real y usted recibe {points} puntos.",
    copy: "Copiar enlace",
    copied: "Enlace copiado",
    noProfile: "Su enlace estará listo cuando el perfil de su empresa sea visible.",
  },
  rewards: {
    title: "Cambiar por Grow",
    names: { week: "1 semana de Grow", month: "1 mes de Grow" },
    cost: "{points} puntos",
    use: "Usar mis puntos",
    missing: "Faltan {count}",
    running: "Grow está activo en {domain} hasta el {date}.",
  },
  proGives: "Qué ofrece Pro",
  apart: "Los puntos solo sirven para Grow gratis. Sus créditos van aparte.",
  email: {
    title: "Confirme su correo para empezar a ganar puntos",
    body: "Enviamos un código de 6 cifras a {email}.",
    send: "Enviarme el código",
    label: "Código de 6 cifras",
    confirm: "Confirmar",
    again: "Enviar de nuevo",
    sent: "Código enviado a {email}.",
    failed: "No se pudo enviar el código. Inténtelo de nuevo.",
    invalid: "El código no es correcto. Compruébelo, por favor.",
    expired: "El código ha caducado. Pida uno nuevo, por favor.",
  },
  error: "No se pudieron cargar sus puntos.",
  retry: "Intentar de nuevo",
  celebrate: { title: "¡Lo ha conseguido!", body: "{reward}: ya puede usarlo cuando quiera." },
  redeem: {
    title: "¿Usar {points} puntos?",
    body: "{domain} tendrá Grow durante {days} días, desde ahora. Sin tarjeta, y termina solo.",
    which: "¿Para qué sitio web?",
    confirm: "Activar Grow ahora",
    cancel: "Ahora no",
    working: "Activando…",
    doneTitle: "¡Grow está activo!",
    doneBody: "{domain} tiene todas las herramientas de Grow hasta el {date}.",
    openDashboard: "Abrir mi panel",
    noWebsite: "Añada primero su sitio web y después use sus puntos para él.",
    addWebsite: "Añadir mi sitio web",
    errors: {
      not_found: "No encontramos este sitio web en su cuenta.",
      agency: "Este sitio web ya tiene todas las herramientas.",
      paid: "{domain} ya tiene un plan de pago. Sus puntos siguen siendo suyos.",
      trial: "{domain} está en su prueba gratuita. Use sus puntos cuando termine.",
      running: "Grow gratis ya está activo en {domain}. Use sus puntos cuando termine.",
      domain: "Este sitio web ya tiene Grow en otra cuenta.",
      unavailable: "Grow no se puede activar en este momento. Sus puntos siguen siendo suyos.",
      month: "Las semanas gratis de Grow de este mes ya están todas ocupadas. Sus puntos siguen siendo suyos: las próximas se abren el {date}.",
      points: "Todavía no tiene suficientes puntos.",
      unconfirmed: "Confirme primero su correo electrónico.",
      off: "Los puntos están desactivados en este momento.",
      unknown: "Esta recompensa no existe.",
      signin: "Inicie sesión de nuevo, por favor.",
      generic: "Algo ha fallado. No se ha usado ningún punto.",
    },
  },
  ending: {
    title: "Su Grow gratis en {domain} termina el {date}.",
    body: "Después, las herramientas de Grow vuelven a bloquearse. No se borra nada.",
    plans: "Ver los planes",
    points: "Mis puntos",
  },
  notification: { title: "Su Grow gratis termina pronto", text: "Está activo hasta el {date}. No se borra nada: siga con Grow con un plan o reúna más puntos." },
};

const fr: PointsCopy = {
  title: "Vos points",
  lead: "Participez au Network et échangez vos points contre Grow gratuit.",
  count: "{count} point|{count} points",
  next: "Encore {missing} pour {reward}",
  ready: "Vous en avez assez pour {reward}",
  open: "Ouvrir mes points",
  close: "Fermer",
  week: {
    title: "7 jours de suite",
    day: "Jour {n}",
    today: "Aujourd’hui",
    done: "fait",
    tomorrow: "Revenez demain pour +{points}.",
    restart: "Si vous manquez un jour, tout repart au jour 1.",
    earned: "+{points} pour votre retour aujourd’hui",
  },
  tasks: {
    title: "Les tâches du jour",
    note: "Nouvelles chaque jour à 00 h 00 UTC.",
    support: "Votez pour {target} entreprises ou suivez-les",
    supportCount: "{count} sur {target}",
    contribute: "Écrivez une publication ou un commentaire",
    share: "Partagez votre lien et faites-le ouvrir",
    shareHint: "Copier mon lien",
    doneLabel: "Fait",
  },
  invite: {
    title: "Invitez une entreprise",
    body: "Elle s’inscrit avec un vrai site et vous recevez {points} points.",
    copy: "Copier le lien",
    copied: "Lien copié",
    noProfile: "Votre lien sera prêt dès que le profil de votre entreprise sera visible.",
  },
  rewards: {
    title: "Échanger contre Grow",
    names: { week: "1 semaine de Grow", month: "1 mois de Grow" },
    cost: "{points} points",
    use: "Utiliser mes points",
    missing: "Encore {count}",
    running: "Grow est actif sur {domain} jusqu’au {date}.",
  },
  proGives: "Ce que Pro apporte",
  apart: "Les points servent uniquement à obtenir Grow gratuitement. Vos crédits sont à part.",
  email: {
    title: "Confirmez votre e-mail pour gagner des points",
    body: "Nous envoyons un code à 6 chiffres à {email}.",
    send: "M’envoyer le code",
    label: "Code à 6 chiffres",
    confirm: "Confirmer",
    again: "Renvoyer",
    sent: "Code envoyé à {email}.",
    failed: "Le code n’a pas pu être envoyé. Veuillez réessayer.",
    invalid: "Ce code n’est pas correct. Veuillez le vérifier.",
    expired: "Ce code a expiré. Veuillez en demander un nouveau.",
  },
  error: "Vos points n’ont pas pu être chargés.",
  retry: "Réessayer",
  celebrate: { title: "Bravo, c’est gagné !", body: "{reward} : c’est à vous, quand vous voulez." },
  redeem: {
    title: "Utiliser {points} points ?",
    body: "{domain} aura Grow pendant {days} jours, dès maintenant. Sans carte, et cela s’arrête tout seul.",
    which: "Pour quel site ?",
    confirm: "Activer Grow maintenant",
    cancel: "Plus tard",
    working: "Activation…",
    doneTitle: "Grow est actif !",
    doneBody: "{domain} a tous les outils de Grow jusqu’au {date}.",
    openDashboard: "Ouvrir mon tableau de bord",
    noWebsite: "Ajoutez d’abord votre site, puis utilisez vos points pour lui.",
    addWebsite: "Ajouter mon site",
    errors: {
      not_found: "Ce site est introuvable dans votre compte.",
      agency: "Ce site a déjà tous les outils.",
      paid: "{domain} a déjà une formule payante. Vos points restent à vous.",
      trial: "{domain} est en essai gratuit. Utilisez vos points une fois l’essai terminé.",
      running: "Grow gratuit est déjà actif sur {domain}. Utilisez vos points quand il se termine.",
      domain: "Ce site a déjà Grow dans un autre compte.",
      unavailable: "Grow ne peut pas être activé pour le moment. Vos points restent à vous.",
      month: "Les semaines gratuites de Grow de ce mois sont toutes prises. Vos points restent à vous : les prochaines ouvrent le {date}.",
      points: "Vous n’avez pas encore assez de points.",
      unconfirmed: "Veuillez d’abord confirmer votre e-mail.",
      off: "Les points sont désactivés pour le moment.",
      unknown: "Cette récompense n’existe pas.",
      signin: "Veuillez vous reconnecter.",
      generic: "Un problème est survenu. Aucun point n’a été utilisé.",
    },
  },
  ending: {
    title: "Votre Grow gratuit sur {domain} se termine le {date}.",
    body: "Ensuite, les outils de Grow seront de nouveau verrouillés. Rien n’est supprimé.",
    plans: "Voir les formules",
    points: "Mes points",
  },
  notification: { title: "Votre Grow gratuit se termine bientôt", text: "Il est actif jusqu’au {date}. Rien n’est supprimé : gardez Grow avec une formule, ou gagnez d’autres points." },
};

const it: PointsCopy = {
  title: "I Suoi punti",
  lead: "Partecipi al Network e scambi i Suoi punti con Grow gratis.",
  count: "{count} punto|{count} punti",
  next: "Ancora {missing} per {reward}",
  ready: "Ne ha abbastanza per {reward}",
  open: "Apri i miei punti",
  close: "Chiudi",
  week: {
    title: "7 giorni di fila",
    day: "Giorno {n}",
    today: "Oggi",
    done: "fatto",
    tomorrow: "Torni domani per +{points}.",
    restart: "Se salta un giorno, si ricomincia dal giorno 1.",
    earned: "+{points} per la visita di oggi",
  },
  tasks: {
    title: "Le attività di oggi",
    note: "Nuove ogni giorno alle 00:00 UTC.",
    support: "Voti o segua {target} aziende",
    supportCount: "{count} di {target}",
    contribute: "Scriva un post o un commento",
    share: "Condivida il Suo link e lo faccia aprire",
    shareHint: "Copia il mio link",
    doneLabel: "Fatto",
  },
  invite: {
    title: "Inviti un’azienda",
    body: "Si iscrive con un sito vero e Lei riceve {points} punti.",
    copy: "Copia link",
    copied: "Link copiato",
    noProfile: "Il Suo link sarà pronto quando il profilo della Sua azienda sarà visibile.",
  },
  rewards: {
    title: "Scambia con Grow",
    names: { week: "1 settimana di Grow", month: "1 mese di Grow" },
    cost: "{points} punti",
    use: "Usa i miei punti",
    missing: "Ancora {count}",
    running: "Grow è attivo su {domain} fino al {date}.",
  },
  proGives: "Cosa offre Pro",
  apart: "I punti servono solo per avere Grow gratis. I Suoi crediti sono a parte.",
  email: {
    title: "Confermi la Sua email per iniziare a guadagnare punti",
    body: "Inviamo un codice di 6 cifre a {email}.",
    send: "Inviami il codice",
    label: "Codice di 6 cifre",
    confirm: "Conferma",
    again: "Invia di nuovo",
    sent: "Codice inviato a {email}.",
    failed: "Non è stato possibile inviare il codice. Riprovi.",
    invalid: "Il codice non è corretto. Lo controlli, per favore.",
    expired: "Il codice è scaduto. Ne chieda uno nuovo, per favore.",
  },
  error: "Non è stato possibile caricare i Suoi punti.",
  retry: "Riprova",
  celebrate: { title: "Ce l’ha fatta!", body: "{reward}: è a Sua disposizione quando vuole." },
  redeem: {
    title: "Usare {points} punti?",
    body: "{domain} avrà Grow per {days} giorni, da subito. Senza carta, e finisce da solo.",
    which: "Per quale sito?",
    confirm: "Attiva Grow ora",
    cancel: "Non ora",
    working: "Attivazione…",
    doneTitle: "Grow è attivo!",
    doneBody: "{domain} ha tutti gli strumenti di Grow fino al {date}.",
    openDashboard: "Apri la mia dashboard",
    noWebsite: "Aggiunga prima il Suo sito, poi usi i punti per il sito.",
    addWebsite: "Aggiungi il mio sito",
    errors: {
      not_found: "Questo sito non è stato trovato nel Suo account.",
      agency: "Questo sito ha già tutti gli strumenti.",
      paid: "{domain} ha già un piano a pagamento. I punti restano Suoi.",
      trial: "{domain} è nella prova gratuita. Usi i punti quando la prova è finita.",
      running: "Grow gratis è già attivo su {domain}. Usi i punti quando finisce.",
      domain: "Questo sito ha già Grow in un altro account.",
      unavailable: "Grow non si può attivare in questo momento. I punti restano Suoi.",
      month: "Le settimane gratuite di Grow di questo mese sono tutte occupate. I punti restano Suoi: le prossime si aprono il {date}.",
      points: "Non ha ancora abbastanza punti.",
      unconfirmed: "Confermi prima la Sua email.",
      off: "I punti sono disattivati in questo momento.",
      unknown: "Questo premio non esiste.",
      signin: "Acceda di nuovo, per favore.",
      generic: "Qualcosa è andato storto. Nessun punto è stato usato.",
    },
  },
  ending: {
    title: "Il Suo Grow gratis su {domain} finisce il {date}.",
    body: "Dopo, gli strumenti di Grow tornano bloccati. Non viene cancellato nulla.",
    plans: "Vedi i piani",
    points: "I miei punti",
  },
  notification: { title: "Il Suo Grow gratis finisce presto", text: "È attivo fino al {date}. Non viene cancellato nulla: continui con un piano o raccolga altri punti." },
};

const de: PointsCopy = {
  title: "Ihre Punkte",
  lead: "Machen Sie im Network mit und tauschen Sie Ihre Punkte gegen Grow gratis.",
  count: "{count} Punkt|{count} Punkte",
  next: "Noch {missing} bis {reward}",
  ready: "Genug Punkte für {reward}",
  open: "Meine Punkte öffnen",
  close: "Schließen",
  week: {
    title: "7 Tage in Folge",
    day: "Tag {n}",
    today: "Heute",
    done: "erledigt",
    tomorrow: "Kommen Sie morgen wieder: +{points}.",
    restart: "Fehlt ein Tag, geht es wieder bei Tag 1 los.",
    earned: "+{points} für Ihren Besuch heute",
  },
  tasks: {
    title: "Aufgaben für heute",
    note: "Jeden Tag neu um 00:00 UTC.",
    support: "Stimmen Sie für {target} Unternehmen oder folgen Sie ihnen",
    supportCount: "{count} von {target}",
    contribute: "Schreiben Sie einen Beitrag oder Kommentar",
    share: "Teilen Sie Ihren Link, jemand öffnet ihn",
    shareHint: "Meinen Link kopieren",
    doneLabel: "Erledigt",
  },
  invite: {
    title: "Laden Sie ein Unternehmen ein",
    body: "Es meldet sich mit einer echten Website an und Sie erhalten {points} Punkte.",
    copy: "Link kopieren",
    copied: "Link kopiert",
    noProfile: "Ihr Link ist bereit, sobald Ihr Unternehmensprofil sichtbar ist.",
  },
  rewards: {
    title: "Gegen Grow tauschen",
    names: { week: "1 Woche Grow", month: "1 Monat Grow" },
    cost: "{points} Punkte",
    use: "Punkte einlösen",
    missing: "Noch {count}",
    running: "Grow läuft für {domain} bis {date}.",
  },
  proGives: "Was Pro bietet",
  apart: "Punkte gibt es nur für Grow gratis. Ihre Credits sind davon getrennt.",
  email: {
    title: "Bestätigen Sie Ihre E-Mail, um Punkte zu sammeln",
    body: "Wir senden einen 6-stelligen Code an {email}.",
    send: "Code senden",
    label: "6-stelliger Code",
    confirm: "Bestätigen",
    again: "Erneut senden",
    sent: "Code an {email} gesendet.",
    failed: "Der Code konnte nicht gesendet werden. Bitte versuchen Sie es erneut.",
    invalid: "Dieser Code stimmt nicht. Bitte prüfen Sie ihn.",
    expired: "Dieser Code ist abgelaufen. Bitte fordern Sie einen neuen an.",
  },
  error: "Ihre Punkte konnten nicht geladen werden.",
  retry: "Erneut versuchen",
  celebrate: { title: "Geschafft!", body: "{reward} gehört Ihnen. Lösen Sie es ein, wann Sie möchten." },
  redeem: {
    title: "{points} Punkte einlösen?",
    body: "{domain} erhält ab sofort {days} Tage Grow. Ohne Karte, und es endet von selbst.",
    which: "Für welche Website?",
    confirm: "Grow jetzt starten",
    cancel: "Später",
    working: "Wird gestartet…",
    doneTitle: "Grow läuft!",
    doneBody: "{domain} hat alle Grow-Werkzeuge bis {date}.",
    openDashboard: "Mein Dashboard öffnen",
    noWebsite: "Fügen Sie zuerst Ihre Website hinzu und lösen Sie dann Ihre Punkte für sie ein.",
    addWebsite: "Meine Website hinzufügen",
    errors: {
      not_found: "Diese Website wurde in Ihrem Konto nicht gefunden.",
      agency: "Diese Website hat bereits alle Werkzeuge.",
      paid: "{domain} hat bereits einen bezahlten Tarif. Ihre Punkte bleiben Ihnen.",
      trial: "{domain} ist in der kostenlosen Testphase. Lösen Sie Ihre Punkte danach ein.",
      running: "Grow gratis läuft bereits für {domain}. Lösen Sie Ihre Punkte danach ein.",
      domain: "Diese Website hat Grow bereits in einem anderen Konto.",
      unavailable: "Grow kann gerade nicht gestartet werden. Ihre Punkte bleiben Ihnen.",
      month: "Die kostenlosen Grow-Wochen dieses Monats sind alle vergeben. Ihre Punkte bleiben Ihnen: Die nächsten gibt es ab {date}.",
      points: "Sie haben noch nicht genug Punkte.",
      unconfirmed: "Bitte bestätigen Sie zuerst Ihre E-Mail.",
      off: "Punkte sind im Moment ausgeschaltet.",
      unknown: "Diese Prämie gibt es nicht.",
      signin: "Bitte melden Sie sich erneut an.",
      generic: "Etwas ist schiefgelaufen. Es wurden keine Punkte verwendet.",
    },
  },
  ending: {
    title: "Ihr kostenloses Grow für {domain} endet am {date}.",
    body: "Danach sind die Grow-Werkzeuge wieder gesperrt. Es wird nichts gelöscht.",
    plans: "Tarife ansehen",
    points: "Meine Punkte",
  },
  notification: { title: "Ihr kostenloses Grow endet bald", text: "Es läuft bis {date}. Es wird nichts gelöscht: Behalten Sie Grow mit einem Tarif oder sammeln Sie weitere Punkte." },
};

const ro: PointsCopy = {
  title: "Punctele dumneavoastră",
  lead: "Participați în Network și schimbați punctele pe Grow gratuit.",
  count: "{count} punct|{count} puncte|{count} de puncte",
  next: "Încă {missing} pentru {reward}",
  ready: "Aveți destule pentru {reward}",
  open: "Deschide punctele mele",
  close: "Închide",
  week: {
    title: "7 zile la rând",
    day: "Ziua {n}",
    today: "Astăzi",
    done: "gata",
    tomorrow: "Reveniți mâine pentru +{points}.",
    restart: "Dacă lipsiți o zi, se reia de la ziua 1.",
    earned: "+{points} pentru că ați revenit astăzi",
  },
  tasks: {
    title: "Sarcinile de astăzi",
    note: "Altele noi în fiecare zi la 00:00 UTC.",
    support: "Votați sau urmăriți {target} afaceri",
    supportCount: "{count} din {target}",
    contribute: "Scrieți o postare sau un comentariu",
    share: "Distribuiți linkul și cineva îl deschide",
    shareHint: "Copiază linkul meu",
    doneLabel: "Gata",
  },
  invite: {
    title: "Invitați o afacere",
    body: "Se înscrie cu un site real și primiți {points} de puncte.",
    copy: "Copiază linkul",
    copied: "Link copiat",
    noProfile: "Linkul va fi gata când profilul afacerii dumneavoastră va fi vizibil.",
  },
  rewards: {
    title: "Schimbați pe Grow",
    names: { week: "1 săptămână de Grow", month: "1 lună de Grow" },
    cost: "{points} de puncte",
    use: "Folosesc punctele",
    missing: "Încă {count}",
    running: "Grow este activ pe {domain} până la {date}.",
  },
  proGives: "Ce oferă Pro",
  apart: "Punctele sunt doar pentru Grow gratuit. Creditele sunt separate.",
  email: {
    title: "Confirmați emailul ca să începeți să strângeți puncte",
    body: "Trimitem un cod de 6 cifre la {email}.",
    send: "Trimite-mi codul",
    label: "Cod de 6 cifre",
    confirm: "Confirmă",
    again: "Trimite din nou",
    sent: "Cod trimis la {email}.",
    failed: "Codul nu a putut fi trimis. Încercați din nou.",
    invalid: "Codul nu este corect. Verificați-l, vă rugăm.",
    expired: "Codul a expirat. Cereți unul nou, vă rugăm.",
  },
  error: "Punctele nu au putut fi încărcate.",
  retry: "Încearcă din nou",
  celebrate: { title: "Ați reușit!", body: "{reward} vă așteaptă, oricând doriți." },
  redeem: {
    title: "Folosiți {points} de puncte?",
    body: "{domain} primește Grow pentru {days} zile, începând de acum. Fără card și se oprește singur.",
    which: "Pentru ce site?",
    confirm: "Pornește Grow acum",
    cancel: "Nu acum",
    working: "Se pornește…",
    doneTitle: "Grow este activ!",
    doneBody: "{domain} are toate instrumentele Grow până la {date}.",
    openDashboard: "Deschide panoul meu",
    noWebsite: "Adăugați mai întâi site-ul, apoi folosiți punctele pentru el.",
    addWebsite: "Adaugă site-ul meu",
    errors: {
      not_found: "Acest site nu a fost găsit în contul dumneavoastră.",
      agency: "Acest site are deja toate instrumentele.",
      paid: "{domain} are deja un plan plătit. Punctele rămân ale dumneavoastră.",
      trial: "{domain} este în perioada de probă gratuită. Folosiți punctele după ce se termină.",
      running: "Grow gratuit este deja activ pe {domain}. Folosiți punctele când se termină.",
      domain: "Acest site are deja Grow în alt cont.",
      unavailable: "Grow nu poate fi pornit acum. Punctele rămân ale dumneavoastră.",
      month: "Săptămânile gratuite de Grow din această lună au fost toate ocupate. Punctele rămân ale dumneavoastră: următoarele se deschid la {date}.",
      points: "Nu aveți încă destule puncte.",
      unconfirmed: "Confirmați mai întâi emailul.",
      off: "Punctele sunt oprite în acest moment.",
      unknown: "Această recompensă nu există.",
      signin: "Autentificați-vă din nou, vă rugăm.",
      generic: "Ceva nu a mers. Nu s-a folosit niciun punct.",
    },
  },
  ending: {
    title: "Grow gratuit pe {domain} se termină pe {date}.",
    body: "Apoi instrumentele Grow se blochează din nou. Nu se șterge nimic.",
    plans: "Vedeți planurile",
    points: "Punctele mele",
  },
  notification: { title: "Grow gratuit se termină în curând", text: "Este activ până la {date}. Nu se șterge nimic: păstrați Grow cu un plan sau strângeți alte puncte." },
};

export const POINTS_COPY: Record<Locale, PointsCopy> = { en, es, fr, it, de, ro };
