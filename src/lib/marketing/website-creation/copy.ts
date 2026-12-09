import type { Locale } from "@/lib/i18n/config";
import type { CreationType } from "@/lib/website-projects/workspace-shared";

/**
 * The public /website-creation page and its funnel (Dec 8 ticket, the
 * client's repget-website-creation-v7.html), in six languages. The texts are
 * the mockup's, with the client's decisions of 2026-12-08 applied: one credit
 * wallet (never "service credits"), one quote per project, and the concept is
 * a fixed design per website type, not AI ("Built by real people" stays).
 *
 * Names of real websites and of the studio are not here: they are the same in
 * every language and live in the page.
 */
export type IdeaChip = { t: string; type: CreationType; icon: string; idea: string };

export type WebsiteCreationCopy = {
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
    placeholder: string;
    suggestLabel: string;
    moreIdeas: string;
    moreIdeasTitle: string;
    private: string;
    submit: string;
    /** The textarea's own message when it is empty, and when it is too short for a brief. */
    required: string;
    tooShort: string;
    /** The three captions under the composer as the hero is pinned: plain text, then the bold part. */
    captions: [[string, string], [string, string], [string, string]];
    trust: [string, string, string];
    scrollHint: string;
  };
  ideaSets: [IdeaChip[], IdeaChip[], IdeaChip[]];
  /** The idea "Start a similar project" puts in the hero. */
  hospitalityIdea: string;
  strip: [string, string, string, string, string];
  wizard: {
    eyebrow: string;
    title: string;
    titleBr: string;
    body: string;
    steps: [string, string, string];
    badge: string;
    /** The brief form's eyebrow before a type is chosen. */
    chosenDefault: string;
    formTitle: string;
    formBody: string;
    nameLabel: string;
    namePlaceholder: string;
    ideaLabel: string;
    ideaPlaceholder: string;
    note: string;
    submit: string;
    asideTitle: string;
    asideBody: string;
    asideItems: [string, string, string];
    chooseType: string;
  };
  types: Record<CreationType, { title: string; desc: string; pages: string[]; goal: string }>;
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
    realLabel: string;
    conceptLabel: string;
    imageStudio: { index: string; body: string; visit: string; alt: string };
    aurenia: { index: string; body: string; similar: string; alt: string; chromeLabel: string };
    dumitru: { index: string; body: string; visit: string; alt: string };
    disclosure: string;
    build: { index: string; title: string; body: string; checks: [string, string, string] };
    growth: {
      index: string;
      title: string;
      body: string;
      domain: string;
      ready: string;
      tiles: [[string, string], [string, string], [string, string]];
      next: string;
    };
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
    /** When the hero has no idea yet: the email is kept and the visitor is sent to the idea. */
    needIdea: string;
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
    complete: string;
    status: string;
    ready: string;
    statusReady: string;
    save: string;
    editorLive: string;
    previewAddress: string;
    skeleton: string;
    previewTitle: string;
  };
  register: {
    kicker: string;
    label: string;
    title: string;
    titleBr: string;
    titleEm: string;
    body: string;
    artLabel: string;
    artLeft: string;
    artRight: string;
    revealType: string;
    revealPages: string;
    note: string;
    ready: string;
    formTitle: string;
    formBody: string;
    projectName: string;
    projectPlaceholder: string;
    trust: string;
    /** The build head once the register panel shows. */
    headTitle: string;
    headSubtitle: string;
    /** "{name}'s website project", when no project name is given. */
    defaultName: string;
  };
  /** The fixed concept design shown for each website type (concept-templates.ts). */
  concept: {
    fallbackName: string;
    label: string;
    headings: Record<CreationType, string>;
    /** The word in each heading drawn in the accent colour. */
    accents: Record<CreationType, string>;
    subheads: Record<CreationType, string>;
    windowTitles: Record<CreationType, string>;
    nav: [string, string, string, string];
    navShop: string;
    cta: string;
    stat: string;
    artLabel: string;
    barTitle: string;
    barVisual: string;
    barStore: string;
    metrics: [string, string, string];
    metricStore: string;
    bands: [string, string, string];
    directionEditorial: string;
    directionClean: string;
    structureLabel: string;
    structurePortfolio: string;
    structureStore: string;
    structureDefault: string;
    structureBody: string;
    nextLabel: string;
    nextTitle: string;
    nextBody: string;
    footer: string;
    documentTitle: string;
  };
};

const en: WebsiteCreationCopy = {
  metaTitle: "Website creation by a real team",
  metaDescription:
    "Describe your idea, see a free first concept and work with RepGet's designers and developers in a private project. One proposal before work begins.",
  hero: {
    eyebrow: "RepGet website creation",
    title: "Your idea.",
    titleEm: "Built for the world.",
    body: "From the first idea to a website that gets you discovered. See your vision take shape, then work directly with the team that brings it to life.",
    composerLabel: "Let’s build something brilliant.",
    composerSub: "Describe your idea. We’ll shape the website around it.",
    free: "Free to start",
    placeholder: "I want to create a modern website for my business, where customers can discover my services and get in touch...",
    suggestLabel: "Try one of these ideas",
    moreIdeas: "More ideas",
    moreIdeasTitle: "Show more example ideas",
    private: "No website or domain needed",
    submit: "Bring my idea to life",
    required: "Describe the website you would like to build.",
    tooShort: "Tell us a little more: at least 20 characters.",
    captions: [
      ["Start with a few words.", "We'll take it from there."],
      ["Choose an idea or write your own.", "See it take shape."],
      ["No domain needed.", "Your first concept is free."],
    ],
    trust: ["Free to start", "Built by real people", "No credit card required"],
    scrollHint: "See what we can build",
  },
  ideaSets: [
    [
      { t: "Business website", type: "business", icon: "building", idea: "I want to create a professional website for my business, showcase my services and attract more customer enquiries." },
      { t: "Online store", type: "store", icon: "bag", idea: "I want to launch an online store with a beautiful product catalogue, easy checkout and a premium shopping experience." },
      { t: "Creative portfolio", type: "portfolio", icon: "image", idea: "I want to build a creative portfolio that showcases my best work, tells my story and helps clients book me." },
      { t: "Personal brand", type: "personal", icon: "user", idea: "I want to create a personal brand website with my story, expertise, services and a clear way to contact me." },
    ],
    [
      { t: "Restaurant & cafe", type: "business", icon: "building", idea: "I want a stylish website for my restaurant, with our menu, photos, opening hours and a reservation form." },
      { t: "Real estate", type: "business", icon: "globe", idea: "I want a modern real estate website featuring property listings, beautiful photography and enquiry forms." },
      { t: "Product launch", type: "landing", icon: "rocket", idea: "I want a high-converting landing page for a new product, with its benefits, pricing and a strong call to action." },
      { t: "Photography studio", type: "portfolio", icon: "image", idea: "I want an editorial photography website with beautiful galleries, my services and a booking enquiry form." },
    ],
    [
      { t: "Consulting business", type: "business", icon: "building", idea: "I want a credible consulting website that explains my expertise, services and lets potential clients schedule a consultation." },
      { t: "Fashion store", type: "store", icon: "bag", idea: "I want a minimalist fashion ecommerce website with collections, product pages and a smooth checkout." },
      { t: "Event website", type: "landing", icon: "calendar", idea: "I want a beautiful event website with the programme, location, registration and important information for guests." },
      { t: "Something unique", type: "other", icon: "spark", idea: "I want to build something unique. My idea is a website that helps people..." },
    ],
  ],
  hospitalityIdea: "I want to create an elegant hospitality website with beautiful photography, rooms and experiences, and a clear booking journey.",
  strip: ["Custom design", "Professional development", "Mobile-first", "SEO foundations", "Direct collaboration"],
  wizard: {
    eyebrow: "Let's make it real",
    title: "What kind of website",
    titleBr: "are we building?",
    body: "Choose your starting point. We'll create a first concept around your idea, not a generic template you have to figure out yourself.",
    steps: ["Website type", "Your idea", "Your project"],
    badge: "Private by design",
    chosenDefault: "Your business website",
    formTitle: "Give us something to build on.",
    formBody: "Just a few words are enough to create a starting concept. You can refine everything later with your project team.",
    nameLabel: "Business or project name",
    namePlaceholder: "e.g. Studio North",
    ideaLabel: "Tell us about your idea",
    ideaPlaceholder: "What do you do? Who is it for? What should your website help you achieve?",
    note: "Concept preview is free. No obligation to purchase.",
    submit: "Bring my idea to life",
    asideTitle: "From idea to concept.",
    asideBody: "We'll turn these details into a first visual direction, then open a private project for our team to refine it with you.",
    asideItems: ["Personalized website outline", "First design concept", "Direct access to your team"],
    chooseType: "Choose a website type and tell us about your idea.",
  },
  types: {
    business: { title: "Business website", desc: "Build trust, attract enquiries and showcase your services.", pages: ["Home", "About", "Services", "Contact"], goal: "Generate qualified enquiries" },
    store: { title: "Online store", desc: "Sell products with a brand-led shopping experience.", pages: ["Home", "Shop", "Product", "Cart", "Contact"], goal: "Turn visitors into customers" },
    personal: { title: "Personal brand", desc: "Make your expertise, story and ideas impossible to miss.", pages: ["Home", "About", "Expertise", "Contact"], goal: "Build trust and authority" },
    portfolio: { title: "Portfolio", desc: "Showcase creative projects and turn visitors into clients.", pages: ["Home", "Projects", "About", "Contact"], goal: "Showcase work and win enquiries" },
    landing: { title: "Landing page", desc: "Launch a product, campaign, event or new offer.", pages: ["Landing", "Offer", "Contact"], goal: "Turn attention into action" },
    other: { title: "Something unique", desc: "Have an idea that doesn't fit a category? Let's build it.", pages: ["Home", "About", "Features", "Contact"], goal: "Bring your unique idea online" },
  },
  showcase: {
    eyebrow: "A different way to build",
    title: "Not another website builder.",
    titleBr: "Your own project team.",
    body: "Share your ideas, discuss design, review progress and approve every milestone in one private RepGet workspace. No endless email threads.",
    cta: "Start a project",
    project: "Your website project",
    private: "Private conversation",
    status: "In progress",
    clientMessage: "We'd love something clean and contemporary, with room for our portfolio.",
    teamMessage: "We've prepared a first direction for your homepage. Let's review it together.",
    proposalTitle: "Homepage concept",
    proposalSub: "Version 01 · Ready for review",
    updateTitle: "Project update",
    updateBody: "Design approved. Next up: development.",
  },
  launch: {
    eyebrow: "MORE THAN A BEAUTIFUL WEBSITE",
    title: "Built to impress.",
    titleEm: "Designed to grow.",
    body: "A website should do more than look good. Every decision, from the first visual direction to the final line of code, is made with your business and your future customers in mind.",
    realLabel: "Real website",
    conceptLabel: "Design concept",
    imageStudio: {
      index: "01 / FILM & PHOTOGRAPHY",
      body: "A distinctive editorial presence for film production, photography and visual storytelling.",
      visit: "Visit imagestudio.com",
      alt: "Image Studio website reference with a cinematic production photograph",
    },
    aurenia: {
      index: "02 / HOSPITALITY",
      body: "Image-led storytelling, a distinctive sense of place and a clear booking journey.",
      similar: "Start a similar project",
      alt: "Aurenia Residences hospitality design concept with an interior photograph",
      chromeLabel: "Start a similar hospitality project",
    },
    dumitru: {
      index: "03 / PERSONAL BRAND",
      body: "A founder’s own website: his story, his projects and his blog, in three languages.",
      visit: "Visit dumitruculiuc.com",
      alt: "Dumitru Culiuc personal website reference",
    },
    disclosure:
      "Image Studio and Dumitru Culiuc are real websites. Aurenia Residences is an original design concept illustrating a possible direction, not a delivered client project.",
    build: {
      index: "02 / DEVELOPMENT & PERFORMANCE",
      title: "Beauty is nothing without substance.",
      body: "Responsive development, a clear technical foundation and the integrations agreed in your project scope.",
      checks: ["Responsive layout", "Clean structure", "SEO foundations"],
    },
    growth: {
      index: "03 / VISIBILITY AFTER LAUNCH",
      title: "Go live. Then go further.",
      body: "Connect your new website to RepGet's growth tools when you're ready to reach more people across search, AI and social.",
      domain: "Your website",
      ready: "Ready to connect",
      tiles: [
        ["Search", "Build visibility"],
        ["AI answers", "Get discovered"],
        ["Social", "Reach audiences"],
      ],
      next: "Your next chapter",
    },
    bottomNote: "Custom proposal before development begins",
    bottomCta: "Let's build your website",
  },
  faq: {
    eyebrow: "QUESTIONS, ANSWERED",
    title: "Everything you need",
    titleBr: "to know.",
    body: "Every business is different. We'll help define your project before development begins.",
    contact: "Speak with our team",
    items: [
      {
        q: "Is this an AI-generated website?",
        a: "The initial concept helps us understand your direction. Your website is designed and developed by our team according to the agreed scope. The concept is a starting point, not the finished website.",
      },
      {
        q: "Can I start if I don't have a website or domain?",
        a: "Absolutely. You only need an idea to open your project. We can discuss your preferred domain, hosting and other requirements inside your private workspace.",
      },
      {
        q: "What happens after I submit my idea?",
        a: "You'll create a free project workspace. Our team reviews your request, discusses the details with you and prepares a personalized proposal before development starts.",
      },
      {
        q: "How do credits pay for a website?",
        a: "Your proposal specifies the scope and the credits required, from the same credit balance you use across RepGet. Review the proposal and approve payment in your RepGet workspace before the agreed work begins. Your balance and any credits you still need are shown before you confirm.",
      },
      {
        q: "Can you build an online store or a portfolio?",
        a: "Yes. We can scope business websites, online stores, personal brands, portfolios, landing pages and other custom new website projects.",
      },
      {
        q: "How long does a new website take?",
        a: "Timing depends on the complexity, content, integrations and feedback required. Your personalized proposal will outline the estimated timeline and milestones.",
      },
      {
        q: "What happens after my website is launched?",
        a: "We'll agree the handover and any ongoing support as part of your project. You can also connect your website to RepGet's growth tools when you're ready; a growth subscription is optional.",
      },
    ],
  },
  closing: {
    eyebrow: "YOUR NEXT BIG IDEA STARTS HERE",
    title: "Build something new.",
    titleEm: "Make it unforgettable.",
    body: "Starting from scratch? We'll help turn your idea into a website. Real designers and developers, one simple starting point.",
    emailLabel: "Your email address",
    placeholder: "Enter your email address",
    submit: "Get started",
    note: "Continue to your private project. No website needed to get started.",
    needIdea: "Email saved. Tell us what website you want to build.",
  },
  build: {
    back: "Back to your idea",
    eyebrow: "YOUR WEBSITE PROJECT",
    title: "Your idea deserves",
    titleBr: "more than a template.",
    subtitle: "We are shaping your vision into a personalized starting concept. Follow your project as it takes shape.",
    reminder: "Your original idea",
    labels: ["Understand your idea", "Plan your website", "Prepare your first concept", "Open your workspace"],
    titles: ["Understanding your idea", "Shaping your website", "Building the first concept", "Your project is ready"],
    heads: ["Every idea needs the right foundation.", "The right structure makes all the difference.", "Your vision is becoming visible.", "Your first concept is ready."],
    desc: [
      "We are matching your brief with a suitable website direction.",
      "We suggest pages and features around your goals.",
      "A starting HTML layout is taking shape, ready for your team to refine.",
      "Save your concept and open your private project workspace.",
    ],
    logs: ["Organizing your original idea...", "Preparing your recommended pages...", "Writing HTML and assembling the preview...", "Preparing your private project workspace..."],
    results: ["Website direction", "Suggested pages", "Project goal"],
    complete: "Complete",
    status: "Preparing your website concept",
    ready: "Concept ready",
    statusReady: "Your first concept is ready",
    save: "Save my project",
    editorLive: "LIVE CONCEPT",
    previewAddress: "Your concept preview",
    skeleton: "Assembling your visual direction...",
    previewTitle: "Your website concept",
  },
  register: {
    kicker: "YOUR PROJECT IS READY TO BEGIN",
    label: "01 / WEBSITE PROJECT",
    title: "Something great",
    titleBr: "starts",
    titleEm: "here.",
    body: "Your idea is ready for our team. Let's turn it into a website that is truly yours.",
    artLabel: "A luminous website project icon, connected to design and development, representing a project ready for review.",
    artLeft: "Brief prepared",
    artRight: "Private project",
    revealType: "YOUR WEBSITE",
    revealPages: "RECOMMENDED PAGES",
    note: "Your idea and project brief will be waiting for you.",
    ready: "Brief ready",
    formTitle: "Make it yours.",
    formBody: "Save your project and meet your website team.",
    projectName: "Business / project name",
    projectPlaceholder: "Your future brand",
    trust: "Free to start. No domain or payment needed.",
    headTitle: "Your idea is ready for its next step.",
    headSubtitle: "One last step: save your concept into your private Website Projects workspace.",
    defaultName: "{name}’s website project",
  },
  concept: {
    fallbackName: "Your business",
    label: "First concept",
    headings: {
      business: "Built for a stronger first impression.",
      store: "A store with a considered point of view.",
      personal: "A refined digital presence.",
      portfolio: "Work presented with confidence.",
      landing: "A focused page with a clear purpose.",
      other: "A concept designed around your idea.",
    },
    accents: { business: "stronger", store: "considered", personal: "refined", portfolio: "confidence", landing: "focused", other: "designed" },
    subheads: {
      business: "Clarity, trust and conversion built into the structure.",
      store: "Editorial visuals and a stronger path to purchase.",
      personal: "A personal brand concept with elegance and authority.",
      portfolio: "A premium showcase for the work that matters most.",
      landing: "A simple, high-converting starting direction.",
      other: "A visual language shaped around your goals.",
    },
    windowTitles: {
      business: "A different perspective.",
      store: "Objects worth wanting.",
      personal: "A confident presence.",
      portfolio: "Curated stories.",
      landing: "A different perspective.",
      other: "A different perspective.",
    },
    nav: ["Home", "About", "Services", "Contact"],
    navShop: "Shop",
    cta: "View direction →",
    stat: "RepGet Website Studio",
    artLabel: "Concept artwork",
    barTitle: "Website concept",
    barVisual: "Visual direction",
    barStore: "Launch ready",
    metrics: ["Editorial layout", "Mobile first", "SEO foundation"],
    metricStore: "Product focus",
    bands: ["Recommended pages", "Design direction", "Built for"],
    directionEditorial: "Editorial · minimal",
    directionClean: "Clean · premium",
    structureLabel: "Structure",
    structurePortfolio: "Projects first",
    structureStore: "Product-led journey",
    structureDefault: "Trust-first experience",
    structureBody: "Clear sections, simplified navigation and a stronger first impression for the visitor.",
    nextLabel: "Next",
    nextTitle: "Refine with your team",
    nextBody: "Use your project workspace to request changes, upload assets and review your proposal.",
    footer: "Starting concept by RepGet",
    documentTitle: "{name} | Website concept",
  },
};

const es: WebsiteCreationCopy = {
  metaTitle: "Creación de sitios web con un equipo real",
  metaDescription:
    "Describa su idea, vea un primer concepto gratis y trabaje con los diseñadores de RepGet en un proyecto privado. Una propuesta antes de empezar.",
  hero: {
    eyebrow: "Creación de sitios web RepGet",
    title: "Su idea.",
    titleEm: "Hecha para el mundo.",
    body: "De la primera idea a un sitio web que hace que le descubran. Vea cómo su visión toma forma y trabaje directamente con el equipo que la hace realidad.",
    composerLabel: "Creemos algo brillante.",
    composerSub: "Describa su idea. Daremos forma al sitio web a su alrededor.",
    free: "Empiece gratis",
    placeholder: "Quiero crear un sitio web moderno para mi negocio, donde los clientes puedan descubrir mis servicios y ponerse en contacto...",
    suggestLabel: "Pruebe una de estas ideas",
    moreIdeas: "Más ideas",
    moreIdeasTitle: "Mostrar más ideas de ejemplo",
    private: "No necesita sitio web ni dominio",
    submit: "Dar vida a mi idea",
    required: "Describa el sitio web que le gustaría crear.",
    tooShort: "Cuéntenos un poco más: al menos 20 caracteres.",
    captions: [
      ["Empiece con unas pocas palabras.", "Nosotros nos encargamos del resto."],
      ["Elija una idea o escriba la suya.", "Véala tomar forma."],
      ["No necesita dominio.", "Su primer concepto es gratis."],
    ],
    trust: ["Empiece gratis", "Creado por personas reales", "Sin tarjeta de crédito"],
    scrollHint: "Vea lo que podemos crear",
  },
  ideaSets: [
    [
      { t: "Web de empresa", type: "business", icon: "building", idea: "Quiero crear un sitio web profesional para mi negocio, mostrar mis servicios y atraer más solicitudes de clientes." },
      { t: "Tienda online", type: "store", icon: "bag", idea: "Quiero lanzar una tienda online con un catálogo de productos atractivo, un pago sencillo y una experiencia de compra premium." },
      { t: "Portfolio creativo", type: "portfolio", icon: "image", idea: "Quiero crear un portfolio creativo que muestre mis mejores trabajos, cuente mi historia y ayude a los clientes a contratarme." },
      { t: "Marca personal", type: "personal", icon: "user", idea: "Quiero crear un sitio web de marca personal con mi historia, mi experiencia, mis servicios y una forma clara de contactarme." },
    ],
    [
      { t: "Restaurante y cafetería", type: "business", icon: "building", idea: "Quiero un sitio web con estilo para mi restaurante, con nuestra carta, fotos, horarios y un formulario de reservas." },
      { t: "Inmobiliaria", type: "business", icon: "globe", idea: "Quiero un sitio web inmobiliario moderno con anuncios de propiedades, fotografía cuidada y formularios de consulta." },
      { t: "Lanzamiento de producto", type: "landing", icon: "rocket", idea: "Quiero una landing page de alta conversión para un nuevo producto, con sus ventajas, precios y una llamada a la acción contundente." },
      { t: "Estudio de fotografía", type: "portfolio", icon: "image", idea: "Quiero un sitio web de fotografía editorial con galerías cuidadas, mis servicios y un formulario de solicitud de reserva." },
    ],
    [
      { t: "Consultoría", type: "business", icon: "building", idea: "Quiero un sitio web de consultoría creíble que explique mi experiencia y mis servicios y permita a los posibles clientes reservar una consulta." },
      { t: "Tienda de moda", type: "store", icon: "bag", idea: "Quiero una tienda online de moda minimalista con colecciones, páginas de producto y un pago fluido." },
      { t: "Web de evento", type: "landing", icon: "calendar", idea: "Quiero un sitio web atractivo para un evento con el programa, la ubicación, la inscripción y la información importante para los invitados." },
      { t: "Algo único", type: "other", icon: "spark", idea: "Quiero crear algo único. Mi idea es un sitio web que ayude a las personas..." },
    ],
  ],
  hospitalityIdea: "Quiero crear un elegante sitio web de hostelería con fotografía cuidada, habitaciones y experiencias, y un proceso de reserva claro.",
  strip: ["Diseño a medida", "Desarrollo profesional", "Pensado para móvil", "Bases SEO", "Colaboración directa"],
  wizard: {
    eyebrow: "Hagámoslo realidad",
    title: "¿Qué tipo de sitio web",
    titleBr: "vamos a crear?",
    body: "Elija su punto de partida. Crearemos un primer concepto en torno a su idea, no una plantilla genérica que tenga que descifrar usted mismo.",
    steps: ["Tipo de sitio web", "Su idea", "Su proyecto"],
    badge: "Privado por diseño",
    chosenDefault: "Su web de empresa",
    formTitle: "Denos algo sobre lo que construir.",
    formBody: "Bastan unas pocas palabras para crear un concepto inicial. Podrá perfeccionarlo todo más adelante con su equipo de proyecto.",
    nameLabel: "Nombre de la empresa o del proyecto",
    namePlaceholder: "p. ej. Studio North",
    ideaLabel: "Háblenos de su idea",
    ideaPlaceholder: "¿A qué se dedica? ¿Para quién es? ¿Qué debería ayudarle a conseguir su sitio web?",
    note: "La vista previa del concepto es gratuita. Sin obligación de compra.",
    submit: "Dar vida a mi idea",
    asideTitle: "De la idea al concepto.",
    asideBody: "Convertiremos estos datos en una primera dirección visual y abriremos un proyecto privado para que nuestro equipo la perfeccione con usted.",
    asideItems: ["Estructura web personalizada", "Primer concepto de diseño", "Acceso directo a su equipo"],
    chooseType: "Elija un tipo de sitio web y háblenos de su idea.",
  },
  types: {
    business: { title: "Web de empresa", desc: "Genere confianza, atraiga solicitudes y muestre sus servicios.", pages: ["Inicio", "Nosotros", "Servicios", "Contacto"], goal: "Generar solicitudes cualificadas" },
    store: { title: "Tienda online", desc: "Venda sus productos con una experiencia de compra centrada en su marca.", pages: ["Inicio", "Tienda", "Producto", "Carrito", "Contacto"], goal: "Convertir visitantes en clientes" },
    personal: { title: "Marca personal", desc: "Haga que su experiencia, su historia y sus ideas no pasen desapercibidas.", pages: ["Inicio", "Sobre mí", "Experiencia", "Contacto"], goal: "Generar confianza y autoridad" },
    portfolio: { title: "Portfolio", desc: "Muestre sus proyectos creativos y convierta a los visitantes en clientes.", pages: ["Inicio", "Proyectos", "Sobre mí", "Contacto"], goal: "Mostrar su trabajo y conseguir solicitudes" },
    landing: { title: "Landing page", desc: "Lance un producto, una campaña, un evento o una nueva oferta.", pages: ["Portada", "Oferta", "Contacto"], goal: "Convertir la atención en acción" },
    other: { title: "Algo único", desc: "¿Tiene una idea que no encaja en ninguna categoría? Creémosla juntos.", pages: ["Inicio", "Nosotros", "Funciones", "Contacto"], goal: "Llevar su idea única a internet" },
  },
  showcase: {
    eyebrow: "Otra forma de crear",
    title: "No es otro creador de webs.",
    titleBr: "Es su propio equipo de proyecto.",
    body: "Comparta sus ideas, hable del diseño, revise el avance y apruebe cada hito en un espacio de trabajo privado de RepGet. Sin interminables cadenas de correos.",
    cta: "Iniciar un proyecto",
    project: "Su proyecto web",
    private: "Conversación privada",
    status: "En curso",
    clientMessage: "Nos encantaría algo limpio y actual, con espacio para nuestro portfolio.",
    teamMessage: "Hemos preparado una primera dirección para su página de inicio. Revisémosla juntos.",
    proposalTitle: "Concepto de la página de inicio",
    proposalSub: "Versión 01 · Lista para revisión",
    updateTitle: "Novedades del proyecto",
    updateBody: "Diseño aprobado. Siguiente paso: desarrollo.",
  },
  launch: {
    eyebrow: "MÁS QUE UN SITIO WEB BONITO",
    title: "Hecho para impresionar.",
    titleEm: "Diseñado para crecer.",
    body: "Un sitio web debe hacer algo más que verse bien. Cada decisión, desde la primera dirección visual hasta la última línea de código, se toma pensando en su negocio y en sus futuros clientes.",
    realLabel: "Sitio web real",
    conceptLabel: "Concepto de diseño",
    imageStudio: {
      index: "01 / CINE Y FOTOGRAFÍA",
      body: "Una presencia editorial singular para producción audiovisual, fotografía y narrativa visual.",
      visit: "Visitar imagestudio.com",
      alt: "Referencia del sitio web de Image Studio con una fotografía de producción cinematográfica",
    },
    aurenia: {
      index: "02 / HOSTELERÍA",
      body: "Un relato guiado por la imagen, un marcado sentido del lugar y un proceso de reserva claro.",
      similar: "Iniciar un proyecto similar",
      alt: "Concepto de diseño de hostelería Aurenia Residences con una fotografía de interior",
      chromeLabel: "Iniciar un proyecto de hostelería similar",
    },
    dumitru: {
      index: "03 / MARCA PERSONAL",
      body: "La web propia de un fundador: su historia, sus proyectos y su blog, en tres idiomas.",
      visit: "Visitar dumitruculiuc.com",
      alt: "Referencia del sitio web personal de Dumitru Culiuc",
    },
    disclosure:
      "Image Studio y Dumitru Culiuc son sitios web reales. Aurenia Residences es un concepto de diseño original que ilustra una posible dirección, no un proyecto entregado a un cliente.",
    build: {
      index: "02 / DESARROLLO Y RENDIMIENTO",
      title: "La belleza no es nada sin sustancia.",
      body: "Desarrollo responsive, una base técnica clara y las integraciones acordadas en el alcance de su proyecto.",
      checks: ["Diseño responsive", "Estructura limpia", "Bases SEO"],
    },
    growth: {
      index: "03 / VISIBILIDAD TRAS EL LANZAMIENTO",
      title: "Publique. Y luego vaya más allá.",
      body: "Conecte su nuevo sitio web a las herramientas de crecimiento de RepGet cuando quiera llegar a más personas en buscadores, IA y redes sociales.",
      domain: "Su sitio web",
      ready: "Listo para conectar",
      tiles: [
        ["Búsqueda", "Gane visibilidad"],
        ["Respuestas de IA", "Hágase descubrir"],
        ["Redes sociales", "Llegue a su público"],
      ],
      next: "Su próximo capítulo",
    },
    bottomNote: "Propuesta a medida antes de empezar el desarrollo",
    bottomCta: "Creemos su sitio web",
  },
  faq: {
    eyebrow: "PREGUNTAS Y RESPUESTAS",
    title: "Todo lo que necesita",
    titleBr: "saber.",
    body: "Cada negocio es diferente. Le ayudaremos a definir su proyecto antes de empezar el desarrollo.",
    contact: "Hable con nuestro equipo",
    items: [
      {
        q: "¿Es un sitio web generado por IA?",
        a: "El concepto inicial nos ayuda a entender la dirección que busca. Su sitio web lo diseña y desarrolla nuestro equipo según el alcance acordado. El concepto es un punto de partida, no el sitio web terminado.",
      },
      {
        q: "¿Puedo empezar si no tengo sitio web ni dominio?",
        a: "Por supuesto. Solo necesita una idea para abrir su proyecto. Podemos hablar del dominio que prefiera, del alojamiento y de otros requisitos en su espacio de trabajo privado.",
      },
      {
        q: "¿Qué ocurre después de enviar mi idea?",
        a: "Creará un espacio de proyecto gratuito. Nuestro equipo revisa su solicitud, comenta los detalles con usted y prepara una propuesta personalizada antes de empezar el desarrollo.",
      },
      {
        q: "¿Cómo se paga un sitio web con créditos?",
        a: "Su propuesta indica el alcance y los créditos necesarios, del mismo saldo de créditos que usa en todo RepGet. Revise la propuesta y apruebe el pago en su espacio de trabajo de RepGet antes de que comience el trabajo acordado. Antes de confirmar verá su saldo y los créditos que aún le falten.",
      },
      {
        q: "¿Pueden crear una tienda online o un portfolio?",
        a: "Sí. Podemos definir webs de empresa, tiendas online, marcas personales, portfolios, landing pages y otros proyectos de sitios web nuevos a medida.",
      },
      {
        q: "¿Cuánto tarda un sitio web nuevo?",
        a: "El plazo depende de la complejidad, el contenido, las integraciones y las revisiones necesarias. Su propuesta personalizada detallará el calendario estimado y los hitos.",
      },
      {
        q: "¿Qué ocurre cuando mi sitio web ya está publicado?",
        a: "Acordaremos la entrega y cualquier soporte continuo como parte de su proyecto. También puede conectar su sitio web a las herramientas de crecimiento de RepGet cuando lo desee; la suscripción de crecimiento es opcional.",
      },
    ],
  },
  closing: {
    eyebrow: "SU PRÓXIMA GRAN IDEA EMPIEZA AQUÍ",
    title: "Cree algo nuevo.",
    titleEm: "Hágalo inolvidable.",
    body: "¿Empieza desde cero? Le ayudaremos a convertir su idea en un sitio web. Diseñadores y desarrolladores reales, un punto de partida sencillo.",
    emailLabel: "Su dirección de correo electrónico",
    placeholder: "Introduzca su correo electrónico",
    submit: "Empezar",
    note: "Continúe a su proyecto privado. No necesita un sitio web para empezar.",
    needIdea: "Correo guardado. Cuéntenos qué sitio web quiere crear.",
  },
  build: {
    back: "Volver a su idea",
    eyebrow: "SU PROYECTO WEB",
    title: "Su idea merece",
    titleBr: "algo más que una plantilla.",
    subtitle: "Estamos convirtiendo su visión en un concepto inicial personalizado. Siga su proyecto mientras toma forma.",
    reminder: "Su idea original",
    labels: ["Entender su idea", "Planificar su sitio web", "Preparar su primer concepto", "Abrir su espacio de trabajo"],
    titles: ["Entendiendo su idea", "Dando forma a su sitio web", "Creando el primer concepto", "Su proyecto está listo"],
    heads: ["Toda idea necesita una buena base.", "La estructura adecuada marca la diferencia.", "Su visión se está haciendo visible.", "Su primer concepto está listo."],
    desc: [
      "Estamos asociando su brief con una dirección web adecuada.",
      "Proponemos páginas y funciones en torno a sus objetivos.",
      "Un diseño HTML inicial está tomando forma, listo para que su equipo lo perfeccione.",
      "Guarde su concepto y abra su espacio de proyecto privado.",
    ],
    logs: ["Organizando su idea original...", "Preparando sus páginas recomendadas...", "Escribiendo el HTML y montando la vista previa...", "Preparando su espacio de proyecto privado..."],
    results: ["Dirección del sitio web", "Páginas sugeridas", "Objetivo del proyecto"],
    complete: "Completado",
    status: "Preparando el concepto de su sitio web",
    ready: "Concepto listo",
    statusReady: "Su primer concepto está listo",
    save: "Guardar mi proyecto",
    editorLive: "CONCEPTO EN VIVO",
    previewAddress: "Vista previa de su concepto",
    skeleton: "Montando su dirección visual...",
    previewTitle: "El concepto de su sitio web",
  },
  register: {
    kicker: "SU PROYECTO ESTÁ LISTO PARA EMPEZAR",
    label: "01 / PROYECTO WEB",
    title: "Algo grande",
    titleBr: "empieza",
    titleEm: "aquí.",
    body: "Su idea está lista para nuestro equipo. Convirtámosla en un sitio web verdaderamente suyo.",
    artLabel: "Un icono luminoso de proyecto web, conectado al diseño y al desarrollo, que representa un proyecto listo para revisión.",
    artLeft: "Brief preparado",
    artRight: "Proyecto privado",
    revealType: "SU SITIO WEB",
    revealPages: "PÁGINAS RECOMENDADAS",
    note: "Su idea y el brief del proyecto le estarán esperando.",
    ready: "Brief listo",
    formTitle: "Hágalo suyo.",
    formBody: "Guarde su proyecto y conozca a su equipo web.",
    projectName: "Empresa / nombre del proyecto",
    projectPlaceholder: "Su futura marca",
    trust: "Empiece gratis. Sin dominio ni pago.",
    headTitle: "Su idea está lista para el siguiente paso.",
    headSubtitle: "Un último paso: guarde su concepto en su espacio privado de Proyectos web.",
    defaultName: "Proyecto web de {name}",
  },
  concept: {
    fallbackName: "Su empresa",
    label: "Primer concepto",
    headings: {
      business: "Creado para causar una primera impresión más fuerte.",
      store: "Una tienda con una mirada propia.",
      personal: "Una presencia digital refinada.",
      portfolio: "Su trabajo, presentado con confianza.",
      landing: "Una página enfocada con un propósito claro.",
      other: "Un concepto diseñado en torno a su idea.",
    },
    accents: { business: "fuerte", store: "propia", personal: "refinada", portfolio: "confianza", landing: "enfocada", other: "diseñado" },
    subheads: {
      business: "Claridad, confianza y conversión integradas en la estructura.",
      store: "Imágenes editoriales y un camino más directo hacia la compra.",
      personal: "Un concepto de marca personal con elegancia y autoridad.",
      portfolio: "Un escaparate premium para el trabajo que más importa.",
      landing: "Una dirección inicial sencilla y de alta conversión.",
      other: "Un lenguaje visual creado en torno a sus objetivos.",
    },
    windowTitles: {
      business: "Otra perspectiva.",
      store: "Objetos que se desean.",
      personal: "Una presencia segura.",
      portfolio: "Historias seleccionadas.",
      landing: "Otra perspectiva.",
      other: "Otra perspectiva.",
    },
    nav: ["Inicio", "Nosotros", "Servicios", "Contacto"],
    navShop: "Tienda",
    cta: "Ver dirección →",
    stat: "Estudio web RepGet",
    artLabel: "Ilustración del concepto",
    barTitle: "Concepto web",
    barVisual: "Dirección visual",
    barStore: "Listo para lanzar",
    metrics: ["Diseño editorial", "Pensado para móvil", "Base SEO"],
    metricStore: "Enfoque en producto",
    bands: ["Páginas recomendadas", "Dirección de diseño", "Creado para"],
    directionEditorial: "Editorial · minimalista",
    directionClean: "Limpio · premium",
    structureLabel: "Estructura",
    structurePortfolio: "Proyectos primero",
    structureStore: "Recorrido centrado en el producto",
    structureDefault: "Experiencia basada en la confianza",
    structureBody: "Secciones claras, navegación simplificada y una primera impresión más fuerte para el visitante.",
    nextLabel: "Siguiente",
    nextTitle: "Perfecciónelo con su equipo",
    nextBody: "Use su espacio de proyecto para solicitar cambios, subir archivos y revisar su propuesta.",
    footer: "Concepto inicial de RepGet",
    documentTitle: "{name} | Concepto web",
  },
};
const fr: WebsiteCreationCopy = {
  metaTitle: "Création de site web par une vraie équipe",
  metaDescription:
    "Décrivez votre idée, voyez un premier concept gratuit et travaillez avec l'équipe RepGet dans un projet privé. Une proposition avant de commencer.",
  hero: {
    eyebrow: "Création de sites web RepGet",
    title: "Votre idée.",
    titleEm: "Conçue pour le monde.",
    body: "De la première idée à un site web qui vous fait connaître. Voyez votre vision prendre forme, puis travaillez directement avec l’équipe qui lui donne vie.",
    composerLabel: "Créons quelque chose de remarquable.",
    composerSub: "Décrivez votre idée. Nous construirons le site web autour d’elle.",
    free: "Démarrage gratuit",
    placeholder: "Je souhaite créer un site web moderne pour mon entreprise, où les clients pourront découvrir mes services et me contacter...",
    suggestLabel: "Essayez l’une de ces idées",
    moreIdeas: "Plus d’idées",
    moreIdeasTitle: "Afficher plus d’exemples d’idées",
    private: "Aucun site ni nom de domaine requis",
    submit: "Donner vie à mon idée",
    required: "Décrivez le site web que vous souhaitez créer.",
    tooShort: "Dites-nous-en un peu plus : au moins 20 caractères.",
    captions: [
      ["Commencez par quelques mots.", "Nous nous occupons du reste."],
      ["Choisissez une idée ou écrivez la vôtre.", "Voyez-la prendre forme."],
      ["Aucun nom de domaine requis.", "Votre premier concept est gratuit."],
    ],
    trust: ["Démarrage gratuit", "Réalisé par de vraies personnes", "Sans carte bancaire"],
    scrollHint: "Découvrez ce que nous pouvons créer",
  },
  ideaSets: [
    [
      { t: "Site d’entreprise", type: "business", icon: "building", idea: "Je souhaite créer un site web professionnel pour mon entreprise, présenter mes services et attirer davantage de demandes de clients." },
      { t: "Boutique en ligne", type: "store", icon: "bag", idea: "Je souhaite lancer une boutique en ligne avec un beau catalogue produits, un paiement simple et une expérience d’achat haut de gamme." },
      { t: "Portfolio créatif", type: "portfolio", icon: "image", idea: "Je souhaite créer un portfolio créatif qui met en valeur mes meilleurs travaux, raconte mon histoire et permet aux clients de me réserver." },
      { t: "Marque personnelle", type: "personal", icon: "user", idea: "Je souhaite créer un site de marque personnelle avec mon parcours, mon expertise, mes services et un moyen simple de me contacter." },
    ],
    [
      { t: "Restaurant & café", type: "business", icon: "building", idea: "Je souhaite un site élégant pour mon restaurant, avec notre carte, des photos, nos horaires et un formulaire de réservation." },
      { t: "Immobilier", type: "business", icon: "globe", idea: "Je souhaite un site immobilier moderne avec des annonces de biens, de belles photographies et des formulaires de demande." },
      { t: "Lancement de produit", type: "landing", icon: "rocket", idea: "Je souhaite une landing page à forte conversion pour un nouveau produit, avec ses avantages, ses tarifs et un appel à l’action percutant." },
      { t: "Studio photo", type: "portfolio", icon: "image", idea: "Je souhaite un site de photographie éditorial avec de belles galeries, mes prestations et un formulaire de demande de réservation." },
    ],
    [
      { t: "Cabinet de conseil", type: "business", icon: "building", idea: "Je souhaite un site de conseil crédible qui présente mon expertise et mes services et permet aux clients potentiels de réserver une consultation." },
      { t: "Boutique de mode", type: "store", icon: "bag", idea: "Je souhaite un site e-commerce de mode minimaliste avec des collections, des fiches produits et un paiement fluide." },
      { t: "Site d’événement", type: "landing", icon: "calendar", idea: "Je souhaite un beau site pour un événement avec le programme, le lieu, les inscriptions et les informations importantes pour les invités." },
      { t: "Un projet unique", type: "other", icon: "spark", idea: "Je souhaite créer quelque chose d’unique. Mon idée est un site web qui aide les gens à..." },
    ],
  ],
  hospitalityIdea: "Je souhaite créer un site d’hôtellerie élégant avec de belles photographies, des chambres et des expériences, et un parcours de réservation clair.",
  strip: ["Design sur mesure", "Développement professionnel", "Pensé mobile", "Bases SEO", "Collaboration directe"],
  wizard: {
    eyebrow: "Concrétisons-la",
    title: "Quel type de site web",
    titleBr: "allons-nous créer ?",
    body: "Choisissez votre point de départ. Nous créerons un premier concept autour de votre idée, pas un modèle générique à décrypter vous-même.",
    steps: ["Type de site", "Votre idée", "Votre projet"],
    badge: "Confidentiel par conception",
    chosenDefault: "Votre site d’entreprise",
    formTitle: "Donnez-nous de quoi construire.",
    formBody: "Quelques mots suffisent pour créer un concept de départ. Vous pourrez tout affiner ensuite avec votre équipe projet.",
    nameLabel: "Nom de l’entreprise ou du projet",
    namePlaceholder: "ex. Studio North",
    ideaLabel: "Parlez-nous de votre idée",
    ideaPlaceholder: "Que faites-vous ? À qui vous adressez-vous ? Que doit vous permettre d’accomplir votre site ?",
    note: "L’aperçu du concept est gratuit. Sans obligation d’achat.",
    submit: "Donner vie à mon idée",
    asideTitle: "De l’idée au concept.",
    asideBody: "Nous transformerons ces éléments en une première direction visuelle, puis ouvrirons un projet privé pour que notre équipe l’affine avec vous.",
    asideItems: ["Plan de site personnalisé", "Premier concept graphique", "Accès direct à votre équipe"],
    chooseType: "Choisissez un type de site et parlez-nous de votre idée.",
  },
  types: {
    business: { title: "Site d’entreprise", desc: "Inspirez confiance, attirez des demandes et présentez vos services.", pages: ["Accueil", "À propos", "Services", "Contact"], goal: "Générer des demandes qualifiées" },
    store: { title: "Boutique en ligne", desc: "Vendez vos produits avec une expérience d’achat portée par votre marque.", pages: ["Accueil", "Boutique", "Produit", "Panier", "Contact"], goal: "Transformer les visiteurs en clients" },
    personal: { title: "Marque personnelle", desc: "Rendez votre expertise, votre histoire et vos idées impossibles à ignorer.", pages: ["Accueil", "À propos", "Expertise", "Contact"], goal: "Bâtir confiance et autorité" },
    portfolio: { title: "Portfolio", desc: "Présentez vos projets créatifs et transformez les visiteurs en clients.", pages: ["Accueil", "Projets", "À propos", "Contact"], goal: "Présenter vos réalisations et obtenir des demandes" },
    landing: { title: "Landing page", desc: "Lancez un produit, une campagne, un événement ou une nouvelle offre.", pages: ["Accueil", "Offre", "Contact"], goal: "Transformer l’attention en action" },
    other: { title: "Un projet unique", desc: "Une idée qui n’entre dans aucune catégorie ? Créons-la ensemble.", pages: ["Accueil", "À propos", "Fonctionnalités", "Contact"], goal: "Mettre votre idée unique en ligne" },
  },
  showcase: {
    eyebrow: "Une autre façon de créer",
    title: "Pas un énième créateur de sites.",
    titleBr: "Votre propre équipe projet.",
    body: "Partagez vos idées, échangez sur le design, suivez l’avancement et validez chaque étape dans un espace RepGet privé. Fini les interminables échanges d’e-mails.",
    cta: "Lancer un projet",
    project: "Votre projet de site web",
    private: "Conversation privée",
    status: "En cours",
    clientMessage: "Nous aimerions quelque chose d’épuré et contemporain, avec de la place pour notre portfolio.",
    teamMessage: "Nous avons préparé une première direction pour votre page d’accueil. Examinons-la ensemble.",
    proposalTitle: "Concept de la page d’accueil",
    proposalSub: "Version 01 · Prête pour relecture",
    updateTitle: "Point d’avancement",
    updateBody: "Design validé. Prochaine étape : le développement.",
  },
  launch: {
    eyebrow: "BIEN PLUS QU’UN BEAU SITE WEB",
    title: "Conçu pour impressionner.",
    titleEm: "Pensé pour grandir.",
    body: "Un site web doit faire plus que bien paraître. Chaque décision, de la première direction visuelle à la dernière ligne de code, est prise en pensant à votre activité et à vos futurs clients.",
    realLabel: "Site web réel",
    conceptLabel: "Concept de design",
    imageStudio: {
      index: "01 / CINÉMA & PHOTOGRAPHIE",
      body: "Une présence éditoriale singulière pour la production de films, la photographie et la narration visuelle.",
      visit: "Visiter imagestudio.com",
      alt: "Référence du site Image Studio avec une photographie de production cinématographique",
    },
    aurenia: {
      index: "02 / HÔTELLERIE",
      body: "Un récit porté par l’image, un véritable sens du lieu et un parcours de réservation clair.",
      similar: "Lancer un projet similaire",
      alt: "Concept de design hôtelier Aurenia Residences avec une photographie d’intérieur",
      chromeLabel: "Lancer un projet hôtelier similaire",
    },
    dumitru: {
      index: "03 / MARQUE PERSONNELLE",
      body: "Le site d’un fondateur : son histoire, ses projets et son blog, en trois langues.",
      visit: "Visiter dumitruculiuc.com",
      alt: "Référence du site personnel de Dumitru Culiuc",
    },
    disclosure:
      "Image Studio et Dumitru Culiuc sont des sites web réels. Aurenia Residences est un concept de design original illustrant une direction possible, et non un projet client livré.",
    build: {
      index: "02 / DÉVELOPPEMENT & PERFORMANCE",
      title: "La beauté n’est rien sans le fond.",
      body: "Un développement responsive, une base technique claire et les intégrations convenues dans le périmètre de votre projet.",
      checks: ["Mise en page responsive", "Structure propre", "Bases SEO"],
    },
    growth: {
      index: "03 / VISIBILITÉ APRÈS LE LANCEMENT",
      title: "Mettez en ligne. Puis allez plus loin.",
      body: "Connectez votre nouveau site aux outils de croissance de RepGet quand vous serez prêt à toucher plus de monde via la recherche, l’IA et les réseaux sociaux.",
      domain: "Votre site web",
      ready: "Prêt à connecter",
      tiles: [
        ["Recherche", "Gagnez en visibilité"],
        ["Réponses IA", "Soyez découvert"],
        ["Réseaux sociaux", "Touchez votre public"],
      ],
      next: "Votre prochain chapitre",
    },
    bottomNote: "Proposition sur mesure avant le début du développement",
    bottomCta: "Créons votre site web",
  },
  faq: {
    eyebrow: "VOS QUESTIONS, NOS RÉPONSES",
    title: "Tout ce que vous devez",
    titleBr: "savoir.",
    body: "Chaque entreprise est différente. Nous vous aidons à définir votre projet avant le début du développement.",
    contact: "Parler à notre équipe",
    items: [
      {
        q: "Ce site web est-il généré par l’IA ?",
        a: "Le concept initial nous aide à comprendre la direction souhaitée. Votre site web est conçu et développé par notre équipe selon le périmètre convenu. Le concept est un point de départ, pas le site final.",
      },
      {
        q: "Puis-je commencer sans site web ni nom de domaine ?",
        a: "Absolument. Une idée suffit pour ouvrir votre projet. Nous pourrons discuter de votre nom de domaine, de l’hébergement et de vos autres besoins dans votre espace privé.",
      },
      {
        q: "Que se passe-t-il après l’envoi de mon idée ?",
        a: "Vous créez un espace projet gratuit. Notre équipe étudie votre demande, en discute avec vous et prépare une proposition personnalisée avant le début du développement.",
      },
      {
        q: "Comment les crédits permettent-ils de payer un site web ?",
        a: "Votre proposition précise le périmètre et les crédits nécessaires, prélevés sur le même solde de crédits que vous utilisez dans tout RepGet. Examinez la proposition et validez le paiement dans votre espace RepGet avant le début des travaux convenus. Votre solde et les crédits éventuellement manquants s’affichent avant votre confirmation.",
      },
      {
        q: "Pouvez-vous créer une boutique en ligne ou un portfolio ?",
        a: "Oui. Nous pouvons cadrer des sites d’entreprise, des boutiques en ligne, des marques personnelles, des portfolios, des landing pages et tout autre nouveau projet de site sur mesure.",
      },
      {
        q: "Combien de temps faut-il pour un nouveau site web ?",
        a: "Le délai dépend de la complexité, du contenu, des intégrations et des retours nécessaires. Votre proposition personnalisée précisera le calendrier estimé et les étapes clés.",
      },
      {
        q: "Que se passe-t-il une fois mon site en ligne ?",
        a: "Nous convenons de la remise du site et de tout accompagnement continu dans le cadre de votre projet. Vous pouvez aussi connecter votre site aux outils de croissance de RepGet quand vous le souhaitez ; l’abonnement croissance est facultatif.",
      },
    ],
  },
  closing: {
    eyebrow: "VOTRE PROCHAINE GRANDE IDÉE COMMENCE ICI",
    title: "Créez quelque chose de nouveau.",
    titleEm: "Rendez-le inoubliable.",
    body: "Vous partez de zéro ? Nous vous aidons à transformer votre idée en site web. De vrais designers et développeurs, un point de départ simple.",
    emailLabel: "Votre adresse e-mail",
    placeholder: "Saisissez votre adresse e-mail",
    submit: "Commencer",
    note: "Accédez à votre projet privé. Aucun site web nécessaire pour commencer.",
    needIdea: "E-mail enregistré. Dites-nous quel site web vous souhaitez créer.",
  },
  build: {
    back: "Retour à votre idée",
    eyebrow: "VOTRE PROJET DE SITE WEB",
    title: "Votre idée mérite",
    titleBr: "mieux qu’un modèle.",
    subtitle: "Nous transformons votre vision en un concept de départ personnalisé. Suivez votre projet à mesure qu’il prend forme.",
    reminder: "Votre idée d’origine",
    labels: ["Comprendre votre idée", "Planifier votre site", "Préparer votre premier concept", "Ouvrir votre espace"],
    titles: ["Analyse de votre idée", "Conception de votre site", "Création du premier concept", "Votre projet est prêt"],
    heads: ["Chaque idée a besoin de bonnes fondations.", "La bonne structure fait toute la différence.", "Votre vision devient visible.", "Votre premier concept est prêt."],
    desc: [
      "Nous associons votre brief à une direction de site adaptée.",
      "Nous proposons des pages et des fonctionnalités adaptées à vos objectifs.",
      "Une première mise en page HTML prend forme, prête à être affinée par votre équipe.",
      "Enregistrez votre concept et ouvrez votre espace projet privé.",
    ],
    logs: ["Organisation de votre idée d’origine...", "Préparation de vos pages recommandées...", "Écriture du HTML et assemblage de l’aperçu...", "Préparation de votre espace projet privé..."],
    results: ["Direction du site", "Pages suggérées", "Objectif du projet"],
    complete: "Terminé",
    status: "Préparation du concept de votre site",
    ready: "Concept prêt",
    statusReady: "Votre premier concept est prêt",
    save: "Enregistrer mon projet",
    editorLive: "CONCEPT EN DIRECT",
    previewAddress: "Aperçu de votre concept",
    skeleton: "Assemblage de votre direction visuelle...",
    previewTitle: "Le concept de votre site web",
  },
  register: {
    kicker: "VOTRE PROJET EST PRÊT À DÉMARRER",
    label: "01 / PROJET DE SITE WEB",
    title: "Quelque chose de grand",
    titleBr: "commence",
    titleEm: "ici.",
    body: "Votre idée est prête pour notre équipe. Faisons-en un site web qui vous ressemble vraiment.",
    artLabel: "Une icône lumineuse de projet web, reliée au design et au développement, représentant un projet prêt à être examiné.",
    artLeft: "Brief préparé",
    artRight: "Projet privé",
    revealType: "VOTRE SITE WEB",
    revealPages: "PAGES RECOMMANDÉES",
    note: "Votre idée et le brief du projet vous attendront.",
    ready: "Brief prêt",
    formTitle: "Faites-le vôtre.",
    formBody: "Enregistrez votre projet et rencontrez votre équipe web.",
    projectName: "Entreprise / nom du projet",
    projectPlaceholder: "Votre future marque",
    trust: "Démarrage gratuit. Ni nom de domaine ni paiement requis.",
    headTitle: "Votre idée est prête pour l’étape suivante.",
    headSubtitle: "Une dernière étape : enregistrez votre concept dans votre espace privé Projets web.",
    defaultName: "Projet web de {name}",
  },
  concept: {
    fallbackName: "Votre entreprise",
    label: "Premier concept",
    headings: {
      business: "Conçu pour une première impression plus forte.",
      store: "Une boutique au regard affirmé.",
      personal: "Une présence numérique raffinée.",
      portfolio: "Votre travail présenté avec assurance.",
      landing: "Une page ciblée, à l’objectif clair.",
      other: "Un concept pensé autour de votre idée.",
    },
    accents: { business: "forte", store: "affirmé", personal: "raffinée", portfolio: "assurance", landing: "ciblée", other: "pensé" },
    subheads: {
      business: "Clarté, confiance et conversion intégrées à la structure.",
      store: "Des visuels éditoriaux et un parcours d’achat plus direct.",
      personal: "Un concept de marque personnelle alliant élégance et autorité.",
      portfolio: "Un écrin haut de gamme pour le travail qui compte le plus.",
      landing: "Une direction de départ simple et à forte conversion.",
      other: "Un langage visuel façonné autour de vos objectifs.",
    },
    windowTitles: {
      business: "Un autre regard.",
      store: "Des objets qui font envie.",
      personal: "Une présence assurée.",
      portfolio: "Des histoires choisies.",
      landing: "Un autre regard.",
      other: "Un autre regard.",
    },
    nav: ["Accueil", "À propos", "Services", "Contact"],
    navShop: "Boutique",
    cta: "Voir la direction →",
    stat: "Studio web RepGet",
    artLabel: "Visuel du concept",
    barTitle: "Concept de site",
    barVisual: "Direction visuelle",
    barStore: "Prêt au lancement",
    metrics: ["Mise en page éditoriale", "Pensé mobile", "Base SEO"],
    metricStore: "Produit au centre",
    bands: ["Pages recommandées", "Direction graphique", "Conçu pour"],
    directionEditorial: "Éditorial · minimal",
    directionClean: "Épuré · premium",
    structureLabel: "Structure",
    structurePortfolio: "Projets en premier",
    structureStore: "Parcours centré produit",
    structureDefault: "Expérience axée sur la confiance",
    structureBody: "Des sections claires, une navigation simplifiée et une meilleure première impression pour le visiteur.",
    nextLabel: "Suite",
    nextTitle: "Affinez avec votre équipe",
    nextBody: "Utilisez votre espace projet pour demander des modifications, téléverser des fichiers et examiner votre proposition.",
    footer: "Concept de départ par RepGet",
    documentTitle: "{name} | Concept de site",
  },
};
const it: WebsiteCreationCopy = {
  metaTitle: "Creazione di siti web con un vero team",
  metaDescription:
    "Descriva la Sua idea, veda un primo concept gratuito e lavori con il team RepGet in un progetto privato. Una proposta prima di iniziare.",
  hero: {
    eyebrow: "Creazione di siti web RepGet",
    title: "La Sua idea.",
    titleEm: "Pensata per il mondo.",
    body: "Dalla prima idea a un sito web che La fa scoprire. Veda la Sua visione prendere forma, poi lavori direttamente con il team che la realizza.",
    composerLabel: "Creiamo qualcosa di straordinario.",
    composerSub: "Descriva la Sua idea. Costruiremo il sito web intorno a essa.",
    free: "Inizio gratuito",
    placeholder: "Vorrei creare un sito web moderno per la mia attività, dove i clienti possano scoprire i miei servizi e mettersi in contatto...",
    suggestLabel: "Provi una di queste idee",
    moreIdeas: "Altre idee",
    moreIdeasTitle: "Mostra altri esempi di idee",
    private: "Non servono un sito né un dominio",
    submit: "Dare vita alla mia idea",
    required: "Descriva il sito web che desidera creare.",
    tooShort: "Ci dica qualcosa in più: almeno 20 caratteri.",
    captions: [
      ["Inizi con poche parole.", "Al resto pensiamo noi."],
      ["Scelga un’idea o scriva la Sua.", "La veda prendere forma."],
      ["Nessun dominio necessario.", "Il primo concept è gratuito."],
    ],
    trust: ["Inizio gratuito", "Realizzato da persone vere", "Nessuna carta di credito richiesta"],
    scrollHint: "Scopra cosa possiamo creare",
  },
  ideaSets: [
    [
      { t: "Sito aziendale", type: "business", icon: "building", idea: "Vorrei creare un sito web professionale per la mia attività, presentare i miei servizi e attirare più richieste dai clienti." },
      { t: "Negozio online", type: "store", icon: "bag", idea: "Vorrei lanciare un negozio online con un bel catalogo prodotti, un checkout semplice e un’esperienza d’acquisto premium." },
      { t: "Portfolio creativo", type: "portfolio", icon: "image", idea: "Vorrei creare un portfolio creativo che mostri i miei lavori migliori, racconti la mia storia e aiuti i clienti a prenotarmi." },
      { t: "Brand personale", type: "personal", icon: "user", idea: "Vorrei creare un sito per il mio brand personale con la mia storia, le mie competenze, i miei servizi e un modo chiaro per contattarmi." },
    ],
    [
      { t: "Ristorante e caffè", type: "business", icon: "building", idea: "Vorrei un sito elegante per il mio ristorante, con il menu, le foto, gli orari di apertura e un modulo di prenotazione." },
      { t: "Immobiliare", type: "business", icon: "globe", idea: "Vorrei un sito immobiliare moderno con annunci di immobili, belle fotografie e moduli di richiesta." },
      { t: "Lancio di prodotto", type: "landing", icon: "rocket", idea: "Vorrei una landing page ad alta conversione per un nuovo prodotto, con i suoi vantaggi, i prezzi e una call to action efficace." },
      { t: "Studio fotografico", type: "portfolio", icon: "image", idea: "Vorrei un sito di fotografia editoriale con gallerie curate, i miei servizi e un modulo per richiedere una prenotazione." },
    ],
    [
      { t: "Società di consulenza", type: "business", icon: "building", idea: "Vorrei un sito di consulenza autorevole che spieghi le mie competenze e i miei servizi e permetta ai potenziali clienti di fissare una consulenza." },
      { t: "Negozio di moda", type: "store", icon: "bag", idea: "Vorrei un e-commerce di moda minimalista con collezioni, pagine prodotto e un checkout fluido." },
      { t: "Sito per eventi", type: "landing", icon: "calendar", idea: "Vorrei un bel sito per un evento con il programma, la location, le iscrizioni e le informazioni importanti per gli ospiti." },
      { t: "Qualcosa di unico", type: "other", icon: "spark", idea: "Vorrei creare qualcosa di unico. La mia idea è un sito web che aiuti le persone a..." },
    ],
  ],
  hospitalityIdea: "Vorrei creare un elegante sito per l’ospitalità con belle fotografie, camere ed esperienze, e un percorso di prenotazione chiaro.",
  strip: ["Design su misura", "Sviluppo professionale", "Mobile first", "Basi SEO", "Collaborazione diretta"],
  wizard: {
    eyebrow: "Rendiamola reale",
    title: "Che tipo di sito web",
    titleBr: "stiamo creando?",
    body: "Scelga il Suo punto di partenza. Creeremo un primo concept intorno alla Sua idea, non un modello generico da decifrare da solo.",
    steps: ["Tipo di sito", "La Sua idea", "Il Suo progetto"],
    badge: "Riservato per natura",
    chosenDefault: "Il Suo sito aziendale",
    formTitle: "Ci dia una base da cui partire.",
    formBody: "Bastano poche parole per creare un concept iniziale. Potrà perfezionare tutto in seguito con il Suo team di progetto.",
    nameLabel: "Nome dell’attività o del progetto",
    namePlaceholder: "es. Studio North",
    ideaLabel: "Ci parli della Sua idea",
    ideaPlaceholder: "Di cosa si occupa? A chi si rivolge? Cosa deve aiutarLa a ottenere il Suo sito web?",
    note: "L’anteprima del concept è gratuita. Nessun obbligo di acquisto.",
    submit: "Dare vita alla mia idea",
    asideTitle: "Dall’idea al concept.",
    asideBody: "Trasformeremo questi dettagli in una prima direzione visiva, poi apriremo un progetto privato in cui il nostro team la perfezionerà con Lei.",
    asideItems: ["Struttura del sito personalizzata", "Primo concept grafico", "Accesso diretto al Suo team"],
    chooseType: "Scelga un tipo di sito web e ci parli della Sua idea.",
  },
  types: {
    business: { title: "Sito aziendale", desc: "Crei fiducia, attiri richieste e presenti i Suoi servizi.", pages: ["Home", "Chi siamo", "Servizi", "Contatti"], goal: "Generare richieste qualificate" },
    store: { title: "Negozio online", desc: "Venda i Suoi prodotti con un’esperienza d’acquisto guidata dal brand.", pages: ["Home", "Shop", "Prodotto", "Carrello", "Contatti"], goal: "Trasformare i visitatori in clienti" },
    personal: { title: "Brand personale", desc: "Renda impossibile ignorare le Sue competenze, la Sua storia e le Sue idee.", pages: ["Home", "Chi sono", "Competenze", "Contatti"], goal: "Costruire fiducia e autorevolezza" },
    portfolio: { title: "Portfolio", desc: "Presenti i Suoi progetti creativi e trasformi i visitatori in clienti.", pages: ["Home", "Progetti", "Chi sono", "Contatti"], goal: "Mostrare il lavoro e ottenere richieste" },
    landing: { title: "Landing page", desc: "Lanci un prodotto, una campagna, un evento o una nuova offerta.", pages: ["Home", "Offerta", "Contatti"], goal: "Trasformare l’attenzione in azione" },
    other: { title: "Qualcosa di unico", desc: "Ha un’idea che non rientra in nessuna categoria? Realizziamola insieme.", pages: ["Home", "Chi siamo", "Funzionalità", "Contatti"], goal: "Portare online la Sua idea unica" },
  },
  showcase: {
    eyebrow: "Un altro modo di creare",
    title: "Non l’ennesimo costruttore di siti.",
    titleBr: "Il Suo team di progetto.",
    body: "Condivida le Sue idee, discuta il design, verifichi i progressi e approvi ogni fase in uno spazio di lavoro RepGet privato. Niente più catene infinite di email.",
    cta: "Avvii un progetto",
    project: "Il Suo progetto web",
    private: "Conversazione privata",
    status: "In corso",
    clientMessage: "Ci piacerebbe qualcosa di pulito e contemporaneo, con spazio per il nostro portfolio.",
    teamMessage: "Abbiamo preparato una prima direzione per la Sua homepage. Rivediamola insieme.",
    proposalTitle: "Concept della homepage",
    proposalSub: "Versione 01 · Pronta per la revisione",
    updateTitle: "Aggiornamento del progetto",
    updateBody: "Design approvato. Prossimo passo: sviluppo.",
  },
  launch: {
    eyebrow: "PIÙ DI UN BEL SITO WEB",
    title: "Creato per stupire.",
    titleEm: "Progettato per crescere.",
    body: "Un sito web deve fare di più che essere bello. Ogni scelta, dalla prima direzione visiva all’ultima riga di codice, è pensata per la Sua attività e per i Suoi futuri clienti.",
    realLabel: "Sito web reale",
    conceptLabel: "Concept di design",
    imageStudio: {
      index: "01 / CINEMA E FOTOGRAFIA",
      body: "Una presenza editoriale distintiva per produzione cinematografica, fotografia e narrazione visiva.",
      visit: "Visiti imagestudio.com",
      alt: "Riferimento del sito Image Studio con una fotografia di produzione cinematografica",
    },
    aurenia: {
      index: "02 / OSPITALITÀ",
      body: "Un racconto per immagini, un forte senso del luogo e un percorso di prenotazione chiaro.",
      similar: "Avvii un progetto simile",
      alt: "Concept di design per l’ospitalità Aurenia Residences con una fotografia d’interni",
      chromeLabel: "Avvii un progetto simile nell’ospitalità",
    },
    dumitru: {
      index: "03 / BRAND PERSONALE",
      body: "Il sito di un fondatore: la sua storia, i suoi progetti e il suo blog, in tre lingue.",
      visit: "Visiti dumitruculiuc.com",
      alt: "Riferimento del sito personale di Dumitru Culiuc",
    },
    disclosure:
      "Image Studio e Dumitru Culiuc sono siti web reali. Aurenia Residences è un concept di design originale che illustra una possibile direzione, non un progetto consegnato a un cliente.",
    build: {
      index: "02 / SVILUPPO E PRESTAZIONI",
      title: "La bellezza non è nulla senza sostanza.",
      body: "Sviluppo responsive, una base tecnica chiara e le integrazioni concordate nell’ambito del Suo progetto.",
      checks: ["Layout responsive", "Struttura pulita", "Basi SEO"],
    },
    growth: {
      index: "03 / VISIBILITÀ DOPO IL LANCIO",
      title: "Vada online. Poi vada oltre.",
      body: "Colleghi il Suo nuovo sito agli strumenti di crescita di RepGet quando sarà pronto a raggiungere più persone tramite ricerca, IA e social.",
      domain: "Il Suo sito web",
      ready: "Pronto da collegare",
      tiles: [
        ["Ricerca", "Aumenti la visibilità"],
        ["Risposte IA", "Si faccia scoprire"],
        ["Social", "Raggiunga il pubblico"],
      ],
      next: "Il Suo prossimo capitolo",
    },
    bottomNote: "Proposta su misura prima dell’inizio dello sviluppo",
    bottomCta: "Creiamo il Suo sito web",
  },
  faq: {
    eyebrow: "DOMANDE E RISPOSTE",
    title: "Tutto ciò che deve",
    titleBr: "sapere.",
    body: "Ogni attività è diversa. La aiuteremo a definire il Suo progetto prima dell’inizio dello sviluppo.",
    contact: "Parli con il nostro team",
    items: [
      {
        q: "È un sito web generato dall’IA?",
        a: "Il concept iniziale ci aiuta a capire la direzione desiderata. Il Suo sito web viene progettato e sviluppato dal nostro team secondo l’ambito concordato. Il concept è un punto di partenza, non il sito finito.",
      },
      {
        q: "Posso iniziare se non ho un sito web o un dominio?",
        a: "Certamente. Le basta un’idea per aprire il Suo progetto. Potremo parlare del dominio che preferisce, dell’hosting e di altre esigenze nel Suo spazio di lavoro privato.",
      },
      {
        q: "Cosa succede dopo che ho inviato la mia idea?",
        a: "Creerà uno spazio di progetto gratuito. Il nostro team esamina la Sua richiesta, ne discute i dettagli con Lei e prepara una proposta personalizzata prima dell’inizio dello sviluppo.",
      },
      {
        q: "Come si paga un sito web con i crediti?",
        a: "La Sua proposta indica l’ambito e i crediti necessari, dallo stesso saldo di crediti che usa in tutto RepGet. Esamini la proposta e approvi il pagamento nel Suo spazio di lavoro RepGet prima che inizi il lavoro concordato. Prima della conferma vedrà il Suo saldo e gli eventuali crediti mancanti.",
      },
      {
        q: "Potete realizzare un negozio online o un portfolio?",
        a: "Sì. Possiamo definire siti aziendali, negozi online, brand personali, portfolio, landing page e altri nuovi progetti web su misura.",
      },
      {
        q: "Quanto tempo richiede un nuovo sito web?",
        a: "I tempi dipendono dalla complessità, dai contenuti, dalle integrazioni e dai feedback necessari. La Sua proposta personalizzata indicherà la tempistica stimata e le fasi principali.",
      },
      {
        q: "Cosa succede dopo il lancio del mio sito?",
        a: "Concorderemo la consegna e l’eventuale assistenza continuativa nell’ambito del Suo progetto. Potrà anche collegare il Suo sito agli strumenti di crescita di RepGet quando lo desidera; l’abbonamento di crescita è facoltativo.",
      },
    ],
  },
  closing: {
    eyebrow: "LA SUA PROSSIMA GRANDE IDEA INIZIA QUI",
    title: "Crei qualcosa di nuovo.",
    titleEm: "Lo renda indimenticabile.",
    body: "Parte da zero? La aiuteremo a trasformare la Sua idea in un sito web. Designer e sviluppatori veri, un unico semplice punto di partenza.",
    emailLabel: "Il Suo indirizzo email",
    placeholder: "Inserisca il Suo indirizzo email",
    submit: "Inizi ora",
    note: "Prosegua verso il Suo progetto privato. Non serve un sito web per iniziare.",
    needIdea: "Email salvata. Ci dica quale sito web desidera creare.",
  },
  build: {
    back: "Torni alla Sua idea",
    eyebrow: "IL SUO PROGETTO WEB",
    title: "La Sua idea merita",
    titleBr: "più di un modello.",
    subtitle: "Stiamo trasformando la Sua visione in un concept iniziale personalizzato. Segua il Suo progetto mentre prende forma.",
    reminder: "La Sua idea originale",
    labels: ["Capire la Sua idea", "Pianificare il Suo sito", "Preparare il primo concept", "Aprire il Suo spazio"],
    titles: ["Stiamo capendo la Sua idea", "Stiamo dando forma al Suo sito", "Stiamo creando il primo concept", "Il Suo progetto è pronto"],
    heads: ["Ogni idea ha bisogno delle giuste fondamenta.", "La struttura giusta fa la differenza.", "La Sua visione sta diventando visibile.", "Il Suo primo concept è pronto."],
    desc: [
      "Stiamo abbinando il Suo brief a una direzione adatta per il sito.",
      "Suggeriamo pagine e funzionalità in base ai Suoi obiettivi.",
      "Un layout HTML iniziale sta prendendo forma, pronto per essere perfezionato dal Suo team.",
      "Salvi il concept e apra il Suo spazio di progetto privato.",
    ],
    logs: ["Organizzazione della Sua idea originale...", "Preparazione delle pagine consigliate...", "Scrittura dell’HTML e composizione dell’anteprima...", "Preparazione del Suo spazio di progetto privato..."],
    results: ["Direzione del sito", "Pagine suggerite", "Obiettivo del progetto"],
    complete: "Completato",
    status: "Stiamo preparando il concept del Suo sito",
    ready: "Concept pronto",
    statusReady: "Il Suo primo concept è pronto",
    save: "Salva il mio progetto",
    editorLive: "ANTEPRIMA LIVE",
    previewAddress: "Anteprima del Suo concept",
    skeleton: "Composizione della Sua direzione visiva...",
    previewTitle: "Il concept del Suo sito web",
  },
  register: {
    kicker: "IL SUO PROGETTO È PRONTO A PARTIRE",
    label: "01 / PROGETTO WEB",
    title: "Qualcosa di grande",
    titleBr: "inizia",
    titleEm: "qui.",
    body: "La Sua idea è pronta per il nostro team. Trasformiamola in un sito web davvero Suo.",
    artLabel: "Un’icona luminosa di progetto web, collegata a design e sviluppo, che rappresenta un progetto pronto per la revisione.",
    artLeft: "Brief preparato",
    artRight: "Progetto privato",
    revealType: "IL SUO SITO WEB",
    revealPages: "PAGINE CONSIGLIATE",
    note: "La Sua idea e il brief del progetto La aspetteranno.",
    ready: "Brief pronto",
    formTitle: "Lo renda Suo.",
    formBody: "Salvi il Suo progetto e conosca il Suo team web.",
    projectName: "Attività / nome del progetto",
    projectPlaceholder: "Il Suo futuro brand",
    trust: "Inizio gratuito. Non servono dominio né pagamento.",
    headTitle: "La Sua idea è pronta per il passo successivo.",
    headSubtitle: "Un ultimo passo: salvi il Suo concept nel Suo spazio privato Progetti web.",
    defaultName: "Progetto web di {name}",
  },
  concept: {
    fallbackName: "La Sua attività",
    label: "Primo concept",
    headings: {
      business: "Pensato per una prima impressione più forte.",
      store: "Un negozio con un punto di vista preciso.",
      personal: "Una presenza digitale raffinata.",
      portfolio: "Il lavoro presentato con sicurezza.",
      landing: "Una pagina mirata con uno scopo chiaro.",
      other: "Un concept progettato intorno alla Sua idea.",
    },
    accents: { business: "forte", store: "preciso", personal: "raffinata", portfolio: "sicurezza", landing: "mirata", other: "progettato" },
    subheads: {
      business: "Chiarezza, fiducia e conversione integrate nella struttura.",
      store: "Immagini editoriali e un percorso d’acquisto più efficace.",
      personal: "Un concept di brand personale con eleganza e autorevolezza.",
      portfolio: "Una vetrina premium per il lavoro che conta di più.",
      landing: "Una direzione iniziale semplice e ad alta conversione.",
      other: "Un linguaggio visivo modellato sui Suoi obiettivi.",
    },
    windowTitles: {
      business: "Una prospettiva diversa.",
      store: "Oggetti da desiderare.",
      personal: "Una presenza sicura.",
      portfolio: "Storie selezionate.",
      landing: "Una prospettiva diversa.",
      other: "Una prospettiva diversa.",
    },
    nav: ["Home", "Chi siamo", "Servizi", "Contatti"],
    navShop: "Shop",
    cta: "Vedi la direzione →",
    stat: "Studio web RepGet",
    artLabel: "Immagine del concept",
    barTitle: "Concept del sito",
    barVisual: "Direzione visiva",
    barStore: "Pronto al lancio",
    metrics: ["Layout editoriale", "Mobile first", "Base SEO"],
    metricStore: "Focus sul prodotto",
    bands: ["Pagine consigliate", "Direzione di design", "Pensato per"],
    directionEditorial: "Editoriale · minimal",
    directionClean: "Pulito · premium",
    structureLabel: "Struttura",
    structurePortfolio: "Prima i progetti",
    structureStore: "Percorso guidato dal prodotto",
    structureDefault: "Esperienza basata sulla fiducia",
    structureBody: "Sezioni chiare, navigazione semplificata e una prima impressione più forte per il visitatore.",
    nextLabel: "Prossimo passo",
    nextTitle: "Perfezioni con il Suo team",
    nextBody: "Usi il Suo spazio di progetto per richiedere modifiche, caricare materiali e rivedere la Sua proposta.",
    footer: "Concept iniziale di RepGet",
    documentTitle: "{name} | Concept del sito",
  },
};
const de: WebsiteCreationCopy = {
  metaTitle: "Website-Erstellung durch ein echtes Team",
  metaDescription:
    "Beschreiben Sie Ihre Idee, sehen Sie ein kostenloses erstes Konzept und arbeiten Sie mit dem RepGet-Team in einem privaten Projekt.",
  hero: {
    eyebrow: "Website-Erstellung bei RepGet",
    title: "Ihre Idee.",
    titleEm: "Gemacht für die Welt.",
    body: "Von der ersten Idee zu einer Website, über die man Sie findet. Sehen Sie, wie Ihre Vision Gestalt annimmt, und arbeiten Sie direkt mit dem Team, das sie umsetzt.",
    composerLabel: "Lassen Sie uns etwas Großartiges bauen.",
    composerSub: "Beschreiben Sie Ihre Idee. Wir gestalten die Website darum herum.",
    free: "Kostenlos starten",
    placeholder: "Ich möchte eine moderne Website für mein Unternehmen erstellen, auf der Kunden meine Leistungen entdecken und Kontakt aufnehmen können...",
    suggestLabel: "Probieren Sie eine dieser Ideen",
    moreIdeas: "Weitere Ideen",
    moreIdeasTitle: "Weitere Beispielideen anzeigen",
    private: "Keine Website oder Domain nötig",
    submit: "Meine Idee zum Leben erwecken",
    required: "Beschreiben Sie die Website, die Sie erstellen möchten.",
    tooShort: "Erzählen Sie uns etwas mehr: mindestens 20 Zeichen.",
    captions: [
      ["Beginnen Sie mit wenigen Worten.", "Den Rest übernehmen wir."],
      ["Wählen Sie eine Idee oder schreiben Sie Ihre eigene.", "Sehen Sie, wie sie Gestalt annimmt."],
      ["Keine Domain nötig.", "Ihr erstes Konzept ist kostenlos."],
    ],
    trust: ["Kostenlos starten", "Von echten Menschen gemacht", "Keine Kreditkarte nötig"],
    scrollHint: "Sehen Sie, was wir bauen können",
  },
  ideaSets: [
    [
      { t: "Unternehmenswebsite", type: "business", icon: "building", idea: "Ich möchte eine professionelle Website für mein Unternehmen erstellen, meine Leistungen präsentieren und mehr Kundenanfragen gewinnen." },
      { t: "Onlineshop", type: "store", icon: "bag", idea: "Ich möchte einen Onlineshop mit einem schönen Produktkatalog, einfachem Checkout und einem hochwertigen Einkaufserlebnis starten." },
      { t: "Kreatives Portfolio", type: "portfolio", icon: "image", idea: "Ich möchte ein kreatives Portfolio aufbauen, das meine besten Arbeiten zeigt, meine Geschichte erzählt und Kunden hilft, mich zu buchen." },
      { t: "Persönliche Marke", type: "personal", icon: "user", idea: "Ich möchte eine Website für meine persönliche Marke mit meiner Geschichte, meiner Expertise, meinen Leistungen und einer klaren Kontaktmöglichkeit erstellen." },
    ],
    [
      { t: "Restaurant & Café", type: "business", icon: "building", idea: "Ich möchte eine stilvolle Website für mein Restaurant mit unserer Speisekarte, Fotos, Öffnungszeiten und einem Reservierungsformular." },
      { t: "Immobilien", type: "business", icon: "globe", idea: "Ich möchte eine moderne Immobilien-Website mit Objektangeboten, hochwertiger Fotografie und Anfrageformularen." },
      { t: "Produktlaunch", type: "landing", icon: "rocket", idea: "Ich möchte eine konversionsstarke Landingpage für ein neues Produkt mit seinen Vorteilen, Preisen und einem starken Call-to-Action." },
      { t: "Fotostudio", type: "portfolio", icon: "image", idea: "Ich möchte eine editoriale Fotografie-Website mit schönen Galerien, meinen Leistungen und einem Formular für Buchungsanfragen." },
    ],
    [
      { t: "Beratungsunternehmen", type: "business", icon: "building", idea: "Ich möchte eine glaubwürdige Beratungs-Website, die meine Expertise und Leistungen erklärt und potenziellen Kunden ermöglicht, einen Beratungstermin zu vereinbaren." },
      { t: "Modeshop", type: "store", icon: "bag", idea: "Ich möchte einen minimalistischen Mode-Onlineshop mit Kollektionen, Produktseiten und einem reibungslosen Checkout." },
      { t: "Event-Website", type: "landing", icon: "calendar", idea: "Ich möchte eine schöne Event-Website mit Programm, Veranstaltungsort, Anmeldung und wichtigen Informationen für die Gäste." },
      { t: "Etwas Einzigartiges", type: "other", icon: "spark", idea: "Ich möchte etwas Einzigartiges bauen. Meine Idee ist eine Website, die Menschen hilft..." },
    ],
  ],
  hospitalityIdea: "Ich möchte eine elegante Website für die Hotellerie mit schöner Fotografie, Zimmern und Erlebnissen sowie einem klaren Buchungsablauf erstellen.",
  strip: ["Individuelles Design", "Professionelle Entwicklung", "Mobile first", "SEO-Grundlagen", "Direkte Zusammenarbeit"],
  wizard: {
    eyebrow: "Machen wir es wahr",
    title: "Welche Art von Website",
    titleBr: "bauen wir?",
    body: "Wählen Sie Ihren Ausgangspunkt. Wir erstellen ein erstes Konzept rund um Ihre Idee, keine generische Vorlage, die Sie selbst enträtseln müssen.",
    steps: ["Website-Typ", "Ihre Idee", "Ihr Projekt"],
    badge: "Von Grund auf privat",
    chosenDefault: "Ihre Unternehmenswebsite",
    formTitle: "Geben Sie uns eine Grundlage.",
    formBody: "Wenige Worte genügen für ein erstes Konzept. Alles Weitere können Sie später mit Ihrem Projektteam verfeinern.",
    nameLabel: "Name des Unternehmens oder Projekts",
    namePlaceholder: "z. B. Studio North",
    ideaLabel: "Erzählen Sie uns von Ihrer Idee",
    ideaPlaceholder: "Was machen Sie? Für wen ist es gedacht? Was soll Ihre Website für Sie erreichen?",
    note: "Die Konzeptvorschau ist kostenlos. Keine Kaufverpflichtung.",
    submit: "Meine Idee zum Leben erwecken",
    asideTitle: "Von der Idee zum Konzept.",
    asideBody: "Wir machen aus diesen Angaben eine erste visuelle Richtung und eröffnen dann ein privates Projekt, in dem unser Team sie mit Ihnen verfeinert.",
    asideItems: ["Individuelle Website-Struktur", "Erstes Designkonzept", "Direkter Draht zu Ihrem Team"],
    chooseType: "Wählen Sie einen Website-Typ und erzählen Sie uns von Ihrer Idee.",
  },
  types: {
    business: { title: "Unternehmenswebsite", desc: "Schaffen Sie Vertrauen, gewinnen Sie Anfragen und präsentieren Sie Ihre Leistungen.", pages: ["Start", "Über uns", "Leistungen", "Kontakt"], goal: "Qualifizierte Anfragen gewinnen" },
    store: { title: "Onlineshop", desc: "Verkaufen Sie Produkte mit einem markengeprägten Einkaufserlebnis.", pages: ["Start", "Shop", "Produkt", "Warenkorb", "Kontakt"], goal: "Besucher zu Kunden machen" },
    personal: { title: "Persönliche Marke", desc: "Machen Sie Ihre Expertise, Ihre Geschichte und Ihre Ideen unübersehbar.", pages: ["Start", "Über mich", "Expertise", "Kontakt"], goal: "Vertrauen und Autorität aufbauen" },
    portfolio: { title: "Portfolio", desc: "Zeigen Sie Ihre kreativen Projekte und machen Sie Besucher zu Kunden.", pages: ["Start", "Projekte", "Über mich", "Kontakt"], goal: "Arbeiten zeigen und Anfragen gewinnen" },
    landing: { title: "Landingpage", desc: "Starten Sie ein Produkt, eine Kampagne, ein Event oder ein neues Angebot.", pages: ["Start", "Angebot", "Kontakt"], goal: "Aufmerksamkeit in Handlung verwandeln" },
    other: { title: "Etwas Einzigartiges", desc: "Eine Idee, die in keine Kategorie passt? Lassen Sie sie uns bauen.", pages: ["Start", "Über uns", "Funktionen", "Kontakt"], goal: "Ihre einzigartige Idee online bringen" },
  },
  showcase: {
    eyebrow: "Eine andere Art zu bauen",
    title: "Kein weiterer Website-Baukasten.",
    titleBr: "Ihr eigenes Projektteam.",
    body: "Teilen Sie Ihre Ideen, besprechen Sie das Design, verfolgen Sie den Fortschritt und geben Sie jeden Meilenstein in einem privaten RepGet-Arbeitsbereich frei. Keine endlosen E-Mail-Verläufe.",
    cta: "Projekt starten",
    project: "Ihr Website-Projekt",
    private: "Private Unterhaltung",
    status: "In Arbeit",
    clientMessage: "Wir hätten gern etwas Klares und Zeitgemäßes, mit Platz für unser Portfolio.",
    teamMessage: "Wir haben eine erste Richtung für Ihre Startseite vorbereitet. Sehen wir sie uns gemeinsam an.",
    proposalTitle: "Startseiten-Konzept",
    proposalSub: "Version 01 · Bereit zur Prüfung",
    updateTitle: "Projekt-Update",
    updateBody: "Design freigegeben. Als Nächstes: Entwicklung.",
  },
  launch: {
    eyebrow: "MEHR ALS EINE SCHÖNE WEBSITE",
    title: "Gebaut, um zu beeindrucken.",
    titleEm: "Gestaltet, um zu wachsen.",
    body: "Eine Website sollte mehr können als gut aussehen. Jede Entscheidung, von der ersten visuellen Richtung bis zur letzten Codezeile, wird mit Blick auf Ihr Unternehmen und Ihre künftigen Kunden getroffen.",
    realLabel: "Echte Website",
    conceptLabel: "Designkonzept",
    imageStudio: {
      index: "01 / FILM & FOTOGRAFIE",
      body: "Ein unverwechselbarer, editorialer Auftritt für Filmproduktion, Fotografie und visuelles Storytelling.",
      visit: "imagestudio.com besuchen",
      alt: "Referenz der Website von Image Studio mit einem cineastischen Produktionsfoto",
    },
    aurenia: {
      index: "02 / HOTELLERIE",
      body: "Bildstarkes Storytelling, ein ausgeprägtes Gespür für den Ort und ein klarer Buchungsablauf.",
      similar: "Ähnliches Projekt starten",
      alt: "Hotellerie-Designkonzept Aurenia Residences mit einem Interieurfoto",
      chromeLabel: "Ähnliches Hotellerie-Projekt starten",
    },
    dumitru: {
      index: "03 / PERSÖNLICHE MARKE",
      body: "Die eigene Website eines Gründers: seine Geschichte, seine Projekte und sein Blog, in drei Sprachen.",
      visit: "dumitruculiuc.com besuchen",
      alt: "Referenz der persönlichen Website von Dumitru Culiuc",
    },
    disclosure:
      "Image Studio und Dumitru Culiuc sind echte Websites. Aurenia Residences ist ein originales Designkonzept, das eine mögliche Richtung zeigt, kein ausgeliefertes Kundenprojekt.",
    build: {
      index: "02 / ENTWICKLUNG & PERFORMANCE",
      title: "Schönheit ist nichts ohne Substanz.",
      body: "Responsive Entwicklung, eine klare technische Grundlage und die im Projektumfang vereinbarten Integrationen.",
      checks: ["Responsives Layout", "Saubere Struktur", "SEO-Grundlagen"],
    },
    growth: {
      index: "03 / SICHTBARKEIT NACH DEM LAUNCH",
      title: "Gehen Sie live. Und dann weiter.",
      body: "Verbinden Sie Ihre neue Website mit den Wachstumstools von RepGet, sobald Sie mehr Menschen über Suche, KI und Social Media erreichen möchten.",
      domain: "Ihre Website",
      ready: "Bereit zum Verbinden",
      tiles: [
        ["Suche", "Sichtbarkeit aufbauen"],
        ["KI-Antworten", "Gefunden werden"],
        ["Social Media", "Zielgruppen erreichen"],
      ],
      next: "Ihr nächstes Kapitel",
    },
    bottomNote: "Individuelles Angebot vor Beginn der Entwicklung",
    bottomCta: "Lassen Sie uns Ihre Website bauen",
  },
  faq: {
    eyebrow: "FRAGEN UND ANTWORTEN",
    title: "Alles, was Sie",
    titleBr: "wissen müssen.",
    body: "Jedes Unternehmen ist anders. Wir helfen Ihnen, Ihr Projekt vor Beginn der Entwicklung zu definieren.",
    contact: "Mit unserem Team sprechen",
    items: [
      {
        q: "Ist das eine KI-generierte Website?",
        a: "Das erste Konzept hilft uns, Ihre Richtung zu verstehen. Ihre Website wird von unserem Team gemäß dem vereinbarten Umfang gestaltet und entwickelt. Das Konzept ist ein Ausgangspunkt, nicht die fertige Website.",
      },
      {
        q: "Kann ich starten, wenn ich keine Website oder Domain habe?",
        a: "Auf jeden Fall. Für Ihr Projekt brauchen Sie nur eine Idee. Ihre Wunschdomain, das Hosting und weitere Anforderungen besprechen wir in Ihrem privaten Arbeitsbereich.",
      },
      {
        q: "Was passiert, nachdem ich meine Idee abgeschickt habe?",
        a: "Sie erstellen einen kostenlosen Projektbereich. Unser Team prüft Ihre Anfrage, bespricht die Details mit Ihnen und erstellt ein individuelles Angebot, bevor die Entwicklung beginnt.",
      },
      {
        q: "Wie bezahle ich eine Website mit Credits?",
        a: "Ihr Angebot nennt den Umfang und die benötigten Credits, aus demselben Credit-Guthaben, das Sie überall in RepGet nutzen. Prüfen Sie das Angebot und geben Sie die Zahlung in Ihrem RepGet-Arbeitsbereich frei, bevor die vereinbarte Arbeit beginnt. Ihr Guthaben und eventuell noch fehlende Credits sehen Sie vor der Bestätigung.",
      },
      {
        q: "Können Sie einen Onlineshop oder ein Portfolio bauen?",
        a: "Ja. Wir planen Unternehmenswebsites, Onlineshops, persönliche Marken, Portfolios, Landingpages und andere individuelle neue Website-Projekte.",
      },
      {
        q: "Wie lange dauert eine neue Website?",
        a: "Die Dauer hängt von Komplexität, Inhalten, Integrationen und dem nötigen Feedback ab. Ihr individuelles Angebot nennt den geschätzten Zeitplan und die Meilensteine.",
      },
      {
        q: "Was passiert nach dem Launch meiner Website?",
        a: "Übergabe und laufenden Support vereinbaren wir als Teil Ihres Projekts. Sie können Ihre Website außerdem jederzeit mit den Wachstumstools von RepGet verbinden; ein Wachstumsabo ist optional.",
      },
    ],
  },
  closing: {
    eyebrow: "IHRE NÄCHSTE GROSSE IDEE BEGINNT HIER",
    title: "Bauen Sie etwas Neues.",
    titleEm: "Machen Sie es unvergesslich.",
    body: "Sie fangen bei null an? Wir helfen Ihnen, Ihre Idee in eine Website zu verwandeln. Echte Designer und Entwickler, ein einfacher Startpunkt.",
    emailLabel: "Ihre E-Mail-Adresse",
    placeholder: "E-Mail-Adresse eingeben",
    submit: "Jetzt starten",
    note: "Weiter zu Ihrem privaten Projekt. Für den Start ist keine Website nötig.",
    needIdea: "E-Mail gespeichert. Sagen Sie uns, welche Website Sie bauen möchten.",
  },
  build: {
    back: "Zurück zu Ihrer Idee",
    eyebrow: "IHR WEBSITE-PROJEKT",
    title: "Ihre Idee verdient",
    titleBr: "mehr als eine Vorlage.",
    subtitle: "Wir formen Ihre Vision zu einem individuellen Ausgangskonzept. Verfolgen Sie, wie Ihr Projekt Gestalt annimmt.",
    reminder: "Ihre ursprüngliche Idee",
    labels: ["Ihre Idee verstehen", "Ihre Website planen", "Ihr erstes Konzept vorbereiten", "Ihren Arbeitsbereich öffnen"],
    titles: ["Wir verstehen Ihre Idee", "Wir gestalten Ihre Website", "Wir bauen das erste Konzept", "Ihr Projekt ist bereit"],
    heads: ["Jede Idee braucht das richtige Fundament.", "Die richtige Struktur macht den Unterschied.", "Ihre Vision wird sichtbar.", "Ihr erstes Konzept ist fertig."],
    desc: [
      "Wir ordnen Ihr Briefing einer passenden Website-Richtung zu.",
      "Wir schlagen Seiten und Funktionen passend zu Ihren Zielen vor.",
      "Ein erstes HTML-Layout entsteht, bereit zur Verfeinerung durch Ihr Team.",
      "Speichern Sie Ihr Konzept und öffnen Sie Ihren privaten Projektbereich.",
    ],
    logs: ["Ihre ursprüngliche Idee wird geordnet...", "Ihre empfohlenen Seiten werden vorbereitet...", "HTML wird geschrieben und die Vorschau zusammengesetzt...", "Ihr privater Projektbereich wird vorbereitet..."],
    results: ["Website-Richtung", "Vorgeschlagene Seiten", "Projektziel"],
    complete: "Abgeschlossen",
    status: "Ihr Website-Konzept wird vorbereitet",
    ready: "Konzept fertig",
    statusReady: "Ihr erstes Konzept ist fertig",
    save: "Mein Projekt speichern",
    editorLive: "LIVE-KONZEPT",
    previewAddress: "Ihre Konzeptvorschau",
    skeleton: "Ihre visuelle Richtung wird zusammengestellt...",
    previewTitle: "Ihr Website-Konzept",
  },
  register: {
    kicker: "IHR PROJEKT KANN BEGINNEN",
    label: "01 / WEBSITE-PROJEKT",
    title: "Etwas Großartiges",
    titleBr: "beginnt",
    titleEm: "hier.",
    body: "Ihre Idee ist bereit für unser Team. Machen wir daraus eine Website, die wirklich zu Ihnen gehört.",
    artLabel: "Ein leuchtendes Website-Projektsymbol, verbunden mit Design und Entwicklung, für ein Projekt, das zur Prüfung bereitsteht.",
    artLeft: "Briefing vorbereitet",
    artRight: "Privates Projekt",
    revealType: "IHRE WEBSITE",
    revealPages: "EMPFOHLENE SEITEN",
    note: "Ihre Idee und Ihr Projektbriefing warten auf Sie.",
    ready: "Briefing fertig",
    formTitle: "Machen Sie es zu Ihrem.",
    formBody: "Speichern Sie Ihr Projekt und lernen Sie Ihr Website-Team kennen.",
    projectName: "Unternehmen / Projektname",
    projectPlaceholder: "Ihre zukünftige Marke",
    trust: "Kostenlos starten. Keine Domain und keine Zahlung nötig.",
    headTitle: "Ihre Idee ist bereit für den nächsten Schritt.",
    headSubtitle: "Ein letzter Schritt: Speichern Sie Ihr Konzept in Ihrem privaten Bereich Website-Projekte.",
    defaultName: "Website-Projekt von {name}",
  },
  concept: {
    fallbackName: "Ihr Unternehmen",
    label: "Erstes Konzept",
    headings: {
      business: "Gebaut für einen stärkeren ersten Eindruck.",
      store: "Ein Shop mit klarer Haltung.",
      personal: "Ein stilvoller digitaler Auftritt.",
      portfolio: "Arbeiten, selbstbewusst präsentiert.",
      landing: "Eine fokussierte Seite mit klarem Ziel.",
      other: "Ein Konzept, gestaltet rund um Ihre Idee.",
    },
    accents: { business: "stärkeren", store: "Haltung", personal: "stilvoller", portfolio: "selbstbewusst", landing: "fokussierte", other: "gestaltet" },
    subheads: {
      business: "Klarheit, Vertrauen und Konversion, fest in der Struktur verankert.",
      store: "Editoriale Bilder und ein direkterer Weg zum Kauf.",
      personal: "Ein Konzept für Ihre persönliche Marke, mit Eleganz und Autorität.",
      portfolio: "Eine hochwertige Bühne für die Arbeiten, die am meisten zählen.",
      landing: "Eine einfache, konversionsstarke erste Richtung.",
      other: "Eine Bildsprache, abgestimmt auf Ihre Ziele.",
    },
    windowTitles: {
      business: "Eine andere Perspektive.",
      store: "Dinge, die man haben will.",
      personal: "Ein selbstbewusster Auftritt.",
      portfolio: "Kuratierte Geschichten.",
      landing: "Eine andere Perspektive.",
      other: "Eine andere Perspektive.",
    },
    nav: ["Start", "Über uns", "Leistungen", "Kontakt"],
    navShop: "Shop",
    cta: "Richtung ansehen →",
    stat: "RepGet Webstudio",
    artLabel: "Konzeptbild",
    barTitle: "Website-Konzept",
    barVisual: "Visuelle Richtung",
    barStore: "Startklar",
    metrics: ["Editoriales Layout", "Mobile first", "SEO-Grundlage"],
    metricStore: "Produktfokus",
    bands: ["Empfohlene Seiten", "Designrichtung", "Gemacht für"],
    directionEditorial: "Editorial · minimal",
    directionClean: "Klar · hochwertig",
    structureLabel: "Struktur",
    structurePortfolio: "Projekte zuerst",
    structureStore: "Produktgeführter Ablauf",
    structureDefault: "Vertrauen an erster Stelle",
    structureBody: "Klare Abschnitte, vereinfachte Navigation und ein stärkerer erster Eindruck für Besucher.",
    nextLabel: "Als Nächstes",
    nextTitle: "Mit Ihrem Team verfeinern",
    nextBody: "Nutzen Sie Ihren Projektbereich, um Änderungen anzufragen, Dateien hochzuladen und Ihr Angebot zu prüfen.",
    footer: "Ausgangskonzept von RepGet",
    documentTitle: "{name} | Website-Konzept",
  },
};
const ro: WebsiteCreationCopy = {
  metaTitle: "Creare site web cu o echipă reală",
  metaDescription:
    "Descrieți ideea, vedeți gratuit un prim concept și lucrați cu echipa RepGet într-un proiect privat. O singură propunere înainte de lucru.",
  hero: {
    eyebrow: "Creare de site-uri cu RepGet",
    title: "Ideea dumneavoastră.",
    titleEm: "Construită pentru lume.",
    body: "De la prima idee la un site care vă face cunoscut. Vedeți cum viziunea dumneavoastră prinde contur, apoi lucrați direct cu echipa care o aduce la viață.",
    composerLabel: "Să construim ceva remarcabil.",
    composerSub: "Descrieți-vă ideea. Vom construi site-ul în jurul ei.",
    free: "Începeți gratuit",
    placeholder: "Vreau să creez un site modern pentru afacerea mea, unde clienții să-mi descopere serviciile și să mă poată contacta...",
    suggestLabel: "Încercați una dintre aceste idei",
    moreIdeas: "Mai multe idei",
    moreIdeasTitle: "Afișați mai multe exemple de idei",
    private: "Nu aveți nevoie de site sau domeniu",
    submit: "Dați viață ideii mele",
    required: "Descrieți site-ul pe care doriți să-l creați.",
    tooShort: "Spuneți-ne puțin mai mult: cel puțin 20 de caractere.",
    captions: [
      ["Începeți cu câteva cuvinte.", "De restul ne ocupăm noi."],
      ["Alegeți o idee sau scrieți-o pe a dumneavoastră.", "Vedeți-o prinzând contur."],
      ["Nu aveți nevoie de domeniu.", "Primul concept este gratuit."],
    ],
    trust: ["Începeți gratuit", "Realizat de oameni reali", "Fără card de credit"],
    scrollHint: "Vedeți ce putem construi",
  },
  ideaSets: [
    [
      { t: "Site de afaceri", type: "business", icon: "building", idea: "Vreau să creez un site profesional pentru afacerea mea, să-mi prezint serviciile și să atrag mai multe solicitări de la clienți." },
      { t: "Magazin online", type: "store", icon: "bag", idea: "Vreau să lansez un magazin online cu un catalog de produse atrăgător, o finalizare simplă a comenzii și o experiență de cumpărare premium." },
      { t: "Portofoliu creativ", type: "portfolio", icon: "image", idea: "Vreau să construiesc un portofoliu creativ care să-mi prezinte cele mai bune lucrări, să-mi spună povestea și să-i ajute pe clienți să mă rezerve." },
      { t: "Brand personal", type: "personal", icon: "user", idea: "Vreau să creez un site de brand personal cu povestea mea, expertiza mea, serviciile mele și o modalitate clară de a mă contacta." },
    ],
    [
      { t: "Restaurant și cafenea", type: "business", icon: "building", idea: "Vreau un site elegant pentru restaurantul meu, cu meniul, fotografii, programul și un formular de rezervare." },
      { t: "Imobiliare", type: "business", icon: "globe", idea: "Vreau un site imobiliar modern, cu anunțuri de proprietăți, fotografii frumoase și formulare de solicitare." },
      { t: "Lansare de produs", type: "landing", icon: "rocket", idea: "Vreau o pagină de prezentare cu conversie ridicată pentru un produs nou, cu beneficiile, prețurile și un îndemn clar la acțiune." },
      { t: "Studio foto", type: "portfolio", icon: "image", idea: "Vreau un site editorial de fotografie, cu galerii frumoase, serviciile mele și un formular de solicitare a rezervărilor." },
    ],
    [
      { t: "Firmă de consultanță", type: "business", icon: "building", idea: "Vreau un site de consultanță credibil care să-mi explice expertiza și serviciile și să le permită clienților potențiali să programeze o consultație." },
      { t: "Magazin de modă", type: "store", icon: "bag", idea: "Vreau un magazin online de modă minimalist, cu colecții, pagini de produs și o finalizare a comenzii fără efort." },
      { t: "Site de eveniment", type: "landing", icon: "calendar", idea: "Vreau un site frumos pentru un eveniment, cu programul, locația, înscrierea și informațiile importante pentru invitați." },
      { t: "Ceva unic", type: "other", icon: "spark", idea: "Vreau să construiesc ceva unic. Ideea mea este un site care îi ajută pe oameni să..." },
    ],
  ],
  hospitalityIdea: "Vreau să creez un site elegant de ospitalitate, cu fotografii frumoase, camere și experiențe, și un parcurs de rezervare clar.",
  strip: ["Design personalizat", "Dezvoltare profesională", "Gândit pentru mobil", "Fundamente SEO", "Colaborare directă"],
  wizard: {
    eyebrow: "Să o facem realitate",
    title: "Ce fel de site",
    titleBr: "construim?",
    body: "Alegeți punctul de plecare. Vom crea un prim concept în jurul ideii dumneavoastră, nu un șablon generic pe care să-l descifrați singur.",
    steps: ["Tipul site-ului", "Ideea dumneavoastră", "Proiectul dumneavoastră"],
    badge: "Confidențial prin design",
    chosenDefault: "Site-ul afacerii dumneavoastră",
    formTitle: "Dați-ne un punct de pornire.",
    formBody: "Câteva cuvinte sunt suficiente pentru un concept inițial. Puteți rafina totul mai târziu, împreună cu echipa de proiect.",
    nameLabel: "Numele afacerii sau al proiectului",
    namePlaceholder: "ex. Studio North",
    ideaLabel: "Spuneți-ne despre ideea dumneavoastră",
    ideaPlaceholder: "Cu ce vă ocupați? Cui se adresează? Ce ar trebui să vă ajute site-ul să obțineți?",
    note: "Previzualizarea conceptului este gratuită. Fără obligație de cumpărare.",
    submit: "Dați viață ideii mele",
    asideTitle: "De la idee la concept.",
    asideBody: "Vom transforma aceste detalii într-o primă direcție vizuală, apoi vom deschide un proiect privat în care echipa noastră o va rafina împreună cu dumneavoastră.",
    asideItems: ["Structură de site personalizată", "Primul concept de design", "Acces direct la echipa dumneavoastră"],
    chooseType: "Alegeți un tip de site și spuneți-ne despre ideea dumneavoastră.",
  },
  types: {
    business: { title: "Site de afaceri", desc: "Construiți încredere, atrageți solicitări și prezentați-vă serviciile.", pages: ["Acasă", "Despre noi", "Servicii", "Contact"], goal: "Generarea de solicitări calificate" },
    store: { title: "Magazin online", desc: "Vindeți produse printr-o experiență de cumpărare construită în jurul brandului.", pages: ["Acasă", "Magazin", "Produs", "Coș", "Contact"], goal: "Transformarea vizitatorilor în clienți" },
    personal: { title: "Brand personal", desc: "Faceți ca expertiza, povestea și ideile dumneavoastră să nu poată fi ignorate.", pages: ["Acasă", "Despre mine", "Expertiză", "Contact"], goal: "Construirea încrederii și a autorității" },
    portfolio: { title: "Portofoliu", desc: "Prezentați-vă proiectele creative și transformați vizitatorii în clienți.", pages: ["Acasă", "Proiecte", "Despre mine", "Contact"], goal: "Prezentarea lucrărilor și atragerea de solicitări" },
    landing: { title: "Pagină de prezentare", desc: "Lansați un produs, o campanie, un eveniment sau o ofertă nouă.", pages: ["Prezentare", "Ofertă", "Contact"], goal: "Transformarea atenției în acțiune" },
    other: { title: "Ceva unic", desc: "Aveți o idee care nu se încadrează în nicio categorie? Să o construim împreună.", pages: ["Acasă", "Despre noi", "Funcționalități", "Contact"], goal: "Aducerea online a ideii dumneavoastră unice" },
  },
  showcase: {
    eyebrow: "Un alt mod de a construi",
    title: "Nu încă un constructor de site-uri.",
    titleBr: "Propria echipă de proiect.",
    body: "Împărtășiți-vă ideile, discutați designul, urmăriți progresul și aprobați fiecare etapă într-un spațiu de lucru RepGet privat. Fără nesfârșite fire de e-mailuri.",
    cta: "Începeți un proiect",
    project: "Proiectul dumneavoastră web",
    private: "Conversație privată",
    status: "În desfășurare",
    clientMessage: "Ne-ar plăcea ceva curat și contemporan, cu loc pentru portofoliul nostru.",
    teamMessage: "Am pregătit o primă direcție pentru pagina dumneavoastră principală. Să o analizăm împreună.",
    proposalTitle: "Conceptul paginii principale",
    proposalSub: "Versiunea 01 · Pregătită pentru revizuire",
    updateTitle: "Noutăți despre proiect",
    updateBody: "Design aprobat. Urmează: dezvoltarea.",
  },
  launch: {
    eyebrow: "MAI MULT DECÂT UN SITE FRUMOS",
    title: "Construit să impresioneze.",
    titleEm: "Gândit să crească.",
    body: "Un site ar trebui să facă mai mult decât să arate bine. Fiecare decizie, de la prima direcție vizuală până la ultima linie de cod, este luată gândindu-ne la afacerea dumneavoastră și la viitorii dumneavoastră clienți.",
    realLabel: "Site real",
    conceptLabel: "Concept de design",
    imageStudio: {
      index: "01 / FILM ȘI FOTOGRAFIE",
      body: "O prezență editorială distinctă pentru producție de film, fotografie și povești vizuale.",
      visit: "Vizitați imagestudio.com",
      alt: "Referință: site-ul Image Studio, cu o fotografie de producție cinematografică",
    },
    aurenia: {
      index: "02 / OSPITALITATE",
      body: "Povești spuse prin imagine, un puternic simț al locului și un parcurs de rezervare clar.",
      similar: "Începeți un proiect similar",
      alt: "Concept de design pentru ospitalitate Aurenia Residences, cu o fotografie de interior",
      chromeLabel: "Începeți un proiect similar în ospitalitate",
    },
    dumitru: {
      index: "03 / BRAND PERSONAL",
      body: "Site-ul propriu al unui fondator: povestea lui, proiectele lui și blogul său, în trei limbi.",
      visit: "Vizitați dumitruculiuc.com",
      alt: "Referință: site-ul personal al lui Dumitru Culiuc",
    },
    disclosure:
      "Image Studio și Dumitru Culiuc sunt site-uri reale. Aurenia Residences este un concept de design original care ilustrează o direcție posibilă, nu un proiect livrat unui client.",
    build: {
      index: "02 / DEZVOLTARE ȘI PERFORMANȚĂ",
      title: "Frumusețea nu înseamnă nimic fără substanță.",
      body: "Dezvoltare responsive, o bază tehnică clară și integrările stabilite în cadrul proiectului dumneavoastră.",
      checks: ["Aspect adaptabil", "Structură curată", "Fundamente SEO"],
    },
    growth: {
      index: "03 / VIZIBILITATE DUPĂ LANSARE",
      title: "Lansați. Apoi mergeți mai departe.",
      body: "Conectați noul site la instrumentele de creștere RepGet atunci când sunteți pregătit să ajungeți la mai mulți oameni prin căutare, AI și rețele sociale.",
      domain: "Site-ul dumneavoastră",
      ready: "Gata de conectare",
      tiles: [
        ["Căutare", "Câștigați vizibilitate"],
        ["Răspunsuri AI", "Fiți descoperit"],
        ["Rețele sociale", "Ajungeți la public"],
      ],
      next: "Următorul capitol",
    },
    bottomNote: "Propunere personalizată înainte de începerea dezvoltării",
    bottomCta: "Să vă construim site-ul",
  },
  faq: {
    eyebrow: "ÎNTREBĂRI ȘI RĂSPUNSURI",
    title: "Tot ce trebuie",
    titleBr: "să știți.",
    body: "Fiecare afacere este diferită. Vă ajutăm să vă definiți proiectul înainte de începerea dezvoltării.",
    contact: "Vorbiți cu echipa noastră",
    items: [
      {
        q: "Este un site generat de AI?",
        a: "Conceptul inițial ne ajută să înțelegem direcția dorită. Site-ul dumneavoastră este proiectat și dezvoltat de echipa noastră conform cerințelor stabilite. Conceptul este un punct de plecare, nu site-ul final.",
      },
      {
        q: "Pot începe dacă nu am site sau domeniu?",
        a: "Desigur. Aveți nevoie doar de o idee pentru a vă deschide proiectul. Putem discuta despre domeniul preferat, găzduire și alte cerințe în spațiul dumneavoastră de lucru privat.",
      },
      {
        q: "Ce se întâmplă după ce îmi trimit ideea?",
        a: "Veți crea un spațiu de proiect gratuit. Echipa noastră analizează solicitarea, discută detaliile cu dumneavoastră și pregătește o propunere personalizată înainte de începerea dezvoltării.",
      },
      {
        q: "Cum se plătește un site cu credite?",
        a: "Propunerea dumneavoastră precizează cerințele și creditele necesare, din același sold de credite pe care îl folosiți în tot RepGet. Analizați propunerea și aprobați plata în spațiul dumneavoastră de lucru RepGet înainte de începerea lucrărilor convenite. Soldul și eventualele credite care vă mai lipsesc sunt afișate înainte de confirmare.",
      },
      {
        q: "Puteți construi un magazin online sau un portofoliu?",
        a: "Da. Putem planifica site-uri de afaceri, magazine online, branduri personale, portofolii, pagini de prezentare și alte proiecte noi de site-uri personalizate.",
      },
      {
        q: "Cât durează realizarea unui site nou?",
        a: "Durata depinde de complexitate, conținut, integrări și feedbackul necesar. Propunerea personalizată va prezenta calendarul estimat și etapele principale.",
      },
      {
        q: "Ce se întâmplă după lansarea site-ului?",
        a: "Stabilim predarea și orice asistență continuă ca parte a proiectului. De asemenea, vă puteți conecta site-ul la instrumentele de creștere RepGet când sunteți pregătit; abonamentul de creștere este opțional.",
      },
    ],
  },
  closing: {
    eyebrow: "URMĂTOAREA MARE IDEE ÎNCEPE AICI",
    title: "Construiți ceva nou.",
    titleEm: "Faceți-l de neuitat.",
    body: "Porniți de la zero? Vă ajutăm să vă transformați ideea într-un site. Designeri și dezvoltatori reali, un singur punct de plecare simplu.",
    emailLabel: "Adresa dumneavoastră de e-mail",
    placeholder: "Introduceți adresa de e-mail",
    submit: "Începeți acum",
    note: "Continuați către proiectul dumneavoastră privat. Nu aveți nevoie de un site pentru a începe.",
    needIdea: "E-mail salvat. Spuneți-ne ce site doriți să construiți.",
  },
  build: {
    back: "Înapoi la ideea dumneavoastră",
    eyebrow: "PROIECTUL DUMNEAVOASTRĂ WEB",
    title: "Ideea dumneavoastră merită",
    titleBr: "mai mult decât un șablon.",
    subtitle: "Transformăm viziunea dumneavoastră într-un concept inițial personalizat. Urmăriți proiectul pe măsură ce prinde contur.",
    reminder: "Ideea dumneavoastră inițială",
    labels: ["Înțelegem ideea", "Planificăm site-ul", "Pregătim primul concept", "Deschidem spațiul de lucru"],
    titles: ["Vă înțelegem ideea", "Dăm formă site-ului", "Construim primul concept", "Proiectul dumneavoastră este gata"],
    heads: ["Orice idee are nevoie de o fundație potrivită.", "Structura potrivită face toată diferența.", "Viziunea dumneavoastră devine vizibilă.", "Primul dumneavoastră concept este gata."],
    desc: [
      "Asociem brieful dumneavoastră cu o direcție potrivită pentru site.",
      "Propunem pagini și funcționalități în jurul obiectivelor dumneavoastră.",
      "Un layout HTML inițial prinde contur, pregătit să fie rafinat de echipa dumneavoastră.",
      "Salvați conceptul și deschideți spațiul de proiect privat.",
    ],
    logs: ["Organizăm ideea inițială...", "Pregătim paginile recomandate...", "Scriem HTML-ul și asamblăm previzualizarea...", "Pregătim spațiul de proiect privat..."],
    results: ["Direcția site-ului", "Pagini sugerate", "Obiectivul proiectului"],
    complete: "Finalizat",
    status: "Pregătim conceptul site-ului dumneavoastră",
    ready: "Concept gata",
    statusReady: "Primul dumneavoastră concept este gata",
    save: "Salvați proiectul",
    editorLive: "CONCEPT ÎN DIRECT",
    previewAddress: "Previzualizarea conceptului",
    skeleton: "Asamblăm direcția vizuală...",
    previewTitle: "Conceptul site-ului dumneavoastră",
  },
  register: {
    kicker: "PROIECTUL DUMNEAVOASTRĂ POATE ÎNCEPE",
    label: "01 / PROIECT WEB",
    title: "Ceva grozav",
    titleBr: "începe",
    titleEm: "aici.",
    body: "Ideea dumneavoastră este gata pentru echipa noastră. Să o transformăm într-un site cu adevărat al dumneavoastră.",
    artLabel: "O pictogramă luminoasă de proiect web, conectată la design și dezvoltare, reprezentând un proiect pregătit pentru revizuire.",
    artLeft: "Brief pregătit",
    artRight: "Proiect privat",
    revealType: "SITE-UL DUMNEAVOASTRĂ",
    revealPages: "PAGINI RECOMANDATE",
    note: "Ideea și brieful proiectului vă vor aștepta.",
    ready: "Brief gata",
    formTitle: "Faceți-l al dumneavoastră.",
    formBody: "Salvați proiectul și cunoașteți-vă echipa web.",
    projectName: "Afacere / numele proiectului",
    projectPlaceholder: "Viitorul dumneavoastră brand",
    trust: "Începeți gratuit. Fără domeniu sau plată.",
    headTitle: "Ideea dumneavoastră este gata pentru pasul următor.",
    headSubtitle: "Un ultim pas: salvați conceptul în spațiul dumneavoastră privat Proiecte web.",
    defaultName: "Proiectul web pentru {name}",
  },
  concept: {
    fallbackName: "Afacerea dumneavoastră",
    label: "Primul concept",
    headings: {
      business: "Construit pentru o primă impresie mai puternică.",
      store: "Un magazin cu o viziune bine gândită.",
      personal: "O prezență digitală rafinată.",
      portfolio: "Lucrări prezentate cu încredere.",
      landing: "O pagină concentrată, cu un scop clar.",
      other: "Un concept creat în jurul ideii dumneavoastră.",
    },
    accents: { business: "puternică", store: "viziune", personal: "rafinată", portfolio: "încredere", landing: "concentrată", other: "creat" },
    subheads: {
      business: "Claritate, încredere și conversie integrate în structură.",
      store: "Imagini editoriale și un drum mai scurt spre cumpărare.",
      personal: "Un concept de brand personal cu eleganță și autoritate.",
      portfolio: "O vitrină premium pentru lucrările care contează cel mai mult.",
      landing: "O direcție de pornire simplă, cu conversie ridicată.",
      other: "Un limbaj vizual construit în jurul obiectivelor dumneavoastră.",
    },
    windowTitles: {
      business: "O altă perspectivă.",
      store: "Obiecte care merită dorite.",
      personal: "O prezență sigură pe sine.",
      portfolio: "Povești alese cu grijă.",
      landing: "O altă perspectivă.",
      other: "O altă perspectivă.",
    },
    nav: ["Acasă", "Despre noi", "Servicii", "Contact"],
    navShop: "Magazin",
    cta: "Vedeți direcția →",
    stat: "Studioul web RepGet",
    artLabel: "Ilustrația conceptului",
    barTitle: "Concept de site",
    barVisual: "Direcție vizuală",
    barStore: "Gata de lansare",
    metrics: ["Layout editorial", "Gândit pentru mobil", "Fundament SEO"],
    metricStore: "Accent pe produs",
    bands: ["Pagini recomandate", "Direcție de design", "Construit pentru"],
    directionEditorial: "Editorial · minimalist",
    directionClean: "Curat · premium",
    structureLabel: "Structură",
    structurePortfolio: "Proiectele mai întâi",
    structureStore: "Parcurs ghidat de produs",
    structureDefault: "Experiență bazată pe încredere",
    structureBody: "Secțiuni clare, navigare simplificată și o primă impresie mai puternică pentru vizitator.",
    nextLabel: "Următorul pas",
    nextTitle: "Rafinați împreună cu echipa",
    nextBody: "Folosiți spațiul de proiect pentru a cere modificări, a încărca materiale și a analiza propunerea.",
    footer: "Concept inițial de la RepGet",
    documentTitle: "{name} | Concept de site",
  },
};

export const WEBSITE_CREATION_COPY: Record<Locale, WebsiteCreationCopy> = { en, es, fr, it, de, ro };
