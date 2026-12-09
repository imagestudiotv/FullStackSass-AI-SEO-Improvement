import type { Locale } from "@/lib/i18n/config";
import type { ImprovementFocus } from "@/lib/website-projects/workspace-shared";

/**
 * The public /website-improvements page and its funnel (Dec 8 ticket, the
 * client's repget-website-improvements-v3.html), in six languages. It
 * replaced the "We fix the errors for you" add-on. One credit wallet (never
 * "service credits"), one quote per project, and nothing is changed on a
 * website before the customer approves the scope. Site passwords are never
 * asked for: the team is added as a user instead (client, 2026-12-08).
 */
export type WebsiteImprovementsCopy = {
  metaTitle: string;
  metaDescription: string;
  hero: {
    eyebrow: string;
    title: string;
    titleEm: string;
    body: string;
    composerLabel: string;
    composerSub: string;
    free: string;
    addressPlaceholder: string;
    addressTag: string;
    suggestLabel: string;
    moreOptions: string;
    placeholder: string;
    private: string;
    submit: string;
    invalidAddress: string;
    captions: [[string, string], [string, string], [string, string]];
    trust: [string, string, string];
    scrollHint: string;
  };
  strip: [string, string, string, string, string];
  wizard: {
    eyebrow: string;
    title: string;
    body: string;
    steps: [string, string, string];
    badge: string;
    chosenDefault: string;
    formTitle: string;
    formBody: string;
    addressLabel: string;
    addressPlaceholder: string;
    detailsLabel: string;
    detailsPlaceholder: string;
    note: string;
    submit: string;
    asideTitle: string;
    asideBody: string;
    asideItems: [string, string, string];
  };
  focus: Record<ImprovementFocus, { title: string; desc: string; short: string; goal: string; tasks: [string, string, string] }>;
  /** Words drawn inside the focus cards' artwork. */
  art: {
    performance: string;
    technical: string;
    experienceDesktop: [string, string];
    experiencePhone: string;
    seoQuery: string;
    seoTitle: [string, string];
    seoCaption: string;
    conversion: [string, string, string, string];
    functionality: string;
    functionalityCaption: string;
    review: string;
  };
  showcase: {
    eyebrow: string;
    title: string;
    titleBr: string;
    body: string;
    cta: string;
    project: string;
    private: string;
    status: string;
    clientMessage: string;
    teamMessage: string;
    proposalTitle: string;
    proposalSub: string;
    updateTitle: string;
    updateBody: string;
  };
  launch: {
    eyebrow: string;
    title: string;
    titleEm: string;
    body: string;
    experience: { index: string; title: string; titleBr: string; body: string; cta: string };
    compare: {
      label: string;
      before: string;
      beforeTitle: string;
      beforeLink: string;
      after: string;
      afterBrand: string;
      afterKicker: string;
      afterTitle: string;
      afterLink: string;
      disclaimer: string;
    };
    foundation: { index: string; title: string; body: string; console: string; process: string; steps: [[string, string], [string, string], [string, string], [string, string]] };
    next: { index: string; title: string; body: string; core: string; coreSub: string; nodes: [string, string, string] };
    bottomNote: string;
    bottomCta: string;
  };
  faq: { eyebrow: string; title: string; titleBr: string; body: string; contact: string; items: { q: string; a: string }[] };
  closing: {
    eyebrow: string;
    title: string;
    titleEm: string;
    body: string;
    emailLabel: string;
    placeholder: string;
    submit: string;
    note: string;
    needAddress: string;
  };
  build: {
    back: string;
    eyebrow: string;
    title: string;
    titleBr: string;
    subtitle: string;
    reminder: string;
    labels: [string, string, string, string];
    titles: [string, string, string, string];
    heads: [string, string, string, string];
    desc: [string, string, string, string];
    logs: [string, string, string, string];
    results: [string, string, string];
    nextStep: string;
    complete: string;
    status: string;
    stageLabel: string;
    ready: string;
    statusReady: string;
    save: string;
    editorLive: string;
    planLabel: string;
    reviewPending: string;
    toVerify: string;
    toReview: string;
    disclaimer: string;
    defaultWebsite: string;
  };
  register: {
    kicker: string;
    label: string;
    title: string;
    titleEm: string;
    body: string;
    artLabel: string;
    artLeft: string;
    artRight: string;
    revealType: string;
    revealFocus: string;
    note: string;
    ready: string;
    formTitle: string;
    formBody: string;
    projectName: string;
    projectPlaceholder: string;
    trust: string;
    headTitle: string;
    headSubtitle: string;
  };
  /** The first message of the project: "Website: {domain}", "Focus: {focus}", and the default request. */
  brief: { website: string; focus: string; page: string; fallback: string };
  /** The review plan the team receives (concept-templates.ts reviewPlanHtml). */
  plan: {
    kicker: string;
    title: string;
    request: string;
    noDetails: string;
    checks: string;
    next: string;
    nextBody: string;
    pending: string;
    pendingBody: string;
  };
};

const en: WebsiteImprovementsCopy = {
  metaTitle: "Website improvements by a real team",
  metaDescription:
    "Keep your website and make it work better. Tell us what needs attention, get a review plan and a proposal, and approve every change first.",
  hero: {
    eyebrow: "RepGet Website Improvements",
    title: "Fix what is broken.",
    titleEm: "Improve what matters.",
    body: "Your website can do more. From technical fixes to a better experience, get a clear plan and a real team to make the changes that matter.",
    composerLabel: "Let's make your website better.",
    composerSub: "Enter your existing website. Choose what needs attention.",
    free: "Free to start",
    addressPlaceholder: "yourwebsite.com",
    addressTag: "YOUR WEBSITE",
    suggestLabel: "What would you like to improve?",
    moreOptions: "More options",
    placeholder: "Anything specific? For example, my website is slow and the contact form isn't working. (Optional)",
    private: "No changes without your approval",
    submit: "Improve my website",
    invalidAddress: "Enter a valid website address, e.g. yourwebsite.com",
    captions: [
      ["Keep your website.", "Make it work better."],
      ["Tell us what needs attention.", "We will help define the right scope."],
      ["Request your review plan.", "No payment or automatic changes."],
    ],
    trust: ["Free to start", "Real designers & developers", "No credit card required"],
    scrollHint: "Explore what we can fix",
  },
  strip: ["Design & usability", "Technical repairs", "Speed & mobile", "Search visibility", "Direct collaboration"],
  wizard: {
    eyebrow: "A BETTER WEBSITE STARTS HERE",
    title: "What needs to work better?",
    body: "Choose an area to focus on. Not sure what is wrong? We can review the bigger picture together.",
    steps: ["Your website", "Improvement priorities", "Your project"],
    badge: "No obligation",
    chosenDefault: "Your priorities",
    formTitle: "Tell us what needs attention.",
    formBody: "We'll prepare a review plan for your existing website and help define the right scope.",
    addressLabel: "Existing website address",
    addressPlaceholder: "yourwebsite.com",
    detailsLabel: "Anything specific?",
    detailsPlaceholder: "Describe the issue, share a page address or tell us what you'd like to achieve.",
    note: "Free request. No changes without your approval.",
    submit: "Prepare my improvement plan",
    asideTitle: "Keep what works. Fix what doesn't.",
    asideBody: "We start with a review, define the scope together and only make agreed changes.",
    asideItems: ["Prioritized review checklist", "Personalized proposal", "Direct access to your team"],
  },
  focus: {
    performance: {
      title: "Speed & performance",
      desc: "Improve loading times and make pages feel faster.",
      short: "Slow website",
      goal: "Faster, smoother page loads",
      tasks: ["Loading and Core Web Vitals", "Image and asset optimization", "Caching and render performance"],
    },
    technical: {
      title: "Technical fixes",
      desc: "Investigate broken links, errors and malfunctioning pages.",
      short: "Fix errors",
      goal: "A more reliable website",
      tasks: ["Broken links and error pages", "Console and server errors", "Forms and key interactions"],
    },
    experience: {
      title: "Design & mobile UX",
      desc: "Refine layouts, mobile usability and visual consistency.",
      short: "Improve design",
      goal: "A stronger user experience",
      tasks: ["Responsive layouts and navigation", "Visual consistency and readability", "Accessibility and interaction checks"],
    },
    seo: {
      title: "SEO & visibility",
      desc: "Improve the technical foundations for search discovery.",
      short: "Improve SEO",
      goal: "Stronger search foundations",
      tasks: ["Indexability and crawl settings", "Page titles and metadata", "Structure and internal links"],
    },
    conversion: {
      title: "Conversion & enquiries",
      desc: "Reduce friction in the journey from visitor to customer.",
      short: "More enquiries",
      goal: "A clearer path to action",
      tasks: ["Calls to action and contact paths", "Enquiry forms and checkout friction", "Analytics and conversion tracking"],
    },
    functionality: {
      title: "Features & integrations",
      desc: "Add or repair forms, bookings, payments and integrations.",
      short: "Add a feature",
      goal: "The functionality your business needs",
      tasks: ["Required features and integrations", "Compatibility and implementation scope", "End-to-end functionality testing"],
    },
    review: {
      title: "General website review",
      desc: "Not sure? Let us help define the right improvements.",
      short: "Not sure yet",
      goal: "Find the right priorities",
      tasks: ["Technical and performance review", "User experience and search foundations", "Prioritized scope and proposal"],
    },
  },
  art: {
    performance: "Faster by design.",
    technical: "TECHNICAL REVIEW",
    experienceDesktop: ["Less friction.", "More clarity."],
    experiencePhone: "Made for mobile.",
    seoQuery: "your business",
    seoTitle: ["Make your website", "easier to discover."],
    seoCaption: "Search preview example",
    conversion: ["Discover", "Explore", "Trust", "Enquire"],
    functionality: "Everything connected.",
    functionalityCaption: "Forms · Booking · Integrations",
    review: "See the whole picture.",
  },
  showcase: {
    eyebrow: "A DIFFERENT WAY TO IMPROVE",
    title: "Not another automated report.",
    titleBr: "Your own expert team.",
    body: "A report tells you what might be wrong. Our team helps you investigate, agree on the fixes and put them into practice. Everything happens inside your private RepGet workspace.",
    cta: "Start an improvement project",
    project: "Your website project",
    private: "Private conversation",
    status: "In progress",
    clientMessage: "Our mobile pages are slow and customers say they can't submit the enquiry form.",
    teamMessage: "We've received your request. We'll review the affected pages and prepare a proposal for the fixes.",
    proposalTitle: "Improvement proposal",
    proposalSub: "Version 01 · Ready for review",
    updateTitle: "Project update",
    updateBody: "Scope approved. Next up: implementation.",
  },
  launch: {
    eyebrow: "LESS FRICTION. MORE OPPORTUNITY.",
    title: "Keep what works.",
    titleEm: "Elevate everything else.",
    body: "From a single broken feature to a more complete improvement project, focus your investment where it can make a difference.",
    experience: {
      index: "01 / THE EXPERIENCE",
      title: "Small changes.",
      titleBr: "Stronger experiences.",
      body: "Make it easier for people to discover your services, navigate your site and take the next step. A focused improvement can be more valuable than a complete rebuild.",
      cta: "Improve the experience",
    },
    compare: {
      label: "Illustrative before and after website layouts",
      before: "BEFORE / EXAMPLE",
      beforeTitle: "Welcome to our website",
      beforeLink: "Learn more",
      after: "AFTER / EXAMPLE",
      afterBrand: "STUDIO N.",
      afterKicker: "DESIGNED TO DO MORE",
      afterTitle: "Make a better first impression.",
      afterLink: "Get in touch ↗",
      disclaimer: "Illustrative design direction, not a measured result.",
    },
    foundation: {
      index: "02 / THE FOUNDATION",
      title: "Better behind the scenes.",
      body: "Investigate broken features, slow pages and technical barriers. Agree on the fixes, then test the changes before release.",
      console: "Implementation workflow",
      process: "SAFE CHANGE PROCESS",
      steps: [
        ["Review affected pages", "Identify"],
        ["Apply approved fixes", "Implement"],
        ["Verify and test", "Validate"],
        ["Release with approval", "Deliver"],
      ],
    },
    next: {
      index: "03 / THE NEXT CHAPTER",
      title: "Better foundations. More room to grow.",
      body: "Connect an improved website to RepGet's content, backlink and visibility tools whenever you're ready. Your growth subscription stays optional.",
      core: "Your website",
      coreSub: "Improved foundation",
      nodes: ["Search", "AI visibility", "Social"],
    },
    bottomNote: "Clear scope before any changes",
    bottomCta: "Start improving your website",
  },
  faq: {
    eyebrow: "QUESTIONS, ANSWERED",
    title: "Everything you need",
    titleBr: "to know.",
    body: "Every website is different. We'll help define the right improvements before work begins.",
    contact: "Speak with our team",
    items: [
      { q: "Do I need to rebuild my website?", a: "No. This service is designed for existing websites. We keep what works and agree on the improvements you need." },
      {
        q: "What if I don't know what is wrong?",
        a: "Choose a general review and tell us what you want to achieve. We will discuss the relevant checks and prepare a personalized scope.",
      },
      {
        q: "Will you change my website automatically?",
        a: "No. Your request opens a private project. We agree the scope, access, pricing and approval process before making changes.",
      },
      {
        q: "Can you work on my existing platform?",
        a: "Tell us which platform you use, if you know it. We will review the technical requirements and confirm compatibility before you pay.",
      },
      {
        q: "How do you get access to my website?",
        a: "Never send passwords in the project conversation. When access is needed, add our team as a user on your website, and remove that user when the work is done.",
      },
      {
        q: "How do credits pay for improvements?",
        a: "Your proposal specifies the scope and the credits required, from the same credit balance you use across RepGet. Review the amount and any top-up required before confirming payment.",
      },
      { q: "How long do website improvements take?", a: "It depends on the issue, complexity, access and testing requirements. Your proposal outlines the timeline." },
      {
        q: "Do I need a RepGet growth subscription?",
        a: "No. You can request website improvements independently. Our growth tools are optional after the project.",
      },
    ],
  },
  closing: {
    eyebrow: "YOUR WEBSITE CAN DO MORE",
    title: "Your website deserves better.",
    titleEm: "Let's make it happen.",
    body: "Fix the problems holding your website back. Work directly with real designers and developers, one improvement at a time.",
    emailLabel: "Your email address",
    placeholder: "Enter your email address",
    submit: "Get started",
    note: "Start with your existing website. No payment required to request a proposal.",
    needAddress: "Email saved. Enter your existing website address.",
  },
  build: {
    back: "Back to your website",
    eyebrow: "YOUR WEBSITE IMPROVEMENT PLAN",
    title: "Your website has",
    titleBr: "room to do more.",
    subtitle: "We are organizing your request into an actionable review plan. Technical findings will be verified by the team before a proposal is sent.",
    reminder: "Your website & priorities",
    labels: ["Understand your request", "Define review priorities", "Prepare the improvement plan", "Open your workspace"],
    titles: ["Understanding your request", "Defining review priorities", "Preparing your improvement plan", "Ready for expert review"],
    heads: ["Every improvement starts with the right question.", "Focus on what matters.", "A clear plan for a better website.", "Your next step is a real conversation."],
    desc: [
      "We have your existing website address and requested focus.",
      "We are matching your priorities with the relevant checks.",
      "These are the areas our team will investigate and scope before making changes.",
      "Save your request and let our team prepare a personalized proposal.",
    ],
    logs: ["Organizing your website details...", "Selecting relevant review checks...", "Assembling your review checklist...", "Preparing your private workspace..."],
    results: ["Website", "Areas to review", "Next step"],
    nextStep: "Expert review & proposal",
    complete: "Prepared",
    status: "Preparing your review plan",
    stageLabel: "Preparing plan",
    ready: "Review plan ready",
    statusReady: "Your request is ready for our team",
    save: "Save my plan",
    editorLive: "PLAN PREPARATION",
    planLabel: "YOUR IMPROVEMENT PLAN",
    reviewPending: "Review pending",
    toVerify: "To be verified by the team",
    toReview: "To review",
    disclaimer: "This is a checklist based on your request, not a live audit. Our team will verify issues before quoting any work.",
    defaultWebsite: "Your website",
  },
  register: {
    kicker: "YOUR PROJECT IS READY TO BEGIN",
    label: "01 / IMPROVEMENT PROJECT",
    title: "Better starts",
    titleEm: "right here.",
    body: "Your priorities are ready for our team. Let's make your existing website work better.",
    artLabel: "A luminous website project icon, connected to design and development, representing a project ready for review.",
    artLeft: "Review plan prepared",
    artRight: "Private project",
    revealType: "YOUR WEBSITE",
    revealFocus: "IMPROVEMENT FOCUS",
    note: "Your website and review plan will be waiting for you.",
    ready: "Brief ready",
    formTitle: "Save your improvement plan.",
    formBody: "Open your private workspace and meet your website team.",
    projectName: "Business name",
    projectPlaceholder: "Your business name",
    trust: "Free to start. No payment needed.",
    headTitle: "Your improvement plan is ready.",
    headSubtitle: "Save your request and open a private conversation with your RepGet team.",
  },
  brief: {
    website: "Website: {domain}",
    focus: "Focus: {focus}",
    page: "Submitted page: {url}",
    fallback: "Please review my website for {focus}.",
  },
  plan: {
    kicker: "REPGET · WEBSITE IMPROVEMENTS",
    title: "Review plan for {domain}",
    request: "Client request",
    noDetails: "No additional details.",
    checks: "Checks to perform",
    next: "Next step",
    nextBody: "RepGet reviews the website and confirms the required work, access, scope and proposal. No changes without approval.",
    pending: "Review pending:",
    pendingBody: "this plan is based on the submitted request, not verified audit findings.",
  },
};

const es: WebsiteImprovementsCopy = {
  metaTitle: "Mejoras de sitios web con un equipo real",
  metaDescription:
    "Conserve su sitio web y haga que funcione mejor. Díganos qué necesita atención, reciba un plan y una propuesta, y apruebe cada cambio.",
  hero: {
    eyebrow: "RepGet Mejoras Web",
    title: "Corrija lo que falla.",
    titleEm: "Mejore lo que importa.",
    body: "Su sitio web puede dar mucho más. Desde correcciones técnicas hasta una mejor experiencia, obtenga un plan claro y un equipo real que haga los cambios que importan.",
    composerLabel: "Mejoremos su sitio web.",
    composerSub: "Introduzca su sitio web actual. Elija qué necesita atención.",
    free: "Empiece gratis",
    addressPlaceholder: "susitioweb.com",
    addressTag: "SU SITIO WEB",
    suggestLabel: "¿Qué le gustaría mejorar?",
    moreOptions: "Más opciones",
    placeholder: "¿Algo en concreto? Por ejemplo, mi web es lenta y el formulario de contacto no funciona. (Opcional)",
    private: "Ningún cambio sin su aprobación",
    submit: "Mejorar mi sitio web",
    invalidAddress: "Introduzca una dirección web válida, p. ej. susitioweb.com",
    captions: [
      ["Conserve su sitio web.", "Haga que funcione mejor."],
      ["Cuéntenos qué necesita atención.", "Le ayudaremos a definir el alcance adecuado."],
      ["Solicite su plan de revisión.", "Sin pagos ni cambios automáticos."],
    ],
    trust: ["Empiece gratis", "Diseñadores y desarrolladores reales", "Sin tarjeta de crédito"],
    scrollHint: "Descubra lo que podemos corregir",
  },
  strip: ["Diseño y usabilidad", "Reparaciones técnicas", "Velocidad y móvil", "Visibilidad en buscadores", "Colaboración directa"],
  wizard: {
    eyebrow: "UNA WEB MEJOR EMPIEZA AQUÍ",
    title: "¿Qué necesita funcionar mejor?",
    body: "Elija un área en la que centrarse. ¿No está seguro de qué falla? Podemos revisar el conjunto con usted.",
    steps: ["Su sitio web", "Prioridades de mejora", "Su proyecto"],
    badge: "Sin compromiso",
    chosenDefault: "Sus prioridades",
    formTitle: "Cuéntenos qué necesita atención.",
    formBody: "Prepararemos un plan de revisión para su sitio web actual y le ayudaremos a definir el alcance adecuado.",
    addressLabel: "Dirección de su sitio web actual",
    addressPlaceholder: "susitioweb.com",
    detailsLabel: "¿Algo en concreto?",
    detailsPlaceholder: "Describa el problema, comparta la dirección de una página o cuéntenos qué le gustaría conseguir.",
    note: "Solicitud gratuita. Ningún cambio sin su aprobación.",
    submit: "Preparar mi plan de mejora",
    asideTitle: "Conserve lo que funciona. Corrija lo que no.",
    asideBody: "Empezamos con una revisión, definimos juntos el alcance y solo realizamos los cambios acordados.",
    asideItems: ["Lista de revisión priorizada", "Propuesta personalizada", "Acceso directo a su equipo"],
  },
  focus: {
    performance: {
      title: "Velocidad y rendimiento",
      desc: "Mejore los tiempos de carga y haga que las páginas se sientan más rápidas.",
      short: "Web lenta",
      goal: "Cargas de página más rápidas y fluidas",
      tasks: ["Carga y Core Web Vitals", "Optimización de imágenes y recursos", "Caché y rendimiento de renderizado"],
    },
    technical: {
      title: "Correcciones técnicas",
      desc: "Investigamos enlaces rotos, errores y páginas que no funcionan.",
      short: "Corregir errores",
      goal: "Un sitio web más fiable",
      tasks: ["Enlaces rotos y páginas de error", "Errores de consola y de servidor", "Formularios e interacciones clave"],
    },
    experience: {
      title: "Diseño y experiencia móvil",
      desc: "Pulimos diseños, usabilidad móvil y coherencia visual.",
      short: "Mejorar el diseño",
      goal: "Una experiencia de usuario más sólida",
      tasks: ["Diseños adaptables y navegación", "Coherencia visual y legibilidad", "Revisión de accesibilidad e interacción"],
    },
    seo: {
      title: "SEO y visibilidad",
      desc: "Mejore las bases técnicas para aparecer en los buscadores.",
      short: "Mejorar el SEO",
      goal: "Bases de búsqueda más sólidas",
      tasks: ["Indexabilidad y rastreo", "Títulos de página y metadatos", "Estructura y enlaces internos"],
    },
    conversion: {
      title: "Conversión y consultas",
      desc: "Reduzca la fricción en el camino de visitante a cliente.",
      short: "Más consultas",
      goal: "Un camino más claro hacia la acción",
      tasks: ["Llamadas a la acción y vías de contacto", "Formularios de consulta y fricción en el pago", "Analítica y seguimiento de conversiones"],
    },
    functionality: {
      title: "Funciones e integraciones",
      desc: "Añada o repare formularios, reservas, pagos e integraciones.",
      short: "Añadir una función",
      goal: "Las funciones que su negocio necesita",
      tasks: ["Funciones e integraciones necesarias", "Compatibilidad y alcance de la implementación", "Pruebas completas de funcionamiento"],
    },
    review: {
      title: "Revisión general del sitio",
      desc: "¿No está seguro? Le ayudamos a definir las mejoras adecuadas.",
      short: "Aún no lo sé",
      goal: "Encontrar las prioridades adecuadas",
      tasks: ["Revisión técnica y de rendimiento", "Experiencia de usuario y bases de búsqueda", "Alcance priorizado y propuesta"],
    },
  },
  art: {
    performance: "Rápida por diseño.",
    technical: "REVISIÓN TÉCNICA",
    experienceDesktop: ["Menos fricción.", "Más claridad."],
    experiencePhone: "Pensada para móvil.",
    seoQuery: "su negocio",
    seoTitle: ["Haga que su web", "sea más fácil de encontrar."],
    seoCaption: "Ejemplo de vista previa en buscadores",
    conversion: ["Descubrir", "Explorar", "Confiar", "Consultar"],
    functionality: "Todo conectado.",
    functionalityCaption: "Formularios · Reservas · Integraciones",
    review: "Vea el panorama completo.",
  },
  showcase: {
    eyebrow: "OTRA FORMA DE MEJORAR",
    title: "No es otro informe automático.",
    titleBr: "Es su propio equipo de expertos.",
    body: "Un informe le dice qué podría fallar. Nuestro equipo le ayuda a investigarlo, acordar las correcciones y ponerlas en práctica. Todo sucede dentro de su espacio de trabajo privado de RepGet.",
    cta: "Iniciar un proyecto de mejora",
    project: "Su proyecto web",
    private: "Conversación privada",
    status: "En curso",
    clientMessage: "Nuestras páginas móviles son lentas y los clientes dicen que no pueden enviar el formulario de consulta.",
    teamMessage: "Hemos recibido su solicitud. Revisaremos las páginas afectadas y prepararemos una propuesta con las correcciones.",
    proposalTitle: "Propuesta de mejora",
    proposalSub: "Versión 01 · Lista para revisar",
    updateTitle: "Actualización del proyecto",
    updateBody: "Alcance aprobado. Siguiente paso: implementación.",
  },
  launch: {
    eyebrow: "MENOS FRICCIÓN. MÁS OPORTUNIDADES.",
    title: "Conserve lo que funciona.",
    titleEm: "Eleve todo lo demás.",
    body: "Desde una sola función averiada hasta un proyecto de mejora más completo, concentre su inversión donde pueda marcar la diferencia.",
    experience: {
      index: "01 / LA EXPERIENCIA",
      title: "Pequeños cambios.",
      titleBr: "Experiencias más sólidas.",
      body: "Facilite que las personas descubran sus servicios, naveguen por su sitio y den el siguiente paso. Una mejora bien enfocada puede valer más que una reconstrucción completa.",
      cta: "Mejorar la experiencia",
    },
    compare: {
      label: "Diseños web ilustrativos de antes y después",
      before: "ANTES / EJEMPLO",
      beforeTitle: "Bienvenido a nuestro sitio web",
      beforeLink: "Más información",
      after: "DESPUÉS / EJEMPLO",
      afterBrand: "STUDIO N.",
      afterKicker: "DISEÑADO PARA HACER MÁS",
      afterTitle: "Cause una mejor primera impresión.",
      afterLink: "Contacte con nosotros ↗",
      disclaimer: "Dirección de diseño ilustrativa, no un resultado medido.",
    },
    foundation: {
      index: "02 / LOS CIMIENTOS",
      title: "Mejor entre bastidores.",
      body: "Investigue funciones averiadas, páginas lentas y barreras técnicas. Acuerde las correcciones y pruebe los cambios antes de publicarlos.",
      console: "Flujo de implementación",
      process: "PROCESO DE CAMBIO SEGURO",
      steps: [
        ["Revisar las páginas afectadas", "Identificar"],
        ["Aplicar las correcciones aprobadas", "Implementar"],
        ["Verificar y probar", "Validar"],
        ["Publicar con aprobación", "Entregar"],
      ],
    },
    next: {
      index: "03 / EL SIGUIENTE CAPÍTULO",
      title: "Mejores cimientos. Más margen para crecer.",
      body: "Conecte su web mejorada a las herramientas de contenido, backlinks y visibilidad de RepGet cuando lo desee. Su suscripción de crecimiento sigue siendo opcional.",
      core: "Su sitio web",
      coreSub: "Base mejorada",
      nodes: ["Búsqueda", "Visibilidad en IA", "Redes sociales"],
    },
    bottomNote: "Alcance claro antes de cualquier cambio",
    bottomCta: "Empiece a mejorar su sitio web",
  },
  faq: {
    eyebrow: "PREGUNTAS Y RESPUESTAS",
    title: "Todo lo que necesita",
    titleBr: "saber.",
    body: "Cada sitio web es diferente. Le ayudaremos a definir las mejoras adecuadas antes de empezar.",
    contact: "Hable con nuestro equipo",
    items: [
      {
        q: "¿Tengo que rehacer mi sitio web?",
        a: "No. Este servicio está pensado para sitios web existentes. Conservamos lo que funciona y acordamos con usted las mejoras que necesita.",
      },
      {
        q: "¿Y si no sé qué falla?",
        a: "Elija una revisión general y cuéntenos qué quiere conseguir. Hablaremos de las comprobaciones pertinentes y prepararemos un alcance personalizado.",
      },
      {
        q: "¿Cambiarán mi sitio web automáticamente?",
        a: "No. Su solicitud abre un proyecto privado. Acordamos el alcance, el acceso, el precio y el proceso de aprobación antes de hacer cambios.",
      },
      {
        q: "¿Pueden trabajar sobre mi plataforma actual?",
        a: "Indíquenos qué plataforma utiliza, si la conoce. Revisaremos los requisitos técnicos y confirmaremos la compatibilidad antes de que pague.",
      },
      {
        q: "¿Cómo acceden a mi sitio web?",
        a: "Nunca envíe contraseñas en la conversación del proyecto. Cuando se necesite acceso, añada a nuestro equipo como usuario en su sitio web y elimine ese usuario cuando terminemos el trabajo.",
      },
      {
        q: "¿Cómo se pagan las mejoras con créditos?",
        a: "Su propuesta indica el alcance y los créditos necesarios, del mismo saldo de créditos que usa en todo RepGet. Revise el importe y cualquier recarga necesaria antes de confirmar el pago.",
      },
      {
        q: "¿Cuánto tardan las mejoras web?",
        a: "Depende del problema, la complejidad, el acceso y las pruebas necesarias. Su propuesta incluye el calendario.",
      },
      {
        q: "¿Necesito una suscripción de crecimiento de RepGet?",
        a: "No. Puede solicitar mejoras web de forma independiente. Nuestras herramientas de crecimiento son opcionales una vez terminado el proyecto.",
      },
    ],
  },
  closing: {
    eyebrow: "SU SITIO WEB PUEDE DAR MÁS",
    title: "Su sitio web merece algo mejor.",
    titleEm: "Hagámoslo realidad.",
    body: "Corrija los problemas que frenan su sitio web. Trabaje directamente con diseñadores y desarrolladores reales, mejora a mejora.",
    emailLabel: "Su correo electrónico",
    placeholder: "Introduzca su correo electrónico",
    submit: "Empezar",
    note: "Empiece con su sitio web actual. Solicitar una propuesta no requiere ningún pago.",
    needAddress: "Correo guardado. Introduzca la dirección de su sitio web actual.",
  },
  build: {
    back: "Volver a su sitio web",
    eyebrow: "SU PLAN DE MEJORA WEB",
    title: "Su sitio web tiene",
    titleBr: "margen para dar más.",
    subtitle: "Estamos organizando su solicitud en un plan de revisión práctico. El equipo verificará los hallazgos técnicos antes de enviarle una propuesta.",
    reminder: "Su sitio web y sus prioridades",
    labels: ["Entender su solicitud", "Definir las prioridades de revisión", "Preparar el plan de mejora", "Abrir su espacio de trabajo"],
    titles: ["Entendiendo su solicitud", "Definiendo las prioridades de revisión", "Preparando su plan de mejora", "Listo para la revisión experta"],
    heads: ["Toda mejora empieza con la pregunta adecuada.", "Céntrese en lo que importa.", "Un plan claro para una web mejor.", "Su siguiente paso es una conversación real."],
    desc: [
      "Tenemos la dirección de su sitio web actual y el enfoque solicitado.",
      "Estamos relacionando sus prioridades con las comprobaciones pertinentes.",
      "Estas son las áreas que nuestro equipo investigará y delimitará antes de hacer cambios.",
      "Guarde su solicitud y deje que nuestro equipo prepare una propuesta personalizada.",
    ],
    logs: ["Organizando los datos de su sitio web...", "Seleccionando las comprobaciones pertinentes...", "Montando su lista de revisión...", "Preparando su espacio de trabajo privado..."],
    results: ["Sitio web", "Áreas a revisar", "Siguiente paso"],
    nextStep: "Revisión experta y propuesta",
    complete: "Preparado",
    status: "Preparando su plan de revisión",
    stageLabel: "Preparando el plan",
    ready: "Plan de revisión listo",
    statusReady: "Su solicitud está lista para nuestro equipo",
    save: "Guardar mi plan",
    editorLive: "PREPARACIÓN DEL PLAN",
    planLabel: "SU PLAN DE MEJORA",
    reviewPending: "Revisión pendiente",
    toVerify: "Pendiente de verificación por el equipo",
    toReview: "Por revisar",
    disclaimer: "Esta es una lista de comprobación basada en su solicitud, no una auditoría en directo. Nuestro equipo verificará los problemas antes de presupuestar cualquier trabajo.",
    defaultWebsite: "Su sitio web",
  },
  register: {
    kicker: "SU PROYECTO ESTÁ LISTO PARA EMPEZAR",
    label: "01 / PROYECTO DE MEJORA",
    title: "Lo mejor empieza",
    titleEm: "justo aquí.",
    body: "Sus prioridades están listas para nuestro equipo. Hagamos que su sitio web actual funcione mejor.",
    artLabel: "Un icono luminoso de proyecto web, conectado al diseño y al desarrollo, que representa un proyecto listo para revisión.",
    artLeft: "Plan de revisión preparado",
    artRight: "Proyecto privado",
    revealType: "SU SITIO WEB",
    revealFocus: "ENFOQUE DE MEJORA",
    note: "Su sitio web y su plan de revisión le estarán esperando.",
    ready: "Resumen listo",
    formTitle: "Guarde su plan de mejora.",
    formBody: "Abra su espacio de trabajo privado y conozca a su equipo web.",
    projectName: "Nombre de la empresa",
    projectPlaceholder: "El nombre de su empresa",
    trust: "Empiece gratis. Sin necesidad de pago.",
    headTitle: "Su plan de mejora está listo.",
    headSubtitle: "Guarde su solicitud y abra una conversación privada con su equipo de RepGet.",
  },
  brief: {
    website: "Sitio web: {domain}",
    focus: "Enfoque: {focus}",
    page: "Página enviada: {url}",
    fallback: "Por favor, revisen mi sitio web con foco en {focus}.",
  },
  plan: {
    kicker: "REPGET · MEJORAS WEB",
    title: "Plan de revisión para {domain}",
    request: "Solicitud del cliente",
    noDetails: "Sin detalles adicionales.",
    checks: "Comprobaciones a realizar",
    next: "Siguiente paso",
    nextBody: "RepGet revisa el sitio web y confirma el trabajo necesario, el acceso, el alcance y la propuesta. Ningún cambio sin aprobación.",
    pending: "Revisión pendiente:",
    pendingBody: "este plan se basa en la solicitud enviada, no en hallazgos de auditoría verificados.",
  },
};
const fr: WebsiteImprovementsCopy = {
  metaTitle: "Amélioration de site web par une vraie équipe",
  metaDescription:
    "Gardez votre site et faites-le mieux fonctionner. Dites-nous quoi revoir, recevez un plan et une proposition, et validez chaque changement.",
  hero: {
    eyebrow: "RepGet Amélioration de site",
    title: "Corrigez ce qui ne va pas.",
    titleEm: "Améliorez ce qui compte.",
    body: "Votre site peut faire bien plus. Des corrections techniques à une meilleure expérience, obtenez un plan clair et une vraie équipe pour apporter les changements qui comptent.",
    composerLabel: "Améliorons votre site web.",
    composerSub: "Indiquez votre site existant. Choisissez ce qui doit être revu.",
    free: "Gratuit pour commencer",
    addressPlaceholder: "votresiteweb.com",
    addressTag: "VOTRE SITE WEB",
    suggestLabel: "Que souhaitez-vous améliorer ?",
    moreOptions: "Plus d'options",
    placeholder: "Un point précis ? Par exemple : mon site est lent et le formulaire de contact ne fonctionne pas. (Facultatif)",
    private: "Aucune modification sans votre accord",
    submit: "Améliorer mon site",
    invalidAddress: "Saisissez une adresse de site valide, par ex. votresiteweb.com",
    captions: [
      ["Gardez votre site.", "Faites-le mieux fonctionner."],
      ["Dites-nous ce qui doit être revu.", "Nous vous aidons à définir le bon périmètre."],
      ["Demandez votre plan d'audit.", "Aucun paiement, aucune modification automatique."],
    ],
    trust: ["Gratuit pour commencer", "De vrais designers et développeurs", "Aucune carte bancaire requise"],
    scrollHint: "Découvrez ce que nous pouvons corriger",
  },
  strip: ["Design et ergonomie", "Réparations techniques", "Vitesse et mobile", "Visibilité dans la recherche", "Collaboration directe"],
  wizard: {
    eyebrow: "UN MEILLEUR SITE COMMENCE ICI",
    title: "Qu'est-ce qui doit mieux fonctionner ?",
    body: "Choisissez un domaine prioritaire. Vous ne savez pas ce qui ne va pas ? Nous pouvons examiner l'ensemble avec vous.",
    steps: ["Votre site web", "Priorités d'amélioration", "Votre projet"],
    badge: "Sans engagement",
    chosenDefault: "Vos priorités",
    formTitle: "Dites-nous ce qui doit être revu.",
    formBody: "Nous préparerons un plan d'audit pour votre site existant et vous aiderons à définir le bon périmètre.",
    addressLabel: "Adresse de votre site existant",
    addressPlaceholder: "votresiteweb.com",
    detailsLabel: "Un point précis ?",
    detailsPlaceholder: "Décrivez le problème, partagez l'adresse d'une page ou dites-nous ce que vous souhaitez obtenir.",
    note: "Demande gratuite. Aucune modification sans votre accord.",
    submit: "Préparer mon plan d'amélioration",
    asideTitle: "Gardez ce qui fonctionne. Corrigez le reste.",
    asideBody: "Nous commençons par un audit, définissons ensemble le périmètre et n'apportons que les modifications convenues.",
    asideItems: ["Liste de contrôle priorisée", "Proposition personnalisée", "Accès direct à votre équipe"],
  },
  focus: {
    performance: {
      title: "Vitesse et performance",
      desc: "Réduisez les temps de chargement et rendez vos pages plus rapides.",
      short: "Site lent",
      goal: "Des pages plus rapides et plus fluides",
      tasks: ["Chargement et Core Web Vitals", "Optimisation des images et ressources", "Cache et performance d'affichage"],
    },
    technical: {
      title: "Corrections techniques",
      desc: "Analyse des liens cassés, des erreurs et des pages défaillantes.",
      short: "Corriger les erreurs",
      goal: "Un site plus fiable",
      tasks: ["Liens cassés et pages d'erreur", "Erreurs console et serveur", "Formulaires et interactions clés"],
    },
    experience: {
      title: "Design et UX mobile",
      desc: "Affinez les mises en page, l'ergonomie mobile et la cohérence visuelle.",
      short: "Améliorer le design",
      goal: "Une meilleure expérience utilisateur",
      tasks: ["Mises en page responsive et navigation", "Cohérence visuelle et lisibilité", "Vérifications d'accessibilité et d'interaction"],
    },
    seo: {
      title: "SEO et visibilité",
      desc: "Renforcez les bases techniques de votre référencement.",
      short: "Améliorer le SEO",
      goal: "Des bases de référencement plus solides",
      tasks: ["Indexabilité et exploration", "Titres de page et métadonnées", "Structure et maillage interne"],
    },
    conversion: {
      title: "Conversion et demandes",
      desc: "Réduisez les frictions entre le visiteur et le client.",
      short: "Plus de demandes",
      goal: "Un chemin plus clair vers l'action",
      tasks: ["Appels à l'action et parcours de contact", "Formulaires de demande et frictions au paiement", "Analytics et suivi des conversions"],
    },
    functionality: {
      title: "Fonctionnalités et intégrations",
      desc: "Ajoutez ou réparez formulaires, réservations, paiements et intégrations.",
      short: "Ajouter une fonction",
      goal: "Les fonctionnalités dont votre activité a besoin",
      tasks: ["Fonctionnalités et intégrations requises", "Compatibilité et périmètre de mise en œuvre", "Tests fonctionnels de bout en bout"],
    },
    review: {
      title: "Audit général du site",
      desc: "Vous hésitez ? Nous vous aidons à définir les bonnes améliorations.",
      short: "Je ne sais pas encore",
      goal: "Trouver les bonnes priorités",
      tasks: ["Audit technique et performance", "Expérience utilisateur et bases du référencement", "Périmètre priorisé et proposition"],
    },
  },
  art: {
    performance: "Rapide par conception.",
    technical: "AUDIT TECHNIQUE",
    experienceDesktop: ["Moins de friction.", "Plus de clarté."],
    experiencePhone: "Pensé pour le mobile.",
    seoQuery: "votre entreprise",
    seoTitle: ["Rendez votre site", "plus facile à trouver."],
    seoCaption: "Exemple d'aperçu dans la recherche",
    conversion: ["Découvrir", "Explorer", "Confiance", "Demander"],
    functionality: "Tout est connecté.",
    functionalityCaption: "Formulaires · Réservation · Intégrations",
    review: "Voyez l'ensemble.",
  },
  showcase: {
    eyebrow: "UNE AUTRE FAÇON D'AMÉLIORER",
    title: "Pas un énième rapport automatique.",
    titleBr: "Votre propre équipe d'experts.",
    body: "Un rapport vous dit ce qui pourrait ne pas aller. Notre équipe vous aide à enquêter, à valider les corrections et à les mettre en œuvre. Tout se passe dans votre espace de travail RepGet privé.",
    cta: "Lancer un projet d'amélioration",
    project: "Votre projet web",
    private: "Conversation privée",
    status: "En cours",
    clientMessage: "Nos pages mobiles sont lentes et nos clients disent qu'ils ne peuvent pas envoyer le formulaire de demande.",
    teamMessage: "Nous avons bien reçu votre demande. Nous allons examiner les pages concernées et préparer une proposition de corrections.",
    proposalTitle: "Proposition d'amélioration",
    proposalSub: "Version 01 · Prête à être examinée",
    updateTitle: "Point d'avancement",
    updateBody: "Périmètre validé. Prochaine étape : la mise en œuvre.",
  },
  launch: {
    eyebrow: "MOINS DE FRICTION. PLUS D'OPPORTUNITÉS.",
    title: "Gardez ce qui fonctionne.",
    titleEm: "Sublimez tout le reste.",
    body: "D'une seule fonctionnalité défaillante à un projet d'amélioration plus complet, concentrez votre investissement là où il fera la différence.",
    experience: {
      index: "01 / L'EXPÉRIENCE",
      title: "De petits changements.",
      titleBr: "Des expériences plus fortes.",
      body: "Aidez vos visiteurs à découvrir vos services, à naviguer sur votre site et à passer à l'étape suivante. Une amélioration ciblée peut valoir plus qu'une refonte complète.",
      cta: "Améliorer l'expérience",
    },
    compare: {
      label: "Exemples illustratifs de mises en page avant et après",
      before: "AVANT / EXEMPLE",
      beforeTitle: "Bienvenue sur notre site",
      beforeLink: "En savoir plus",
      after: "APRÈS / EXEMPLE",
      afterBrand: "STUDIO N.",
      afterKicker: "CONÇU POUR FAIRE PLUS",
      afterTitle: "Faites une meilleure première impression.",
      afterLink: "Nous contacter ↗",
      disclaimer: "Orientation de design illustrative, pas un résultat mesuré.",
    },
    foundation: {
      index: "02 / LES FONDATIONS",
      title: "Mieux en coulisses.",
      body: "Analysez les fonctionnalités défaillantes, les pages lentes et les obstacles techniques. Validez les corrections, puis testez les changements avant la mise en ligne.",
      console: "Processus de mise en œuvre",
      process: "PROCESSUS DE MODIFICATION SÛR",
      steps: [
        ["Examiner les pages concernées", "Identifier"],
        ["Appliquer les corrections validées", "Mettre en œuvre"],
        ["Vérifier et tester", "Valider"],
        ["Mettre en ligne avec accord", "Livrer"],
      ],
    },
    next: {
      index: "03 / LE CHAPITRE SUIVANT",
      title: "De meilleures fondations. Plus de place pour grandir.",
      body: "Connectez votre site amélioré aux outils de contenu, de backlinks et de visibilité de RepGet quand vous le souhaitez. Votre abonnement de croissance reste facultatif.",
      core: "Votre site web",
      coreSub: "Fondations améliorées",
      nodes: ["Recherche", "Visibilité IA", "Réseaux sociaux"],
    },
    bottomNote: "Un périmètre clair avant toute modification",
    bottomCta: "Commencez à améliorer votre site",
  },
  faq: {
    eyebrow: "VOS QUESTIONS, NOS RÉPONSES",
    title: "Tout ce que vous devez",
    titleBr: "savoir.",
    body: "Chaque site est différent. Nous vous aidons à définir les bonnes améliorations avant de commencer.",
    contact: "Parler à notre équipe",
    items: [
      {
        q: "Dois-je refaire mon site web ?",
        a: "Non. Ce service est conçu pour les sites existants. Nous gardons ce qui fonctionne et convenons avec vous des améliorations nécessaires.",
      },
      {
        q: "Et si je ne sais pas ce qui ne va pas ?",
        a: "Choisissez un audit général et dites-nous ce que vous souhaitez obtenir. Nous discuterons des vérifications pertinentes et préparerons un périmètre personnalisé.",
      },
      {
        q: "Allez-vous modifier mon site automatiquement ?",
        a: "Non. Votre demande ouvre un projet privé. Nous convenons du périmètre, de l'accès, du prix et du processus de validation avant toute modification.",
      },
      {
        q: "Pouvez-vous travailler sur ma plateforme actuelle ?",
        a: "Indiquez-nous la plateforme que vous utilisez, si vous la connaissez. Nous examinerons les exigences techniques et confirmerons la compatibilité avant tout paiement.",
      },
      {
        q: "Comment accédez-vous à mon site ?",
        a: "N'envoyez jamais de mots de passe dans la conversation du projet. Lorsqu'un accès est nécessaire, ajoutez notre équipe comme utilisateur sur votre site, puis supprimez cet utilisateur une fois le travail terminé.",
      },
      {
        q: "Comment les crédits paient-ils les améliorations ?",
        a: "Votre proposition précise le périmètre et les crédits nécessaires, prélevés sur le même solde de crédits que vous utilisez dans tout RepGet. Vérifiez le montant et toute recharge nécessaire avant de confirmer le paiement.",
      },
      {
        q: "Combien de temps prennent les améliorations ?",
        a: "Cela dépend du problème, de la complexité, de l'accès et des tests nécessaires. Votre proposition précise le calendrier.",
      },
      {
        q: "Ai-je besoin d'un abonnement de croissance RepGet ?",
        a: "Non. Vous pouvez demander des améliorations de site indépendamment. Nos outils de croissance restent facultatifs après le projet.",
      },
    ],
  },
  closing: {
    eyebrow: "VOTRE SITE PEUT FAIRE PLUS",
    title: "Votre site mérite mieux.",
    titleEm: "Passons à l'action.",
    body: "Corrigez les problèmes qui freinent votre site. Travaillez directement avec de vrais designers et développeurs, une amélioration à la fois.",
    emailLabel: "Votre adresse e-mail",
    placeholder: "Saisissez votre adresse e-mail",
    submit: "Commencer",
    note: "Partez de votre site existant. Aucun paiement requis pour demander une proposition.",
    needAddress: "E-mail enregistré. Saisissez l'adresse de votre site existant.",
  },
  build: {
    back: "Retour à votre site",
    eyebrow: "VOTRE PLAN D'AMÉLIORATION",
    title: "Votre site a",
    titleBr: "encore du potentiel.",
    subtitle: "Nous organisons votre demande en un plan d'audit concret. L'équipe vérifiera les constats techniques avant de vous envoyer une proposition.",
    reminder: "Votre site et vos priorités",
    labels: ["Comprendre votre demande", "Définir les priorités de l'audit", "Préparer le plan d'amélioration", "Ouvrir votre espace de travail"],
    titles: ["Analyse de votre demande", "Définition des priorités de l'audit", "Préparation de votre plan d'amélioration", "Prêt pour l'examen par nos experts"],
    heads: ["Toute amélioration commence par la bonne question.", "Concentrez-vous sur l'essentiel.", "Un plan clair pour un meilleur site.", "Votre prochaine étape : une vraie conversation."],
    desc: [
      "Nous avons l'adresse de votre site existant et l'axe demandé.",
      "Nous faisons correspondre vos priorités avec les vérifications pertinentes.",
      "Voici les points que notre équipe examinera et cadrera avant toute modification.",
      "Enregistrez votre demande et laissez notre équipe préparer une proposition personnalisée.",
    ],
    logs: ["Organisation des informations de votre site...", "Sélection des vérifications pertinentes...", "Constitution de votre liste de contrôle...", "Préparation de votre espace privé..."],
    results: ["Site web", "Points à examiner", "Étape suivante"],
    nextStep: "Examen par nos experts et proposition",
    complete: "Prêt",
    status: "Préparation de votre plan d'audit",
    stageLabel: "Préparation du plan",
    ready: "Plan d'audit prêt",
    statusReady: "Votre demande est prête pour notre équipe",
    save: "Enregistrer mon plan",
    editorLive: "PRÉPARATION DU PLAN",
    planLabel: "VOTRE PLAN D'AMÉLIORATION",
    reviewPending: "Examen en attente",
    toVerify: "À vérifier par l'équipe",
    toReview: "À examiner",
    disclaimer: "Il s'agit d'une liste de contrôle établie à partir de votre demande, pas d'un audit en direct. Notre équipe vérifiera les problèmes avant tout devis.",
    defaultWebsite: "Votre site web",
  },
  register: {
    kicker: "VOTRE PROJET EST PRÊT À DÉMARRER",
    label: "01 / PROJET D'AMÉLIORATION",
    title: "Le meilleur commence",
    titleEm: "ici même.",
    body: "Vos priorités sont prêtes pour notre équipe. Faisons mieux fonctionner votre site existant.",
    artLabel: "Une icône lumineuse de projet web, reliée au design et au développement, représentant un projet prêt à être examiné.",
    artLeft: "Plan d'audit préparé",
    artRight: "Projet privé",
    revealType: "VOTRE SITE WEB",
    revealFocus: "AXE D'AMÉLIORATION",
    note: "Votre site et votre plan d'audit vous attendront.",
    ready: "Brief prêt",
    formTitle: "Enregistrez votre plan d'amélioration.",
    formBody: "Ouvrez votre espace privé et rencontrez votre équipe web.",
    projectName: "Nom de l'entreprise",
    projectPlaceholder: "Le nom de votre entreprise",
    trust: "Gratuit pour commencer. Aucun paiement requis.",
    headTitle: "Votre plan d'amélioration est prêt.",
    headSubtitle: "Enregistrez votre demande et ouvrez une conversation privée avec votre équipe RepGet.",
  },
  brief: {
    website: "Site web : {domain}",
    focus: "Axe : {focus}",
    page: "Page indiquée : {url}",
    fallback: "Merci d'examiner mon site web pour l'axe suivant : {focus}.",
  },
  plan: {
    kicker: "REPGET · AMÉLIORATION DE SITE",
    title: "Plan d'audit pour {domain}",
    request: "Demande du client",
    noDetails: "Aucun détail supplémentaire.",
    checks: "Vérifications à effectuer",
    next: "Étape suivante",
    nextBody: "RepGet examine le site et confirme le travail nécessaire, l'accès, le périmètre et la proposition. Aucune modification sans validation.",
    pending: "Examen en attente :",
    pendingBody: "ce plan repose sur la demande envoyée, pas sur des constats d'audit vérifiés.",
  },
};
const it: WebsiteImprovementsCopy = {
  metaTitle: "Miglioramenti del sito con un vero team",
  metaDescription:
    "Mantenga il Suo sito e lo faccia funzionare meglio. Ci dica cosa migliorare, riceva un piano e una proposta e approvi ogni modifica.",
  hero: {
    eyebrow: "RepGet Miglioramenti Sito",
    title: "Sistemi ciò che non funziona.",
    titleEm: "Migliori ciò che conta.",
    body: "Il suo sito web può fare di più. Dalle correzioni tecniche a un'esperienza migliore, ottenga un piano chiaro e un vero team che realizzi le modifiche che contano.",
    composerLabel: "Miglioriamo il suo sito web.",
    composerSub: "Inserisca il suo sito attuale. Scelga cosa richiede attenzione.",
    free: "Gratis per iniziare",
    addressPlaceholder: "ilsuosito.it",
    addressTag: "IL SUO SITO WEB",
    suggestLabel: "Cosa vorrebbe migliorare?",
    moreOptions: "Altre opzioni",
    placeholder: "Qualcosa di specifico? Ad esempio: il mio sito è lento e il modulo di contatto non funziona. (Facoltativo)",
    private: "Nessuna modifica senza la sua approvazione",
    submit: "Migliora il mio sito",
    invalidAddress: "Inserisca un indirizzo web valido, ad es. ilsuosito.it",
    captions: [
      ["Mantenga il suo sito.", "Lo faccia funzionare meglio."],
      ["Ci dica cosa richiede attenzione.", "La aiuteremo a definire l'ambito giusto."],
      ["Richieda il suo piano di revisione.", "Nessun pagamento né modifiche automatiche."],
    ],
    trust: ["Gratis per iniziare", "Veri designer e sviluppatori", "Nessuna carta di credito richiesta"],
    scrollHint: "Scopra cosa possiamo sistemare",
  },
  strip: ["Design e usabilità", "Riparazioni tecniche", "Velocità e mobile", "Visibilità nella ricerca", "Collaborazione diretta"],
  wizard: {
    eyebrow: "UN SITO MIGLIORE INIZIA QUI",
    title: "Cosa deve funzionare meglio?",
    body: "Scelga un'area su cui concentrarsi. Non sa cosa non va? Possiamo analizzare insieme il quadro generale.",
    steps: ["Il suo sito web", "Priorità di miglioramento", "Il suo progetto"],
    badge: "Senza impegno",
    chosenDefault: "Le sue priorità",
    formTitle: "Ci dica cosa richiede attenzione.",
    formBody: "Prepareremo un piano di revisione per il suo sito attuale e la aiuteremo a definire l'ambito giusto.",
    addressLabel: "Indirizzo del sito attuale",
    addressPlaceholder: "ilsuosito.it",
    detailsLabel: "Qualcosa di specifico?",
    detailsPlaceholder: "Descriva il problema, condivida l'indirizzo di una pagina o ci dica cosa vorrebbe ottenere.",
    note: "Richiesta gratuita. Nessuna modifica senza la sua approvazione.",
    submit: "Prepara il mio piano di miglioramento",
    asideTitle: "Mantenga ciò che funziona. Sistemi il resto.",
    asideBody: "Partiamo da una revisione, definiamo insieme l'ambito e realizziamo solo le modifiche concordate.",
    asideItems: ["Checklist di revisione con priorità", "Proposta personalizzata", "Accesso diretto al suo team"],
  },
  focus: {
    performance: {
      title: "Velocità e prestazioni",
      desc: "Migliori i tempi di caricamento e renda le pagine più rapide.",
      short: "Sito lento",
      goal: "Pagine più veloci e fluide",
      tasks: ["Caricamento e Core Web Vitals", "Ottimizzazione di immagini e risorse", "Cache e prestazioni di rendering"],
    },
    technical: {
      title: "Correzioni tecniche",
      desc: "Analizziamo link interrotti, errori e pagine malfunzionanti.",
      short: "Correggere errori",
      goal: "Un sito più affidabile",
      tasks: ["Link interrotti e pagine di errore", "Errori di console e server", "Moduli e interazioni chiave"],
    },
    experience: {
      title: "Design e UX mobile",
      desc: "Perfezioni layout, usabilità mobile e coerenza visiva.",
      short: "Migliorare il design",
      goal: "Un'esperienza utente più solida",
      tasks: ["Layout responsive e navigazione", "Coerenza visiva e leggibilità", "Verifiche di accessibilità e interazione"],
    },
    seo: {
      title: "SEO e visibilità",
      desc: "Rafforzi le basi tecniche per farsi trovare nella ricerca.",
      short: "Migliorare la SEO",
      goal: "Basi di ricerca più solide",
      tasks: ["Indicizzabilità e scansione", "Titoli di pagina e metadati", "Struttura e link interni"],
    },
    conversion: {
      title: "Conversioni e richieste",
      desc: "Riduca gli ostacoli nel percorso da visitatore a cliente.",
      short: "Più richieste",
      goal: "Un percorso più chiaro verso l'azione",
      tasks: ["Call to action e percorsi di contatto", "Moduli di richiesta e ostacoli al checkout", "Analytics e monitoraggio delle conversioni"],
    },
    functionality: {
      title: "Funzionalità e integrazioni",
      desc: "Aggiunga o ripari moduli, prenotazioni, pagamenti e integrazioni.",
      short: "Aggiungere una funzione",
      goal: "Le funzionalità di cui la sua attività ha bisogno",
      tasks: ["Funzionalità e integrazioni necessarie", "Compatibilità e ambito di implementazione", "Test funzionali end-to-end"],
    },
    review: {
      title: "Revisione generale del sito",
      desc: "Non è sicuro? La aiutiamo a definire i miglioramenti giusti.",
      short: "Non so ancora",
      goal: "Trovare le priorità giuste",
      tasks: ["Revisione tecnica e delle prestazioni", "Esperienza utente e basi di ricerca", "Ambito con priorità e proposta"],
    },
  },
  art: {
    performance: "Veloce per natura.",
    technical: "REVISIONE TECNICA",
    experienceDesktop: ["Meno attrito.", "Più chiarezza."],
    experiencePhone: "Pensato per il mobile.",
    seoQuery: "la sua attività",
    seoTitle: ["Renda il suo sito", "più facile da trovare."],
    seoCaption: "Esempio di anteprima nella ricerca",
    conversion: ["Scoprire", "Esplorare", "Fidarsi", "Contattare"],
    functionality: "Tutto connesso.",
    functionalityCaption: "Moduli · Prenotazioni · Integrazioni",
    review: "Veda il quadro completo.",
  },
  showcase: {
    eyebrow: "UN MODO DIVERSO DI MIGLIORARE",
    title: "Non l'ennesimo report automatico.",
    titleBr: "Il suo team di esperti.",
    body: "Un report le dice cosa potrebbe non andare. Il nostro team la aiuta ad approfondire, concordare le correzioni e metterle in pratica. Tutto avviene nel suo spazio di lavoro privato su RepGet.",
    cta: "Avvia un progetto di miglioramento",
    project: "Il suo progetto web",
    private: "Conversazione privata",
    status: "In corso",
    clientMessage: "Le nostre pagine mobile sono lente e i clienti dicono di non riuscire a inviare il modulo di richiesta.",
    teamMessage: "Abbiamo ricevuto la sua richiesta. Analizzeremo le pagine interessate e prepareremo una proposta per le correzioni.",
    proposalTitle: "Proposta di miglioramento",
    proposalSub: "Versione 01 · Pronta per la revisione",
    updateTitle: "Aggiornamento del progetto",
    updateBody: "Ambito approvato. Prossimo passo: implementazione.",
  },
  launch: {
    eyebrow: "MENO ATTRITO. PIÙ OPPORTUNITÀ.",
    title: "Mantenga ciò che funziona.",
    titleEm: "Porti tutto il resto a un livello superiore.",
    body: "Da una singola funzione guasta a un progetto di miglioramento più completo, concentri l'investimento dove può fare la differenza.",
    experience: {
      index: "01 / L'ESPERIENZA",
      title: "Piccole modifiche.",
      titleBr: "Esperienze più forti.",
      body: "Renda più semplice per le persone scoprire i suoi servizi, navigare nel sito e compiere il passo successivo. Un miglioramento mirato può valere più di un rifacimento completo.",
      cta: "Migliora l'esperienza",
    },
    compare: {
      label: "Layout illustrativi di un sito prima e dopo",
      before: "PRIMA / ESEMPIO",
      beforeTitle: "Benvenuti nel nostro sito",
      beforeLink: "Scopri di più",
      after: "DOPO / ESEMPIO",
      afterBrand: "STUDIO N.",
      afterKicker: "PROGETTATO PER FARE DI PIÙ",
      afterTitle: "Faccia una prima impressione migliore.",
      afterLink: "Contattaci ↗",
      disclaimer: "Direzione di design illustrativa, non un risultato misurato.",
    },
    foundation: {
      index: "02 / LE FONDAMENTA",
      title: "Meglio dietro le quinte.",
      body: "Analizzi funzioni guaste, pagine lente e ostacoli tecnici. Concordi le correzioni, poi testi le modifiche prima del rilascio.",
      console: "Flusso di implementazione",
      process: "PROCESSO DI MODIFICA SICURO",
      steps: [
        ["Rivedere le pagine interessate", "Identificare"],
        ["Applicare le correzioni approvate", "Implementare"],
        ["Verificare e testare", "Convalidare"],
        ["Rilasciare con approvazione", "Consegnare"],
      ],
    },
    next: {
      index: "03 / IL PROSSIMO CAPITOLO",
      title: "Fondamenta migliori. Più spazio per crescere.",
      body: "Colleghi il sito migliorato agli strumenti di contenuti, backlink e visibilità di RepGet quando vuole. Il suo abbonamento di crescita resta facoltativo.",
      core: "Il suo sito web",
      coreSub: "Fondamenta migliorate",
      nodes: ["Ricerca", "Visibilità IA", "Social"],
    },
    bottomNote: "Ambito chiaro prima di qualsiasi modifica",
    bottomCta: "Inizi a migliorare il suo sito",
  },
  faq: {
    eyebrow: "DOMANDE E RISPOSTE",
    title: "Tutto quello che deve",
    titleBr: "sapere.",
    body: "Ogni sito è diverso. La aiuteremo a definire i miglioramenti giusti prima di iniziare.",
    contact: "Parli con il nostro team",
    items: [
      {
        q: "Devo rifare il mio sito web?",
        a: "No. Questo servizio è pensato per siti esistenti. Manteniamo ciò che funziona e concordiamo i miglioramenti di cui ha bisogno.",
      },
      {
        q: "E se non so cosa non va?",
        a: "Scelga una revisione generale e ci dica cosa vuole ottenere. Discuteremo le verifiche pertinenti e prepareremo un ambito personalizzato.",
      },
      {
        q: "Modificherete il mio sito automaticamente?",
        a: "No. La sua richiesta apre un progetto privato. Concordiamo ambito, accesso, prezzo e processo di approvazione prima di apportare modifiche.",
      },
      {
        q: "Potete lavorare sulla mia piattaforma attuale?",
        a: "Ci indichi quale piattaforma utilizza, se la conosce. Esamineremo i requisiti tecnici e confermeremo la compatibilità prima che paghi.",
      },
      {
        q: "Come accedete al mio sito web?",
        a: "Non invii mai password nella conversazione del progetto. Quando serve l'accesso, aggiunga il nostro team come utente sul suo sito web e rimuova quell'utente a lavoro concluso.",
      },
      {
        q: "Come si pagano i miglioramenti con i crediti?",
        a: "La sua proposta indica l'ambito e i crediti necessari, dallo stesso saldo crediti che usa in tutto RepGet. Verifichi l'importo e l'eventuale ricarica necessaria prima di confermare il pagamento.",
      },
      {
        q: "Quanto tempo richiedono i miglioramenti?",
        a: "Dipende dal problema, dalla complessità, dall'accesso e dai test necessari. La sua proposta indica le tempistiche.",
      },
      {
        q: "Serve un abbonamento di crescita RepGet?",
        a: "No. Può richiedere miglioramenti del sito in modo indipendente. I nostri strumenti di crescita sono facoltativi dopo il progetto.",
      },
    ],
  },
  closing: {
    eyebrow: "IL SUO SITO PUÒ FARE DI PIÙ",
    title: "Il suo sito merita di meglio.",
    titleEm: "Facciamolo accadere.",
    body: "Risolva i problemi che frenano il suo sito. Lavori direttamente con veri designer e sviluppatori, un miglioramento alla volta.",
    emailLabel: "Il suo indirizzo email",
    placeholder: "Inserisca il suo indirizzo email",
    submit: "Inizia ora",
    note: "Si parte dal suo sito attuale. Nessun pagamento richiesto per ricevere una proposta.",
    needAddress: "Email salvata. Inserisca l'indirizzo del suo sito attuale.",
  },
  build: {
    back: "Torna al suo sito",
    eyebrow: "IL SUO PIANO DI MIGLIORAMENTO",
    title: "Il suo sito ha",
    titleBr: "margine per fare di più.",
    subtitle: "Stiamo organizzando la sua richiesta in un piano di revisione concreto. Il team verificherà i riscontri tecnici prima di inviarle una proposta.",
    reminder: "Il suo sito e le sue priorità",
    labels: ["Capire la sua richiesta", "Definire le priorità di revisione", "Preparare il piano di miglioramento", "Aprire il suo spazio di lavoro"],
    titles: ["Analisi della sua richiesta", "Definizione delle priorità di revisione", "Preparazione del piano di miglioramento", "Pronto per la revisione degli esperti"],
    heads: ["Ogni miglioramento inizia dalla domanda giusta.", "Si concentri su ciò che conta.", "Un piano chiaro per un sito migliore.", "Il prossimo passo è una vera conversazione."],
    desc: [
      "Abbiamo l'indirizzo del suo sito attuale e l'area richiesta.",
      "Stiamo abbinando le sue priorità alle verifiche pertinenti.",
      "Queste sono le aree che il nostro team analizzerà e definirà prima di apportare modifiche.",
      "Salvi la sua richiesta e lasci che il nostro team prepari una proposta personalizzata.",
    ],
    logs: ["Organizzazione dei dati del sito...", "Selezione delle verifiche pertinenti...", "Composizione della checklist di revisione...", "Preparazione dello spazio di lavoro privato..."],
    results: ["Sito web", "Aree da rivedere", "Prossimo passo"],
    nextStep: "Revisione degli esperti e proposta",
    complete: "Pronto",
    status: "Preparazione del piano di revisione",
    stageLabel: "Preparazione del piano",
    ready: "Piano di revisione pronto",
    statusReady: "La sua richiesta è pronta per il nostro team",
    save: "Salva il mio piano",
    editorLive: "PREPARAZIONE DEL PIANO",
    planLabel: "IL SUO PIANO DI MIGLIORAMENTO",
    reviewPending: "Revisione in attesa",
    toVerify: "Da verificare da parte del team",
    toReview: "Da rivedere",
    disclaimer: "Questa è una checklist basata sulla sua richiesta, non un audit dal vivo. Il nostro team verificherà i problemi prima di preventivare qualsiasi lavoro.",
    defaultWebsite: "Il suo sito web",
  },
  register: {
    kicker: "IL SUO PROGETTO È PRONTO A PARTIRE",
    label: "01 / PROGETTO DI MIGLIORAMENTO",
    title: "Il meglio inizia",
    titleEm: "proprio qui.",
    body: "Le sue priorità sono pronte per il nostro team. Facciamo funzionare meglio il suo sito attuale.",
    artLabel: "Un'icona luminosa di progetto web, collegata a design e sviluppo, che rappresenta un progetto pronto per la revisione.",
    artLeft: "Piano di revisione pronto",
    artRight: "Progetto privato",
    revealType: "IL SUO SITO WEB",
    revealFocus: "AREA DI MIGLIORAMENTO",
    note: "Il suo sito e il piano di revisione la aspetteranno.",
    ready: "Brief pronto",
    formTitle: "Salvi il suo piano di miglioramento.",
    formBody: "Apra il suo spazio di lavoro privato e conosca il suo team web.",
    projectName: "Nome dell'attività",
    projectPlaceholder: "Il nome della sua attività",
    trust: "Gratis per iniziare. Nessun pagamento richiesto.",
    headTitle: "Il suo piano di miglioramento è pronto.",
    headSubtitle: "Salvi la sua richiesta e apra una conversazione privata con il suo team RepGet.",
  },
  brief: {
    website: "Sito web: {domain}",
    focus: "Area: {focus}",
    page: "Pagina indicata: {url}",
    fallback: "Per favore, rivedete il mio sito per l'area: {focus}.",
  },
  plan: {
    kicker: "REPGET · MIGLIORAMENTI SITO",
    title: "Piano di revisione per {domain}",
    request: "Richiesta del cliente",
    noDetails: "Nessun dettaglio aggiuntivo.",
    checks: "Verifiche da eseguire",
    next: "Prossimo passo",
    nextBody: "RepGet esamina il sito e conferma lavoro necessario, accesso, ambito e proposta. Nessuna modifica senza approvazione.",
    pending: "Revisione in attesa:",
    pendingBody: "questo piano si basa sulla richiesta inviata, non su risultati di audit verificati.",
  },
};
const de: WebsiteImprovementsCopy = {
  metaTitle: "Website-Verbesserungen durch ein echtes Team",
  metaDescription:
    "Behalten Sie Ihre Website und machen Sie sie besser. Sagen Sie uns, was zu tun ist, erhalten Sie Plan und Angebot und genehmigen Sie jede Änderung.",
  hero: {
    eyebrow: "RepGet Website-Optimierung",
    title: "Beheben, was nicht funktioniert.",
    titleEm: "Verbessern, was zählt.",
    body: "Ihre Website kann mehr. Von technischen Korrekturen bis zu einem besseren Erlebnis: Sie erhalten einen klaren Plan und ein echtes Team, das die entscheidenden Änderungen umsetzt.",
    composerLabel: "Machen wir Ihre Website besser.",
    composerSub: "Geben Sie Ihre bestehende Website ein. Wählen Sie, was Aufmerksamkeit braucht.",
    free: "Kostenlos starten",
    addressPlaceholder: "ihrewebsite.de",
    addressTag: "IHRE WEBSITE",
    suggestLabel: "Was möchten Sie verbessern?",
    moreOptions: "Weitere Optionen",
    placeholder: "Etwas Bestimmtes? Zum Beispiel: Meine Website ist langsam und das Kontaktformular funktioniert nicht. (Optional)",
    private: "Keine Änderungen ohne Ihre Freigabe",
    submit: "Meine Website verbessern",
    invalidAddress: "Geben Sie eine gültige Website-Adresse ein, z. B. ihrewebsite.de",
    captions: [
      ["Behalten Sie Ihre Website.", "Lassen Sie sie besser funktionieren."],
      ["Sagen Sie uns, was Aufmerksamkeit braucht.", "Wir helfen, den richtigen Umfang festzulegen."],
      ["Fordern Sie Ihren Prüfplan an.", "Keine Zahlung, keine automatischen Änderungen."],
    ],
    trust: ["Kostenlos starten", "Echte Designer & Entwickler", "Keine Kreditkarte nötig"],
    scrollHint: "Entdecken Sie, was wir beheben können",
  },
  strip: ["Design & Bedienbarkeit", "Technische Reparaturen", "Tempo & Mobil", "Sichtbarkeit in der Suche", "Direkte Zusammenarbeit"],
  wizard: {
    eyebrow: "EINE BESSERE WEBSITE BEGINNT HIER",
    title: "Was soll besser funktionieren?",
    body: "Wählen Sie einen Schwerpunkt. Nicht sicher, wo das Problem liegt? Wir können das Gesamtbild gemeinsam prüfen.",
    steps: ["Ihre Website", "Verbesserungsprioritäten", "Ihr Projekt"],
    badge: "Unverbindlich",
    chosenDefault: "Ihre Prioritäten",
    formTitle: "Sagen Sie uns, was Aufmerksamkeit braucht.",
    formBody: "Wir erstellen einen Prüfplan für Ihre bestehende Website und helfen, den richtigen Umfang festzulegen.",
    addressLabel: "Adresse Ihrer bestehenden Website",
    addressPlaceholder: "ihrewebsite.de",
    detailsLabel: "Etwas Bestimmtes?",
    detailsPlaceholder: "Beschreiben Sie das Problem, nennen Sie eine Seitenadresse oder sagen Sie uns, was Sie erreichen möchten.",
    note: "Kostenlose Anfrage. Keine Änderungen ohne Ihre Freigabe.",
    submit: "Meinen Verbesserungsplan erstellen",
    asideTitle: "Behalten, was funktioniert. Beheben, was nicht funktioniert.",
    asideBody: "Wir beginnen mit einer Prüfung, legen den Umfang gemeinsam fest und setzen nur vereinbarte Änderungen um.",
    asideItems: ["Priorisierte Prüfliste", "Persönliches Angebot", "Direkter Draht zu Ihrem Team"],
  },
  focus: {
    performance: {
      title: "Tempo & Performance",
      desc: "Ladezeiten verbessern und Seiten spürbar schneller machen.",
      short: "Langsame Website",
      goal: "Schnellere, flüssigere Seitenaufrufe",
      tasks: ["Ladezeit und Core Web Vitals", "Bild- und Ressourcenoptimierung", "Caching und Rendering-Performance"],
    },
    technical: {
      title: "Technische Korrekturen",
      desc: "Defekte Links, Fehler und fehlerhafte Seiten untersuchen.",
      short: "Fehler beheben",
      goal: "Eine zuverlässigere Website",
      tasks: ["Defekte Links und Fehlerseiten", "Konsolen- und Serverfehler", "Formulare und wichtige Interaktionen"],
    },
    experience: {
      title: "Design & mobile UX",
      desc: "Layouts, mobile Bedienbarkeit und visuelle Konsistenz verfeinern.",
      short: "Design verbessern",
      goal: "Ein stärkeres Nutzererlebnis",
      tasks: ["Responsive Layouts und Navigation", "Visuelle Konsistenz und Lesbarkeit", "Barrierefreiheit und Interaktion prüfen"],
    },
    seo: {
      title: "SEO & Sichtbarkeit",
      desc: "Die technischen Grundlagen für die Auffindbarkeit stärken.",
      short: "SEO verbessern",
      goal: "Stärkere Grundlagen für die Suche",
      tasks: ["Indexierbarkeit und Crawling", "Seitentitel und Metadaten", "Struktur und interne Links"],
    },
    conversion: {
      title: "Conversion & Anfragen",
      desc: "Hürden auf dem Weg vom Besucher zum Kunden abbauen.",
      short: "Mehr Anfragen",
      goal: "Ein klarerer Weg zur Handlung",
      tasks: ["Handlungsaufforderungen und Kontaktwege", "Anfrageformulare und Hürden im Checkout", "Analytics und Conversion-Tracking"],
    },
    functionality: {
      title: "Funktionen & Integrationen",
      desc: "Formulare, Buchungen, Zahlungen und Integrationen ergänzen oder reparieren.",
      short: "Funktion hinzufügen",
      goal: "Die Funktionen, die Ihr Unternehmen braucht",
      tasks: ["Benötigte Funktionen und Integrationen", "Kompatibilität und Umsetzungsumfang", "Durchgängige Funktionstests"],
    },
    review: {
      title: "Allgemeine Website-Prüfung",
      desc: "Nicht sicher? Wir helfen, die richtigen Verbesserungen festzulegen.",
      short: "Noch unsicher",
      goal: "Die richtigen Prioritäten finden",
      tasks: ["Technik- und Performance-Prüfung", "Nutzererlebnis und Suchgrundlagen", "Priorisierter Umfang und Angebot"],
    },
  },
  art: {
    performance: "Schnell von Grund auf.",
    technical: "TECHNISCHE PRÜFUNG",
    experienceDesktop: ["Weniger Hürden.", "Mehr Klarheit."],
    experiencePhone: "Gemacht für Mobilgeräte.",
    seoQuery: "Ihr Unternehmen",
    seoTitle: ["Machen Sie Ihre Website", "leichter auffindbar."],
    seoCaption: "Beispiel einer Suchvorschau",
    conversion: ["Entdecken", "Erkunden", "Vertrauen", "Anfragen"],
    functionality: "Alles verbunden.",
    functionalityCaption: "Formulare · Buchung · Integrationen",
    review: "Das ganze Bild sehen.",
  },
  showcase: {
    eyebrow: "EIN ANDERER WEG ZUR VERBESSERUNG",
    title: "Kein weiterer automatischer Bericht.",
    titleBr: "Ihr eigenes Expertenteam.",
    body: "Ein Bericht sagt Ihnen, was falsch sein könnte. Unser Team hilft Ihnen, es zu untersuchen, die Korrekturen abzustimmen und sie umzusetzen. Alles geschieht in Ihrem privaten RepGet-Arbeitsbereich.",
    cta: "Verbesserungsprojekt starten",
    project: "Ihr Website-Projekt",
    private: "Privates Gespräch",
    status: "In Arbeit",
    clientMessage: "Unsere mobilen Seiten sind langsam und Kunden sagen, dass sie das Anfrageformular nicht absenden können.",
    teamMessage: "Wir haben Ihre Anfrage erhalten. Wir prüfen die betroffenen Seiten und erstellen ein Angebot für die Korrekturen.",
    proposalTitle: "Verbesserungsangebot",
    proposalSub: "Version 01 · Bereit zur Prüfung",
    updateTitle: "Projekt-Update",
    updateBody: "Umfang freigegeben. Als Nächstes: Umsetzung.",
  },
  launch: {
    eyebrow: "WENIGER HÜRDEN. MEHR CHANCEN.",
    title: "Behalten, was funktioniert.",
    titleEm: "Alles andere auf ein neues Niveau heben.",
    body: "Von einer einzelnen defekten Funktion bis zu einem umfassenderen Verbesserungsprojekt: Investieren Sie dort, wo es einen Unterschied macht.",
    experience: {
      index: "01 / DAS ERLEBNIS",
      title: "Kleine Änderungen.",
      titleBr: "Stärkere Erlebnisse.",
      body: "Machen Sie es Menschen leichter, Ihre Leistungen zu entdecken, sich auf Ihrer Website zurechtzufinden und den nächsten Schritt zu gehen. Eine gezielte Verbesserung kann wertvoller sein als ein kompletter Neubau.",
      cta: "Das Erlebnis verbessern",
    },
    compare: {
      label: "Beispielhafte Website-Layouts vorher und nachher",
      before: "VORHER / BEISPIEL",
      beforeTitle: "Willkommen auf unserer Website",
      beforeLink: "Mehr erfahren",
      after: "NACHHER / BEISPIEL",
      afterBrand: "STUDIO N.",
      afterKicker: "GEMACHT, UM MEHR ZU LEISTEN",
      afterTitle: "Hinterlassen Sie einen besseren ersten Eindruck.",
      afterLink: "Kontakt aufnehmen ↗",
      disclaimer: "Beispielhafte Gestaltungsrichtung, kein gemessenes Ergebnis.",
    },
    foundation: {
      index: "02 / DAS FUNDAMENT",
      title: "Besser hinter den Kulissen.",
      body: "Defekte Funktionen, langsame Seiten und technische Hürden untersuchen. Korrekturen abstimmen und die Änderungen vor der Veröffentlichung testen.",
      console: "Umsetzungsablauf",
      process: "SICHERER ÄNDERUNGSPROZESS",
      steps: [
        ["Betroffene Seiten prüfen", "Erkennen"],
        ["Freigegebene Korrekturen umsetzen", "Umsetzen"],
        ["Prüfen und testen", "Validieren"],
        ["Mit Freigabe veröffentlichen", "Ausliefern"],
      ],
    },
    next: {
      index: "03 / DAS NÄCHSTE KAPITEL",
      title: "Bessere Grundlagen. Mehr Raum zum Wachsen.",
      body: "Verbinden Sie Ihre verbesserte Website mit den Content-, Backlink- und Sichtbarkeits-Tools von RepGet, wann immer Sie bereit sind. Ihr Wachstumsabo bleibt optional.",
      core: "Ihre Website",
      coreSub: "Verbessertes Fundament",
      nodes: ["Suche", "KI-Sichtbarkeit", "Social Media"],
    },
    bottomNote: "Klarer Umfang vor jeder Änderung",
    bottomCta: "Jetzt Ihre Website verbessern",
  },
  faq: {
    eyebrow: "FRAGEN UND ANTWORTEN",
    title: "Alles, was Sie",
    titleBr: "wissen müssen.",
    body: "Jede Website ist anders. Wir helfen, die richtigen Verbesserungen festzulegen, bevor die Arbeit beginnt.",
    contact: "Mit unserem Team sprechen",
    items: [
      {
        q: "Muss ich meine Website neu bauen?",
        a: "Nein. Dieser Service ist für bestehende Websites gedacht. Wir behalten, was funktioniert, und vereinbaren die Verbesserungen, die Sie brauchen.",
      },
      {
        q: "Was, wenn ich nicht weiß, wo das Problem liegt?",
        a: "Wählen Sie eine allgemeine Prüfung und sagen Sie uns, was Sie erreichen möchten. Wir besprechen die passenden Prüfungen und erstellen einen individuellen Umfang.",
      },
      {
        q: "Ändern Sie meine Website automatisch?",
        a: "Nein. Ihre Anfrage eröffnet ein privates Projekt. Wir vereinbaren Umfang, Zugang, Preis und Freigabeprozess, bevor wir etwas ändern.",
      },
      {
        q: "Können Sie mit meiner bestehenden Plattform arbeiten?",
        a: "Sagen Sie uns, welche Plattform Sie nutzen, falls Sie es wissen. Wir prüfen die technischen Anforderungen und bestätigen die Kompatibilität, bevor Sie bezahlen.",
      },
      {
        q: "Wie erhalten Sie Zugang zu meiner Website?",
        a: "Senden Sie niemals Passwörter im Projektgespräch. Wenn Zugang nötig ist, fügen Sie unser Team als Benutzer auf Ihrer Website hinzu und entfernen Sie diesen Benutzer, wenn die Arbeit erledigt ist.",
      },
      {
        q: "Wie werden Verbesserungen mit Credits bezahlt?",
        a: "Ihr Angebot nennt den Umfang und die benötigten Credits aus demselben Credit-Guthaben, das Sie überall in RepGet nutzen. Prüfen Sie den Betrag und eine eventuell nötige Aufladung, bevor Sie die Zahlung bestätigen.",
      },
      {
        q: "Wie lange dauern Website-Verbesserungen?",
        a: "Das hängt vom Problem, der Komplexität, dem Zugang und den nötigen Tests ab. Ihr Angebot enthält den Zeitplan.",
      },
      {
        q: "Brauche ich ein RepGet-Wachstumsabo?",
        a: "Nein. Sie können Website-Verbesserungen unabhängig anfragen. Unsere Wachstums-Tools sind nach dem Projekt optional.",
      },
    ],
  },
  closing: {
    eyebrow: "IHRE WEBSITE KANN MEHR",
    title: "Ihre Website verdient mehr.",
    titleEm: "Packen wir es an.",
    body: "Beheben Sie die Probleme, die Ihre Website ausbremsen. Arbeiten Sie direkt mit echten Designern und Entwicklern, eine Verbesserung nach der anderen.",
    emailLabel: "Ihre E-Mail-Adresse",
    placeholder: "E-Mail-Adresse eingeben",
    submit: "Jetzt starten",
    note: "Starten Sie mit Ihrer bestehenden Website. Für ein Angebot ist keine Zahlung nötig.",
    needAddress: "E-Mail gespeichert. Geben Sie die Adresse Ihrer bestehenden Website ein.",
  },
  build: {
    back: "Zurück zu Ihrer Website",
    eyebrow: "IHR WEBSITE-VERBESSERUNGSPLAN",
    title: "Ihre Website hat",
    titleBr: "Potenzial für mehr.",
    subtitle: "Wir ordnen Ihre Anfrage in einen umsetzbaren Prüfplan. Technische Befunde werden vom Team geprüft, bevor wir Ihnen ein Angebot senden.",
    reminder: "Ihre Website & Prioritäten",
    labels: ["Ihre Anfrage verstehen", "Prüfprioritäten festlegen", "Verbesserungsplan erstellen", "Ihren Arbeitsbereich öffnen"],
    titles: ["Ihre Anfrage wird erfasst", "Prüfprioritäten werden festgelegt", "Ihr Verbesserungsplan entsteht", "Bereit für die Expertenprüfung"],
    heads: ["Jede Verbesserung beginnt mit der richtigen Frage.", "Konzentrieren Sie sich auf das Wesentliche.", "Ein klarer Plan für eine bessere Website.", "Ihr nächster Schritt ist ein echtes Gespräch."],
    desc: [
      "Wir haben die Adresse Ihrer bestehenden Website und den gewünschten Schwerpunkt.",
      "Wir ordnen Ihren Prioritäten die passenden Prüfungen zu.",
      "Diese Bereiche wird unser Team untersuchen und eingrenzen, bevor etwas geändert wird.",
      "Speichern Sie Ihre Anfrage und lassen Sie unser Team ein persönliches Angebot erstellen.",
    ],
    logs: ["Website-Daten werden geordnet...", "Passende Prüfungen werden ausgewählt...", "Ihre Prüfliste wird zusammengestellt...", "Ihr privater Arbeitsbereich wird vorbereitet..."],
    results: ["Website", "Prüfbereiche", "Nächster Schritt"],
    nextStep: "Expertenprüfung & Angebot",
    complete: "Erstellt",
    status: "Ihr Prüfplan wird erstellt",
    stageLabel: "Plan wird erstellt",
    ready: "Prüfplan bereit",
    statusReady: "Ihre Anfrage ist bereit für unser Team",
    save: "Meinen Plan speichern",
    editorLive: "PLANERSTELLUNG",
    planLabel: "IHR VERBESSERUNGSPLAN",
    reviewPending: "Prüfung ausstehend",
    toVerify: "Wird vom Team geprüft",
    toReview: "Zu prüfen",
    disclaimer: "Dies ist eine Checkliste auf Basis Ihrer Anfrage, kein Live-Audit. Unser Team prüft die Probleme, bevor ein Angebot für Arbeiten erstellt wird.",
    defaultWebsite: "Ihre Website",
  },
  register: {
    kicker: "IHR PROJEKT KANN STARTEN",
    label: "01 / VERBESSERUNGSPROJEKT",
    title: "Besser beginnt",
    titleEm: "genau hier.",
    body: "Ihre Prioritäten liegen unserem Team vor. Lassen Sie uns Ihre bestehende Website besser machen.",
    artLabel: "Ein leuchtendes Website-Projekt-Symbol, verbunden mit Design und Entwicklung, das ein prüfbereites Projekt darstellt.",
    artLeft: "Prüfplan erstellt",
    artRight: "Privates Projekt",
    revealType: "IHRE WEBSITE",
    revealFocus: "VERBESSERUNGSSCHWERPUNKT",
    note: "Ihre Website und Ihr Prüfplan warten auf Sie.",
    ready: "Briefing bereit",
    formTitle: "Speichern Sie Ihren Verbesserungsplan.",
    formBody: "Öffnen Sie Ihren privaten Arbeitsbereich und lernen Sie Ihr Website-Team kennen.",
    projectName: "Unternehmensname",
    projectPlaceholder: "Name Ihres Unternehmens",
    trust: "Kostenlos starten. Keine Zahlung nötig.",
    headTitle: "Ihr Verbesserungsplan ist bereit.",
    headSubtitle: "Speichern Sie Ihre Anfrage und eröffnen Sie ein privates Gespräch mit Ihrem RepGet-Team.",
  },
  brief: {
    website: "Website: {domain}",
    focus: "Schwerpunkt: {focus}",
    page: "Eingereichte Seite: {url}",
    fallback: "Bitte prüfen Sie meine Website mit Schwerpunkt {focus}.",
  },
  plan: {
    kicker: "REPGET · WEBSITE-OPTIMIERUNG",
    title: "Prüfplan für {domain}",
    request: "Anfrage des Kunden",
    noDetails: "Keine weiteren Angaben.",
    checks: "Durchzuführende Prüfungen",
    next: "Nächster Schritt",
    nextBody: "RepGet prüft die Website und bestätigt den nötigen Aufwand, Zugang, Umfang und das Angebot. Keine Änderungen ohne Freigabe.",
    pending: "Prüfung ausstehend:",
    pendingBody: "dieser Plan basiert auf der eingereichten Anfrage, nicht auf geprüften Audit-Befunden.",
  },
};
const ro: WebsiteImprovementsCopy = {
  metaTitle: "Îmbunătățiri de site cu o echipă reală",
  metaDescription:
    "Păstrați site-ul și faceți-l să funcționeze mai bine. Spuneți-ne ce trebuie revizuit, primiți un plan și o propunere și aprobați fiecare schimbare.",
  hero: {
    eyebrow: "RepGet Îmbunătățiri Site",
    title: "Remediați ce nu funcționează.",
    titleEm: "Îmbunătățiți ce contează.",
    body: "Site-ul dumneavoastră poate face mai mult. De la remedieri tehnice la o experiență mai bună, primiți un plan clar și o echipă reală care face modificările care contează.",
    composerLabel: "Haideți să vă îmbunătățim site-ul.",
    composerSub: "Introduceți site-ul existent. Alegeți ce necesită atenție.",
    free: "Gratuit la început",
    addressPlaceholder: "siteuldvs.ro",
    addressTag: "SITE-UL DUMNEAVOASTRĂ",
    suggestLabel: "Ce doriți să îmbunătățiți?",
    moreOptions: "Mai multe opțiuni",
    placeholder: "Ceva anume? De exemplu, site-ul meu este lent și formularul de contact nu funcționează. (Opțional)",
    private: "Nicio modificare fără aprobarea dumneavoastră",
    submit: "Îmbunătățiți-mi site-ul",
    invalidAddress: "Introduceți o adresă de site validă, de ex. siteuldvs.ro",
    captions: [
      ["Păstrați-vă site-ul.", "Faceți-l să funcționeze mai bine."],
      ["Spuneți-ne ce necesită atenție.", "Vă ajutăm să stabiliți aria de lucru potrivită."],
      ["Solicitați planul de analiză.", "Fără plată și fără modificări automate."],
    ],
    trust: ["Gratuit la început", "Designeri și dezvoltatori reali", "Fără card de credit"],
    scrollHint: "Descoperiți ce putem remedia",
  },
  strip: ["Design și utilizare", "Reparații tehnice", "Viteză și mobil", "Vizibilitate în căutare", "Colaborare directă"],
  wizard: {
    eyebrow: "UN SITE MAI BUN ÎNCEPE AICI",
    title: "Ce trebuie să funcționeze mai bine?",
    body: "Alegeți o zonă pe care să ne concentrăm. Nu știți sigur ce nu merge? Putem analiza împreună imaginea de ansamblu.",
    steps: ["Site-ul dumneavoastră", "Priorități de îmbunătățire", "Proiectul dumneavoastră"],
    badge: "Fără obligații",
    chosenDefault: "Prioritățile dumneavoastră",
    formTitle: "Spuneți-ne ce necesită atenție.",
    formBody: "Pregătim un plan de analiză pentru site-ul existent și vă ajutăm să stabiliți aria de lucru potrivită.",
    addressLabel: "Adresa site-ului existent",
    addressPlaceholder: "siteuldvs.ro",
    detailsLabel: "Ceva anume?",
    detailsPlaceholder: "Descrieți problema, trimiteți adresa unei pagini sau spuneți-ne ce doriți să obțineți.",
    note: "Solicitare gratuită. Nicio modificare fără aprobarea dumneavoastră.",
    submit: "Pregătiți planul meu de îmbunătățire",
    asideTitle: "Păstrați ce funcționează. Remediați restul.",
    asideBody: "Începem cu o analiză, stabilim împreună aria de lucru și facem doar modificările convenite.",
    asideItems: ["Listă de verificare prioritizată", "Propunere personalizată", "Acces direct la echipa dumneavoastră"],
  },
  focus: {
    performance: {
      title: "Viteză și performanță",
      desc: "Reduceți timpii de încărcare și faceți paginile mai rapide.",
      short: "Site lent",
      goal: "Pagini care se încarcă mai rapid și mai fluid",
      tasks: ["Încărcare și Core Web Vitals", "Optimizarea imaginilor și resurselor", "Cache și performanța de afișare"],
    },
    technical: {
      title: "Remedieri tehnice",
      desc: "Investigăm linkuri rupte, erori și pagini care nu funcționează.",
      short: "Remediați erorile",
      goal: "Un site mai fiabil",
      tasks: ["Linkuri rupte și pagini de eroare", "Erori de consolă și de server", "Formulare și interacțiuni cheie"],
    },
    experience: {
      title: "Design și UX pe mobil",
      desc: "Rafinați aspectul, utilizarea pe mobil și coerența vizuală.",
      short: "Design mai bun",
      goal: "O experiență mai bună pentru utilizatori",
      tasks: ["Aspect adaptiv și navigare", "Coerență vizuală și lizibilitate", "Verificări de accesibilitate și interacțiune"],
    },
    seo: {
      title: "SEO și vizibilitate",
      desc: "Întăriți fundația tehnică pentru a fi găsit în căutări.",
      short: "SEO mai bun",
      goal: "O fundație mai solidă pentru căutare",
      tasks: ["Indexare și accesare de către crawleri", "Titluri de pagină și metadate", "Structură și linkuri interne"],
    },
    conversion: {
      title: "Conversii și solicitări",
      desc: "Reduceți obstacolele de la vizitator la client.",
      short: "Mai multe solicitări",
      goal: "Un drum mai clar spre acțiune",
      tasks: ["Îndemnuri la acțiune și căi de contact", "Formulare de solicitare și obstacole la plată", "Analiză și urmărirea conversiilor"],
    },
    functionality: {
      title: "Funcții și integrări",
      desc: "Adăugați sau reparați formulare, rezervări, plăți și integrări.",
      short: "Adăugați o funcție",
      goal: "Funcțiile de care are nevoie afacerea dumneavoastră",
      tasks: ["Funcții și integrări necesare", "Compatibilitate și aria implementării", "Testarea completă a funcționalității"],
    },
    review: {
      title: "Analiză generală a site-ului",
      desc: "Nu sunteți sigur? Vă ajutăm să stabiliți îmbunătățirile potrivite.",
      short: "Nu știu încă",
      goal: "Găsirea priorităților potrivite",
      tasks: ["Analiză tehnică și de performanță", "Experiența utilizatorului și fundația pentru căutare", "Arie de lucru prioritizată și propunere"],
    },
  },
  art: {
    performance: "Rapid prin design.",
    technical: "ANALIZĂ TEHNICĂ",
    experienceDesktop: ["Mai puține obstacole.", "Mai multă claritate."],
    experiencePhone: "Gândit pentru mobil.",
    seoQuery: "afacerea dumneavoastră",
    seoTitle: ["Faceți-vă site-ul", "mai ușor de găsit."],
    seoCaption: "Exemplu de previzualizare în căutare",
    conversion: ["Descoperire", "Explorare", "Încredere", "Solicitare"],
    functionality: "Totul conectat.",
    functionalityCaption: "Formulare · Rezervări · Integrări",
    review: "Vedeți imaginea completă.",
  },
  showcase: {
    eyebrow: "UN ALT MOD DE A ÎMBUNĂTĂȚI",
    title: "Nu încă un raport automat.",
    titleBr: "Propria dumneavoastră echipă de experți.",
    body: "Un raport vă spune ce ar putea fi în neregulă. Echipa noastră vă ajută să investigați, să stabiliți remedierile și să le puneți în practică. Totul se întâmplă în spațiul dumneavoastră de lucru privat din RepGet.",
    cta: "Începeți un proiect de îmbunătățire",
    project: "Proiectul site-ului dumneavoastră",
    private: "Conversație privată",
    status: "În desfășurare",
    clientMessage: "Paginile noastre pe mobil sunt lente, iar clienții spun că nu pot trimite formularul de solicitare.",
    teamMessage: "Am primit solicitarea dumneavoastră. Vom analiza paginile afectate și vom pregăti o propunere pentru remedieri.",
    proposalTitle: "Propunere de îmbunătățire",
    proposalSub: "Versiunea 01 · Gata de analiză",
    updateTitle: "Noutăți despre proiect",
    updateBody: "Aria de lucru a fost aprobată. Urmează: implementarea.",
  },
  launch: {
    eyebrow: "MAI PUȚINE OBSTACOLE. MAI MULTE OPORTUNITĂȚI.",
    title: "Păstrați ce funcționează.",
    titleEm: "Ridicați nivelul pentru tot restul.",
    body: "De la o singură funcție defectă la un proiect de îmbunătățire mai complet, investiți acolo unde poate face diferența.",
    experience: {
      index: "01 / EXPERIENȚA",
      title: "Schimbări mici.",
      titleBr: "Experiențe mai puternice.",
      body: "Faceți-le oamenilor mai ușor să vă descopere serviciile, să navigheze pe site și să facă pasul următor. O îmbunătățire bine țintită poate valora mai mult decât o reconstrucție completă.",
      cta: "Îmbunătățiți experiența",
    },
    compare: {
      label: "Exemple ilustrative de site înainte și după",
      before: "ÎNAINTE / EXEMPLU",
      beforeTitle: "Bun venit pe site-ul nostru",
      beforeLink: "Aflați mai multe",
      after: "DUPĂ / EXEMPLU",
      afterBrand: "STUDIOUL N.",
      afterKicker: "CREAT SĂ FACĂ MAI MULT",
      afterTitle: "Faceți o primă impresie mai bună.",
      afterLink: "Contactați-ne ↗",
      disclaimer: "Direcție de design ilustrativă, nu un rezultat măsurat.",
    },
    foundation: {
      index: "02 / FUNDAȚIA",
      title: "Mai bine în culise.",
      body: "Investigați funcțiile defecte, paginile lente și barierele tehnice. Stabiliți remedierile, apoi testați modificările înainte de lansare.",
      console: "Flux de implementare",
      process: "PROCES SIGUR DE MODIFICARE",
      steps: [
        ["Analiza paginilor afectate", "Identificare"],
        ["Aplicarea remedierilor aprobate", "Implementare"],
        ["Verificare și testare", "Validare"],
        ["Lansare cu aprobare", "Livrare"],
      ],
    },
    next: {
      index: "03 / CAPITOLUL URMĂTOR",
      title: "O fundație mai bună. Mai mult loc de creștere.",
      body: "Conectați site-ul îmbunătățit la instrumentele RepGet de conținut, backlinkuri și vizibilitate oricând sunteți pregătit. Abonamentul de creștere rămâne opțional.",
      core: "Site-ul dumneavoastră",
      coreSub: "Fundație îmbunătățită",
      nodes: ["Căutare", "Vizibilitate AI", "Social media"],
    },
    bottomNote: "Arie de lucru clară înainte de orice modificare",
    bottomCta: "Începeți să vă îmbunătățiți site-ul",
  },
  faq: {
    eyebrow: "ÎNTREBĂRI ȘI RĂSPUNSURI",
    title: "Tot ce trebuie",
    titleBr: "să știți.",
    body: "Fiecare site este diferit. Vă ajutăm să stabiliți îmbunătățirile potrivite înainte de a începe lucrul.",
    contact: "Vorbiți cu echipa noastră",
    items: [
      {
        q: "Trebuie să-mi refac site-ul?",
        a: "Nu. Acest serviciu este gândit pentru site-uri existente. Păstrăm ce funcționează și stabilim împreună îmbunătățirile de care aveți nevoie.",
      },
      {
        q: "Ce fac dacă nu știu ce nu funcționează?",
        a: "Alegeți o analiză generală și spuneți-ne ce doriți să obțineți. Discutăm verificările relevante și pregătim o arie de lucru personalizată.",
      },
      {
        q: "Îmi veți modifica site-ul automat?",
        a: "Nu. Solicitarea dumneavoastră deschide un proiect privat. Stabilim aria de lucru, accesul, prețul și procesul de aprobare înainte de a face modificări.",
      },
      {
        q: "Puteți lucra pe platforma pe care o folosesc?",
        a: "Spuneți-ne ce platformă folosiți, dacă știți. Analizăm cerințele tehnice și confirmăm compatibilitatea înainte să plătiți.",
      },
      {
        q: "Cum obțineți acces la site-ul meu?",
        a: "Nu trimiteți niciodată parole în conversația proiectului. Când este nevoie de acces, adăugați echipa noastră ca utilizator pe site-ul dumneavoastră și ștergeți acel utilizator după finalizarea lucrării.",
      },
      {
        q: "Cum se plătesc îmbunătățirile cu credite?",
        a: "Propunerea dumneavoastră precizează aria de lucru și creditele necesare, din același sold de credite pe care îl folosiți în tot RepGet. Verificați suma și eventuala reîncărcare necesară înainte de a confirma plata.",
      },
      {
        q: "Cât durează îmbunătățirile site-ului?",
        a: "Depinde de problemă, complexitate, acces și testele necesare. Propunerea dumneavoastră include calendarul.",
      },
      {
        q: "Am nevoie de un abonament de creștere RepGet?",
        a: "Nu. Puteți solicita îmbunătățiri pentru site în mod independent. Instrumentele noastre de creștere sunt opționale după proiect.",
      },
    ],
  },
  closing: {
    eyebrow: "SITE-UL DUMNEAVOASTRĂ POATE FACE MAI MULT",
    title: "Site-ul dumneavoastră merită mai mult.",
    titleEm: "Haideți să facem asta.",
    body: "Remediați problemele care vă țin site-ul pe loc. Lucrați direct cu designeri și dezvoltatori reali, câte o îmbunătățire pe rând.",
    emailLabel: "Adresa dumneavoastră de e-mail",
    placeholder: "Introduceți adresa de e-mail",
    submit: "Începeți acum",
    note: "Porniți de la site-ul existent. Nu este necesară nicio plată pentru a cere o propunere.",
    needAddress: "E-mail salvat. Introduceți adresa site-ului existent.",
  },
  build: {
    back: "Înapoi la site-ul dumneavoastră",
    eyebrow: "PLANUL DE ÎMBUNĂTĂȚIRE A SITE-ULUI",
    title: "Site-ul dumneavoastră are",
    titleBr: "loc să facă mai mult.",
    subtitle: "Organizăm solicitarea dumneavoastră într-un plan de analiză concret. Echipa va verifica constatările tehnice înainte de a vă trimite o propunere.",
    reminder: "Site-ul și prioritățile dumneavoastră",
    labels: ["Înțelegerea solicitării", "Stabilirea priorităților", "Pregătirea planului", "Deschiderea spațiului de lucru"],
    titles: ["Înțelegem solicitarea dumneavoastră", "Stabilim prioritățile analizei", "Pregătim planul de îmbunătățire", "Gata pentru analiza experților"],
    heads: ["Orice îmbunătățire începe cu întrebarea potrivită.", "Concentrați-vă pe ce contează.", "Un plan clar pentru un site mai bun.", "Următorul pas este o conversație reală."],
    desc: [
      "Avem adresa site-ului existent și direcția solicitată.",
      "Asociem prioritățile dumneavoastră cu verificările relevante.",
      "Acestea sunt zonele pe care echipa noastră le va investiga și delimita înainte de a face modificări.",
      "Salvați solicitarea și lăsați echipa noastră să pregătească o propunere personalizată.",
    ],
    logs: ["Organizăm datele site-ului...", "Selectăm verificările relevante...", "Alcătuim lista de verificare...", "Pregătim spațiul de lucru privat..."],
    results: ["Site", "Zone de analizat", "Pasul următor"],
    nextStep: "Analiza experților și propunere",
    complete: "Pregătit",
    status: "Pregătim planul de analiză",
    stageLabel: "Pregătim planul",
    ready: "Planul de analiză este gata",
    statusReady: "Solicitarea dumneavoastră este gata pentru echipa noastră",
    save: "Salvați planul",
    editorLive: "PREGĂTIREA PLANULUI",
    planLabel: "PLANUL DUMNEAVOASTRĂ DE ÎMBUNĂTĂȚIRE",
    reviewPending: "Analiză în așteptare",
    toVerify: "De verificat de echipă",
    toReview: "De analizat",
    disclaimer: "Aceasta este o listă de verificare bazată pe solicitarea dumneavoastră, nu un audit în timp real. Echipa noastră va verifica problemele înainte de a oferi un preț pentru orice lucrare.",
    defaultWebsite: "Site-ul dumneavoastră",
  },
  register: {
    kicker: "PROIECTUL DUMNEAVOASTRĂ ESTE GATA SĂ ÎNCEAPĂ",
    label: "01 / PROIECT DE ÎMBUNĂTĂȚIRE",
    title: "Mai bine începe",
    titleEm: "chiar aici.",
    body: "Prioritățile dumneavoastră sunt gata pentru echipa noastră. Haideți să facem site-ul existent să funcționeze mai bine.",
    artLabel: "O pictogramă luminoasă de proiect web, conectată la design și dezvoltare, care reprezintă un proiect gata de analiză.",
    artLeft: "Plan de analiză pregătit",
    artRight: "Proiect privat",
    revealType: "SITE-UL DUMNEAVOASTRĂ",
    revealFocus: "DIRECȚIA DE ÎMBUNĂTĂȚIRE",
    note: "Site-ul și planul de analiză vă vor aștepta.",
    ready: "Brief pregătit",
    formTitle: "Salvați planul de îmbunătățire.",
    formBody: "Deschideți spațiul de lucru privat și cunoașteți echipa care se ocupă de site.",
    projectName: "Numele afacerii",
    projectPlaceholder: "Numele afacerii dumneavoastră",
    trust: "Gratuit la început. Fără plată.",
    headTitle: "Planul dumneavoastră de îmbunătățire este gata.",
    headSubtitle: "Salvați solicitarea și deschideți o conversație privată cu echipa RepGet.",
  },
  brief: {
    website: "Site: {domain}",
    focus: "Direcție: {focus}",
    page: "Pagina trimisă: {url}",
    fallback: "Vă rog să analizați site-ul meu pentru: {focus}.",
  },
  plan: {
    kicker: "REPGET · ÎMBUNĂTĂȚIRI SITE",
    title: "Plan de analiză pentru {domain}",
    request: "Solicitarea clientului",
    noDetails: "Fără detalii suplimentare.",
    checks: "Verificări de efectuat",
    next: "Pasul următor",
    nextBody: "RepGet analizează site-ul și confirmă lucrările necesare, accesul, aria de lucru și propunerea. Nicio modificare fără aprobare.",
    pending: "Analiză în așteptare:",
    pendingBody: "acest plan se bazează pe solicitarea trimisă, nu pe constatări de audit verificate.",
  },
};

export const WEBSITE_IMPROVEMENTS_COPY: Record<Locale, WebsiteImprovementsCopy> = { en, es, fr, it, de, ro };
