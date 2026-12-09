import type { Locale } from "@/lib/i18n/config";
import type { SignupShowcaseCopy } from "@/lib/i18n/signup-showcase";

/**
 * The Network's sign-up and funnel (client, 2026-12-08:
 * repget-network-step1-signup.html and repget-funnel-business-pro-preview.html),
 * in every language: the sign-up words and its right-hand panel, the website
 * step's note, the plan step, the profile review, the dashboard's card and
 * the Network home's "published" banner.
 *
 * Placeholders: {name} business, {plan} plan name, {price} an amount,
 * {total} a yearly amount, {days} the trial's days, {n} a number, {email}.
 */

export type NetworkSignUpCopy = {
  title: string;
  sub: string;
  button: string;
  freeNote: string;
};

type Benefit = { title: string; text: string };

export type NetworkFunnelCopy = {
  signUp: NetworkSignUpCopy;
  showcase: SignupShowcaseCopy;
  website: {
    /** Above the field: where the website goes, and why. */
    note: string;
    noSitePrompt: string;
    noSiteCta: string;
  };
  plans: {
    progressWebsite: string;
    progressPlan: string;
    title: string;
    heading: string;
    intro: string;
    preparing: string;
    preparingNote: string;
    prepared: string;
    preparedNote: string;
    payYearly: string;
    save: string;
    billedMonthly: string;
    billedYearly: string;
    selected: string;
    perMonth: string;
    tags: { free: string; grow: string; scale: string };
    descriptions: { free: string; grow: string; scale: string };
    freeTerm: string;
    orYearly: string;
    yearlyTotal: string;
    /** The Network items of the Free card ({n}: messages a day). */
    freeNetwork: string[];
    businessIncluded: string;
    /** {n}: messages a day. */
    businessPerks: string;
    orderTitle: string;
    orderWebsite: string;
    orderPlan: string;
    orderBilling: string;
    noBilling: string;
    monthly: string;
    yearly: string;
    dueToday: string;
    benefitFree: string;
    benefitTrial: string;
    benefitNoTrial: string;
    termsFree: string;
    termsTrialMonth: string;
    termsTrialYear: string;
    termsNoTrialMonth: string;
    termsNoTrialYear: string;
    continueFree: string;
    goToBilling: string;
    starting: string;
    paypal: string;
    secureFree: string;
    securePaid: string;
    nextTitle: string;
    nextFree: string[];
    nextPaid: string[];
    allPlans: string;
    includedFreeTitle: string;
    includedFreeText: string;
    includedPaidTitle: string;
    includedPaidText: string;
    back: string;
    bottomFree: string;
    bottomPaid: string;
    confirmEmail: string;
    sendCode: string;
    codePlaceholder: string;
    codeLabel: string;
    confirm: string;
    sentTo: string;
    resend: string;
    weSend: string;
    codeSent: string;
    codeConfirmed: string;
    codeFailed: string;
    codeInvalid: string;
    codeExpired: string;
    freeFull: string;
    unavailable: string;
  };
  review: {
    kicker: string;
    title: string;
    intro: string;
    retrievedTitle: string;
    retrievedNote: string;
    pendingTitle: string;
    pendingNote: string;
    image: string;
    imageFromSite: string;
    imageUploaded: string;
    imageNone: string;
    changeImage: string;
    uploading: string;
    name: string;
    handle: string;
    website: string;
    category: string;
    categoryPh: string;
    description: string;
    descriptionPh: string;
    email: string;
    optional: string;
    emailPh: string;
    note: string;
    publish: string;
    publishing: string;
    back: string;
    errors: {
      name: string;
      handle: string;
      handleTaken: string;
      website: string;
      websiteChanged: string;
      email: string;
      image: string;
      generic: string;
    };
    card: {
      wordmark: string;
      free: string;
      business: string;
      headingLead: string;
      headingAccent: string;
      introFree: string;
      introBusiness: string;
      orbit: [string, string, string, string];
      benefitsFree: string;
      benefitsBusiness: string;
      included: string;
      free4: [Benefit, Benefit, Benefit, Benefit];
      business4: [Benefit, Benefit, Benefit, Benefit];
      footTitle: string;
      footText: string;
    };
  };
  dashboard: { title: string; textFree: string; textBusiness: string; cta: string };
  published: { title: string; textFree: string; textBusiness: string; view: string; close: string };
};

const EN: NetworkFunnelCopy = {
  signUp: {
    title: "Create your free Network account",
    sub: "Get discovered. Connect. Grow together.",
    button: "Join the Network",
    freeNote: "Free profile. No credit card required.",
  },
  showcase: {
    kicker: "One account. A world of connections.",
    titleLead: "Your business.",
    titleAccent: "A bigger network.",
    lead: "Connect with founders, creators and businesses. Showcase your work, build your reputation and discover new opportunities.",
    sceneLabel: "RepGet's gecko and owl mascots, surrounded by discovery, reputation and connection signals",
    nodes: ["Get discovered", "Build reputation", "New connections"],
    footLead: "Make your brand",
    footAccent: "impossible to overlook.",
    footNote: "Create your profile. Get connected. Grow together.",
    tag: "Made to grow",
  },
  website: {
    note: "The Network is for websites and businesses: enter your website below and we build your public profile from it.",
    noSitePrompt: "Don't have a website?",
    noSiteCta: "We'll build one for you",
  },
  plans: {
    progressWebsite: "Website",
    progressPlan: "Plan",
    title: "Choose your plan",
    heading: "Choose how you want to grow.",
    intro: "Start with your Network profile, or unlock more growth tools for {name}.",
    preparing: "Preparing business information",
    preparingNote: "You can continue now.",
    prepared: "Business information ready",
    preparedNote: "Your website has been read.",
    payYearly: "Pay yearly",
    save: "Save {n}%",
    billedMonthly: "Billed monthly",
    billedYearly: "Billed yearly",
    selected: "✓ Selected",
    perMonth: "/ month",
    tags: { free: "Free forever · No credit card", grow: "Most popular", scale: "Maximum momentum" },
    descriptions: {
      free: "Build your presence on the Network and explore RepGet’s free growth tools.",
      grow: "For growing brands that want more consistent reach and output.",
      scale: "For ambitious teams producing more across every channel.",
    },
    freeTerm: "Always free · Upgrade anytime",
    orYearly: "Or {price}/month billed yearly",
    yearlyTotal: "{total} billed yearly",
    freeNetwork: [
      "Public business profile in Explore",
      "Publish posts, follow, comment & upvote",
      "{n} direct messages per day",
      "Reputation & achievements",
      "Basic profile analytics",
    ],
    businessIncluded: "Business Pro profile included",
    businessPerks: "{n} daily messages · Advanced analytics · Ad-free Network",
    orderTitle: "Your order",
    orderWebsite: "Website",
    orderPlan: "Plan",
    orderBilling: "Billing",
    noBilling: "No billing",
    monthly: "Monthly",
    yearly: "Yearly",
    dueToday: "Due today",
    benefitFree: "Free Network access · No credit card",
    benefitTrial: "{days}-day free trial for new accounts",
    benefitNoTrial: "Charged today: this workspace has had its free trial",
    termsFree: "Your public profile and free growth tools are included. Upgrade whenever you’re ready.",
    termsTrialMonth: "Then {price} / month after the trial. Cancel before the trial ends to avoid being charged.",
    termsTrialYear: "Then {price} / year after the trial. Cancel before the trial ends to avoid being charged.",
    termsNoTrialMonth: "{price} / month, charged today. Cancel any time.",
    termsNoTrialYear: "{price} / year, charged today. Cancel any time.",
    continueFree: "Continue for free",
    goToBilling: "Go to billing",
    starting: "Opening checkout…",
    paypal: "Continue with PayPal",
    secureFree: "No payment details required.",
    securePaid: "Card and PayPal details are entered on the secure checkout page.",
    nextTitle: "What happens next",
    nextFree: ["Review your prefilled business profile", "Approve & publish to Network", "Enter your Network dashboard"],
    nextPaid: ["Choose card or PayPal", "Review your subscription", "Review and publish your Business Pro profile"],
    allPlans: "See all plans and prices",
    includedFreeTitle: "Network is included.",
    includedFreeText: "Publish your free business profile and connect.",
    includedPaidTitle: "Business Pro included",
    includedPaidText: "Included with {plan}. No separate Network subscription.",
    back: "Back",
    bottomFree: "No payment required for Free.",
    bottomPaid: "Billing opens securely in the next step.",
    confirmEmail: "Confirm your email to continue",
    sendCode: "Email me a code",
    codePlaceholder: "6-digit code",
    codeLabel: "Confirmation code",
    confirm: "Confirm",
    sentTo: "Sent to {email}.",
    resend: "Send a new code",
    weSend: "We send it to {email}.",
    codeSent: "We sent a 6-digit code to {email}.",
    codeConfirmed: "Email confirmed.",
    codeFailed: "We could not send the code. Please try again in a minute.",
    codeInvalid: "That code is not right. Check the email and try again.",
    codeExpired: "That code no longer works. Send a new one.",
    freeFull: "Free is full for now. Grow and Scale still start with a {days}-day free trial.",
    unavailable: "Plans are not available right now. Please try again in a moment.",
  },
  review: {
    kicker: "Network profile",
    title: "Review your profile.",
    intro: "Your public profile is ready to review. Check your information, then publish to the Network.",
    retrievedTitle: "Website details retrieved",
    retrievedNote: "Available public website details are filled. Review them before publishing.",
    pendingTitle: "Business details prepared from your website",
    pendingNote: "We are still reading your website. Available information is filled; unknown details stay blank.",
    image: "Profile image",
    imageFromSite: "Website favicon",
    imageUploaded: "Uploaded profile image",
    imageNone: "No image yet · optional upload",
    changeImage: "Change image",
    uploading: "Uploading…",
    name: "Business name",
    handle: "Public profile URL",
    website: "Website",
    category: "Category",
    categoryPh: "Business category",
    description: "Short description",
    descriptionPh: "A short introduction to your business",
    email: "Public contact email",
    optional: "(optional)",
    emailPh: "contact@yourbusiness.com",
    note: "You can edit these details anytime. Only the information you approve will be published.",
    publish: "Approve & publish",
    publishing: "Publishing…",
    back: "Back",
    errors: {
      name: "Enter a business name of at least 2 characters.",
      handle: "Use 2-40 lowercase letters, numbers or hyphens for your profile address.",
      handleTaken: "That profile address is taken. Try another one.",
      website: "Enter a valid website address.",
      websiteChanged: "To change your website, return to the website step so its details can be retrieved.",
      email: "Enter a valid email address, or leave it empty.",
      image: "Choose a JPG, PNG, WebP or GIF image up to 5 MB.",
      generic: "Could not publish. Your details are still here; please try again.",
    },
    card: {
      wordmark: "RepGet Network",
      free: "Free",
      business: "Business Pro",
      headingLead: "Good connections.",
      headingAccent: "Greater visibility.",
      introFree: "Give your business a place among people who are building, creating and growing.",
      introBusiness: "Your {plan} plan includes the Business Pro profile. Connect with more people and understand how your business is discovered.",
      orbit: ["Discover", "Connect", "Reputation", "Grow"],
      benefitsFree: "Your Network benefits",
      benefitsBusiness: "Your Business Pro benefits",
      included: "Included with {plan}",
      free4: [
        { title: "Public business profile", text: "Discoverable in Explore" },
        { title: "{n} messages per day", text: "Start genuine conversations" },
        { title: "Reputation & achievements", text: "Earn recognition as you contribute" },
        { title: "Community access", text: "Publish, follow and interact" },
      ],
      business4: [
        { title: "Public business profile", text: "Discoverable in Explore" },
        { title: "{n} messages per day", text: "More room for conversations" },
        { title: "Advanced analytics", text: "Understand your visibility" },
        { title: "Ad-free Network", text: "A cleaner browsing experience" },
      ],
      footTitle: "One last step.",
      footText: "Approve your details to enter your Network dashboard.",
    },
  },
  dashboard: {
    title: "Your Network profile",
    textFree: "Your business already has a public profile in the RepGet Network. Review the details we filled in from your website and publish them.",
    textBusiness: "Your plan includes the Business Pro profile. Review the details we filled in from your website and publish them.",
    cta: "Review your profile",
  },
  published: {
    title: "Your profile is published.",
    textFree: "Welcome to RepGet Network. Your business is ready to connect.",
    textBusiness: "Your Business Pro profile is active. Welcome to RepGet Network.",
    view: "View my profile →",
    close: "Close",
  },
};

const ES: NetworkFunnelCopy = {
  signUp: {
    title: "Cree su cuenta gratuita de Network",
    sub: "Hágase visible. Conecte. Crezcamos juntos.",
    button: "Unirse a Network",
    freeNote: "Perfil gratuito. Sin tarjeta de crédito.",
  },
  showcase: {
    kicker: "Una cuenta. Un mundo de conexiones.",
    titleLead: "Su negocio.",
    titleAccent: "Una red más grande.",
    lead: "Conecte con fundadores, creadores y empresas. Muestre su trabajo, construya su reputación y descubra nuevas oportunidades.",
    sceneLabel: "Las mascotas de RepGet, un geco y un búho, rodeadas de señales de descubrimiento, reputación y conexión",
    nodes: ["Hágase visible", "Construya reputación", "Nuevas conexiones"],
    footLead: "Haga que su marca sea",
    footAccent: "imposible de pasar por alto.",
    footNote: "Cree su perfil. Conecte. Crezcamos juntos.",
    tag: "Hecho para crecer",
  },
  website: {
    note: "Network es para sitios web y empresas: introduzca su sitio web abajo y crearemos su perfil público a partir de él.",
    noSitePrompt: "¿No tiene sitio web?",
    noSiteCta: "Se lo creamos nosotros",
  },
  plans: {
    progressWebsite: "Sitio web",
    progressPlan: "Plan",
    title: "Elija su plan",
    heading: "Elija cómo quiere crecer.",
    intro: "Empiece con su perfil de Network o desbloquee más herramientas de crecimiento para {name}.",
    preparing: "Preparando la información del negocio",
    preparingNote: "Ya puede continuar.",
    prepared: "Información del negocio lista",
    preparedNote: "Hemos leído su sitio web.",
    payYearly: "Pago anual",
    save: "Ahorre un {n}%",
    billedMonthly: "Facturación mensual",
    billedYearly: "Facturación anual",
    selected: "✓ Seleccionado",
    perMonth: "/ mes",
    tags: { free: "Gratis para siempre · Sin tarjeta", grow: "El más popular", scale: "Máximo impulso" },
    descriptions: {
      free: "Construya su presencia en Network y explore las herramientas gratuitas de crecimiento de RepGet.",
      grow: "Para marcas en crecimiento que quieren más alcance y producción constantes.",
      scale: "Para equipos ambiciosos que producen más en todos los canales.",
    },
    freeTerm: "Siempre gratis · Mejore cuando quiera",
    orYearly: "O {price}/mes con facturación anual",
    yearlyTotal: "{total} facturados al año",
    freeNetwork: [
      "Perfil público de empresa en Explorar",
      "Publique, siga, comente y vote",
      "{n} mensajes directos al día",
      "Reputación y logros",
      "Estadísticas básicas del perfil",
    ],
    businessIncluded: "Perfil Business Pro incluido",
    businessPerks: "{n} mensajes al día · Estadísticas avanzadas · Network sin anuncios",
    orderTitle: "Su pedido",
    orderWebsite: "Sitio web",
    orderPlan: "Plan",
    orderBilling: "Facturación",
    noBilling: "Sin facturación",
    monthly: "Mensual",
    yearly: "Anual",
    dueToday: "A pagar hoy",
    benefitFree: "Acceso gratuito a Network · Sin tarjeta",
    benefitTrial: "Prueba gratuita de {days} días para cuentas nuevas",
    benefitNoTrial: "Se cobra hoy: este espacio ya tuvo su prueba gratuita",
    termsFree: "Su perfil público y las herramientas gratuitas están incluidos. Mejore cuando quiera.",
    termsTrialMonth: "Después, {price} / mes tras la prueba. Cancele antes de que termine para que no se le cobre.",
    termsTrialYear: "Después, {price} / año tras la prueba. Cancele antes de que termine para que no se le cobre.",
    termsNoTrialMonth: "{price} / mes, cobrado hoy. Cancele cuando quiera.",
    termsNoTrialYear: "{price} / año, cobrado hoy. Cancele cuando quiera.",
    continueFree: "Continuar gratis",
    goToBilling: "Ir al pago",
    starting: "Abriendo el pago…",
    paypal: "Continuar con PayPal",
    secureFree: "No se necesitan datos de pago.",
    securePaid: "Los datos de tarjeta y PayPal se introducen en la página de pago segura.",
    nextTitle: "Qué pasa después",
    nextFree: ["Revise su perfil de empresa ya rellenado", "Apruebe y publique en Network", "Entre en su panel de Network"],
    nextPaid: ["Elija tarjeta o PayPal", "Revise su suscripción", "Revise y publique su perfil Business Pro"],
    allPlans: "Ver todos los planes y precios",
    includedFreeTitle: "Network está incluido.",
    includedFreeText: "Publique su perfil de empresa gratuito y conecte.",
    includedPaidTitle: "Business Pro incluido",
    includedPaidText: "Incluido con {plan}. Sin suscripción aparte a Network.",
    back: "Atrás",
    bottomFree: "Free no requiere ningún pago.",
    bottomPaid: "El pago se abre de forma segura en el siguiente paso.",
    confirmEmail: "Confirme su correo electrónico para continuar",
    sendCode: "Enviarme un código",
    codePlaceholder: "Código de 6 cifras",
    codeLabel: "Código de confirmación",
    confirm: "Confirmar",
    sentTo: "Enviado a {email}.",
    resend: "Enviar un código nuevo",
    weSend: "Lo enviamos a {email}.",
    codeSent: "Hemos enviado un código de 6 cifras a {email}.",
    codeConfirmed: "Correo electrónico confirmado.",
    codeFailed: "No pudimos enviar el código. Inténtelo de nuevo en un minuto.",
    codeInvalid: "Ese código no es correcto. Revise el correo e inténtelo de nuevo.",
    codeExpired: "Ese código ya no sirve. Pida uno nuevo.",
    freeFull: "Free está completo por ahora. Grow y Scale siguen empezando con una prueba gratuita de {days} días.",
    unavailable: "Los planes no están disponibles ahora. Inténtelo de nuevo en un momento.",
  },
  review: {
    kicker: "Perfil de Network",
    title: "Revise su perfil.",
    intro: "Su perfil público está listo para revisar. Compruebe la información y publíquela en Network.",
    retrievedTitle: "Datos del sitio web obtenidos",
    retrievedNote: "Los datos públicos disponibles del sitio web ya están rellenados. Revíselos antes de publicar.",
    pendingTitle: "Datos del negocio preparados a partir de su sitio web",
    pendingNote: "Seguimos leyendo su sitio web. La información disponible está rellenada; lo desconocido queda en blanco.",
    image: "Imagen del perfil",
    imageFromSite: "Favicon del sitio web",
    imageUploaded: "Imagen de perfil subida",
    imageNone: "Aún sin imagen · subida opcional",
    changeImage: "Cambiar imagen",
    uploading: "Subiendo…",
    name: "Nombre del negocio",
    handle: "URL pública del perfil",
    website: "Sitio web",
    category: "Categoría",
    categoryPh: "Categoría del negocio",
    description: "Descripción breve",
    descriptionPh: "Una breve presentación de su negocio",
    email: "Correo de contacto público",
    optional: "(opcional)",
    emailPh: "contacto@sunegocio.com",
    note: "Puede editar estos datos cuando quiera. Solo se publica la información que apruebe.",
    publish: "Aprobar y publicar",
    publishing: "Publicando…",
    back: "Atrás",
    errors: {
      name: "Introduzca un nombre de al menos 2 caracteres.",
      handle: "Use de 2 a 40 letras minúsculas, números o guiones para la dirección del perfil.",
      handleTaken: "Esa dirección de perfil ya existe. Pruebe otra.",
      website: "Introduzca una dirección web válida.",
      websiteChanged: "Para cambiar de sitio web, vuelva al paso del sitio web para que podamos obtener sus datos.",
      email: "Introduzca un correo válido o déjelo vacío.",
      image: "Elija una imagen JPG, PNG, WebP o GIF de hasta 5 MB.",
      generic: "No se pudo publicar. Sus datos siguen aquí; inténtelo de nuevo.",
    },
    card: {
      wordmark: "RepGet Network",
      free: "Free",
      business: "Business Pro",
      headingLead: "Buenas conexiones.",
      headingAccent: "Más visibilidad.",
      introFree: "Dé a su negocio un lugar entre personas que construyen, crean y crecen.",
      introBusiness: "Su plan {plan} incluye el perfil Business Pro. Conecte con más personas y entienda cómo le descubren.",
      orbit: ["Descubrir", "Conectar", "Reputación", "Crecer"],
      benefitsFree: "Sus ventajas en Network",
      benefitsBusiness: "Sus ventajas Business Pro",
      included: "Incluido con {plan}",
      free4: [
        { title: "Perfil público de empresa", text: "Visible en Explorar" },
        { title: "{n} mensajes al día", text: "Inicie conversaciones reales" },
        { title: "Reputación y logros", text: "Gane reconocimiento al participar" },
        { title: "Acceso a la comunidad", text: "Publique, siga e interactúe" },
      ],
      business4: [
        { title: "Perfil público de empresa", text: "Visible en Explorar" },
        { title: "{n} mensajes al día", text: "Más espacio para conversar" },
        { title: "Estadísticas avanzadas", text: "Entienda su visibilidad" },
        { title: "Network sin anuncios", text: "Una navegación más limpia" },
      ],
      footTitle: "Un último paso.",
      footText: "Apruebe sus datos para entrar en su panel de Network.",
    },
  },
  dashboard: {
    title: "Su perfil de Network",
    textFree: "Su negocio ya tiene un perfil público en RepGet Network. Revise los datos que rellenamos desde su sitio web y publíquelos.",
    textBusiness: "Su plan incluye el perfil Business Pro. Revise los datos que rellenamos desde su sitio web y publíquelos.",
    cta: "Revisar su perfil",
  },
  published: {
    title: "Su perfil está publicado.",
    textFree: "Bienvenido a RepGet Network. Su negocio está listo para conectar.",
    textBusiness: "Su perfil Business Pro está activo. Bienvenido a RepGet Network.",
    view: "Ver mi perfil →",
    close: "Cerrar",
  },
};

const FR: NetworkFunnelCopy = {
  signUp: {
    title: "Créez votre compte Network gratuit",
    sub: "Soyez découvert. Connectez-vous. Grandissons ensemble.",
    button: "Rejoindre le Network",
    freeNote: "Profil gratuit. Aucune carte bancaire requise.",
  },
  showcase: {
    kicker: "Un compte. Un monde de connexions.",
    titleLead: "Votre entreprise.",
    titleAccent: "Un réseau plus grand.",
    lead: "Connectez-vous avec des fondateurs, des créateurs et des entreprises. Montrez votre travail, bâtissez votre réputation et découvrez de nouvelles opportunités.",
    sceneLabel: "Les mascottes de RepGet, un gecko et un hibou, entourées de signaux de découverte, de réputation et de connexion",
    nodes: ["Soyez découvert", "Bâtissez votre réputation", "Nouvelles connexions"],
    footLead: "Rendez votre marque",
    footAccent: "impossible à ignorer.",
    footNote: "Créez votre profil. Connectez-vous. Grandissons ensemble.",
    tag: "Fait pour grandir",
  },
  website: {
    note: "Le Network est réservé aux sites web et aux entreprises : saisissez votre site ci-dessous et nous créons votre profil public à partir de lui.",
    noSitePrompt: "Pas de site web ?",
    noSiteCta: "Nous vous en créons un",
  },
  plans: {
    progressWebsite: "Site web",
    progressPlan: "Offre",
    title: "Choisissez votre offre",
    heading: "Choisissez comment vous voulez grandir.",
    intro: "Commencez avec votre profil Network ou débloquez plus d’outils de croissance pour {name}.",
    preparing: "Préparation des informations de l’entreprise",
    preparingNote: "Vous pouvez continuer dès maintenant.",
    prepared: "Informations de l’entreprise prêtes",
    preparedNote: "Votre site a été lu.",
    payYearly: "Paiement annuel",
    save: "Économisez {n} %",
    billedMonthly: "Facturé mensuellement",
    billedYearly: "Facturé annuellement",
    selected: "✓ Sélectionné",
    perMonth: "/ mois",
    tags: { free: "Gratuit pour toujours · Sans carte", grow: "Le plus populaire", scale: "Élan maximal" },
    descriptions: {
      free: "Développez votre présence sur le Network et découvrez les outils de croissance gratuits de RepGet.",
      grow: "Pour les marques en croissance qui veulent une portée et une production plus régulières.",
      scale: "Pour les équipes ambitieuses qui produisent davantage sur tous les canaux.",
    },
    freeTerm: "Toujours gratuit · Évoluez quand vous voulez",
    orYearly: "Ou {price}/mois facturé annuellement",
    yearlyTotal: "{total} facturés par an",
    freeNetwork: [
      "Profil d’entreprise public dans Explorer",
      "Publiez, suivez, commentez et votez",
      "{n} messages directs par jour",
      "Réputation et récompenses",
      "Statistiques de profil de base",
    ],
    businessIncluded: "Profil Business Pro inclus",
    businessPerks: "{n} messages par jour · Statistiques avancées · Network sans publicité",
    orderTitle: "Votre commande",
    orderWebsite: "Site web",
    orderPlan: "Offre",
    orderBilling: "Facturation",
    noBilling: "Aucune facturation",
    monthly: "Mensuelle",
    yearly: "Annuelle",
    dueToday: "À payer aujourd’hui",
    benefitFree: "Accès gratuit au Network · Sans carte",
    benefitTrial: "Essai gratuit de {days} jours pour les nouveaux comptes",
    benefitNoTrial: "Prélevé aujourd’hui : cet espace a déjà eu son essai gratuit",
    termsFree: "Votre profil public et les outils gratuits sont inclus. Évoluez quand vous êtes prêt.",
    termsTrialMonth: "Puis {price} / mois après l’essai. Annulez avant la fin de l’essai pour ne pas être prélevé.",
    termsTrialYear: "Puis {price} / an après l’essai. Annulez avant la fin de l’essai pour ne pas être prélevé.",
    termsNoTrialMonth: "{price} / mois, prélevé aujourd’hui. Résiliable à tout moment.",
    termsNoTrialYear: "{price} / an, prélevé aujourd’hui. Résiliable à tout moment.",
    continueFree: "Continuer gratuitement",
    goToBilling: "Passer au paiement",
    starting: "Ouverture du paiement…",
    paypal: "Continuer avec PayPal",
    secureFree: "Aucune donnée de paiement requise.",
    securePaid: "Les données de carte et PayPal se saisissent sur la page de paiement sécurisée.",
    nextTitle: "La suite",
    nextFree: ["Vérifiez votre profil d’entreprise prérempli", "Approuvez et publiez sur le Network", "Entrez dans votre tableau de bord Network"],
    nextPaid: ["Choisissez la carte ou PayPal", "Vérifiez votre abonnement", "Vérifiez et publiez votre profil Business Pro"],
    allPlans: "Voir toutes les offres et tous les prix",
    includedFreeTitle: "Le Network est inclus.",
    includedFreeText: "Publiez votre profil d’entreprise gratuit et connectez-vous.",
    includedPaidTitle: "Business Pro inclus",
    includedPaidText: "Inclus avec {plan}. Pas d’abonnement Network séparé.",
    back: "Retour",
    bottomFree: "Aucun paiement requis pour Free.",
    bottomPaid: "Le paiement s’ouvre de façon sécurisée à l’étape suivante.",
    confirmEmail: "Confirmez votre e-mail pour continuer",
    sendCode: "M’envoyer un code",
    codePlaceholder: "Code à 6 chiffres",
    codeLabel: "Code de confirmation",
    confirm: "Confirmer",
    sentTo: "Envoyé à {email}.",
    resend: "Envoyer un nouveau code",
    weSend: "Nous l’envoyons à {email}.",
    codeSent: "Nous avons envoyé un code à 6 chiffres à {email}.",
    codeConfirmed: "E-mail confirmé.",
    codeFailed: "Impossible d’envoyer le code. Réessayez dans une minute.",
    codeInvalid: "Ce code n’est pas correct. Vérifiez l’e-mail et réessayez.",
    codeExpired: "Ce code ne fonctionne plus. Demandez-en un nouveau.",
    freeFull: "Free est complet pour le moment. Grow et Scale commencent toujours par un essai gratuit de {days} jours.",
    unavailable: "Les offres ne sont pas disponibles pour le moment. Réessayez dans un instant.",
  },
  review: {
    kicker: "Profil Network",
    title: "Vérifiez votre profil.",
    intro: "Votre profil public est prêt à être vérifié. Contrôlez vos informations, puis publiez-les sur le Network.",
    retrievedTitle: "Informations du site récupérées",
    retrievedNote: "Les informations publiques disponibles de votre site sont remplies. Vérifiez-les avant de publier.",
    pendingTitle: "Informations préparées à partir de votre site",
    pendingNote: "Nous lisons encore votre site. Les informations disponibles sont remplies ; le reste reste vide.",
    image: "Image du profil",
    imageFromSite: "Favicon du site",
    imageUploaded: "Image de profil importée",
    imageNone: "Pas encore d’image · import facultatif",
    changeImage: "Changer l’image",
    uploading: "Import…",
    name: "Nom de l’entreprise",
    handle: "URL publique du profil",
    website: "Site web",
    category: "Catégorie",
    categoryPh: "Catégorie de l’entreprise",
    description: "Courte description",
    descriptionPh: "Une courte présentation de votre entreprise",
    email: "E-mail de contact public",
    optional: "(facultatif)",
    emailPh: "contact@votreentreprise.com",
    note: "Vous pouvez modifier ces informations à tout moment. Seules les informations que vous approuvez sont publiées.",
    publish: "Approuver et publier",
    publishing: "Publication…",
    back: "Retour",
    errors: {
      name: "Saisissez un nom d’au moins 2 caractères.",
      handle: "Utilisez 2 à 40 lettres minuscules, chiffres ou tirets pour l’adresse du profil.",
      handleTaken: "Cette adresse de profil est déjà prise. Essayez-en une autre.",
      website: "Saisissez une adresse de site valide.",
      websiteChanged: "Pour changer de site, revenez à l’étape du site afin que ses informations soient récupérées.",
      email: "Saisissez un e-mail valide ou laissez le champ vide.",
      image: "Choisissez une image JPG, PNG, WebP ou GIF de 5 Mo maximum.",
      generic: "Publication impossible. Vos informations sont toujours là ; réessayez.",
    },
    card: {
      wordmark: "RepGet Network",
      free: "Free",
      business: "Business Pro",
      headingLead: "De bonnes connexions.",
      headingAccent: "Plus de visibilité.",
      introFree: "Donnez à votre entreprise une place parmi ceux qui construisent, créent et grandissent.",
      introBusiness: "Votre offre {plan} inclut le profil Business Pro. Connectez-vous à plus de monde et comprenez comment on vous découvre.",
      orbit: ["Découvrir", "Connecter", "Réputation", "Grandir"],
      benefitsFree: "Vos avantages Network",
      benefitsBusiness: "Vos avantages Business Pro",
      included: "Inclus avec {plan}",
      free4: [
        { title: "Profil d’entreprise public", text: "Visible dans Explorer" },
        { title: "{n} messages par jour", text: "Engagez de vraies conversations" },
        { title: "Réputation et récompenses", text: "Soyez reconnu pour vos contributions" },
        { title: "Accès à la communauté", text: "Publiez, suivez et échangez" },
      ],
      business4: [
        { title: "Profil d’entreprise public", text: "Visible dans Explorer" },
        { title: "{n} messages par jour", text: "Plus de place pour échanger" },
        { title: "Statistiques avancées", text: "Comprenez votre visibilité" },
        { title: "Network sans publicité", text: "Une navigation plus claire" },
      ],
      footTitle: "Une dernière étape.",
      footText: "Approuvez vos informations pour entrer dans votre tableau de bord Network.",
    },
  },
  dashboard: {
    title: "Votre profil Network",
    textFree: "Votre entreprise a déjà un profil public dans RepGet Network. Vérifiez les informations reprises de votre site et publiez-les.",
    textBusiness: "Votre offre inclut le profil Business Pro. Vérifiez les informations reprises de votre site et publiez-les.",
    cta: "Vérifier votre profil",
  },
  published: {
    title: "Votre profil est publié.",
    textFree: "Bienvenue sur RepGet Network. Votre entreprise est prête à se connecter.",
    textBusiness: "Votre profil Business Pro est actif. Bienvenue sur RepGet Network.",
    view: "Voir mon profil →",
    close: "Fermer",
  },
};

const IT: NetworkFunnelCopy = {
  signUp: {
    title: "Crei il Suo account Network gratuito",
    sub: "Si faccia trovare. Si connetta. Cresciamo insieme.",
    button: "Entri nel Network",
    freeNote: "Profilo gratuito. Nessuna carta di credito richiesta.",
  },
  showcase: {
    kicker: "Un account. Un mondo di connessioni.",
    titleLead: "La Sua attività.",
    titleAccent: "Una rete più grande.",
    lead: "Si connetta con fondatori, creator e aziende. Mostri il Suo lavoro, costruisca la Sua reputazione e scopra nuove opportunità.",
    sceneLabel: "Le mascotte di RepGet, un geco e un gufo, circondate da segnali di scoperta, reputazione e connessione",
    nodes: ["Si faccia trovare", "Costruisca reputazione", "Nuove connessioni"],
    footLead: "Renda il suo marchio",
    footAccent: "impossibile da ignorare.",
    footNote: "Crei il Suo profilo. Si connetta. Cresciamo insieme.",
    tag: "Fatto per crescere",
  },
  website: {
    note: "Il Network è per siti web e aziende: inserisca qui sotto il Suo sito e creeremo da esso il Suo profilo pubblico.",
    noSitePrompt: "Non ha un sito?",
    noSiteCta: "Lo creiamo noi per Lei",
  },
  plans: {
    progressWebsite: "Sito web",
    progressPlan: "Piano",
    title: "Scelga il Suo piano",
    heading: "Scelga come vuole crescere.",
    intro: "Inizi con il Suo profilo Network o sblocchi più strumenti di crescita per {name}.",
    preparing: "Preparazione delle informazioni aziendali",
    preparingNote: "Può già continuare.",
    prepared: "Informazioni aziendali pronte",
    preparedNote: "Il Suo sito è stato letto.",
    payYearly: "Pagamento annuale",
    save: "Risparmi il {n}%",
    billedMonthly: "Fatturato mensilmente",
    billedYearly: "Fatturato annualmente",
    selected: "✓ Selezionato",
    perMonth: "/ mese",
    tags: { free: "Gratis per sempre · Senza carta", grow: "Il più scelto", scale: "Massimo slancio" },
    descriptions: {
      free: "Costruisca la Sua presenza nel Network e scopra gli strumenti di crescita gratuiti di RepGet.",
      grow: "Per brand in crescita che vogliono più portata e produzione costanti.",
      scale: "Per team ambiziosi che producono di più su ogni canale.",
    },
    freeTerm: "Sempre gratis · Passi a un piano superiore quando vuole",
    orYearly: "Oppure {price}/mese con fatturazione annuale",
    yearlyTotal: "{total} fatturati all’anno",
    freeNetwork: [
      "Profilo aziendale pubblico in Esplora",
      "Pubblichi, segua, commenti e voti",
      "{n} messaggi diretti al giorno",
      "Reputazione e traguardi",
      "Statistiche di base del profilo",
    ],
    businessIncluded: "Profilo Business Pro incluso",
    businessPerks: "{n} messaggi al giorno · Statistiche avanzate · Network senza pubblicità",
    orderTitle: "Il Suo ordine",
    orderWebsite: "Sito web",
    orderPlan: "Piano",
    orderBilling: "Fatturazione",
    noBilling: "Nessuna fatturazione",
    monthly: "Mensile",
    yearly: "Annuale",
    dueToday: "Da pagare oggi",
    benefitFree: "Accesso gratuito al Network · Senza carta",
    benefitTrial: "Prova gratuita di {days} giorni per i nuovi account",
    benefitNoTrial: "Addebitato oggi: questo spazio ha già avuto la sua prova gratuita",
    termsFree: "Il Suo profilo pubblico e gli strumenti gratuiti sono inclusi. Passi a un piano superiore quando vuole.",
    termsTrialMonth: "Poi {price} / mese dopo la prova. Annulli prima della fine della prova per non ricevere addebiti.",
    termsTrialYear: "Poi {price} / anno dopo la prova. Annulli prima della fine della prova per non ricevere addebiti.",
    termsNoTrialMonth: "{price} / mese, addebitato oggi. Annulli quando vuole.",
    termsNoTrialYear: "{price} / anno, addebitato oggi. Annulli quando vuole.",
    continueFree: "Continui gratis",
    goToBilling: "Vai al pagamento",
    starting: "Apertura del pagamento…",
    paypal: "Continua con PayPal",
    secureFree: "Nessun dato di pagamento richiesto.",
    securePaid: "I dati della carta e di PayPal si inseriscono nella pagina di pagamento sicura.",
    nextTitle: "Cosa succede dopo",
    nextFree: ["Controlli il profilo aziendale già compilato", "Approvi e pubblichi nel Network", "Entri nella Sua dashboard Network"],
    nextPaid: ["Scelga carta o PayPal", "Controlli l’abbonamento", "Controlli e pubblichi il Suo profilo Business Pro"],
    allPlans: "Vedi tutti i piani e i prezzi",
    includedFreeTitle: "Il Network è incluso.",
    includedFreeText: "Pubblichi il Suo profilo aziendale gratuito e si connetta.",
    includedPaidTitle: "Business Pro incluso",
    includedPaidText: "Incluso con {plan}. Nessun abbonamento Network separato.",
    back: "Indietro",
    bottomFree: "Nessun pagamento richiesto per Free.",
    bottomPaid: "Il pagamento si apre in modo sicuro al passaggio successivo.",
    confirmEmail: "Confermi la Sua email per continuare",
    sendCode: "Inviami un codice",
    codePlaceholder: "Codice di 6 cifre",
    codeLabel: "Codice di conferma",
    confirm: "Conferma",
    sentTo: "Inviato a {email}.",
    resend: "Invia un nuovo codice",
    weSend: "Lo inviamo a {email}.",
    codeSent: "Abbiamo inviato un codice di 6 cifre a {email}.",
    codeConfirmed: "Email confermata.",
    codeFailed: "Non è stato possibile inviare il codice. Riprovi tra un minuto.",
    codeInvalid: "Il codice non è corretto. Controlli l’email e riprovi.",
    codeExpired: "Il codice non è più valido. Ne richieda uno nuovo.",
    freeFull: "Free è al completo per ora. Grow e Scale iniziano comunque con una prova gratuita di {days} giorni.",
    unavailable: "I piani non sono disponibili ora. Riprovi tra un momento.",
  },
  review: {
    kicker: "Profilo Network",
    title: "Controlli il Suo profilo.",
    intro: "Il Suo profilo pubblico è pronto. Controlli le informazioni, poi le pubblichi nel Network.",
    retrievedTitle: "Dati del sito recuperati",
    retrievedNote: "I dati pubblici disponibili del sito sono già compilati. Li controlli prima di pubblicare.",
    pendingTitle: "Dati aziendali preparati dal Suo sito",
    pendingNote: "Stiamo ancora leggendo il Suo sito. Le informazioni disponibili sono compilate; quelle sconosciute restano vuote.",
    image: "Immagine del profilo",
    imageFromSite: "Favicon del sito",
    imageUploaded: "Immagine del profilo caricata",
    imageNone: "Ancora nessuna immagine · caricamento facoltativo",
    changeImage: "Cambia immagine",
    uploading: "Caricamento…",
    name: "Nome dell’attività",
    handle: "URL pubblico del profilo",
    website: "Sito web",
    category: "Categoria",
    categoryPh: "Categoria dell’attività",
    description: "Breve descrizione",
    descriptionPh: "Una breve presentazione della Sua attività",
    email: "Email di contatto pubblica",
    optional: "(facoltativa)",
    emailPh: "contatto@lasuaattivita.com",
    note: "Può modificare questi dati in qualsiasi momento. Viene pubblicato solo ciò che approva.",
    publish: "Approva e pubblica",
    publishing: "Pubblicazione…",
    back: "Indietro",
    errors: {
      name: "Inserisca un nome di almeno 2 caratteri.",
      handle: "Usi da 2 a 40 lettere minuscole, numeri o trattini per l’indirizzo del profilo.",
      handleTaken: "Questo indirizzo di profilo è già usato. Ne provi un altro.",
      website: "Inserisca un indirizzo web valido.",
      websiteChanged: "Per cambiare sito, torni al passaggio del sito web così da recuperarne i dati.",
      email: "Inserisca un’email valida o lasci il campo vuoto.",
      image: "Scelga un’immagine JPG, PNG, WebP o GIF fino a 5 MB.",
      generic: "Impossibile pubblicare. I Suoi dati sono ancora qui; riprovi.",
    },
    card: {
      wordmark: "RepGet Network",
      free: "Free",
      business: "Business Pro",
      headingLead: "Buone connessioni.",
      headingAccent: "Più visibilità.",
      introFree: "Dia alla Sua attività un posto tra chi costruisce, crea e cresce.",
      introBusiness: "Il Suo piano {plan} include il profilo Business Pro. Si connetta con più persone e capisca come viene scoperto.",
      orbit: ["Scopri", "Connetti", "Reputazione", "Cresci"],
      benefitsFree: "I Suoi vantaggi Network",
      benefitsBusiness: "I Suoi vantaggi Business Pro",
      included: "Incluso con {plan}",
      free4: [
        { title: "Profilo aziendale pubblico", text: "Visibile in Esplora" },
        { title: "{n} messaggi al giorno", text: "Avvii conversazioni autentiche" },
        { title: "Reputazione e traguardi", text: "Ottenga riconoscimento partecipando" },
        { title: "Accesso alla community", text: "Pubblichi, segua e interagisca" },
      ],
      business4: [
        { title: "Profilo aziendale pubblico", text: "Visibile in Esplora" },
        { title: "{n} messaggi al giorno", text: "Più spazio per le conversazioni" },
        { title: "Statistiche avanzate", text: "Capisca la Sua visibilità" },
        { title: "Network senza pubblicità", text: "Una navigazione più pulita" },
      ],
      footTitle: "Un ultimo passaggio.",
      footText: "Approvi i Suoi dati per entrare nella dashboard Network.",
    },
  },
  dashboard: {
    title: "Il Suo profilo Network",
    textFree: "La Sua attività ha già un profilo pubblico in RepGet Network. Controlli i dati ripresi dal Suo sito e li pubblichi.",
    textBusiness: "Il Suo piano include il profilo Business Pro. Controlli i dati ripresi dal Suo sito e li pubblichi.",
    cta: "Controlli il profilo",
  },
  published: {
    title: "Il Suo profilo è pubblicato.",
    textFree: "Benvenuto in RepGet Network. La Sua attività è pronta a connettersi.",
    textBusiness: "Il Suo profilo Business Pro è attivo. Benvenuto in RepGet Network.",
    view: "Vedi il mio profilo →",
    close: "Chiudi",
  },
};

const DE: NetworkFunnelCopy = {
  signUp: {
    title: "Erstellen Sie Ihr kostenloses Network-Konto",
    sub: "Gefunden werden. Vernetzen. Gemeinsam wachsen.",
    button: "Dem Network beitreten",
    freeNote: "Kostenloses Profil. Keine Kreditkarte nötig.",
  },
  showcase: {
    kicker: "Ein Konto. Eine Welt voller Kontakte.",
    titleLead: "Ihr Unternehmen.",
    titleAccent: "Ein größeres Netzwerk.",
    lead: "Vernetzen Sie sich mit Gründern, Kreativen und Unternehmen. Zeigen Sie Ihre Arbeit, bauen Sie Ihren Ruf auf und entdecken Sie neue Chancen.",
    sceneLabel: "Die RepGet-Maskottchen Gecko und Eule, umgeben von Signalen für Entdeckung, Ruf und Kontakte",
    nodes: ["Gefunden werden", "Ruf aufbauen", "Neue Kontakte"],
    footLead: "Machen Sie Ihre Marke",
    footAccent: "unübersehbar.",
    footNote: "Profil erstellen. Vernetzen. Gemeinsam wachsen.",
    tag: "Gemacht zum Wachsen",
  },
  website: {
    note: "Das Network ist für Websites und Unternehmen: Geben Sie unten Ihre Website ein, daraus erstellen wir Ihr öffentliches Profil.",
    noSitePrompt: "Keine Website?",
    noSiteCta: "Wir erstellen eine für Sie",
  },
  plans: {
    progressWebsite: "Website",
    progressPlan: "Tarif",
    title: "Wählen Sie Ihren Tarif",
    heading: "Wählen Sie, wie Sie wachsen möchten.",
    intro: "Starten Sie mit Ihrem Network-Profil oder schalten Sie mehr Wachstumswerkzeuge für {name} frei.",
    preparing: "Unternehmensdaten werden vorbereitet",
    preparingNote: "Sie können schon weitermachen.",
    prepared: "Unternehmensdaten bereit",
    preparedNote: "Ihre Website wurde gelesen.",
    payYearly: "Jährlich zahlen",
    save: "{n} % sparen",
    billedMonthly: "Monatliche Abrechnung",
    billedYearly: "Jährliche Abrechnung",
    selected: "✓ Ausgewählt",
    perMonth: "/ Monat",
    tags: { free: "Für immer kostenlos · Ohne Karte", grow: "Am beliebtesten", scale: "Maximaler Schwung" },
    descriptions: {
      free: "Bauen Sie Ihre Präsenz im Network auf und entdecken Sie die kostenlosen Wachstumswerkzeuge von RepGet.",
      grow: "Für wachsende Marken, die mehr beständige Reichweite und Inhalte wollen.",
      scale: "Für ambitionierte Teams, die auf allen Kanälen mehr produzieren.",
    },
    freeTerm: "Immer kostenlos · Jederzeit upgraden",
    orYearly: "Oder {price}/Monat bei jährlicher Abrechnung",
    yearlyTotal: "{total} jährlich abgerechnet",
    freeNetwork: [
      "Öffentliches Unternehmensprofil in Entdecken",
      "Beiträge veröffentlichen, folgen, kommentieren und upvoten",
      "{n} Direktnachrichten pro Tag",
      "Ruf und Erfolge",
      "Grundlegende Profilstatistiken",
    ],
    businessIncluded: "Business-Pro-Profil inklusive",
    businessPerks: "{n} Nachrichten pro Tag · Erweiterte Statistiken · Werbefreies Network",
    orderTitle: "Ihre Bestellung",
    orderWebsite: "Website",
    orderPlan: "Tarif",
    orderBilling: "Abrechnung",
    noBilling: "Keine Abrechnung",
    monthly: "Monatlich",
    yearly: "Jährlich",
    dueToday: "Heute fällig",
    benefitFree: "Kostenloser Network-Zugang · Ohne Karte",
    benefitTrial: "{days} Tage kostenlos testen für neue Konten",
    benefitNoTrial: "Heute berechnet: Dieser Arbeitsbereich hatte bereits seine Testphase",
    termsFree: "Ihr öffentliches Profil und die kostenlosen Werkzeuge sind enthalten. Upgraden Sie, wann Sie möchten.",
    termsTrialMonth: "Danach {price} / Monat nach der Testphase. Kündigen Sie vor deren Ende, damit nichts berechnet wird.",
    termsTrialYear: "Danach {price} / Jahr nach der Testphase. Kündigen Sie vor deren Ende, damit nichts berechnet wird.",
    termsNoTrialMonth: "{price} / Monat, heute berechnet. Jederzeit kündbar.",
    termsNoTrialYear: "{price} / Jahr, heute berechnet. Jederzeit kündbar.",
    continueFree: "Kostenlos weiter",
    goToBilling: "Zur Zahlung",
    starting: "Zahlung wird geöffnet…",
    paypal: "Weiter mit PayPal",
    secureFree: "Keine Zahlungsdaten nötig.",
    securePaid: "Karten- und PayPal-Daten geben Sie auf der sicheren Zahlungsseite ein.",
    nextTitle: "So geht es weiter",
    nextFree: ["Vorausgefülltes Unternehmensprofil prüfen", "Freigeben und im Network veröffentlichen", "Ihr Network-Dashboard öffnen"],
    nextPaid: ["Karte oder PayPal wählen", "Abonnement prüfen", "Business-Pro-Profil prüfen und veröffentlichen"],
    allPlans: "Alle Tarife und Preise ansehen",
    includedFreeTitle: "Das Network ist inklusive.",
    includedFreeText: "Veröffentlichen Sie Ihr kostenloses Unternehmensprofil und vernetzen Sie sich.",
    includedPaidTitle: "Business Pro inklusive",
    includedPaidText: "In {plan} enthalten. Kein separates Network-Abonnement.",
    back: "Zurück",
    bottomFree: "Für Free ist keine Zahlung nötig.",
    bottomPaid: "Die Zahlung öffnet sich im nächsten Schritt sicher.",
    confirmEmail: "Bestätigen Sie Ihre E-Mail, um fortzufahren",
    sendCode: "Code per E-Mail senden",
    codePlaceholder: "6-stelliger Code",
    codeLabel: "Bestätigungscode",
    confirm: "Bestätigen",
    sentTo: "Gesendet an {email}.",
    resend: "Neuen Code senden",
    weSend: "Wir senden ihn an {email}.",
    codeSent: "Wir haben einen 6-stelligen Code an {email} gesendet.",
    codeConfirmed: "E-Mail bestätigt.",
    codeFailed: "Der Code konnte nicht gesendet werden. Bitte versuchen Sie es in einer Minute erneut.",
    codeInvalid: "Der Code ist nicht richtig. Prüfen Sie die E-Mail und versuchen Sie es erneut.",
    codeExpired: "Dieser Code gilt nicht mehr. Fordern Sie einen neuen an.",
    freeFull: "Free ist derzeit ausgebucht. Grow und Scale starten weiterhin mit {days} Tagen kostenlos.",
    unavailable: "Die Tarife sind gerade nicht verfügbar. Bitte versuchen Sie es gleich noch einmal.",
  },
  review: {
    kicker: "Network-Profil",
    title: "Prüfen Sie Ihr Profil.",
    intro: "Ihr öffentliches Profil ist bereit. Prüfen Sie Ihre Angaben und veröffentlichen Sie es dann im Network.",
    retrievedTitle: "Website-Angaben übernommen",
    retrievedNote: "Die verfügbaren öffentlichen Angaben Ihrer Website sind ausgefüllt. Prüfen Sie sie vor dem Veröffentlichen.",
    pendingTitle: "Unternehmensangaben aus Ihrer Website vorbereitet",
    pendingNote: "Wir lesen Ihre Website noch. Verfügbare Angaben sind ausgefüllt, Unbekanntes bleibt leer.",
    image: "Profilbild",
    imageFromSite: "Favicon der Website",
    imageUploaded: "Hochgeladenes Profilbild",
    imageNone: "Noch kein Bild · Hochladen optional",
    changeImage: "Bild ändern",
    uploading: "Wird hochgeladen…",
    name: "Name des Unternehmens",
    handle: "Öffentliche Profil-URL",
    website: "Website",
    category: "Kategorie",
    categoryPh: "Branche",
    description: "Kurzbeschreibung",
    descriptionPh: "Eine kurze Vorstellung Ihres Unternehmens",
    email: "Öffentliche Kontakt-E-Mail",
    optional: "(optional)",
    emailPh: "kontakt@ihrunternehmen.de",
    note: "Sie können diese Angaben jederzeit ändern. Veröffentlicht wird nur, was Sie freigeben.",
    publish: "Freigeben und veröffentlichen",
    publishing: "Wird veröffentlicht…",
    back: "Zurück",
    errors: {
      name: "Geben Sie einen Namen mit mindestens 2 Zeichen ein.",
      handle: "Verwenden Sie 2-40 Kleinbuchstaben, Ziffern oder Bindestriche für die Profiladresse.",
      handleTaken: "Diese Profiladresse ist vergeben. Versuchen Sie eine andere.",
      website: "Geben Sie eine gültige Website-Adresse ein.",
      websiteChanged: "Um die Website zu ändern, gehen Sie zurück zum Website-Schritt, damit ihre Angaben gelesen werden.",
      email: "Geben Sie eine gültige E-Mail-Adresse ein oder lassen Sie das Feld leer.",
      image: "Wählen Sie ein JPG-, PNG-, WebP- oder GIF-Bild bis 5 MB.",
      generic: "Veröffentlichen nicht möglich. Ihre Angaben sind noch da; bitte versuchen Sie es erneut.",
    },
    card: {
      wordmark: "RepGet Network",
      free: "Free",
      business: "Business Pro",
      headingLead: "Gute Kontakte.",
      headingAccent: "Mehr Sichtbarkeit.",
      introFree: "Geben Sie Ihrem Unternehmen einen Platz unter Menschen, die aufbauen, gestalten und wachsen.",
      introBusiness: "Ihr Tarif {plan} enthält das Business-Pro-Profil. Vernetzen Sie sich mit mehr Menschen und sehen Sie, wie man Sie findet.",
      orbit: ["Entdecken", "Vernetzen", "Ruf", "Wachsen"],
      benefitsFree: "Ihre Network-Vorteile",
      benefitsBusiness: "Ihre Business-Pro-Vorteile",
      included: "In {plan} enthalten",
      free4: [
        { title: "Öffentliches Unternehmensprofil", text: "Auffindbar in Entdecken" },
        { title: "{n} Nachrichten pro Tag", text: "Echte Gespräche beginnen" },
        { title: "Ruf und Erfolge", text: "Anerkennung für Ihre Beiträge" },
        { title: "Zugang zur Community", text: "Veröffentlichen, folgen, interagieren" },
      ],
      business4: [
        { title: "Öffentliches Unternehmensprofil", text: "Auffindbar in Entdecken" },
        { title: "{n} Nachrichten pro Tag", text: "Mehr Raum für Gespräche" },
        { title: "Erweiterte Statistiken", text: "Ihre Sichtbarkeit verstehen" },
        { title: "Werbefreies Network", text: "Ein aufgeräumteres Erlebnis" },
      ],
      footTitle: "Ein letzter Schritt.",
      footText: "Geben Sie Ihre Angaben frei, um Ihr Network-Dashboard zu öffnen.",
    },
  },
  dashboard: {
    title: "Ihr Network-Profil",
    textFree: "Ihr Unternehmen hat bereits ein öffentliches Profil im RepGet Network. Prüfen Sie die aus Ihrer Website übernommenen Angaben und veröffentlichen Sie sie.",
    textBusiness: "Ihr Tarif enthält das Business-Pro-Profil. Prüfen Sie die aus Ihrer Website übernommenen Angaben und veröffentlichen Sie sie.",
    cta: "Profil prüfen",
  },
  published: {
    title: "Ihr Profil ist veröffentlicht.",
    textFree: "Willkommen im RepGet Network. Ihr Unternehmen ist bereit, sich zu vernetzen.",
    textBusiness: "Ihr Business-Pro-Profil ist aktiv. Willkommen im RepGet Network.",
    view: "Mein Profil ansehen →",
    close: "Schließen",
  },
};

const RO: NetworkFunnelCopy = {
  signUp: {
    title: "Creați-vă contul gratuit Network",
    sub: "Fiți descoperit. Conectați-vă. Creștem împreună.",
    button: "Alăturați-vă Network",
    freeNote: "Profil gratuit. Fără card de credit.",
  },
  showcase: {
    kicker: "Un cont. O lume de conexiuni.",
    titleLead: "Afacerea dvs.",
    titleAccent: "O rețea mai mare.",
    lead: "Conectați-vă cu fondatori, creatori și companii. Prezentați-vă munca, construiți-vă reputația și descoperiți noi oportunități.",
    sceneLabel: "Mascotele RepGet, gecko-ul și bufnița, înconjurate de semnale de descoperire, reputație și conexiune",
    nodes: ["Fiți descoperit", "Construiți reputație", "Conexiuni noi"],
    footLead: "Faceți-vă brandul",
    footAccent: "imposibil de ignorat.",
    footNote: "Creați-vă profilul. Conectați-vă. Creștem împreună.",
    tag: "Făcut pentru creștere",
  },
  website: {
    note: "Network este pentru site-uri și afaceri: introduceți mai jos site-ul dvs., iar noi vă creăm profilul public pe baza lui.",
    noSitePrompt: "Nu aveți un site?",
    noSiteCta: "Vi-l construim noi",
  },
  plans: {
    progressWebsite: "Site",
    progressPlan: "Plan",
    title: "Alegeți planul",
    heading: "Alegeți cum vreți să creșteți.",
    intro: "Începeți cu profilul Network sau deblocați mai multe instrumente de creștere pentru {name}.",
    preparing: "Pregătim informațiile afacerii",
    preparingNote: "Puteți continua acum.",
    prepared: "Informațiile afacerii sunt gata",
    preparedNote: "Site-ul dvs. a fost citit.",
    payYearly: "Plată anuală",
    save: "Economisiți {n}%",
    billedMonthly: "Facturat lunar",
    billedYearly: "Facturat anual",
    selected: "✓ Selectat",
    perMonth: "/ lună",
    tags: { free: "Gratuit pentru totdeauna · Fără card", grow: "Cel mai popular", scale: "Avânt maxim" },
    descriptions: {
      free: "Construiți-vă prezența în Network și explorați instrumentele gratuite de creștere RepGet.",
      grow: "Pentru branduri în creștere care vor acoperire și producție mai constante.",
      scale: "Pentru echipe ambițioase care produc mai mult pe fiecare canal.",
    },
    freeTerm: "Mereu gratuit · Treceți la un plan superior oricând",
    orYearly: "Sau {price}/lună cu facturare anuală",
    yearlyTotal: "{total} facturat anual",
    freeNetwork: [
      "Profil public de afacere în Explorare",
      "Publicați, urmăriți, comentați și votați",
      "{n} mesaje directe pe zi",
      "Reputație și realizări",
      "Statistici de bază ale profilului",
    ],
    businessIncluded: "Profilul Business Pro inclus",
    businessPerks: "{n} mesaje pe zi · Statistici avansate · Network fără reclame",
    orderTitle: "Comanda dvs.",
    orderWebsite: "Site",
    orderPlan: "Plan",
    orderBilling: "Facturare",
    noBilling: "Fără facturare",
    monthly: "Lunar",
    yearly: "Anual",
    dueToday: "De plată azi",
    benefitFree: "Acces gratuit la Network · Fără card",
    benefitTrial: "Perioadă de probă gratuită de {days} zile pentru conturile noi",
    benefitNoTrial: "Se plătește azi: acest spațiu a avut deja perioada de probă",
    termsFree: "Profilul public și instrumentele gratuite sunt incluse. Treceți la un plan superior când doriți.",
    termsTrialMonth: "Apoi {price} / lună după perioada de probă. Anulați înainte de sfârșitul ei ca să nu plătiți.",
    termsTrialYear: "Apoi {price} / an după perioada de probă. Anulați înainte de sfârșitul ei ca să nu plătiți.",
    termsNoTrialMonth: "{price} / lună, plătit azi. Anulați oricând.",
    termsNoTrialYear: "{price} / an, plătit azi. Anulați oricând.",
    continueFree: "Continuați gratuit",
    goToBilling: "Mergeți la plată",
    starting: "Se deschide plata…",
    paypal: "Continuați cu PayPal",
    secureFree: "Nu sunt necesare date de plată.",
    securePaid: "Datele cardului și PayPal se introduc pe pagina de plată securizată.",
    nextTitle: "Ce urmează",
    nextFree: ["Verificați profilul de afacere precompletat", "Aprobați și publicați în Network", "Intrați în panoul Network"],
    nextPaid: ["Alegeți cardul sau PayPal", "Verificați abonamentul", "Verificați și publicați profilul Business Pro"],
    allPlans: "Vedeți toate planurile și prețurile",
    includedFreeTitle: "Network este inclus.",
    includedFreeText: "Publicați profilul gratuit al afacerii și conectați-vă.",
    includedPaidTitle: "Business Pro inclus",
    includedPaidText: "Inclus în {plan}. Fără abonament Network separat.",
    back: "Înapoi",
    bottomFree: "Free nu necesită nicio plată.",
    bottomPaid: "Plata se deschide securizat la pasul următor.",
    confirmEmail: "Confirmați adresa de e-mail pentru a continua",
    sendCode: "Trimiteți-mi un cod",
    codePlaceholder: "Cod din 6 cifre",
    codeLabel: "Cod de confirmare",
    confirm: "Confirmați",
    sentTo: "Trimis la {email}.",
    resend: "Trimiteți un cod nou",
    weSend: "Îl trimitem la {email}.",
    codeSent: "Am trimis un cod din 6 cifre la {email}.",
    codeConfirmed: "Adresa de e-mail a fost confirmată.",
    codeFailed: "Nu am putut trimite codul. Încercați din nou peste un minut.",
    codeInvalid: "Codul nu este corect. Verificați e-mailul și încercați din nou.",
    codeExpired: "Codul nu mai este valabil. Cereți unul nou.",
    freeFull: "Free este complet deocamdată. Grow și Scale încep în continuare cu o perioadă de probă gratuită de {days} zile.",
    unavailable: "Planurile nu sunt disponibile acum. Încercați din nou peste puțin timp.",
  },
  review: {
    kicker: "Profil Network",
    title: "Verificați-vă profilul.",
    intro: "Profilul public este gata de verificat. Controlați informațiile, apoi publicați-le în Network.",
    retrievedTitle: "Datele site-ului au fost preluate",
    retrievedNote: "Datele publice disponibile ale site-ului sunt completate. Verificați-le înainte de publicare.",
    pendingTitle: "Datele afacerii pregătite din site-ul dvs.",
    pendingNote: "Încă citim site-ul dvs. Informațiile disponibile sunt completate; cele necunoscute rămân goale.",
    image: "Imaginea profilului",
    imageFromSite: "Faviconul site-ului",
    imageUploaded: "Imagine de profil încărcată",
    imageNone: "Încă nicio imagine · încărcare opțională",
    changeImage: "Schimbați imaginea",
    uploading: "Se încarcă…",
    name: "Numele afacerii",
    handle: "URL public al profilului",
    website: "Site",
    category: "Categorie",
    categoryPh: "Categoria afacerii",
    description: "Descriere scurtă",
    descriptionPh: "O scurtă prezentare a afacerii dvs.",
    email: "E-mail public de contact",
    optional: "(opțional)",
    emailPh: "contact@afacereadvs.ro",
    note: "Puteți modifica aceste date oricând. Se publică doar informațiile pe care le aprobați.",
    publish: "Aprobați și publicați",
    publishing: "Se publică…",
    back: "Înapoi",
    errors: {
      name: "Introduceți un nume de cel puțin 2 caractere.",
      handle: "Folosiți 2-40 de litere mici, cifre sau cratime pentru adresa profilului.",
      handleTaken: "Această adresă de profil este ocupată. Încercați alta.",
      website: "Introduceți o adresă de site validă.",
      websiteChanged: "Pentru a schimba site-ul, reveniți la pasul site-ului ca datele lui să fie preluate.",
      email: "Introduceți o adresă de e-mail validă sau lăsați câmpul gol.",
      image: "Alegeți o imagine JPG, PNG, WebP sau GIF de cel mult 5 MB.",
      generic: "Publicarea nu a reușit. Datele sunt încă aici; încercați din nou.",
    },
    card: {
      wordmark: "RepGet Network",
      free: "Free",
      business: "Business Pro",
      headingLead: "Conexiuni bune.",
      headingAccent: "Vizibilitate mai mare.",
      introFree: "Oferiți afacerii dvs. un loc printre oameni care construiesc, creează și cresc.",
      introBusiness: "Planul {plan} include profilul Business Pro. Conectați-vă cu mai mulți oameni și înțelegeți cum vă descoperă.",
      orbit: ["Descoperire", "Conectare", "Reputație", "Creștere"],
      benefitsFree: "Avantajele dvs. Network",
      benefitsBusiness: "Avantajele dvs. Business Pro",
      included: "Inclus în {plan}",
      free4: [
        { title: "Profil public de afacere", text: "Vizibil în Explorare" },
        { title: "{n} mesaje pe zi", text: "Începeți conversații reale" },
        { title: "Reputație și realizări", text: "Câștigați recunoaștere contribuind" },
        { title: "Acces la comunitate", text: "Publicați, urmăriți și interacționați" },
      ],
      business4: [
        { title: "Profil public de afacere", text: "Vizibil în Explorare" },
        { title: "{n} mesaje pe zi", text: "Mai mult loc pentru conversații" },
        { title: "Statistici avansate", text: "Înțelegeți-vă vizibilitatea" },
        { title: "Network fără reclame", text: "O navigare mai curată" },
      ],
      footTitle: "Un ultim pas.",
      footText: "Aprobați datele pentru a intra în panoul Network.",
    },
  },
  dashboard: {
    title: "Profilul dvs. Network",
    textFree: "Afacerea dvs. are deja un profil public în RepGet Network. Verificați datele preluate din site și publicați-le.",
    textBusiness: "Planul dvs. include profilul Business Pro. Verificați datele preluate din site și publicați-le.",
    cta: "Verificați profilul",
  },
  published: {
    title: "Profilul dvs. este publicat.",
    textFree: "Bine ați venit în RepGet Network. Afacerea dvs. este gata să se conecteze.",
    textBusiness: "Profilul Business Pro este activ. Bine ați venit în RepGet Network.",
    view: "Vedeți profilul meu →",
    close: "Închideți",
  },
};

const COPY: Record<Locale, NetworkFunnelCopy> = { en: EN, es: ES, fr: FR, it: IT, de: DE, ro: RO };

export function networkFunnelCopy(locale: Locale): NetworkFunnelCopy {
  return COPY[locale] ?? EN;
}
