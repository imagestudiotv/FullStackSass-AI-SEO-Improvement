import type { Locale } from "./config";

/**
 * The Network shell's words (design repget-network-rewards-edition.html:
 * shell, navGroups, account-menu, searchModal, showJoinPrompt,
 * memberProPanel, networkProModal, inviteFriendsPanel, networkInviteModal,
 * rightSidebar, rpSummary, brandRankingPanel, helpModal "policy",
 * trendingPage, the mobile nav, the back-to-top button and the
 * notification seeds), in the six languages. Kept apart from network.ts so
 * the shell's copy has one home. "{x}" are filled by lib/i18n/format.ts.
 */
export type ShellCopy = {
  menu: {
    search: string;
    searchPlaceholder: string;
    people: string;
    posts: string;
    noResults: string;
    accountMenu: string;
    myProfile: string;
    editProfile: string;
    credits: string;
    myReputation: string;
    lightMode: string;
    darkMode: string;
    verified: string;
  };
  mobile: { label: string; feed: string; explore: string; create: string; reputation: string; profile: string };
  backToTop: string;
  join: { title: string; body: string; create: string; signIn: string };
  pro: {
    kicker: string;
    kickerActive: string;
    kickerReward: string;
    headingFree: string;
    headingPro: string;
    bodyFree: string;
    bodyPro: string;
    benefits: [string, string, string];
    unlock: string;
    manage: string;
    from: string;
    annual: string;
    monthly: string;
    included: string;
    team: string;
    reward: string;
  };
  proModal: {
    title: string;
    badge: string;
    line1: string;
    line2: string;
    intro: string;
    benefits: { title: string; desc: string }[];
    note: string;
    chooseKicker: string;
    chooseTitle: string;
    eur: string;
    choose: string;
    monthly: string;
    monthlySub: string;
    yearly: string;
    save: string;
    yearlySub: string;
    yearSave: string;
    perMonth: string;
    billingMonthly: string;
    billingAnnual: string;
    payMonthly: string;
    payAnnual: string;
    later: string;
    noProfile: string;
  };
  invite: {
    modalTitle: string;
    heroTitle: string;
    heroBody: string;
    rewardSub: string;
    copyLink: string;
    copied: string;
    done: string;
    subject: string;
    button: string;
    viewCredits: string;
  };
  visibility: { title: string; viewAnalytics: string; views: string; clicks: string; followers: string; strength: string; boost: string; free: string; pro: string };
  ranking: { title: string; kicker: string; score: string; offerTitle: string; offerSub: string; explore: string };
  rail: { seeAll: string; upvotesTitle: string };
  policy: { note: string; title: string; heading: string; paragraphs: [string, string, string] };
  trending: {
    metaTitle: string;
    metaDescription: string;
    title: string;
    crumb: string;
    desc: string;
    topics: string;
    clear: string;
    all: string;
    top: string;
    ranked: string;
    emptyTitle: string;
    emptyBody: string;
    create: string;
  };
  notifications: {
    follow: string;
    followText: string;
    welcome: string;
    welcomeText: string;
    proActivated: string;
    proActivatedText: string;
    campaign: string;
    campaignText: string;
    campaignReview: string;
    weekly: string;
    weeklyText: string;
    feedback: string;
    feedbackText: string;
    collabRequest: string;
    collabRequestText: string;
    collabConfirmed: string;
    collabConfirmedText: string;
    weeklyAward: string;
    weeklyAwardText: string;
  };
  messages: { plan: string; free: string; pro: string };
};

const en: ShellCopy = {
  menu: {
    search: "Search Network",
    searchPlaceholder: "Search people, businesses or posts",
    people: "People & businesses",
    posts: "Posts",
    noResults: "No results found. Try another search.",
    accountMenu: "Account menu",
    myProfile: "My profile",
    editProfile: "Edit my profile",
    credits: "Credits & referrals",
    myReputation: "My reputation",
    lightMode: "Light mode",
    darkMode: "Dark mode",
    verified: "Verified website",
  },
  mobile: { label: "Network navigation", feed: "Feed", explore: "Explore", create: "Create", reputation: "Reputation", profile: "Profile" },
  backToTop: "Back to top",
  join: {
    title: "Join RepGet Network",
    body: "Join the Network for free. Create your public profile, discover opportunities and build your reputation.",
    create: "Create a free account",
    signIn: "Sign in",
  },
  pro: {
    kicker: "BUSINESS PRO",
    kickerActive: "BUSINESS PRO ACTIVE",
    kickerReward: "BUSINESS PRO REWARD",
    headingFree: "Give your business a bigger stage.",
    headingPro: "Make more of your presence.",
    bodyFree: "More conversations. More insights. More ways to grow.",
    bodyPro: "Your advanced tools are unlocked.",
    benefits: ["30 messages per day", "Advanced visibility analytics", "Ad-free Network"],
    unlock: "Unlock Business Pro",
    manage: "Manage plan",
    from: "From {month}/mo, billed {year} yearly",
    annual: "Annual plan",
    monthly: "Monthly plan",
    included: "Included with your RepGet plan",
    team: "RepGet team profile",
    reward: "Free reward access · {days} days left · No renewal",
  },
  proModal: {
    title: "Unlock Business Pro",
    badge: "REPGET BUSINESS PRO",
    line1: "Build your network.",
    line2: "Grow your business.",
    intro: "More ways to connect and understand your visibility, all in one membership.",
    benefits: [
      { title: "More conversations", desc: "Send up to 30 direct messages every day." },
      { title: "Advanced analytics", desc: "Understand how your profile and content perform." },
      { title: "Export your insights", desc: "Download visibility reports as CSV." },
      { title: "Welcome credits", desc: "Receive {credits} promotional credits every month." },
      { title: "Ad-free browsing", desc: "Focus on conversations without third-party ads." },
      { title: "More profile options", desc: "Give visitors more ways to get in touch." },
    ],
    note: "Three featured services remain a separate {price} one-time purchase. Earned reputation stays independent of your plan.",
    chooseKicker: "YOUR NEXT STEP",
    chooseTitle: "Choose your plan",
    eur: "All prices in EUR.",
    choose: "Choose billing period",
    monthly: "Monthly",
    monthlySub: "{price} billed every month",
    yearly: "Yearly",
    save: "Save {percent}%",
    yearlySub: "{price} billed once a year",
    yearSave: "Save {amount} per year",
    perMonth: "/mo",
    billingMonthly: "{price} billed monthly. Recurring subscription, cancel future renewal anytime.",
    billingAnnual: "{price} billed annually. Recurring subscription, cancel future renewal anytime.",
    payMonthly: "Unlock Pro · {price}/month",
    payAnnual: "Unlock Pro · {price}/year",
    later: "Maybe later",
    noProfile: "Add a website first: Business Pro belongs to a website's public profile.",
  },
  invite: {
    modalTitle: "Invite friends to RepGet Network",
    heroTitle: "Grow together.",
    heroBody: "Share your invitation link with people who would benefit from the Network.",
    rewardSub: "For each eligible, validated active referral.",
    copyLink: "Copy link",
    copied: "Link copied",
    done: "Done",
    subject: "Join me on RepGet Network",
    button: "Invite friends",
    viewCredits: "View credits",
  },
  visibility: {
    title: "Your visibility",
    viewAnalytics: "View analytics",
    views: "Profile views",
    clicks: "Website clicks",
    followers: "Followers",
    strength: "Profile strength",
    boost: "Boost visibility",
    free: "Free",
    pro: "Pro",
  },
  ranking: {
    title: "Your brand in the ranking",
    kicker: "ALL-TIME REPUTATION",
    score: "Earned reputation",
    offerTitle: "Turn on the dofollow link - free with the badge",
    offerSub: "or {price} without the badge",
    explore: "Explore people & businesses",
  },
  rail: { seeAll: "See all", upvotesTitle: "Upvotes received on posts" },
  policy: {
    note: "Community guidelines",
    title: "Community & link policy",
    heading: "Useful participation, genuine trust.",
    paragraphs: [
      "Publish relevant content, avoid impersonation and spam, respect other members, and disclose paid promotions.",
      "Website links are qualified with nofollow/ugc for user-generated links. Sponsored placements should use sponsored attributes. Domain verification confirms ownership, not editorial endorsement or a right to a followed backlink.",
      "Posts can be reported by any member and are reviewed by the RepGet team, who remove spam, impersonation and content that breaks these rules.",
    ],
  },
  trending: {
    metaTitle: "Trending | RepGet Network",
    metaDescription: "The conversations, launches and ideas getting attention across RepGet Network, by topic.",
    title: "Trending",
    crumb: "Network / Discover",
    desc: "The conversations, launches and ideas getting attention across Network.",
    topics: "Explore topics",
    clear: "Clear topic",
    all: "All topics",
    top: "Top discussions",
    ranked: "Ranked by upvotes",
    emptyTitle: "Nothing in this topic yet",
    emptyBody: "Start a conversation and bring this topic to life.",
    create: "Create a post",
  },
  notifications: {
    follow: "A new follower",
    followText: "{name} followed {profile}.",
    welcome: "Welcome to RepGet Network",
    welcomeText: "Your public profile is live. Complete it so people can find you.",
    proActivated: "Welcome to Business Pro",
    proActivatedText: "Your advanced profile tools are now available.",
    campaign: "Campaign created",
    campaignText: "{offer} is active.",
    campaignReview: "{offer} is pending editorial review.",
    weekly: "Your weekly visibility report",
    weeklyText: "Your profile recorded {views} views and {clicks} website clicks this week.",
    feedback: "New feedback on your profile",
    feedbackText: "{name} left feedback on {profile}.",
    collabRequest: "Collaboration request",
    collabRequestText: "{name} asks you to confirm the collaboration: {title}.",
    collabConfirmed: "Collaboration confirmed",
    collabConfirmedText: "{name} confirmed the collaboration: {title}. Write your review to complete it.",
    weeklyAward: "Contributor of the week",
    weeklyAwardText: "The RepGet team named {profile} Contributor of the week: +{amount} Reputation.",
  },
  messages: { plan: "{plan} plan", free: "Free", pro: "Pro" },
};

const es: ShellCopy = {
  menu: {
    search: "Buscar en la Red",
    searchPlaceholder: "Busque personas, negocios o publicaciones",
    people: "Personas y negocios",
    posts: "Publicaciones",
    noResults: "No hay resultados. Pruebe otra búsqueda.",
    accountMenu: "Menú de la cuenta",
    myProfile: "Mi perfil",
    editProfile: "Editar mi perfil",
    credits: "Créditos y referidos",
    myReputation: "Mi reputación",
    lightMode: "Modo claro",
    darkMode: "Modo oscuro",
    verified: "Sitio web verificado",
  },
  mobile: { label: "Navegación de la Red", feed: "Inicio", explore: "Explorar", create: "Crear", reputation: "Reputación", profile: "Perfil" },
  backToTop: "Volver arriba",
  join: {
    title: "Únase a RepGet Network",
    body: "Únase gratis a la Red. Cree su perfil público, descubra oportunidades y construya su reputación.",
    create: "Crear una cuenta gratis",
    signIn: "Iniciar sesión",
  },
  pro: {
    kicker: "BUSINESS PRO",
    kickerActive: "BUSINESS PRO ACTIVO",
    kickerReward: "BUSINESS PRO DE RECOMPENSA",
    headingFree: "Dé a su negocio un escenario más grande.",
    headingPro: "Saque más partido a su presencia.",
    bodyFree: "Más conversaciones. Más información. Más formas de crecer.",
    bodyPro: "Sus herramientas avanzadas están desbloqueadas.",
    benefits: ["30 mensajes al día", "Analítica de visibilidad avanzada", "Red sin anuncios"],
    unlock: "Desbloquear Business Pro",
    manage: "Gestionar plan",
    from: "Desde {month}/mes, facturado {year} al año",
    annual: "Plan anual",
    monthly: "Plan mensual",
    included: "Incluido en su plan de RepGet",
    team: "Perfil del equipo de RepGet",
    reward: "Acceso gratuito de recompensa · quedan {days} días · Sin renovación",
  },
  proModal: {
    title: "Desbloquear Business Pro",
    badge: "REPGET BUSINESS PRO",
    line1: "Construya su red.",
    line2: "Haga crecer su negocio.",
    intro: "Más formas de conectar y entender su visibilidad, todo en una sola membresía.",
    benefits: [
      { title: "Más conversaciones", desc: "Envíe hasta 30 mensajes directos cada día." },
      { title: "Analítica avanzada", desc: "Entienda cómo rinden su perfil y su contenido." },
      { title: "Exporte sus datos", desc: "Descargue informes de visibilidad en CSV." },
      { title: "Créditos de bienvenida", desc: "Reciba {credits} créditos promocionales cada mes." },
      { title: "Navegación sin anuncios", desc: "Céntrese en las conversaciones sin anuncios de terceros." },
      { title: "Más opciones de perfil", desc: "Dé a sus visitantes más formas de contactarle." },
    ],
    note: "Los tres servicios destacados siguen siendo una compra única aparte de {price}. La reputación ganada es independiente de su plan.",
    chooseKicker: "SU SIGUIENTE PASO",
    chooseTitle: "Elija su plan",
    eur: "Todos los precios en EUR.",
    choose: "Elija el periodo de facturación",
    monthly: "Mensual",
    monthlySub: "{price} facturados cada mes",
    yearly: "Anual",
    save: "Ahorre un {percent}%",
    yearlySub: "{price} facturados una vez al año",
    yearSave: "Ahorre {amount} al año",
    perMonth: "/mes",
    billingMonthly: "{price} facturados al mes. Suscripción recurrente, cancele la próxima renovación cuando quiera.",
    billingAnnual: "{price} facturados al año. Suscripción recurrente, cancele la próxima renovación cuando quiera.",
    payMonthly: "Desbloquear Pro · {price}/mes",
    payAnnual: "Desbloquear Pro · {price}/año",
    later: "Quizás más tarde",
    noProfile: "Añada primero un sitio web: Business Pro pertenece al perfil público de un sitio web.",
  },
  invite: {
    modalTitle: "Invite a sus amigos a RepGet Network",
    heroTitle: "Crezcamos juntos.",
    heroBody: "Comparta su enlace de invitación con personas a las que la Red les sea útil.",
    rewardSub: "Por cada referido activo, válido y validado.",
    copyLink: "Copiar enlace",
    copied: "Enlace copiado",
    done: "Listo",
    subject: "Únase a mí en RepGet Network",
    button: "Invitar amigos",
    viewCredits: "Ver créditos",
  },
  visibility: {
    title: "Su visibilidad",
    viewAnalytics: "Ver analítica",
    views: "Visitas al perfil",
    clicks: "Clics al sitio web",
    followers: "Seguidores",
    strength: "Solidez del perfil",
    boost: "Impulsar visibilidad",
    free: "Gratis",
    pro: "Pro",
  },
  ranking: {
    title: "Su marca en la clasificación",
    kicker: "REPUTACIÓN HISTÓRICA",
    score: "Reputación ganada",
    offerTitle: "Active el enlace dofollow - gratis con la insignia",
    offerSub: "o {price} sin la insignia",
    explore: "Explorar personas y negocios",
  },
  rail: { seeAll: "Ver todo", upvotesTitle: "Votos recibidos en publicaciones" },
  policy: {
    note: "Normas de la comunidad",
    title: "Política de comunidad y enlaces",
    heading: "Participación útil, confianza real.",
    paragraphs: [
      "Publique contenido relevante, evite suplantaciones y spam, respete a los demás miembros e indique las promociones pagadas.",
      "Los enlaces a sitios web generados por usuarios llevan nofollow/ugc. Las colocaciones patrocinadas deben usar el atributo sponsored. La verificación del dominio confirma la propiedad, no un respaldo editorial ni el derecho a un backlink follow.",
      "Cualquier miembro puede denunciar una publicación y el equipo de RepGet la revisa y elimina el spam, las suplantaciones y el contenido que incumple estas normas.",
    ],
  },
  trending: {
    metaTitle: "Tendencias | RepGet Network",
    metaDescription: "Las conversaciones, lanzamientos e ideas que más atención reciben en RepGet Network, por tema.",
    title: "Tendencias",
    crumb: "Red / Descubrir",
    desc: "Las conversaciones, lanzamientos e ideas que más atención reciben en la Red.",
    topics: "Explorar temas",
    clear: "Quitar tema",
    all: "Todos los temas",
    top: "Debates destacados",
    ranked: "Ordenado por votos",
    emptyTitle: "Aún no hay nada en este tema",
    emptyBody: "Inicie una conversación y dé vida a este tema.",
    create: "Crear una publicación",
  },
  notifications: {
    follow: "Un nuevo seguidor",
    followText: "{name} empezó a seguir a {profile}.",
    welcome: "Bienvenido a RepGet Network",
    welcomeText: "Su perfil público ya está activo. Complételo para que le encuentren.",
    proActivated: "Bienvenido a Business Pro",
    proActivatedText: "Sus herramientas avanzadas de perfil ya están disponibles.",
    campaign: "Campaña creada",
    campaignText: "{offer} está activa.",
    campaignReview: "{offer} está pendiente de revisión editorial.",
    weekly: "Su informe semanal de visibilidad",
    weeklyText: "Su perfil registró {views} visitas y {clicks} clics al sitio web esta semana.",
    feedback: "Nueva opinión en su perfil",
    feedbackText: "{name} dejó una opinión en {profile}.",
    collabRequest: "Solicitud de colaboración",
    collabRequestText: "{name} le pide que confirme la colaboración: {title}.",
    collabConfirmed: "Colaboración confirmada",
    collabConfirmedText: "{name} confirmó la colaboración: {title}. Escriba su reseña para completarla.",
    weeklyAward: "Colaborador de la semana",
    weeklyAwardText: "El equipo de RepGet nombró a {profile} Colaborador de la semana: +{amount} de reputación.",
  },
  messages: { plan: "Plan {plan}", free: "Gratis", pro: "Pro" },
};

const fr: ShellCopy = {
  menu: {
    search: "Rechercher dans le Réseau",
    searchPlaceholder: "Rechercher des personnes, entreprises ou publications",
    people: "Personnes et entreprises",
    posts: "Publications",
    noResults: "Aucun résultat. Essayez une autre recherche.",
    accountMenu: "Menu du compte",
    myProfile: "Mon profil",
    editProfile: "Modifier mon profil",
    credits: "Crédits et parrainages",
    myReputation: "Ma réputation",
    lightMode: "Mode clair",
    darkMode: "Mode sombre",
    verified: "Site web vérifié",
  },
  mobile: { label: "Navigation du Réseau", feed: "Fil", explore: "Explorer", create: "Créer", reputation: "Réputation", profile: "Profil" },
  backToTop: "Retour en haut",
  join: {
    title: "Rejoindre RepGet Network",
    body: "Rejoignez le Réseau gratuitement. Créez votre profil public, découvrez des opportunités et bâtissez votre réputation.",
    create: "Créer un compte gratuit",
    signIn: "Se connecter",
  },
  pro: {
    kicker: "BUSINESS PRO",
    kickerActive: "BUSINESS PRO ACTIF",
    kickerReward: "BUSINESS PRO EN RÉCOMPENSE",
    headingFree: "Offrez une plus grande scène à votre entreprise.",
    headingPro: "Tirez le meilleur de votre présence.",
    bodyFree: "Plus de conversations. Plus d'analyses. Plus de moyens de grandir.",
    bodyPro: "Vos outils avancés sont débloqués.",
    benefits: ["30 messages par jour", "Statistiques de visibilité avancées", "Réseau sans publicité"],
    unlock: "Débloquer Business Pro",
    manage: "Gérer l'offre",
    from: "À partir de {month}/mois, facturé {year} par an",
    annual: "Offre annuelle",
    monthly: "Offre mensuelle",
    included: "Inclus dans votre offre RepGet",
    team: "Profil de l'équipe RepGet",
    reward: "Accès offert en récompense · {days} jours restants · Sans renouvellement",
  },
  proModal: {
    title: "Débloquer Business Pro",
    badge: "REPGET BUSINESS PRO",
    line1: "Développez votre réseau.",
    line2: "Faites grandir votre entreprise.",
    intro: "Plus de moyens de vous connecter et de comprendre votre visibilité, dans un seul abonnement.",
    benefits: [
      { title: "Plus de conversations", desc: "Envoyez jusqu'à 30 messages directs par jour." },
      { title: "Statistiques avancées", desc: "Comprenez les performances de votre profil et de vos contenus." },
      { title: "Exportez vos données", desc: "Téléchargez vos rapports de visibilité en CSV." },
      { title: "Crédits de bienvenue", desc: "Recevez {credits} crédits promotionnels chaque mois." },
      { title: "Navigation sans publicité", desc: "Concentrez-vous sur les échanges, sans publicités tierces." },
      { title: "Plus d'options de profil", desc: "Offrez aux visiteurs plus de moyens de vous contacter." },
    ],
    note: "Les trois services mis en avant restent un achat unique séparé de {price}. La réputation gagnée reste indépendante de votre offre.",
    chooseKicker: "VOTRE PROCHAINE ÉTAPE",
    chooseTitle: "Choisissez votre offre",
    eur: "Tous les prix sont en EUR.",
    choose: "Choisissez la période de facturation",
    monthly: "Mensuel",
    monthlySub: "{price} facturés chaque mois",
    yearly: "Annuel",
    save: "Économisez {percent} %",
    yearlySub: "{price} facturés une fois par an",
    yearSave: "Économisez {amount} par an",
    perMonth: "/mois",
    billingMonthly: "{price} facturés chaque mois. Abonnement récurrent, annulez le prochain renouvellement à tout moment.",
    billingAnnual: "{price} facturés chaque année. Abonnement récurrent, annulez le prochain renouvellement à tout moment.",
    payMonthly: "Débloquer Pro · {price}/mois",
    payAnnual: "Débloquer Pro · {price}/an",
    later: "Plus tard",
    noProfile: "Ajoutez d'abord un site web : Business Pro appartient au profil public d'un site web.",
  },
  invite: {
    modalTitle: "Invitez vos amis sur RepGet Network",
    heroTitle: "Grandissons ensemble.",
    heroBody: "Partagez votre lien d'invitation avec des personnes à qui le Réseau sera utile.",
    rewardSub: "Pour chaque parrainage actif, éligible et validé.",
    copyLink: "Copier le lien",
    copied: "Lien copié",
    done: "Terminé",
    subject: "Rejoignez-moi sur RepGet Network",
    button: "Inviter des amis",
    viewCredits: "Voir les crédits",
  },
  visibility: {
    title: "Votre visibilité",
    viewAnalytics: "Voir les statistiques",
    views: "Vues du profil",
    clicks: "Clics vers le site",
    followers: "Abonnés",
    strength: "Force du profil",
    boost: "Booster la visibilité",
    free: "Gratuit",
    pro: "Pro",
  },
  ranking: {
    title: "Votre marque dans le classement",
    kicker: "RÉPUTATION CUMULÉE",
    score: "Réputation gagnée",
    offerTitle: "Activez le lien dofollow - gratuit avec le badge",
    offerSub: "ou {price} sans le badge",
    explore: "Explorer personnes et entreprises",
  },
  rail: { seeAll: "Tout voir", upvotesTitle: "Votes reçus sur les publications" },
  policy: {
    note: "Règles de la communauté",
    title: "Règles de la communauté et des liens",
    heading: "Une participation utile, une confiance réelle.",
    paragraphs: [
      "Publiez du contenu pertinent, évitez l'usurpation d'identité et le spam, respectez les autres membres et signalez les promotions payantes.",
      "Les liens générés par les utilisateurs sont qualifiés en nofollow/ugc. Les emplacements sponsorisés doivent utiliser l'attribut sponsored. La vérification du domaine confirme la propriété, pas une recommandation éditoriale ni un droit à un backlink suivi.",
      "Tout membre peut signaler une publication ; l'équipe RepGet l'examine et retire le spam, les usurpations et les contenus contraires à ces règles.",
    ],
  },
  trending: {
    metaTitle: "Tendances | RepGet Network",
    metaDescription: "Les conversations, lancements et idées qui retiennent l'attention sur RepGet Network, par sujet.",
    title: "Tendances",
    crumb: "Réseau / Découvrir",
    desc: "Les conversations, lancements et idées qui retiennent l'attention sur le Réseau.",
    topics: "Explorer les sujets",
    clear: "Retirer le sujet",
    all: "Tous les sujets",
    top: "Discussions en tête",
    ranked: "Classé par votes",
    emptyTitle: "Rien sur ce sujet pour l'instant",
    emptyBody: "Lancez une conversation et faites vivre ce sujet.",
    create: "Créer une publication",
  },
  notifications: {
    follow: "Un nouvel abonné",
    followText: "{name} suit désormais {profile}.",
    welcome: "Bienvenue sur RepGet Network",
    welcomeText: "Votre profil public est en ligne. Complétez-le pour qu'on vous trouve.",
    proActivated: "Bienvenue dans Business Pro",
    proActivatedText: "Vos outils de profil avancés sont désormais disponibles.",
    campaign: "Campagne créée",
    campaignText: "{offer} est active.",
    campaignReview: "{offer} est en attente de validation éditoriale.",
    weekly: "Votre rapport de visibilité hebdomadaire",
    weeklyText: "Votre profil a enregistré {views} vues et {clicks} clics vers votre site cette semaine.",
    feedback: "Nouvel avis sur votre profil",
    feedbackText: "{name} a laissé un avis sur {profile}.",
    collabRequest: "Demande de collaboration",
    collabRequestText: "{name} vous demande de confirmer la collaboration : {title}.",
    collabConfirmed: "Collaboration confirmée",
    collabConfirmedText: "{name} a confirmé la collaboration : {title}. Rédigez votre avis pour la finaliser.",
    weeklyAward: "Contributeur de la semaine",
    weeklyAwardText: "L'équipe RepGet a nommé {profile} Contributeur de la semaine : +{amount} de réputation.",
  },
  messages: { plan: "Offre {plan}", free: "Gratuite", pro: "Pro" },
};

const it: ShellCopy = {
  menu: {
    search: "Cerca nel Network",
    searchPlaceholder: "Cerchi persone, aziende o post",
    people: "Persone e aziende",
    posts: "Post",
    noResults: "Nessun risultato. Provi un'altra ricerca.",
    accountMenu: "Menu dell'account",
    myProfile: "Il mio profilo",
    editProfile: "Modifica il mio profilo",
    credits: "Crediti e inviti",
    myReputation: "La mia reputazione",
    lightMode: "Modalità chiara",
    darkMode: "Modalità scura",
    verified: "Sito web verificato",
  },
  mobile: { label: "Navigazione del Network", feed: "Feed", explore: "Esplora", create: "Crea", reputation: "Reputazione", profile: "Profilo" },
  backToTop: "Torna su",
  join: {
    title: "Entri in RepGet Network",
    body: "Entri gratis nel Network. Crei il Suo profilo pubblico, scopra opportunità e costruisca la Sua reputazione.",
    create: "Crea un account gratuito",
    signIn: "Accedi",
  },
  pro: {
    kicker: "BUSINESS PRO",
    kickerActive: "BUSINESS PRO ATTIVO",
    kickerReward: "BUSINESS PRO IN PREMIO",
    headingFree: "Dia alla Sua attività un palcoscenico più grande.",
    headingPro: "Valorizzi al massimo la Sua presenza.",
    bodyFree: "Più conversazioni. Più dati. Più modi per crescere.",
    bodyPro: "I Suoi strumenti avanzati sono sbloccati.",
    benefits: ["30 messaggi al giorno", "Statistiche di visibilità avanzate", "Network senza pubblicità"],
    unlock: "Sblocchi Business Pro",
    manage: "Gestisca il piano",
    from: "Da {month}/mese, fatturato {year} all'anno",
    annual: "Piano annuale",
    monthly: "Piano mensile",
    included: "Incluso nel Suo piano RepGet",
    team: "Profilo del team RepGet",
    reward: "Accesso gratuito in premio · {days} giorni rimasti · Nessun rinnovo",
  },
  proModal: {
    title: "Sblocchi Business Pro",
    badge: "REPGET BUSINESS PRO",
    line1: "Costruisca la Sua rete.",
    line2: "Faccia crescere la Sua attività.",
    intro: "Più modi per entrare in contatto e capire la Sua visibilità, in un'unica iscrizione.",
    benefits: [
      { title: "Più conversazioni", desc: "Invii fino a 30 messaggi diretti al giorno." },
      { title: "Statistiche avanzate", desc: "Scopra come rendono il Suo profilo e i Suoi contenuti." },
      { title: "Esporti i Suoi dati", desc: "Scarichi i report di visibilità in CSV." },
      { title: "Crediti di benvenuto", desc: "Riceva {credits} crediti promozionali ogni mese." },
      { title: "Navigazione senza pubblicità", desc: "Si concentri sulle conversazioni senza annunci di terzi." },
      { title: "Più opzioni per il profilo", desc: "Offra ai visitatori più modi per contattarLa." },
    ],
    note: "I tre servizi in evidenza restano un acquisto unico a parte da {price}. La reputazione guadagnata è indipendente dal Suo piano.",
    chooseKicker: "IL SUO PROSSIMO PASSO",
    chooseTitle: "Scelga il Suo piano",
    eur: "Tutti i prezzi in EUR.",
    choose: "Scelga il periodo di fatturazione",
    monthly: "Mensile",
    monthlySub: "{price} fatturati ogni mese",
    yearly: "Annuale",
    save: "Risparmia il {percent}%",
    yearlySub: "{price} fatturati una volta l'anno",
    yearSave: "Risparmia {amount} all'anno",
    perMonth: "/mese",
    billingMonthly: "{price} fatturati ogni mese. Abbonamento ricorrente, può annullare il prossimo rinnovo quando vuole.",
    billingAnnual: "{price} fatturati ogni anno. Abbonamento ricorrente, può annullare il prossimo rinnovo quando vuole.",
    payMonthly: "Sblocchi Pro · {price}/mese",
    payAnnual: "Sblocchi Pro · {price}/anno",
    later: "Forse più tardi",
    noProfile: "Aggiunga prima un sito web: Business Pro appartiene al profilo pubblico di un sito.",
  },
  invite: {
    modalTitle: "Inviti i Suoi amici su RepGet Network",
    heroTitle: "Cresciamo insieme.",
    heroBody: "Condivida il Suo link di invito con chi può trarre vantaggio dal Network.",
    rewardSub: "Per ogni invito attivo, idoneo e convalidato.",
    copyLink: "Copia link",
    copied: "Link copiato",
    done: "Fatto",
    subject: "Si unisca a me su RepGet Network",
    button: "Invita amici",
    viewCredits: "Vedi crediti",
  },
  visibility: {
    title: "La Sua visibilità",
    viewAnalytics: "Vedi statistiche",
    views: "Visite al profilo",
    clicks: "Clic al sito",
    followers: "Follower",
    strength: "Completezza del profilo",
    boost: "Aumenti la visibilità",
    free: "Gratis",
    pro: "Pro",
  },
  ranking: {
    title: "Il Suo brand in classifica",
    kicker: "REPUTAZIONE TOTALE",
    score: "Reputazione guadagnata",
    offerTitle: "Attivi il link dofollow - gratis con il badge",
    offerSub: "o {price} senza il badge",
    explore: "Esplora persone e aziende",
  },
  rail: { seeAll: "Vedi tutto", upvotesTitle: "Voti ricevuti sui post" },
  policy: {
    note: "Linee guida della community",
    title: "Regole della community e dei link",
    heading: "Partecipazione utile, fiducia autentica.",
    paragraphs: [
      "Pubblichi contenuti pertinenti, eviti impersonificazioni e spam, rispetti gli altri membri e dichiari le promozioni a pagamento.",
      "I link inseriti dagli utenti sono qualificati come nofollow/ugc. I posizionamenti sponsorizzati devono usare l'attributo sponsored. La verifica del dominio conferma la proprietà, non un'approvazione editoriale né il diritto a un backlink follow.",
      "Ogni membro può segnalare un post; il team RepGet lo esamina e rimuove spam, impersonificazioni e contenuti che violano queste regole.",
    ],
  },
  trending: {
    metaTitle: "Di tendenza | RepGet Network",
    metaDescription: "Le conversazioni, i lanci e le idee che attirano più attenzione su RepGet Network, per argomento.",
    title: "Di tendenza",
    crumb: "Network / Scopri",
    desc: "Le conversazioni, i lanci e le idee che attirano più attenzione nel Network.",
    topics: "Esplora gli argomenti",
    clear: "Rimuovi argomento",
    all: "Tutti gli argomenti",
    top: "Discussioni più votate",
    ranked: "In ordine di voti",
    emptyTitle: "Ancora niente su questo argomento",
    emptyBody: "Avvii una conversazione e dia vita a questo argomento.",
    create: "Crei un post",
  },
  notifications: {
    follow: "Un nuovo follower",
    followText: "{name} ha iniziato a seguire {profile}.",
    welcome: "Benvenuto in RepGet Network",
    welcomeText: "Il Suo profilo pubblico è online. Lo completi per farsi trovare.",
    proActivated: "Benvenuto in Business Pro",
    proActivatedText: "Gli strumenti avanzati del profilo sono ora disponibili.",
    campaign: "Campagna creata",
    campaignText: "{offer} è attiva.",
    campaignReview: "{offer} è in attesa di revisione editoriale.",
    weekly: "Il Suo report settimanale di visibilità",
    weeklyText: "Questa settimana il Suo profilo ha registrato {views} visite e {clicks} clic al sito.",
    feedback: "Nuovo feedback sul Suo profilo",
    feedbackText: "{name} ha lasciato un feedback su {profile}.",
    collabRequest: "Richiesta di collaborazione",
    collabRequestText: "{name} Le chiede di confermare la collaborazione: {title}.",
    collabConfirmed: "Collaborazione confermata",
    collabConfirmedText: "{name} ha confermato la collaborazione: {title}. Scriva la Sua recensione per completarla.",
    weeklyAward: "Collaboratore della settimana",
    weeklyAwardText: "Il team RepGet ha nominato {profile} Collaboratore della settimana: +{amount} di reputazione.",
  },
  messages: { plan: "Piano {plan}", free: "Gratis", pro: "Pro" },
};

const de: ShellCopy = {
  menu: {
    search: "Netzwerk durchsuchen",
    searchPlaceholder: "Personen, Unternehmen oder Beiträge suchen",
    people: "Personen & Unternehmen",
    posts: "Beiträge",
    noResults: "Keine Ergebnisse. Versuchen Sie eine andere Suche.",
    accountMenu: "Kontomenü",
    myProfile: "Mein Profil",
    editProfile: "Mein Profil bearbeiten",
    credits: "Credits & Empfehlungen",
    myReputation: "Meine Reputation",
    lightMode: "Heller Modus",
    darkMode: "Dunkler Modus",
    verified: "Verifizierte Website",
  },
  mobile: { label: "Network-Navigation", feed: "Feed", explore: "Entdecken", create: "Erstellen", reputation: "Reputation", profile: "Profil" },
  backToTop: "Nach oben",
  join: {
    title: "RepGet Network beitreten",
    body: "Treten Sie dem Network kostenlos bei. Erstellen Sie Ihr öffentliches Profil, entdecken Sie Chancen und bauen Sie Ihre Reputation auf.",
    create: "Kostenloses Konto erstellen",
    signIn: "Anmelden",
  },
  pro: {
    kicker: "BUSINESS PRO",
    kickerActive: "BUSINESS PRO AKTIV",
    kickerReward: "BUSINESS PRO ALS BELOHNUNG",
    headingFree: "Geben Sie Ihrem Unternehmen eine größere Bühne.",
    headingPro: "Holen Sie mehr aus Ihrer Präsenz heraus.",
    bodyFree: "Mehr Gespräche. Mehr Einblicke. Mehr Wege zu wachsen.",
    bodyPro: "Ihre erweiterten Werkzeuge sind freigeschaltet.",
    benefits: ["30 Nachrichten pro Tag", "Erweiterte Sichtbarkeitsanalysen", "Network ohne Werbung"],
    unlock: "Business Pro freischalten",
    manage: "Tarif verwalten",
    from: "Ab {month}/Monat, {year} jährlich abgerechnet",
    annual: "Jahrestarif",
    monthly: "Monatstarif",
    included: "In Ihrem RepGet-Tarif enthalten",
    team: "Profil des RepGet-Teams",
    reward: "Kostenloser Zugang als Belohnung · noch {days} Tage · Keine Verlängerung",
  },
  proModal: {
    title: "Business Pro freischalten",
    badge: "REPGET BUSINESS PRO",
    line1: "Bauen Sie Ihr Netzwerk auf.",
    line2: "Lassen Sie Ihr Unternehmen wachsen.",
    intro: "Mehr Möglichkeiten, sich zu vernetzen und Ihre Sichtbarkeit zu verstehen, in einer Mitgliedschaft.",
    benefits: [
      { title: "Mehr Gespräche", desc: "Senden Sie bis zu 30 Direktnachrichten pro Tag." },
      { title: "Erweiterte Analysen", desc: "Verstehen Sie, wie Ihr Profil und Ihre Inhalte abschneiden." },
      { title: "Exportieren Sie Ihre Daten", desc: "Laden Sie Sichtbarkeitsberichte als CSV herunter." },
      { title: "Willkommens-Credits", desc: "Erhalten Sie jeden Monat {credits} Werbe-Credits." },
      { title: "Werbefrei surfen", desc: "Konzentrieren Sie sich auf Gespräche ohne Werbung von Dritten." },
      { title: "Mehr Profiloptionen", desc: "Geben Sie Besuchern mehr Wege, Sie zu kontaktieren." },
    ],
    note: "Die drei hervorgehobenen Leistungen bleiben ein separater Einmalkauf für {price}. Verdiente Reputation ist unabhängig von Ihrem Tarif.",
    chooseKicker: "IHR NÄCHSTER SCHRITT",
    chooseTitle: "Wählen Sie Ihren Tarif",
    eur: "Alle Preise in EUR.",
    choose: "Abrechnungszeitraum wählen",
    monthly: "Monatlich",
    monthlySub: "{price} jeden Monat abgerechnet",
    yearly: "Jährlich",
    save: "{percent} % sparen",
    yearlySub: "{price} einmal im Jahr abgerechnet",
    yearSave: "{amount} pro Jahr sparen",
    perMonth: "/Monat",
    billingMonthly: "{price} monatlich abgerechnet. Wiederkehrendes Abo, die nächste Verlängerung jederzeit kündbar.",
    billingAnnual: "{price} jährlich abgerechnet. Wiederkehrendes Abo, die nächste Verlängerung jederzeit kündbar.",
    payMonthly: "Pro freischalten · {price}/Monat",
    payAnnual: "Pro freischalten · {price}/Jahr",
    later: "Vielleicht später",
    noProfile: "Fügen Sie zuerst eine Website hinzu: Business Pro gehört zum öffentlichen Profil einer Website.",
  },
  invite: {
    modalTitle: "Laden Sie Freunde zu RepGet Network ein",
    heroTitle: "Gemeinsam wachsen.",
    heroBody: "Teilen Sie Ihren Einladungslink mit Menschen, denen das Network etwas bringt.",
    rewardSub: "Für jede berechtigte, bestätigte aktive Empfehlung.",
    copyLink: "Link kopieren",
    copied: "Link kopiert",
    done: "Fertig",
    subject: "Treten Sie mit mir RepGet Network bei",
    button: "Freunde einladen",
    viewCredits: "Credits ansehen",
  },
  visibility: {
    title: "Ihre Sichtbarkeit",
    viewAnalytics: "Analysen ansehen",
    views: "Profilaufrufe",
    clicks: "Website-Klicks",
    followers: "Follower",
    strength: "Profilstärke",
    boost: "Sichtbarkeit steigern",
    free: "Free",
    pro: "Pro",
  },
  ranking: {
    title: "Ihre Marke im Ranking",
    kicker: "REPUTATION GESAMT",
    score: "Verdiente Reputation",
    offerTitle: "Dofollow-Link aktivieren - kostenlos mit dem Badge",
    offerSub: "oder {price} ohne Badge",
    explore: "Personen & Unternehmen entdecken",
  },
  rail: { seeAll: "Alle ansehen", upvotesTitle: "Erhaltene Upvotes auf Beiträge" },
  policy: {
    note: "Community-Richtlinien",
    title: "Community- und Link-Richtlinien",
    heading: "Nützliche Beteiligung, echtes Vertrauen.",
    paragraphs: [
      "Veröffentlichen Sie relevante Inhalte, vermeiden Sie Identitätstäuschung und Spam, respektieren Sie andere Mitglieder und kennzeichnen Sie bezahlte Werbung.",
      "Von Nutzern erstellte Website-Links werden mit nofollow/ugc ausgezeichnet. Gesponserte Platzierungen sollten das Attribut sponsored verwenden. Die Domain-Verifizierung bestätigt den Besitz, keine redaktionelle Empfehlung und keinen Anspruch auf einen Follow-Backlink.",
      "Jedes Mitglied kann einen Beitrag melden; das RepGet-Team prüft ihn und entfernt Spam, Identitätstäuschung und Inhalte, die gegen diese Regeln verstoßen.",
    ],
  },
  trending: {
    metaTitle: "Trends | RepGet Network",
    metaDescription: "Die Gespräche, Launches und Ideen, die auf RepGet Network gerade Aufmerksamkeit bekommen, nach Thema.",
    title: "Trends",
    crumb: "Network / Entdecken",
    desc: "Die Gespräche, Launches und Ideen, die im Network gerade Aufmerksamkeit bekommen.",
    topics: "Themen entdecken",
    clear: "Thema entfernen",
    all: "Alle Themen",
    top: "Top-Diskussionen",
    ranked: "Nach Upvotes sortiert",
    emptyTitle: "Noch nichts zu diesem Thema",
    emptyBody: "Starten Sie ein Gespräch und bringen Sie dieses Thema zum Leben.",
    create: "Beitrag erstellen",
  },
  notifications: {
    follow: "Ein neuer Follower",
    followText: "{name} folgt jetzt {profile}.",
    welcome: "Willkommen bei RepGet Network",
    welcomeText: "Ihr öffentliches Profil ist online. Vervollständigen Sie es, damit man Sie findet.",
    proActivated: "Willkommen bei Business Pro",
    proActivatedText: "Ihre erweiterten Profilwerkzeuge sind jetzt verfügbar.",
    campaign: "Kampagne erstellt",
    campaignText: "{offer} ist aktiv.",
    campaignReview: "{offer} wartet auf die redaktionelle Prüfung.",
    weekly: "Ihr wöchentlicher Sichtbarkeitsbericht",
    weeklyText: "Ihr Profil hatte diese Woche {views} Aufrufe und {clicks} Website-Klicks.",
    feedback: "Neues Feedback zu Ihrem Profil",
    feedbackText: "{name} hat Feedback zu {profile} hinterlassen.",
    collabRequest: "Anfrage zur Zusammenarbeit",
    collabRequestText: "{name} bittet Sie, die Zusammenarbeit zu bestätigen: {title}.",
    collabConfirmed: "Zusammenarbeit bestätigt",
    collabConfirmedText: "{name} hat die Zusammenarbeit bestätigt: {title}. Schreiben Sie Ihre Bewertung, um sie abzuschließen.",
    weeklyAward: "Mitwirkender der Woche",
    weeklyAwardText: "Das RepGet-Team hat {profile} zum Mitwirkenden der Woche ernannt: +{amount} Reputation.",
  },
  messages: { plan: "Tarif {plan}", free: "Free", pro: "Pro" },
};

const ro: ShellCopy = {
  menu: {
    search: "Căutați în Rețea",
    searchPlaceholder: "Căutați persoane, afaceri sau postări",
    people: "Persoane și afaceri",
    posts: "Postări",
    noResults: "Niciun rezultat. Încercați altă căutare.",
    accountMenu: "Meniul contului",
    myProfile: "Profilul meu",
    editProfile: "Editați profilul",
    credits: "Credite și recomandări",
    myReputation: "Reputația mea",
    lightMode: "Mod luminos",
    darkMode: "Mod întunecat",
    verified: "Site web verificat",
  },
  mobile: { label: "Navigare Network", feed: "Flux", explore: "Explorați", create: "Creați", reputation: "Reputație", profile: "Profil" },
  backToTop: "Înapoi sus",
  join: {
    title: "Alăturați-vă RepGet Network",
    body: "Alăturați-vă gratuit Network-ului. Creați-vă profilul public, descoperiți oportunități și construiți-vă reputația.",
    create: "Creează un cont gratuit",
    signIn: "Autentificați-vă",
  },
  pro: {
    kicker: "BUSINESS PRO",
    kickerActive: "BUSINESS PRO ACTIV",
    kickerReward: "BUSINESS PRO RECOMPENSĂ",
    headingFree: "Oferiți afacerii dumneavoastră o scenă mai mare.",
    headingPro: "Profitați mai mult de prezența dumneavoastră.",
    bodyFree: "Mai multe conversații. Mai multe informații. Mai multe moduri de a crește.",
    bodyPro: "Instrumentele avansate sunt deblocate.",
    benefits: ["30 de mesaje pe zi", "Statistici avansate de vizibilitate", "Network fără reclame"],
    unlock: "Deblocați Business Pro",
    manage: "Gestionați planul",
    from: "De la {month}/lună, facturat {year} anual",
    annual: "Plan anual",
    monthly: "Plan lunar",
    included: "Inclus în planul dumneavoastră RepGet",
    team: "Profilul echipei RepGet",
    reward: "Acces gratuit ca recompensă · {days} zile rămase · Fără reînnoire",
  },
  proModal: {
    title: "Deblocați Business Pro",
    badge: "REPGET BUSINESS PRO",
    line1: "Construiți-vă rețeaua.",
    line2: "Dezvoltați-vă afacerea.",
    intro: "Mai multe moduri de a vă conecta și de a vă înțelege vizibilitatea, într-un singur abonament.",
    benefits: [
      { title: "Mai multe conversații", desc: "Trimiteți până la 30 de mesaje directe pe zi." },
      { title: "Statistici avansate", desc: "Înțelegeți cum performează profilul și conținutul dumneavoastră." },
      { title: "Exportați-vă datele", desc: "Descărcați rapoartele de vizibilitate în CSV." },
      { title: "Credite de bun venit", desc: "Primiți {credits} credite promoționale în fiecare lună." },
      { title: "Navigare fără reclame", desc: "Concentrați-vă pe conversații, fără reclame de la terți." },
      { title: "Mai multe opțiuni de profil", desc: "Oferiți vizitatorilor mai multe moduri de a vă contacta." },
    ],
    note: "Cele trei servicii evidențiate rămân o achiziție unică separată de {price}. Reputația câștigată rămâne independentă de planul dumneavoastră.",
    chooseKicker: "URMĂTORUL PAS",
    chooseTitle: "Alegeți-vă planul",
    eur: "Toate prețurile sunt în EUR.",
    choose: "Alegeți perioada de facturare",
    monthly: "Lunar",
    monthlySub: "{price} facturați în fiecare lună",
    yearly: "Anual",
    save: "Economisiți {percent}%",
    yearlySub: "{price} facturați o dată pe an",
    yearSave: "Economisiți {amount} pe an",
    perMonth: "/lună",
    billingMonthly: "{price} facturați lunar. Abonament recurent, puteți anula oricând următoarea reînnoire.",
    billingAnnual: "{price} facturați anual. Abonament recurent, puteți anula oricând următoarea reînnoire.",
    payMonthly: "Deblocați Pro · {price}/lună",
    payAnnual: "Deblocați Pro · {price}/an",
    later: "Poate mai târziu",
    noProfile: "Adăugați mai întâi un site web: Business Pro aparține profilului public al unui site.",
  },
  invite: {
    modalTitle: "Invitați-vă prietenii în RepGet Network",
    heroTitle: "Să creștem împreună.",
    heroBody: "Distribuiți linkul de invitație persoanelor cărora le-ar folosi Network-ul.",
    rewardSub: "Pentru fiecare recomandare activă, eligibilă și validată.",
    copyLink: "Copiați linkul",
    copied: "Link copiat",
    done: "Gata",
    subject: "Alăturați-vă mie în RepGet Network",
    button: "Invitați prieteni",
    viewCredits: "Vedeți creditele",
  },
  visibility: {
    title: "Vizibilitatea dumneavoastră",
    viewAnalytics: "Vedeți statisticile",
    views: "Vizualizări profil",
    clicks: "Clicuri spre site",
    followers: "Urmăritori",
    strength: "Puterea profilului",
    boost: "Creșteți vizibilitatea",
    free: "Gratuit",
    pro: "Pro",
  },
  ranking: {
    title: "Brandul dumneavoastră în clasament",
    kicker: "REPUTAȚIE TOTALĂ",
    score: "Reputație câștigată",
    offerTitle: "Activați linkul dofollow - gratuit cu insigna",
    offerSub: "sau {price} fără insignă",
    explore: "Explorați persoane și afaceri",
  },
  rail: { seeAll: "Vedeți tot", upvotesTitle: "Voturi primite la postări" },
  policy: {
    note: "Regulile comunității",
    title: "Politica comunității și a linkurilor",
    heading: "Participare utilă, încredere reală.",
    paragraphs: [
      "Publicați conținut relevant, evitați uzurparea identității și spamul, respectați ceilalți membri și menționați promovările plătite.",
      "Linkurile adăugate de utilizatori sunt marcate nofollow/ugc. Plasările sponsorizate trebuie să folosească atributul sponsored. Verificarea domeniului confirmă proprietatea, nu o recomandare editorială sau dreptul la un backlink follow.",
      "Orice membru poate raporta o postare; echipa RepGet o analizează și elimină spamul, uzurpările de identitate și conținutul care încalcă aceste reguli.",
    ],
  },
  trending: {
    metaTitle: "În tendințe | RepGet Network",
    metaDescription: "Conversațiile, lansările și ideile care atrag atenția în RepGet Network, pe subiecte.",
    title: "În tendințe",
    crumb: "Network / Descoperă",
    desc: "Conversațiile, lansările și ideile care atrag atenția în Network.",
    topics: "Explorați subiectele",
    clear: "Ștergeți subiectul",
    all: "Toate subiectele",
    top: "Discuții de top",
    ranked: "Ordonate după voturi",
    emptyTitle: "Încă nimic la acest subiect",
    emptyBody: "Porniți o conversație și dați viață acestui subiect.",
    create: "Creați o postare",
  },
  notifications: {
    follow: "Un urmăritor nou",
    followText: "{name} a început să urmărească {profile}.",
    welcome: "Bun venit în RepGet Network",
    welcomeText: "Profilul dumneavoastră public este online. Completați-l ca să fiți găsit.",
    proActivated: "Bun venit în Business Pro",
    proActivatedText: "Instrumentele avansate ale profilului sunt acum disponibile.",
    campaign: "Campanie creată",
    campaignText: "{offer} este activă.",
    campaignReview: "{offer} așteaptă revizuirea editorială.",
    weekly: "Raportul săptămânal de vizibilitate",
    weeklyText: "Profilul dumneavoastră a înregistrat {views} vizualizări și {clicks} clicuri spre site săptămâna aceasta.",
    feedback: "Feedback nou pe profilul dumneavoastră",
    feedbackText: "{name} a lăsat un feedback pe {profile}.",
    collabRequest: "Cerere de colaborare",
    collabRequestText: "{name} vă roagă să confirmați colaborarea: {title}.",
    collabConfirmed: "Colaborare confirmată",
    collabConfirmedText: "{name} a confirmat colaborarea: {title}. Scrieți recenzia pentru a o finaliza.",
    weeklyAward: "Contributorul săptămânii",
    weeklyAwardText: "Echipa RepGet a numit {profile} Contributorul săptămânii: +{amount} reputație.",
  },
  messages: { plan: "Planul {plan}", free: "Gratuit", pro: "Pro" },
};

export const SHELL_COPY: Record<Locale, ShellCopy> = { en, es, fr, it, de, ro };
