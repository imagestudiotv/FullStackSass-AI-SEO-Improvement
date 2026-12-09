import type { Locale } from "@/lib/i18n/config";

/**
 * The words the two website funnels share (Dec 8 ticket: /website-creation
 * per repget-website-creation-v7.html and /website-improvements per
 * repget-website-improvements-v3.html): the build screen's controls, the
 * register panel (Google, or name and email with a one-time code) and the
 * errors. What each page says differently lives in its own copy
 * (lib/marketing/website-creation/copy.ts, website-improvements/copy.ts).
 *
 * The mockups' register form has no password: the email path is the app's
 * one-time code (Better Auth email OTP, lib/auth.ts), which also creates the
 * account. {placeholders} are filled with format().
 */
export type FunnelCopy = {
  /** "STEP {n} OF 4" */
  stepCounter: string;
  inProgress: string;
  preparing: string;
  working: string;
  upNext: string;
  pause: string;
  resume: string;
  continue: string;
  paused: string;
  /** The Google button and the line under it. */
  google: string;
  orEmail: string;
  fullName: string;
  fullNamePlaceholder: string;
  email: string;
  emailPlaceholder: string;
  optional: string;
  submit: string;
  /** Step two of the email path: the code sent to the address. */
  codeTitle: string;
  /** "We sent a 6-digit code to {email}." */
  codeSent: string;
  codeLabel: string;
  codePlaceholder: string;
  verify: string;
  resend: string;
  changeEmail: string;
  /** For someone who already has an account. */
  haveAccount: string;
  signIn: string;
  /** Someone already signed in skips the form. "Signed in as {email}" */
  signedInAs: string;
  openWorkspace: string;
  /** Errors and notices. */
  nameRequired: string;
  emailInvalid: string;
  codeInvalid: string;
  codeNotSent: string;
  tooManyAttempts: string;
  connection: string;
  saveFailed: string;
  redirecting: string;
};

const en: FunnelCopy = {
  stepCounter: "STEP {n} OF 4",
  inProgress: "In progress",
  preparing: "Preparing...",
  working: "Working...",
  upNext: "Up next",
  pause: "Pause",
  resume: "Resume",
  continue: "Continue",
  paused: "Paused — continue when ready",
  google: "Continue with Google",
  orEmail: "or continue with email",
  fullName: "Full name",
  fullNamePlaceholder: "Your name",
  email: "Email address",
  emailPlaceholder: "you@example.com",
  optional: "Optional",
  submit: "Create my workspace",
  codeTitle: "Check your email.",
  codeSent: "We sent a 6-digit code to {email}. Enter it to open your workspace.",
  codeLabel: "6-digit code",
  codePlaceholder: "123456",
  verify: "Open my workspace",
  resend: "Send a new code",
  changeEmail: "Use another email",
  haveAccount: "Already have an account?",
  signIn: "Sign in",
  signedInAs: "Signed in as {email}",
  openWorkspace: "Open my workspace",
  nameRequired: "Please enter your name.",
  emailInvalid: "Enter a valid email address.",
  codeInvalid: "That code is not right or has expired. Request a new one.",
  codeNotSent: "The code could not be sent. Please try again.",
  tooManyAttempts: "Too many attempts. Please wait a minute and try again.",
  connection: "We could not reach RepGet. Check your connection and try again.",
  saveFailed: "Your project could not be saved. Please try again.",
  redirecting: "Opening your workspace...",
};

const es: FunnelCopy = {
  stepCounter: "PASO {n} DE 4",
  inProgress: "En curso",
  preparing: "Preparando...",
  working: "Trabajando...",
  upNext: "A continuación",
  pause: "Pausa",
  resume: "Reanudar",
  continue: "Continuar",
  paused: "En pausa — continúe cuando esté listo",
  google: "Continuar con Google",
  orEmail: "o continúe con su correo electrónico",
  fullName: "Nombre completo",
  fullNamePlaceholder: "Su nombre",
  email: "Correo electrónico",
  emailPlaceholder: "nombre@example.com",
  optional: "Opcional",
  submit: "Crear mi espacio de trabajo",
  codeTitle: "Revise su correo electrónico.",
  codeSent: "Hemos enviado un código de 6 dígitos a {email}. Introdúzcalo para abrir su espacio de trabajo.",
  codeLabel: "Código de 6 dígitos",
  codePlaceholder: "123456",
  verify: "Abrir mi espacio de trabajo",
  resend: "Enviar un código nuevo",
  changeEmail: "Usar otro correo electrónico",
  haveAccount: "¿Ya tiene una cuenta?",
  signIn: "Iniciar sesión",
  signedInAs: "Sesión iniciada como {email}",
  openWorkspace: "Abrir mi espacio de trabajo",
  nameRequired: "Introduzca su nombre.",
  emailInvalid: "Introduzca un correo electrónico válido.",
  codeInvalid: "El código no es correcto o ha caducado. Solicite uno nuevo.",
  codeNotSent: "No se ha podido enviar el código. Inténtelo de nuevo.",
  tooManyAttempts: "Demasiados intentos. Espere un minuto e inténtelo de nuevo.",
  connection: "No hemos podido conectar con RepGet. Compruebe su conexión e inténtelo de nuevo.",
  saveFailed: "No se ha podido guardar su proyecto. Inténtelo de nuevo.",
  redirecting: "Abriendo su espacio de trabajo...",
};

const fr: FunnelCopy = {
  stepCounter: "ÉTAPE {n} SUR 4",
  inProgress: "En cours",
  preparing: "Préparation...",
  working: "Traitement en cours...",
  upNext: "Ensuite",
  pause: "Pause",
  resume: "Reprendre",
  continue: "Continuer",
  paused: "En pause — continuez lorsque vous êtes prêt",
  google: "Continuer avec Google",
  orEmail: "ou continuez avec votre e-mail",
  fullName: "Nom complet",
  fullNamePlaceholder: "Votre nom",
  email: "Adresse e-mail",
  emailPlaceholder: "vous@example.com",
  optional: "Facultatif",
  submit: "Créer mon espace de travail",
  codeTitle: "Consultez vos e-mails.",
  codeSent: "Nous avons envoyé un code à 6 chiffres à {email}. Saisissez-le pour ouvrir votre espace de travail.",
  codeLabel: "Code à 6 chiffres",
  codePlaceholder: "123456",
  verify: "Ouvrir mon espace de travail",
  resend: "Envoyer un nouveau code",
  changeEmail: "Utiliser une autre adresse e-mail",
  haveAccount: "Vous avez déjà un compte ?",
  signIn: "Se connecter",
  signedInAs: "Connecté en tant que {email}",
  openWorkspace: "Ouvrir mon espace de travail",
  nameRequired: "Veuillez saisir votre nom.",
  emailInvalid: "Saisissez une adresse e-mail valide.",
  codeInvalid: "Ce code est incorrect ou a expiré. Demandez-en un nouveau.",
  codeNotSent: "Le code n'a pas pu être envoyé. Veuillez réessayer.",
  tooManyAttempts: "Trop de tentatives. Veuillez patienter une minute et réessayer.",
  connection: "Impossible de joindre RepGet. Vérifiez votre connexion et réessayez.",
  saveFailed: "Votre projet n'a pas pu être enregistré. Veuillez réessayer.",
  redirecting: "Ouverture de votre espace de travail...",
};

const it: FunnelCopy = {
  stepCounter: "PASSO {n} DI 4",
  inProgress: "In corso",
  preparing: "Preparazione...",
  working: "Elaborazione...",
  upNext: "Prossimo passo",
  pause: "Pausa",
  resume: "Riprendi",
  continue: "Continua",
  paused: "In pausa — continui quando è pronto",
  google: "Continua con Google",
  orEmail: "oppure continui con l'email",
  fullName: "Nome e cognome",
  fullNamePlaceholder: "Il Suo nome",
  email: "Indirizzo email",
  emailPlaceholder: "nome@example.com",
  optional: "Facoltativo",
  submit: "Crea la mia area di lavoro",
  codeTitle: "Controlli la Sua email.",
  codeSent: "Abbiamo inviato un codice di 6 cifre a {email}. Lo inserisca per aprire la Sua area di lavoro.",
  codeLabel: "Codice di 6 cifre",
  codePlaceholder: "123456",
  verify: "Apri la mia area di lavoro",
  resend: "Invia un nuovo codice",
  changeEmail: "Usa un'altra email",
  haveAccount: "Ha già un account?",
  signIn: "Accedi",
  signedInAs: "Accesso effettuato come {email}",
  openWorkspace: "Apri la mia area di lavoro",
  nameRequired: "Inserisca il Suo nome.",
  emailInvalid: "Inserisca un indirizzo email valido.",
  codeInvalid: "Il codice non è corretto o è scaduto. Ne richieda uno nuovo.",
  codeNotSent: "Non è stato possibile inviare il codice. Riprovi.",
  tooManyAttempts: "Troppi tentativi. Attenda un minuto e riprovi.",
  connection: "Non è stato possibile raggiungere RepGet. Controlli la connessione e riprovi.",
  saveFailed: "Non è stato possibile salvare il Suo progetto. Riprovi.",
  redirecting: "Apertura della Sua area di lavoro...",
};

const de: FunnelCopy = {
  stepCounter: "SCHRITT {n} VON 4",
  inProgress: "In Bearbeitung",
  preparing: "Wird vorbereitet...",
  working: "Wird bearbeitet...",
  upNext: "Als Nächstes",
  pause: "Pausieren",
  resume: "Fortsetzen",
  continue: "Weiter",
  paused: "Pausiert — fahren Sie fort, wenn Sie bereit sind",
  google: "Weiter mit Google",
  orEmail: "oder weiter mit E-Mail",
  fullName: "Vollständiger Name",
  fullNamePlaceholder: "Ihr Name",
  email: "E-Mail-Adresse",
  emailPlaceholder: "name@example.com",
  optional: "Optional",
  submit: "Meinen Arbeitsbereich erstellen",
  codeTitle: "Prüfen Sie Ihre E-Mails.",
  codeSent: "Wir haben einen 6-stelligen Code an {email} gesendet. Geben Sie ihn ein, um Ihren Arbeitsbereich zu öffnen.",
  codeLabel: "6-stelliger Code",
  codePlaceholder: "123456",
  verify: "Meinen Arbeitsbereich öffnen",
  resend: "Neuen Code senden",
  changeEmail: "Andere E-Mail-Adresse verwenden",
  haveAccount: "Sie haben bereits ein Konto?",
  signIn: "Anmelden",
  signedInAs: "Angemeldet als {email}",
  openWorkspace: "Meinen Arbeitsbereich öffnen",
  nameRequired: "Bitte geben Sie Ihren Namen ein.",
  emailInvalid: "Geben Sie eine gültige E-Mail-Adresse ein.",
  codeInvalid: "Dieser Code ist falsch oder abgelaufen. Fordern Sie einen neuen an.",
  codeNotSent: "Der Code konnte nicht gesendet werden. Bitte versuchen Sie es erneut.",
  tooManyAttempts: "Zu viele Versuche. Bitte warten Sie eine Minute und versuchen Sie es erneut.",
  connection: "RepGet ist nicht erreichbar. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
  saveFailed: "Ihr Projekt konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.",
  redirecting: "Ihr Arbeitsbereich wird geöffnet...",
};

const ro: FunnelCopy = {
  stepCounter: "PASUL {n} DIN 4",
  inProgress: "În desfășurare",
  preparing: "Se pregătește...",
  working: "Se lucrează...",
  upNext: "Urmează",
  pause: "Pauză",
  resume: "Reluați",
  continue: "Continuați",
  paused: "În pauză — continuați când sunteți gata",
  google: "Continuați cu Google",
  orEmail: "sau continuați cu adresa de email",
  fullName: "Nume complet",
  fullNamePlaceholder: "Numele dumneavoastră",
  email: "Adresă de email",
  emailPlaceholder: "nume@example.com",
  optional: "Opțional",
  submit: "Creați-mi spațiul de lucru",
  codeTitle: "Verificați-vă emailul.",
  codeSent: "Am trimis un cod de 6 cifre la {email}. Introduceți-l pentru a vă deschide spațiul de lucru.",
  codeLabel: "Cod de 6 cifre",
  codePlaceholder: "123456",
  verify: "Deschideți-mi spațiul de lucru",
  resend: "Trimiteți un cod nou",
  changeEmail: "Folosiți altă adresă de email",
  haveAccount: "Aveți deja un cont?",
  signIn: "Conectați-vă",
  signedInAs: "Conectat ca {email}",
  openWorkspace: "Deschideți-mi spațiul de lucru",
  nameRequired: "Introduceți numele dumneavoastră.",
  emailInvalid: "Introduceți o adresă de email validă.",
  codeInvalid: "Codul nu este corect sau a expirat. Solicitați unul nou.",
  codeNotSent: "Codul nu a putut fi trimis. Încercați din nou.",
  tooManyAttempts: "Prea multe încercări. Așteptați un minut și încercați din nou.",
  connection: "Nu am putut contacta RepGet. Verificați conexiunea și încercați din nou.",
  saveFailed: "Proiectul dumneavoastră nu a putut fi salvat. Încercați din nou.",
  redirecting: "Se deschide spațiul de lucru...",
};

export const FUNNEL_COPY: Record<Locale, FunnelCopy> = { en, es, fr, it, de, ro };
