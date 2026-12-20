import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { planOfferCopy, type SaleTier } from "@/lib/i18n/plan-offer";

/**
 * The pricing page (client's design of 2026-11-11,
 * RepGet_Pricing_Direct_Purchase_Trial_Notice.html), in every language.
 *
 * English is the design's text, word for word. The other languages use the
 * formal address (usted / vous / Lei / Sie). Plan names (Launch, Grow, Scale,
 * Grow + Visibility) stay in English: they are product names.
 *
 * The figures are NOT written here. Prices, articles, social posts and search
 * terms come from the plans table, the rows checkout charges
 * (scripts/plan-catalog.mjs): `{articles}`, `{posts}`, `{terms}`, `{price}`,
 * `{regular}`, `{pct}` and `{n}` are filled in by the page. `**words**` are
 * bold.
 */

export type PricingTierId = "launch" | SaleTier;

export type PerkItem = { strong: string; small: string };

export type PricingPlanWords = {
  tag: string;
  desc: string;
  cta: string;
  includedLabel: string;
  features: string[];
  /** The visibility perks: only Scale's, since 2026-11-24 (with Grow they are sold as Grow + Visibility, `bundle.bonuses`). */
  perks?: PerkItem[];
};

export type PricingFaqItem = {
  q: string;
  /** {starterArticles}, {growTerms}...: the plan rows' figures, filled in by the page. */
  a: string;
  link?: string;
};

type PricingPageWords = {
  bundle: {
    flag: string;
    /** What the bundle is, beside its flag. No saving and no struck price: the owner's decision (2026-11-27). */
    includes: string;
    lede: string;
    priceLabel: string;
    perMonth: string;
    cta: string;
    ctaLabel: string;
    noteStrong: string;
    note: string;
    corePill: string;
    stats: [PerkItem, PerkItem, PerkItem];
    coreFeatures: string[];
    bonusIntro: string;
    bonuses: [PerkItem, PerkItem, PerkItem];
  };
  billing: { sectionLabel: string; label: string; monthly: string; yearly: string; saving: string; savingPlain: string };
  card: {
    offerBadge: string;
    wasLabel: string;
    perMonth: string;
    monthlyCaption: string;
    yearlyCaption: string;
    /** Without the REPGET offer (REPGET_OFFER_ENABLED off): the regular price, said plainly. */
    plainMonthlyCaption: string;
    plainYearlyCaption: string;
    more: string;
    popular: string;
    perksTitle: string;
    perksLabel: string;
    priority: string;
  };
  /** The line over a plan's name in Billing, /start and the growth plan. */
  tags: Record<SaleTier, string>;
  /** The four figures every plan's list opens with. */
  figures: [string, string, string, string];
  scalePerks: PerkItem[];
  /** Launch's own words, for its subscribers' Billing; the plans on sale are built from lib/i18n/plan-offer.ts. */
  plans: Record<"launch", PricingPlanWords>;
  faq: {
    eyebrow: string;
    titleLines: string[];
    description: string;
    contactLead: string;
    contact: string;
    panelTop: string;
    scrollMore: string;
    regionLabel: string;
    count: string;
    scrollInside: string;
    groups: { title: string; items: PricingFaqItem[] }[];
  };
  trial: {
    eyebrow: string;
    titleLines: [string, string];
    body: string;
    points: [string, string, string];
    cta: string;
    card1Kicker: string;
    card1Title: string;
    card1Status: string;
    card2Kicker: string;
    card2Title: string;
    card2Stats: [PerkItem, PerkItem, PerkItem];
    note: string;
    noteLink: string;
    noteEnd: string;
  };
};

const en: PricingPageWords = {
  bundle: {
    flag: "GROWTH, AMPLIFIED.",
    includes: "THE FULL GROW PLAN + FEATURED VISIBILITY",
    lede: "The full Grow plan. Plus a bigger stage for your brand.",
    priceLabel: "Grow plus Visibility bundle, {price} per month",
    perMonth: "/ month",
    cta: "Buy Grow + Visibility",
    ctaLabel: "Buy Grow plus Visibility, {price} per month with no free trial",
    noteStrong: "Direct purchase.",
    note: "{price} billed at checkout, then monthly. The 3-day free trial does not apply to this offer.",
    corePill: "All standard features",
    stats: [
      { strong: "branded articles / mo", small: "1 a day" },
      { strong: "social posts / mo", small: "For your channels" },
      { strong: "search terms", small: "Researched & clustered" },
    ],
    coreFeatures: [
      "One connected website",
      "Auto-publish to major CMSs",
      "Weekly AI answer checks, with web search",
      "Site audits & article meta descriptions",
      "Backlink partner network access",
      "SEO-focused content & keyword targeting",
      "**AI Growth Copilot** & data-informed guidance",
      "**AI Social Opportunities** & suggested replies",
    ],
    bonusIntro: "Added promotion beyond your own channels",
    bonuses: [
      { strong: "Featured on RepGet social channels", small: "Get featured across RepGet's social channels" },
      { strong: "RepGet blog feature", small: "Introduce your business to readers of our blog" },
      { strong: "Email spotlight", small: "Promotion to RepGet's subscriber audience" },
    ],
  },
  billing: {
    sectionLabel: "Pricing plans",
    label: "Choose billing period",
    monthly: "Monthly",
    yearly: "Yearly",
    saving: "Yearly: 2 months free, plus 40% off",
    savingPlain: "Yearly: 2 months free",
  },
  card: {
    offerBadge: "40% OFF",
    wasLabel: "regular price",
    perMonth: "/ month",
    monthlyCaption: "40% off regular price · billed monthly",
    yearlyCaption: "Billed {price}/year · was {regular}/year",
    plainMonthlyCaption: "Billed monthly",
    plainYearlyCaption: "Billed {price}/year",
    more: "Explore full feature comparison",
    popular: "Most popular",
    perksTitle: "Included visibility perks",
    perksLabel: "Included promotional visibility benefits",
    priority: "PRIORITY",
  },
  tags: { starter: "Get discovered", grow: "Reach more people", scale: "Maximum momentum" },
  figures: [
    "**{articles} SEO articles**",
    "**{posts} social posts** across platforms",
    "**{terms} search terms** researched",
    "**1 website** connected",
  ],
  scalePerks: [
    { strong: "Priority RepGet blog feature", small: "Featured editorial exposure" },
    { strong: "Priority RepGet social channel feature", small: "Promotion across RepGet's social audience" },
    { strong: "Priority email spotlight", small: "Promotion to RepGet's subscriber audience" },
  ],
  plans: {
    launch: {
      tag: "Get discovered",
      desc: "For entrepreneurs ready to build a consistent online presence.",
      cta: "Start with Launch",
      includedLabel: "Your monthly growth toolkit",
      features: [
        "**{articles} SEO articles**",
        "**{posts} social posts** to keep showing up",
        "**{terms} search terms** researched",
        "**1 website** connected",
        "Weekly AI answer checks, with web search",
        "SEO audit, on-page optimization and backlinks",
        "CMS auto-publishing",
        "**AI Growth Copilot** with insights from your website data",
        "**AI Social Opportunities** to discover conversations and draft replies",
      ],
    },
  },
  faq: {
    eyebrow: "FAQ",
    titleLines: ["Frequently", "asked", "questions"],
    description: "Clear answers about your free trial, pricing, content creation and online visibility.",
    contactLead: "Still have a question?",
    contact: "Contact us",
    panelTop: "YOUR QUESTIONS, ANSWERED",
    scrollMore: "SCROLL FOR MORE",
    regionLabel: "RepGet FAQs, scroll to see more questions",
    count: "{n} answers to explore",
    scrollInside: "Scroll inside the panel",
    groups: [
      {
        title: "FREE TRIAL & GETTING STARTED",
        items: [
          {
            q: "What does the Starter plan include?",
            a: "Starter covers one website: {starterArticles} SEO articles a month, spread over the month, {starterPosts} social posts and {starterTerms} search terms, with one SEO audit and one AI visibility snapshot a month, AI Growth Copilot, CMS publishing and the backlink partner network. Automatic content repurposing, keyword clustering, the campaign calendar, growth reports and weekly AI checks come with Grow.",
          },
          {
            q: "What happens after the free trial?",
            a: "When your 3-day free trial ends, the plan you chose during signup starts and the first payment is taken, unless you cancel before the trial ends. The exact start date, charges and renewal terms are shown in your checkout.",
          },
          {
            q: "What is included in the free trial?",
            a: "Your free trial gives you your plan's full, normal service for three days: every feature of the plan, at the plan's pace, plus 15 credits per day for social distribution and content creation features. Nothing is charged today, by card or PayPal.",
          },
          {
            q: "Do I need SEO experience to get started?",
            a: "No. RepGet brings keyword research, content creation, technical SEO checks and publishing into one workspace. You can start with your website and review suggested improvements as you go.",
          },
          {
            q: "Which plan should I choose?",
            a: "Starter suits a business that wants two articles a week and a steady social presence. Grow publishes an article a day, turns articles into social posts and checks AI answers every week. Scale doubles Grow's volume for several campaigns. Every plan covers one website. Compare the article, social and research limits above to find the right fit.",
          },
        ],
      },
      {
        title: "BILLING & SUBSCRIPTIONS",
        items: [
          {
            q: "Can I choose monthly or annual billing?",
            a: "Yes. Use the Monthly and Yearly switch above to compare prices. The annual option displays an equivalent monthly rate; the annual total is billed upfront according to the plan selected.",
          },
          {
            q: "Can I cancel my subscription?",
            a: "You can manage cancellation through your account. Access and billing after cancellation follow the subscription terms presented at signup.",
          },
          {
            q: "Is there a refund guarantee?",
            a: "RepGet offers a 3-day money-back guarantee on the first subscription payment, subject to the published refund policy.",
            link: "Read the refund policy.",
          },
          {
            q: "Can I upgrade when my business grows?",
            a: "You can choose a plan with more content, social posts and research capacity. Check the billing dashboard or contact support for the upgrade terms applicable to your account.",
          },
        ],
      },
      {
        title: "CONTENT, SOCIAL & AUTOMATION",
        items: [
          {
            q: "Can RepGet publish articles to my website?",
            a: "RepGet supports publishing workflows for WordPress, Shopify, Ghost, Webflow and other supported platforms. Connect your site and configure the publishing settings appropriate for your workflow.",
          },
          {
            q: "Do articles come with images and SEO metadata?",
            a: "Every article comes with a title, a meta description and internal links to pages that exist on your site. A cover image is added when image generation is available; if it is not, the article is still written and published, without one. RepGet does not add schema markup (structured data) to your articles.",
          },
          {
            q: "Can I review content before it goes live?",
            a: "Partly. A website's first article is published live as soon as it is written, whatever publishing mode is set, so you can see a real post on your site. New websites then publish each article live on its planned day. You can switch to sending articles to your CMS as drafts, or keeping them in RepGet until you approve them, in the website's publishing settings.",
          },
          {
            q: "What can I use my trial credits for?",
            a: "During the first three days, the 15 daily trial credits are available for eligible social distribution and content creation features. Usage and eligibility are shown in your workspace.",
          },
          {
            q: "What is AI Growth Copilot?",
            a: "Growth Copilot is your AI assistant inside RepGet. Ask questions about your website traffic, articles, site health, AI search visibility, backlinks and social activity. It uses available data from your connected workspace to explain what is happening and can suggest or carry out supported actions once you confirm them.",
          },
          {
            q: "How do AI Social Opportunities work?",
            a: "RepGet helps you find relevant discussions across supported social channels, drafts contextual replies and keeps conversations organized in one workspace. You review and approve what to publish. Connecting channels and publishing or reply actions may require credits.",
          },
          {
            q: "Are Growth Copilot messages unlimited?",
            a: "The workspace currently shows five free Growth Copilot messages each day, followed by one credit for each additional message. See your account for current allowances and credit requirements.",
          },
        ],
      },
      {
        title: "SEO, AI VISIBILITY & BACKLINKS",
        items: [
          {
            q: "How does RepGet research keywords in my niche?",
            a: "RepGet researches search terms so you can plan content around relevant topics, and on Grow and Scale it groups them by topic. Research allowances depend on your plan: Starter includes {starterTerms} terms, Grow includes {growTerms}, and Scale includes {scaleTerms}.",
          },
          {
            q: "Which AI assistants does RepGet check?",
            a: "RepGet checks {assistants}. Each week it puts the questions you track ({growQuestions} on Grow, {scaleQuestions} on Scale; Starter takes one snapshot of {starterQuestions} questions a month) to each assistant it checks, through the API with web search on, several times, in your language, and records in how many answers your business is named, and where. {notChecked} are not checked, so treat it as the view of the assistants named here rather than a measure of all AI search.",
          },
          {
            q: "How do backlink credits work?",
            a: "Every plan takes part in RepGet's partner backlink network, the Backlink Exchange. Credit requirements vary by opportunity, and extra credits may be available to purchase. A listing or credit balance does not guarantee a specific placement.",
          },
          {
            q: "Does RepGet guarantee top Google rankings?",
            a: "No platform can guarantee a particular search position or AI mention. RepGet provides research, content and optimization tools designed to support steady improvements over time.",
          },
        ],
      },
      {
        title: "VISIBILITY PERKS & PROMOTION",
        items: [
          {
            q: "Do Grow and Scale include promotional features?",
            a: "Scale does: it includes priority versions of a RepGet blog feature, social-channel exposure and an email spotlight. Grow does not include them. To have them with the Grow plan, choose Grow + Visibility.",
          },
          {
            q: "What does priority promotion mean in Scale?",
            a: "Scale gives promotional placements priority over standard placements, subject to availability. Priority is not a guarantee of search rankings, traffic or conversions.",
          },
          {
            q: "What is included in Grow + Visibility?",
            a: "Grow + Visibility combines the standard Grow subscription with the featured promotion benefits shown above: a RepGet blog feature, social channel promotion and an email spotlight. Grow on its own does not include these promotional features; Scale includes priority versions of them.",
          },
          {
            q: "Does Grow + Visibility include the 3-day free trial?",
            a: "No. Grow + Visibility is a direct-purchase subscription. Your first {price} payment is collected at checkout, and monthly billing begins when you subscribe. The 3-day free trial is not included with this promotional bundle.",
          },
          {
            q: "Where could my business be featured?",
            a: "The offer highlights RepGet social channels, an editorial feature on the RepGet blog and exposure through subscriber email communications.",
          },
          {
            q: "Are the promotional bonuses unlimited every month?",
            a: "No. The promotional features are extras on top of the monthly platform subscription, not unlimited posts, emails or guaranteed ranking results.",
          },
        ],
      },
    ],
  },
  trial: {
    eyebrow: "Try it before your first payment",
    titleLines: ["Start with proof.", "Not promises."],
    body: "For three days you get your plan's full, normal service: every feature, at the plan's pace, plus 15 credits per day for social distribution and content creation features. Nothing is charged today, and your plan starts after the trial unless you cancel before it ends.",
    points: ["3 days free", "Every plan feature", "No charge today"],
    cta: "Get started with RepGet",
    card1Kicker: "YOUR CONTENT WORKSPACE",
    card1Title: "How customers discover your business online",
    card1Status: "✓ Article ready for review",
    card2Kicker: "CONNECTED GROWTH",
    card2Title: "One clear view of your output",
    card2Stats: [
      { strong: "SEO", small: "Content" },
      { strong: "AI", small: "Visibility" },
      { strong: "↗", small: "Backlinks" },
    ],
    note: "Your free trial lasts three days. Paid subscription billing follows the terms shown during signup. RepGet also offers a 3-day money-back guarantee on your first subscription payment; see our",
    noteLink: "refund policy",
    noteEnd: ".",
  },
};

const es: PricingPageWords = {
  bundle: {
    flag: "CRECIMIENTO, AMPLIFICADO.",
    includes: "EL PLAN GROW COMPLETO + VISIBILIDAD DESTACADA",
    lede: "El plan Grow completo. Y un escenario más grande para su marca.",
    priceLabel: "Paquete Grow más Visibility, {price} al mes",
    perMonth: "/ mes",
    cta: "Comprar Grow + Visibility",
    ctaLabel: "Comprar Grow más Visibility, {price} al mes sin prueba gratuita",
    noteStrong: "Compra directa.",
    note: "Se cobran {price} al pagar y después cada mes. La prueba gratuita de 3 días no se aplica a esta oferta.",
    corePill: "Todas las funciones estándar",
    stats: [
      { strong: "artículos de marca / mes", small: "1 al día" },
      { strong: "publicaciones sociales / mes", small: "Para sus canales" },
      { strong: "términos de búsqueda", small: "Investigados y agrupados" },
    ],
    coreFeatures: [
      "Un sitio web conectado",
      "Publicación automática en los principales CMS",
      "Comprobación semanal de respuestas de IA, con búsqueda web",
      "Auditorías del sitio y metadescripciones de los artículos",
      "Acceso a la red de socios de backlinks",
      "Contenido orientado al SEO y a palabras clave",
      "**AI Growth Copilot** y recomendaciones basadas en datos",
      "**AI Social Opportunities** y respuestas sugeridas",
    ],
    bonusIntro: "Promoción adicional más allá de sus propios canales",
    bonuses: [
      { strong: "Presencia en las redes sociales de RepGet", small: "Aparezca en los canales sociales de RepGet" },
      { strong: "Artículo en el blog de RepGet", small: "Presente su negocio a los lectores de nuestro blog" },
      { strong: "Mención en nuestro correo", small: "Promoción ante los suscriptores de RepGet" },
    ],
  },
  billing: {
    sectionLabel: "Planes de precios",
    label: "Elija el periodo de facturación",
    monthly: "Mensual",
    yearly: "Anual",
    saving: "Anual: 2 meses gratis y un 40 % de descuento",
    savingPlain: "Anual: 2 meses gratis",
  },
  card: {
    offerBadge: "40 % DTO.",
    wasLabel: "precio normal",
    perMonth: "/ mes",
    monthlyCaption: "40 % de descuento sobre el precio normal · facturación mensual",
    yearlyCaption: "Facturado {price}/año · antes {regular}/año",
    plainMonthlyCaption: "Facturación mensual",
    plainYearlyCaption: "Facturado {price}/año",
    more: "Ver la comparación completa",
    popular: "El más popular",
    perksTitle: "Ventajas de visibilidad incluidas",
    perksLabel: "Ventajas de visibilidad promocional incluidas",
    priority: "PRIORIDAD",
  },
  tags: { starter: "Hágase visible", grow: "Llegue a más personas", scale: "Máximo impulso" },
  figures: [
    "**{articles} artículos SEO**",
    "**{posts} publicaciones sociales** en varias plataformas",
    "**{terms} términos de búsqueda** investigados",
    "**1 sitio web** conectado",
  ],
  scalePerks: [
    { strong: "Artículo prioritario en el blog de RepGet", small: "Visibilidad editorial destacada" },
    { strong: "Presencia prioritaria en las redes de RepGet", small: "Promoción ante la audiencia social de RepGet" },
    { strong: "Mención prioritaria en nuestro correo", small: "Promoción ante los suscriptores de RepGet" },
  ],
  plans: {
    launch: {
      tag: "Hágase visible",
      desc: "Para emprendedores listos para construir una presencia en línea constante.",
      cta: "Empezar con Launch",
      includedLabel: "Su kit mensual de crecimiento",
      features: [
        "**{articles} artículos SEO**",
        "**{posts} publicaciones sociales** para seguir presente",
        "**{terms} términos de búsqueda** investigados",
        "**1 sitio web** conectado",
        "Comprobación semanal de respuestas de IA, con búsqueda web",
        "Auditoría SEO, optimización on-page y backlinks",
        "Publicación automática en su CMS",
        "**AI Growth Copilot** con información a partir de los datos de su sitio",
        "**AI Social Opportunities** para descubrir conversaciones y redactar respuestas",
      ],
    },
  },
  faq: {
    eyebrow: "Preguntas frecuentes",
    titleLines: ["Preguntas", "más", "frecuentes"],
    description: "Respuestas claras sobre su prueba gratuita, los precios, la creación de contenido y la visibilidad en línea.",
    contactLead: "¿Le queda alguna pregunta?",
    contact: "Contáctenos",
    panelTop: "SUS PREGUNTAS, RESPONDIDAS",
    scrollMore: "DESPLÁCESE PARA VER MÁS",
    regionLabel: "Preguntas frecuentes de RepGet; desplácese para ver más preguntas",
    count: "{n} respuestas para explorar",
    scrollInside: "Desplácese dentro del panel",
    groups: [
      {
        title: "PRUEBA GRATUITA Y PRIMEROS PASOS",
        items: [
          {
            q: "¿Qué incluye el plan Starter?",
            a: "Starter cubre un sitio web: {starterArticles} artículos SEO al mes, repartidos a lo largo del mes, {starterPosts} publicaciones en redes y {starterTerms} términos de búsqueda, con una auditoría SEO y una instantánea de visibilidad en IA al mes, AI Growth Copilot, publicación en su CMS y la red de socios de backlinks. La reutilización automática del contenido, la agrupación de palabras clave, el calendario de campañas, los informes de crecimiento y las comprobaciones semanales de IA vienen con Grow.",
          },
          {
            q: "¿Qué ocurre después de la prueba gratuita?",
            a: "Cuando termina su prueba gratuita de 3 días, empieza el plan que eligió al registrarse y se cobra el primer pago, salvo que cancele antes de que termine la prueba. La fecha de inicio exacta, los cargos y las condiciones de renovación se muestran al pagar.",
          },
          {
            q: "¿Qué incluye la prueba gratuita?",
            a: "Su prueba gratuita le da el servicio completo y normal de su plan durante tres días: todas las funciones del plan, a su ritmo, más 15 créditos al día para las funciones de distribución en redes y creación de contenido. Hoy no se cobra nada, con tarjeta o con PayPal.",
          },
          {
            q: "¿Necesito experiencia en SEO para empezar?",
            a: "No. RepGet reúne la investigación de palabras clave, la creación de contenido, las revisiones técnicas de SEO y la publicación en un solo espacio de trabajo. Puede empezar con su sitio web y revisar las mejoras sugeridas sobre la marcha.",
          },
          {
            q: "¿Qué plan debería elegir?",
            a: "Starter es adecuado para un negocio que quiere dos artículos por semana y una presencia constante en redes. Grow publica un artículo al día, convierte los artículos en publicaciones y comprueba las respuestas de IA cada semana. Scale duplica el volumen de Grow para varias campañas. Cada plan cubre un sitio web. Compare arriba los límites de artículos, publicaciones e investigación para encontrar el más adecuado.",
          },
        ],
      },
      {
        title: "FACTURACIÓN Y SUSCRIPCIONES",
        items: [
          {
            q: "¿Puedo elegir facturación mensual o anual?",
            a: "Sí. Use el selector Mensual / Anual de arriba para comparar precios. La opción anual muestra un importe mensual equivalente; el total anual se factura por adelantado según el plan elegido.",
          },
          {
            q: "¿Puedo cancelar mi suscripción?",
            a: "Puede gestionar la cancelación desde su cuenta. El acceso y la facturación tras la cancelación siguen las condiciones de suscripción presentadas al registrarse.",
          },
          {
            q: "¿Hay garantía de reembolso?",
            a: "RepGet ofrece una garantía de reembolso de 3 días sobre el primer pago de la suscripción, sujeta a la política de reembolsos publicada.",
            link: "Lea la política de reembolsos.",
          },
          {
            q: "¿Puedo cambiar a un plan superior cuando mi negocio crezca?",
            a: "Puede elegir un plan con más contenido, publicaciones sociales y capacidad de investigación. Consulte el panel de facturación o contacte con soporte para conocer las condiciones de cambio aplicables a su cuenta.",
          },
        ],
      },
      {
        title: "CONTENIDO, REDES Y AUTOMATIZACIÓN",
        items: [
          {
            q: "¿Puede RepGet publicar artículos en mi sitio web?",
            a: "RepGet admite flujos de publicación para WordPress, Shopify, Ghost, Webflow y otras plataformas compatibles. Conecte su sitio y configure los ajustes de publicación adecuados para su forma de trabajar.",
          },
          {
            q: "¿Los artículos incluyen imágenes y metadatos SEO?",
            a: "Cada artículo incluye un título, una metadescripción y enlaces internos a páginas que existen en su sitio. Se añade una imagen de portada cuando la generación de imágenes está disponible; si no lo está, el artículo se escribe y se publica igualmente, sin imagen. RepGet no añade marcado schema (datos estructurados) a sus artículos.",
          },
          {
            q: "¿Puedo revisar el contenido antes de que se publique?",
            a: "En parte. El primer artículo de un sitio se publica en directo en cuanto está escrito, sea cual sea el modo de publicación, para que vea una entrada real en su sitio. Después, los sitios nuevos publican cada artículo en directo el día previsto. En los ajustes de publicación del sitio puede elegir enviarlos a su CMS como borradores o guardarlos en RepGet hasta que los apruebe.",
          },
          {
            q: "¿Para qué puedo usar mis créditos de prueba?",
            a: "Durante los tres primeros días, los 15 créditos diarios de prueba están disponibles para las funciones elegibles de distribución en redes y creación de contenido. El uso y la elegibilidad se muestran en su espacio de trabajo.",
          },
          {
            q: "¿Qué es AI Growth Copilot?",
            a: "Growth Copilot es su asistente de IA dentro de RepGet. Pregúntele por el tráfico de su sitio web, sus artículos, el estado del sitio, la visibilidad en búsquedas con IA, los backlinks y la actividad en redes. Usa los datos disponibles de su espacio de trabajo conectado para explicar lo que ocurre y puede sugerir o realizar las acciones compatibles una vez que usted las confirme.",
          },
          {
            q: "¿Cómo funcionan las AI Social Opportunities?",
            a: "RepGet le ayuda a encontrar conversaciones relevantes en los canales sociales compatibles, redacta respuestas adaptadas al contexto y mantiene las conversaciones organizadas en un solo espacio de trabajo. Usted revisa y aprueba lo que se publica. Conectar canales y publicar o responder puede requerir créditos.",
          },
          {
            q: "¿Los mensajes de Growth Copilot son ilimitados?",
            a: "Actualmente, el espacio de trabajo ofrece cinco mensajes gratuitos de Growth Copilot al día; cada mensaje adicional cuesta un crédito. Consulte su cuenta para ver las asignaciones y los créditos necesarios actuales.",
          },
        ],
      },
      {
        title: "SEO, VISIBILIDAD EN IA Y BACKLINKS",
        items: [
          {
            q: "¿Cómo investiga RepGet las palabras clave de mi sector?",
            a: "RepGet investiga términos de búsqueda para que pueda planificar contenido sobre temas relevantes y, en Grow y Scale, los agrupa por tema. La investigación depende de su plan: Starter incluye {starterTerms} términos, Grow incluye {growTerms} y Scale incluye {scaleTerms}.",
          },
          {
            q: "¿Qué asistentes de IA comprueba RepGet?",
            a: "RepGet comprueba {assistants}. Cada semana hace a cada asistente que comprueba, a través de su API y con la búsqueda web activada, las preguntas que usted sigue ({growQuestions} en Grow, {scaleQuestions} en Scale; Starter hace una instantánea de {starterQuestions} preguntas al mes), varias veces, en su idioma, y registra en cuántas respuestas aparece nombrado su negocio y en qué lugar. No se comprueban {notChecked}, así que considérelo la visión de los asistentes indicados aquí, no una medición de toda la búsqueda con IA.",
          },
          {
            q: "¿Cómo funcionan los créditos de backlinks?",
            a: "Todos los planes participan en la red de socios de backlinks de RepGet, el intercambio de backlinks. Los créditos necesarios varían según la oportunidad y es posible comprar créditos adicionales. Un listado o un saldo de créditos no garantiza una colocación concreta.",
          },
          {
            q: "¿Garantiza RepGet los primeros puestos en Google?",
            a: "Ninguna plataforma puede garantizar una posición concreta en las búsquedas ni una mención en IA. RepGet ofrece herramientas de investigación, contenido y optimización pensadas para lograr mejoras constantes con el tiempo.",
          },
        ],
      },
      {
        title: "VENTAJAS DE VISIBILIDAD Y PROMOCIÓN",
        items: [
          {
            q: "¿Grow y Scale incluyen funciones promocionales?",
            a: "Scale sí: incluye versiones prioritarias de un artículo en el blog de RepGet, presencia en las redes sociales y una mención en nuestro correo. Grow no las incluye. Para tener estas ventajas con el plan Grow, elija Grow + Visibility.",
          },
          {
            q: "¿Qué significa la promoción prioritaria en Scale?",
            a: "Scale da prioridad a sus colocaciones promocionales frente a las colocaciones estándar, según disponibilidad. La prioridad no garantiza posiciones en buscadores, tráfico ni conversiones.",
          },
          {
            q: "¿Qué incluye Grow + Visibility?",
            a: "Grow + Visibility combina la suscripción estándar a Grow con las ventajas de promoción destacada mostradas arriba: un artículo en el blog de RepGet, promoción en redes sociales y una mención en nuestro correo. Grow por sí solo no incluye estas funciones promocionales; Scale incluye versiones prioritarias de ellas.",
          },
          {
            q: "¿Grow + Visibility incluye la prueba gratuita de 3 días?",
            a: "No. Grow + Visibility es una suscripción de compra directa. Su primer pago de {price} se cobra al pagar y la facturación mensual empieza cuando se suscribe. La prueba gratuita de 3 días no está incluida en este paquete promocional.",
          },
          {
            q: "¿Dónde podría aparecer mi negocio?",
            a: "La oferta destaca los canales sociales de RepGet, un artículo editorial en el blog de RepGet y visibilidad en los correos a nuestros suscriptores.",
          },
          {
            q: "¿Las ventajas promocionales son ilimitadas cada mes?",
            a: "No. Las funciones promocionales son extras de la suscripción mensual a la plataforma, no publicaciones ni correos ilimitados, ni resultados de posicionamiento garantizados.",
          },
        ],
      },
    ],
  },
  trial: {
    eyebrow: "Pruébelo antes de su primer pago",
    titleLines: ["Empiece con pruebas.", "No con promesas."],
    body: "Durante tres días tiene el servicio completo y normal de su plan: todas las funciones, a su ritmo, más 15 créditos al día para las funciones de distribución en redes y creación de contenido. Hoy no se cobra nada, y su plan empieza después de la prueba salvo que cancele antes de que termine.",
    points: ["3 días gratis", "Todas las funciones del plan", "Sin cargo hoy"],
    cta: "Empezar con RepGet",
    card1Kicker: "SU ESPACIO DE CONTENIDO",
    card1Title: "Cómo descubren los clientes su negocio en línea",
    card1Status: "✓ Artículo listo para revisar",
    card2Kicker: "CRECIMIENTO CONECTADO",
    card2Title: "Una visión clara de su producción",
    card2Stats: [
      { strong: "SEO", small: "Contenido" },
      { strong: "IA", small: "Visibilidad" },
      { strong: "↗", small: "Backlinks" },
    ],
    note: "Su prueba gratuita dura tres días. La facturación de la suscripción de pago sigue las condiciones mostradas al registrarse. RepGet también ofrece una garantía de reembolso de 3 días sobre su primer pago de suscripción; consulte nuestra",
    noteLink: "política de reembolsos",
    noteEnd: ".",
  },
};

const fr: PricingPageWords = {
  bundle: {
    flag: "LA CROISSANCE, AMPLIFIÉE.",
    includes: "LE PLAN GROW COMPLET + VISIBILITÉ MISE EN AVANT",
    lede: "La formule Grow complète. Et une plus grande scène pour votre marque.",
    priceLabel: "Offre Grow plus Visibility, {price} par mois",
    perMonth: "/ mois",
    cta: "Acheter Grow + Visibility",
    ctaLabel: "Acheter Grow plus Visibility, {price} par mois sans essai gratuit",
    noteStrong: "Achat direct.",
    note: "{price} facturés au paiement, puis chaque mois. L'essai gratuit de 3 jours ne s'applique pas à cette offre.",
    corePill: "Toutes les fonctions standard",
    stats: [
      { strong: "articles de marque / mois", small: "1 par jour" },
      { strong: "publications sociales / mois", small: "Pour vos canaux" },
      { strong: "termes de recherche", small: "Étudiés et regroupés" },
    ],
    coreFeatures: [
      "Un site web connecté",
      "Publication automatique sur les principaux CMS",
      "Vérification hebdomadaire des réponses de l’IA, avec recherche web",
      "Audits du site et méta-descriptions des articles",
      "Accès au réseau de partenaires de backlinks",
      "Contenu axé SEO et ciblage de mots-clés",
      "**AI Growth Copilot** et conseils fondés sur vos données",
      "**AI Social Opportunities** et réponses suggérées",
    ],
    bonusIntro: "Une promotion supplémentaire au-delà de vos propres canaux",
    bonuses: [
      { strong: "Mise en avant sur les réseaux de RepGet", small: "Soyez mis en avant sur les réseaux sociaux de RepGet" },
      { strong: "Article sur le blog RepGet", small: "Présentez votre entreprise aux lecteurs de notre blog" },
      { strong: "Mise en avant par e-mail", small: "Promotion auprès des abonnés de RepGet" },
    ],
  },
  billing: {
    sectionLabel: "Formules et tarifs",
    label: "Choisissez la période de facturation",
    monthly: "Mensuel",
    yearly: "Annuel",
    saving: "Annuel : 2 mois offerts, et 40 % de réduction",
    savingPlain: "Annuel : 2 mois offerts",
  },
  card: {
    offerBadge: "-40 %",
    wasLabel: "prix normal",
    perMonth: "/ mois",
    monthlyCaption: "40 % de réduction sur le prix normal · facturé chaque mois",
    yearlyCaption: "Facturé {price}/an · au lieu de {regular}/an",
    plainMonthlyCaption: "Facturé chaque mois",
    plainYearlyCaption: "Facturé {price}/an",
    more: "Voir la comparaison complète",
    popular: "La plus choisie",
    perksTitle: "Avantages de visibilité inclus",
    perksLabel: "Avantages de visibilité promotionnelle inclus",
    priority: "PRIORITAIRE",
  },
  tags: { starter: "Faites-vous connaître", grow: "Touchez plus de monde", scale: "Élan maximal" },
  figures: [
    "**{articles} articles SEO**",
    "**{posts} publications sociales** sur plusieurs plateformes",
    "**{terms} termes de recherche** étudiés",
    "**1 site web** connecté",
  ],
  scalePerks: [
    { strong: "Article prioritaire sur le blog RepGet", small: "Une visibilité éditoriale mise en avant" },
    { strong: "Mise en avant prioritaire sur les réseaux de RepGet", small: "Promotion auprès de l'audience sociale de RepGet" },
    { strong: "Mise en avant prioritaire par e-mail", small: "Promotion auprès des abonnés de RepGet" },
  ],
  plans: {
    launch: {
      tag: "Faites-vous connaître",
      desc: "Pour les entrepreneurs prêts à bâtir une présence en ligne régulière.",
      cta: "Commencer avec Launch",
      includedLabel: "Votre boîte à outils de croissance mensuelle",
      features: [
        "**{articles} articles SEO**",
        "**{posts} publications sociales** pour rester présent",
        "**{terms} termes de recherche** étudiés",
        "**1 site web** connecté",
        "Vérification hebdomadaire des réponses de l’IA, avec recherche web",
        "Audit SEO, optimisation on-page et backlinks",
        "Publication automatique sur votre CMS",
        "**AI Growth Copilot** avec des analyses tirées des données de votre site",
        "**AI Social Opportunities** pour trouver des conversations et rédiger des réponses",
      ],
    },
  },
  faq: {
    eyebrow: "FAQ",
    titleLines: ["Questions", "fréquemment", "posées"],
    description: "Des réponses claires sur votre essai gratuit, les tarifs, la création de contenu et la visibilité en ligne.",
    contactLead: "Vous avez encore une question ?",
    contact: "Contactez-nous",
    panelTop: "VOS QUESTIONS, NOS RÉPONSES",
    scrollMore: "FAITES DÉFILER POUR EN VOIR PLUS",
    regionLabel: "FAQ RepGet, faites défiler pour voir plus de questions",
    count: "{n} réponses à découvrir",
    scrollInside: "Faites défiler dans le panneau",
    groups: [
      {
        title: "ESSAI GRATUIT ET PREMIERS PAS",
        items: [
          {
            q: "Que comprend la formule Starter ?",
            a: "Starter couvre un site web : {starterArticles} articles SEO par mois, répartis sur le mois, {starterPosts} publications sociales et {starterTerms} termes de recherche, avec un audit SEO et un instantané de visibilité IA par mois, AI Growth Copilot, la publication dans votre CMS et le réseau de partenaires backlinks. La réutilisation automatique du contenu, le regroupement de mots-clés, le calendrier de campagnes, les rapports de croissance et les vérifications IA hebdomadaires sont compris dans Grow.",
          },
          {
            q: "Que se passe-t-il après l'essai gratuit ?",
            a: "À la fin de votre essai gratuit de 3 jours, la formule choisie à l'inscription démarre et le premier paiement est prélevé, sauf si vous résiliez avant la fin de l'essai. La date de début exacte, les montants et les conditions de renouvellement sont indiqués lors du paiement.",
          },
          {
            q: "Que comprend l'essai gratuit ?",
            a: "Votre essai gratuit vous donne le service complet et normal de votre formule pendant trois jours : toutes les fonctions de la formule, à son rythme, plus 15 crédits par jour pour les fonctions de diffusion sur les réseaux et de création de contenu. Rien n'est facturé aujourd'hui, par carte ou PayPal.",
          },
          {
            q: "Faut-il une expérience du SEO pour commencer ?",
            a: "Non. RepGet réunit la recherche de mots-clés, la création de contenu, les vérifications SEO techniques et la publication dans un seul espace de travail. Vous pouvez commencer avec votre site web et examiner les améliorations suggérées au fur et à mesure.",
          },
          {
            q: "Quelle formule choisir ?",
            a: "Starter convient à une entreprise qui veut deux articles par semaine et une présence régulière sur les réseaux. Grow publie un article par jour, transforme les articles en publications sociales et vérifie les réponses IA chaque semaine. Scale double le volume de Grow pour plusieurs campagnes. Chaque formule couvre un site web. Comparez ci-dessus les limites d'articles, de publications et de recherche pour trouver la bonne formule.",
          },
        ],
      },
      {
        title: "FACTURATION ET ABONNEMENTS",
        items: [
          {
            q: "Puis-je choisir une facturation mensuelle ou annuelle ?",
            a: "Oui. Utilisez le sélecteur Mensuel / Annuel ci-dessus pour comparer les prix. L'option annuelle affiche un montant mensuel équivalent ; le total annuel est facturé d'avance selon la formule choisie.",
          },
          {
            q: "Puis-je résilier mon abonnement ?",
            a: "Vous pouvez gérer la résiliation depuis votre compte. L'accès et la facturation après résiliation suivent les conditions d'abonnement présentées à l'inscription.",
          },
          {
            q: "Existe-t-il une garantie de remboursement ?",
            a: "RepGet offre une garantie satisfait ou remboursé de 3 jours sur le premier paiement de l'abonnement, selon la politique de remboursement publiée.",
            link: "Lire la politique de remboursement.",
          },
          {
            q: "Puis-je passer à une formule supérieure quand mon activité se développe ?",
            a: "Vous pouvez choisir une formule offrant plus de contenu, de publications sociales et de capacité de recherche. Consultez le tableau de bord de facturation ou contactez le support pour connaître les conditions applicables à votre compte.",
          },
        ],
      },
      {
        title: "CONTENU, RÉSEAUX SOCIAUX ET AUTOMATISATION",
        items: [
          {
            q: "RepGet peut-il publier des articles sur mon site ?",
            a: "RepGet prend en charge la publication sur WordPress, Shopify, Ghost, Webflow et d'autres plateformes compatibles. Connectez votre site et configurez les paramètres de publication adaptés à votre façon de travailler.",
          },
          {
            q: "Les articles comprennent-ils des images et des métadonnées SEO ?",
            a: "Chaque article comprend un titre, une méta-description et des liens internes vers des pages qui existent sur votre site. Une image de couverture est ajoutée quand la génération d'images est disponible ; sinon, l'article est tout de même rédigé et publié, sans image. RepGet n'ajoute pas de balisage schema (données structurées) à vos articles.",
          },
          {
            q: "Puis-je relire le contenu avant sa mise en ligne ?",
            a: "En partie. Le premier article d'un site est publié en ligne dès qu'il est rédigé, quel que soit le mode de publication, pour que vous voyiez un vrai article sur votre site. Ensuite, les nouveaux sites publient chaque article en ligne à la date prévue. Dans les paramètres de publication du site, vous pouvez choisir de les envoyer à votre CMS en brouillon ou de les garder dans RepGet jusqu'à votre validation.",
          },
          {
            q: "À quoi servent mes crédits d'essai ?",
            a: "Pendant les trois premiers jours, les 15 crédits d'essai quotidiens sont disponibles pour les fonctions éligibles de diffusion sur les réseaux et de création de contenu. L'utilisation et l'éligibilité sont indiquées dans votre espace de travail.",
          },
          {
            q: "Qu'est-ce qu'AI Growth Copilot ?",
            a: "Growth Copilot est votre assistant IA dans RepGet. Posez-lui des questions sur le trafic de votre site, vos articles, la santé du site, la visibilité dans la recherche par IA, les backlinks et l'activité sur les réseaux. Il s'appuie sur les données disponibles de votre espace de travail connecté pour expliquer ce qui se passe et peut suggérer ou effectuer les actions prises en charge une fois que vous les avez confirmées.",
          },
          {
            q: "Comment fonctionnent les AI Social Opportunities ?",
            a: "RepGet vous aide à trouver des discussions pertinentes sur les réseaux sociaux pris en charge, rédige des réponses adaptées au contexte et garde les conversations organisées dans un seul espace de travail. Vous relisez et approuvez ce qui est publié. La connexion des canaux et les publications ou réponses peuvent nécessiter des crédits.",
          },
          {
            q: "Les messages de Growth Copilot sont-ils illimités ?",
            a: "L'espace de travail propose actuellement cinq messages Growth Copilot gratuits par jour, puis un crédit par message supplémentaire. Consultez votre compte pour connaître les allocations et les crédits nécessaires.",
          },
        ],
      },
      {
        title: "SEO, VISIBILITÉ DANS L'IA ET BACKLINKS",
        items: [
          {
            q: "Comment RepGet étudie-t-il les mots-clés de mon secteur ?",
            a: "RepGet étudie les termes de recherche pour vous permettre de planifier du contenu autour de sujets pertinents et, avec Grow et Scale, les regroupe par sujet. Le volume de recherche dépend de votre formule : Starter comprend {starterTerms} termes, Grow {growTerms} et Scale {scaleTerms}.",
          },
          {
            q: "Quels assistants d'IA RepGet vérifie-t-il ?",
            a: "RepGet vérifie {assistants}. Chaque semaine, il pose à chaque assistant vérifié, via son API et avec la recherche web activée, les questions que vous suivez ({growQuestions} avec Grow, {scaleQuestions} avec Scale ; Starter prend un instantané de {starterQuestions} questions par mois), plusieurs fois, dans votre langue, et note dans combien de réponses votre entreprise est citée, et à quel endroit. {notChecked} ne sont pas vérifiés : voyez-y le point de vue des assistants cités ici, pas une mesure de toute la recherche par IA.",
          },
          {
            q: "Comment fonctionnent les crédits de backlinks ?",
            a: "Toutes les formules participent au réseau de partenaires de backlinks de RepGet, l'échange de backlinks. Les crédits nécessaires varient selon l'opportunité, et des crédits supplémentaires peuvent être achetés. Une annonce ou un solde de crédits ne garantit pas un emplacement précis.",
          },
          {
            q: "RepGet garantit-il les premières places sur Google ?",
            a: "Aucune plateforme ne peut garantir une position de recherche ou une mention dans l'IA. RepGet fournit des outils de recherche, de contenu et d'optimisation conçus pour favoriser des progrès réguliers dans le temps.",
          },
        ],
      },
      {
        title: "AVANTAGES DE VISIBILITÉ ET PROMOTION",
        items: [
          {
            q: "Grow et Scale comprennent-elles des fonctions promotionnelles ?",
            a: "Scale, oui : cette formule comprend des versions prioritaires d'un article sur le blog RepGet, d'une présence sur les réseaux sociaux et d'une mise en avant par e-mail. Grow ne les comprend pas. Pour en bénéficier avec la formule Grow, choisissez Grow + Visibility.",
          },
          {
            q: "Que signifie la promotion prioritaire dans Scale ?",
            a: "Scale donne à vos mises en avant la priorité sur les mises en avant standard, selon les disponibilités. La priorité ne garantit ni positions dans les moteurs de recherche, ni trafic, ni conversions.",
          },
          {
            q: "Que comprend Grow + Visibility ?",
            a: "Grow + Visibility associe l'abonnement Grow standard aux avantages de promotion présentés ci-dessus : un article sur le blog RepGet, une promotion sur les réseaux sociaux et une mise en avant par e-mail. La formule Grow seule ne comprend pas ces fonctions promotionnelles ; Scale en comprend des versions prioritaires.",
          },
          {
            q: "Grow + Visibility comprend-elle l'essai gratuit de 3 jours ?",
            a: "Non. Grow + Visibility est un abonnement en achat direct. Votre premier paiement de {price} est encaissé lors du paiement, et la facturation mensuelle commence dès votre souscription. L'essai gratuit de 3 jours n'est pas inclus dans cette offre promotionnelle.",
          },
          {
            q: "Où mon entreprise pourrait-elle être mise en avant ?",
            a: "L'offre met en avant les réseaux sociaux de RepGet, un article éditorial sur le blog RepGet et une visibilité dans les e-mails envoyés aux abonnés.",
          },
          {
            q: "Les avantages promotionnels sont-ils illimités chaque mois ?",
            a: "Non. Les fonctions promotionnelles sont des extras de l'abonnement mensuel à la plateforme, et non des publications ou e-mails illimités ni des résultats de classement garantis.",
          },
        ],
      },
    ],
  },
  trial: {
    eyebrow: "Essayez avant votre premier paiement",
    titleLines: ["Des preuves.", "Pas des promesses."],
    body: "Pendant trois jours, vous profitez du service complet et normal de votre formule : toutes les fonctions, à son rythme, plus 15 crédits par jour pour les fonctions de diffusion sur les réseaux et de création de contenu. Rien n'est facturé aujourd'hui, et votre formule démarre après l'essai, sauf si vous résiliez avant sa fin.",
    points: ["3 jours offerts", "Toutes les fonctions", "Aucun paiement aujourd'hui"],
    cta: "Commencer avec RepGet",
    card1Kicker: "VOTRE ESPACE DE CONTENU",
    card1Title: "Comment les clients découvrent votre entreprise en ligne",
    card1Status: "✓ Article prêt à relire",
    card2Kicker: "CROISSANCE CONNECTÉE",
    card2Title: "Une vue claire de votre production",
    card2Stats: [
      { strong: "SEO", small: "Contenu" },
      { strong: "IA", small: "Visibilité" },
      { strong: "↗", small: "Backlinks" },
    ],
    note: "Votre essai gratuit dure trois jours. La facturation de l'abonnement payant suit les conditions indiquées à l'inscription. RepGet offre aussi une garantie satisfait ou remboursé de 3 jours sur votre premier paiement d'abonnement ; consultez notre",
    noteLink: "politique de remboursement",
    noteEnd: ".",
  },
};

const it: PricingPageWords = {
  bundle: {
    flag: "CRESCITA, AMPLIFICATA.",
    includes: "IL PIANO GROW COMPLETO + VISIBILITÀ IN EVIDENZA",
    lede: "Il piano Grow completo. In più, un palcoscenico più grande per il suo marchio.",
    priceLabel: "Pacchetto Grow più Visibility, {price} al mese",
    perMonth: "/ mese",
    cta: "Acquista Grow + Visibility",
    ctaLabel: "Acquista Grow più Visibility, {price} al mese senza prova gratuita",
    noteStrong: "Acquisto diretto.",
    note: "{price} addebitati al pagamento, poi ogni mese. La prova gratuita di 3 giorni non si applica a questa offerta.",
    corePill: "Tutte le funzioni standard",
    stats: [
      { strong: "articoli brandizzati / mese", small: "1 al giorno" },
      { strong: "post social / mese", small: "Per i suoi canali" },
      { strong: "termini di ricerca", small: "Analizzati e raggruppati" },
    ],
    coreFeatures: [
      "Un sito web collegato",
      "Pubblicazione automatica sui principali CMS",
      "Controllo settimanale delle risposte dell'IA, con ricerca web",
      "Audit del sito e meta description degli articoli",
      "Accesso alla rete di partner per i backlink",
      "Contenuti orientati alla SEO e alle parole chiave",
      "**AI Growth Copilot** e indicazioni basate sui dati",
      "**AI Social Opportunities** e risposte suggerite",
    ],
    bonusIntro: "Promozione aggiuntiva oltre ai suoi canali",
    bonuses: [
      { strong: "Presenza sui canali social di RepGet", small: "Compaia sui canali social di RepGet" },
      { strong: "Articolo sul blog di RepGet", small: "Presenti la sua attività ai lettori del nostro blog" },
      { strong: "Spazio nella nostra email", small: "Promozione presso gli iscritti di RepGet" },
    ],
  },
  billing: {
    sectionLabel: "Piani e prezzi",
    label: "Scelga il periodo di fatturazione",
    monthly: "Mensile",
    yearly: "Annuale",
    saving: "Annuale: 2 mesi gratis, più il 40% di sconto",
    savingPlain: "Annuale: 2 mesi gratis",
  },
  card: {
    offerBadge: "-40%",
    wasLabel: "prezzo normale",
    perMonth: "/ mese",
    monthlyCaption: "40% di sconto sul prezzo normale · fatturazione mensile",
    yearlyCaption: "Fatturato {price}/anno · prima {regular}/anno",
    plainMonthlyCaption: "Fatturazione mensile",
    plainYearlyCaption: "Fatturato {price}/anno",
    more: "Vedi il confronto completo",
    popular: "Il più scelto",
    perksTitle: "Vantaggi di visibilità inclusi",
    perksLabel: "Vantaggi di visibilità promozionale inclusi",
    priority: "PRIORITÀ",
  },
  tags: { starter: "Si faccia trovare", grow: "Raggiunga più persone", scale: "Massimo slancio" },
  figures: [
    "**{articles} articoli SEO**",
    "**{posts} post social** su più piattaforme",
    "**{terms} termini di ricerca** analizzati",
    "**1 sito web** collegato",
  ],
  scalePerks: [
    { strong: "Articolo prioritario sul blog di RepGet", small: "Visibilità editoriale in evidenza" },
    { strong: "Presenza prioritaria sui canali social di RepGet", small: "Promozione presso il pubblico social di RepGet" },
    { strong: "Spazio prioritario nella nostra email", small: "Promozione presso gli iscritti di RepGet" },
  ],
  plans: {
    launch: {
      tag: "Si faccia trovare",
      desc: "Per imprenditori pronti a costruire una presenza online costante.",
      cta: "Inizia con Launch",
      includedLabel: "Il suo kit mensile per crescere",
      features: [
        "**{articles} articoli SEO**",
        "**{posts} post social** per restare presente",
        "**{terms} termini di ricerca** analizzati",
        "**1 sito web** collegato",
        "Controllo settimanale delle risposte dell'IA, con ricerca web",
        "Audit SEO, ottimizzazione on-page e backlink",
        "Pubblicazione automatica sul CMS",
        "**AI Growth Copilot** con analisi basate sui dati del suo sito",
        "**AI Social Opportunities** per scoprire conversazioni e preparare risposte",
      ],
    },
  },
  faq: {
    eyebrow: "FAQ",
    titleLines: ["Domande", "frequenti", ""],
    description: "Risposte chiare su prova gratuita, prezzi, creazione di contenuti e visibilità online.",
    contactLead: "Ha ancora una domanda?",
    contact: "Ci contatti",
    panelTop: "LE SUE DOMANDE, LE NOSTRE RISPOSTE",
    scrollMore: "SCORRA PER ALTRE",
    regionLabel: "FAQ di RepGet, scorra per vedere altre domande",
    count: "{n} risposte da scoprire",
    scrollInside: "Scorra all'interno del pannello",
    groups: [
      {
        title: "PROVA GRATUITA E PRIMI PASSI",
        items: [
          {
            q: "Che cosa include il piano Starter?",
            a: "Starter copre un sito web: {starterArticles} articoli SEO al mese, distribuiti nel mese, {starterPosts} post social e {starterTerms} termini di ricerca, con un audit SEO e un'istantanea di visibilità IA al mese, AI Growth Copilot, la pubblicazione nel CMS e la rete di partner per i backlink. Il riutilizzo automatico dei contenuti, il raggruppamento delle parole chiave, il calendario delle campagne, i report di crescita e i controlli IA settimanali sono inclusi in Grow.",
          },
          {
            q: "Che cosa succede dopo la prova gratuita?",
            a: "Al termine della prova gratuita di 3 giorni, il piano scelto in fase di registrazione inizia e viene addebitato il primo pagamento, a meno che non disdica prima della fine della prova. La data di inizio esatta, gli addebiti e le condizioni di rinnovo sono indicati al pagamento.",
          },
          {
            q: "Che cosa include la prova gratuita?",
            a: "La prova gratuita le offre per tre giorni il servizio completo e normale del suo piano: tutte le funzioni del piano, al suo ritmo, più 15 crediti al giorno per le funzioni di distribuzione sui social e di creazione di contenuti. Oggi non viene addebitato nulla, con carta o PayPal.",
          },
          {
            q: "Serve esperienza di SEO per iniziare?",
            a: "No. RepGet riunisce ricerca delle parole chiave, creazione di contenuti, controlli SEO tecnici e pubblicazione in un unico spazio di lavoro. Può iniziare dal suo sito web e valutare i miglioramenti suggeriti strada facendo.",
          },
          {
            q: "Quale piano scegliere?",
            a: "Starter è adatto a un'attività che vuole due articoli a settimana e una presenza costante sui social. Grow pubblica un articolo al giorno, trasforma gli articoli in post social e controlla le risposte IA ogni settimana. Scale raddoppia il volume di Grow per più campagne. Ogni piano copre un sito web. Confronti sopra i limiti di articoli, post e ricerca per trovare il piano giusto.",
          },
        ],
      },
      {
        title: "FATTURAZIONE E ABBONAMENTI",
        items: [
          {
            q: "Posso scegliere la fatturazione mensile o annuale?",
            a: "Sì. Usi il selettore Mensile / Annuale qui sopra per confrontare i prezzi. L'opzione annuale mostra un importo mensile equivalente; il totale annuale viene fatturato in anticipo in base al piano scelto.",
          },
          {
            q: "Posso disdire l'abbonamento?",
            a: "Può gestire la disdetta dal suo account. L'accesso e la fatturazione dopo la disdetta seguono le condizioni di abbonamento presentate in fase di registrazione.",
          },
          {
            q: "C'è una garanzia di rimborso?",
            a: "RepGet offre una garanzia soddisfatti o rimborsati di 3 giorni sul primo pagamento dell'abbonamento, secondo la politica di rimborso pubblicata.",
            link: "Legga la politica di rimborso.",
          },
          {
            q: "Posso passare a un piano superiore quando la mia attività cresce?",
            a: "Può scegliere un piano con più contenuti, post social e capacità di ricerca. Consulti la pagina di fatturazione o contatti l'assistenza per le condizioni di passaggio valide per il suo account.",
          },
        ],
      },
      {
        title: "CONTENUTI, SOCIAL E AUTOMAZIONE",
        items: [
          {
            q: "RepGet può pubblicare articoli sul mio sito?",
            a: "RepGet supporta la pubblicazione su WordPress, Shopify, Ghost, Webflow e altre piattaforme compatibili. Colleghi il suo sito e configuri le impostazioni di pubblicazione adatte al suo modo di lavorare.",
          },
          {
            q: "Gli articoli includono immagini e metadati SEO?",
            a: "Ogni articolo ha un titolo, una meta description e link interni a pagine che esistono sul suo sito. Un'immagine di copertina viene aggiunta quando la generazione di immagini è disponibile; altrimenti l'articolo viene comunque scritto e pubblicato, senza immagine. RepGet non aggiunge markup schema (dati strutturati) ai suoi articoli.",
          },
          {
            q: "Posso rivedere i contenuti prima della pubblicazione?",
            a: "In parte. Il primo articolo di un sito viene pubblicato online appena è scritto, qualunque sia la modalità di pubblicazione, così vede un vero articolo sul suo sito. Poi i nuovi siti pubblicano ogni articolo online nel giorno previsto. Nelle impostazioni di pubblicazione del sito può scegliere di inviarli al CMS come bozze o di tenerli in RepGet finché non li approva.",
          },
          {
            q: "Per che cosa posso usare i crediti della prova?",
            a: "Nei primi tre giorni, i 15 crediti di prova giornalieri sono disponibili per le funzioni idonee di distribuzione sui social e di creazione di contenuti. L'utilizzo e l'idoneità sono indicati nel suo spazio di lavoro.",
          },
          {
            q: "Che cos'è AI Growth Copilot?",
            a: "Growth Copilot è il suo assistente IA all'interno di RepGet. Gli chieda del traffico del suo sito, degli articoli, dello stato del sito, della visibilità nella ricerca con l'IA, dei backlink e dell'attività sui social. Usa i dati disponibili del suo spazio di lavoro collegato per spiegare che cosa sta succedendo e può suggerire o eseguire le azioni supportate dopo la sua conferma.",
          },
          {
            q: "Come funzionano le AI Social Opportunities?",
            a: "RepGet la aiuta a trovare discussioni pertinenti sui canali social supportati, prepara risposte adatte al contesto e tiene le conversazioni organizzate in un unico spazio di lavoro. Lei rivede e approva ciò che viene pubblicato. Il collegamento dei canali e le azioni di pubblicazione o risposta possono richiedere crediti.",
          },
          {
            q: "I messaggi di Growth Copilot sono illimitati?",
            a: "Attualmente lo spazio di lavoro offre cinque messaggi gratuiti di Growth Copilot al giorno, poi un credito per ogni messaggio aggiuntivo. Consulti il suo account per le disponibilità e i crediti richiesti attuali.",
          },
        ],
      },
      {
        title: "SEO, VISIBILITÀ NELL'IA E BACKLINK",
        items: [
          {
            q: "Come ricerca RepGet le parole chiave del mio settore?",
            a: "RepGet analizza i termini di ricerca per aiutarla a pianificare contenuti su argomenti pertinenti e, con Grow e Scale, li raggruppa per argomento. Il volume di ricerca dipende dal piano: Starter include {starterTerms} termini, Grow {growTerms} e Scale {scaleTerms}.",
          },
          {
            q: "Quali assistenti IA controlla RepGet?",
            a: "RepGet controlla {assistants}. Ogni settimana pone a ciascun assistente controllato, tramite la sua API e con la ricerca web attiva, le domande che lei monitora ({growQuestions} con Grow, {scaleQuestions} con Scale; Starter scatta un'istantanea di {starterQuestions} domande al mese), più volte, nella sua lingua, e registra in quante risposte la sua attività viene nominata, e in che punto. {notChecked} non vengono controllati: lo consideri il punto di vista degli assistenti indicati qui, non una misura di tutta la ricerca con l'IA.",
          },
          {
            q: "Come funzionano i crediti per i backlink?",
            a: "Tutti i piani partecipano alla rete di partner per i backlink di RepGet, lo scambio di backlink. I crediti richiesti variano a seconda dell'opportunità ed è possibile acquistarne altri. Un annuncio o un saldo di crediti non garantisce un collocamento specifico.",
          },
          {
            q: "RepGet garantisce le prime posizioni su Google?",
            a: "Nessuna piattaforma può garantire una determinata posizione nei risultati o una menzione nell'IA. RepGet fornisce strumenti di ricerca, contenuti e ottimizzazione pensati per favorire miglioramenti costanti nel tempo.",
          },
        ],
      },
      {
        title: "VANTAGGI DI VISIBILITÀ E PROMOZIONE",
        items: [
          {
            q: "Grow e Scale includono funzioni promozionali?",
            a: "Scale sì: include versioni prioritarie di un articolo sul blog di RepGet, della visibilità sui canali social e di uno spazio nella nostra email. Grow non include questi vantaggi. Per averli con il piano Grow, scelga Grow + Visibility.",
          },
          {
            q: "Che cosa significa promozione prioritaria in Scale?",
            a: "Scale dà ai suoi collocamenti promozionali la priorità rispetto a quelli standard, secondo disponibilità. La priorità non garantisce posizioni nei risultati di ricerca, traffico o conversioni.",
          },
          {
            q: "Che cosa include Grow + Visibility?",
            a: "Grow + Visibility unisce l'abbonamento Grow standard ai vantaggi di promozione in evidenza illustrati sopra: un articolo sul blog di RepGet, promozione sui canali social e uno spazio nella nostra email. Grow da solo non include queste funzioni promozionali; Scale ne include versioni prioritarie.",
          },
          {
            q: "Grow + Visibility include la prova gratuita di 3 giorni?",
            a: "No. Grow + Visibility è un abbonamento ad acquisto diretto. Il primo pagamento di {price} viene addebitato al momento del pagamento e la fatturazione mensile inizia con la sottoscrizione. La prova gratuita di 3 giorni non è inclusa in questo pacchetto promozionale.",
          },
          {
            q: "Dove potrebbe comparire la mia attività?",
            a: "L'offerta mette in evidenza i canali social di RepGet, un articolo editoriale sul blog di RepGet e visibilità nelle email inviate agli iscritti.",
          },
          {
            q: "I vantaggi promozionali sono illimitati ogni mese?",
            a: "No. Le funzioni promozionali sono extra in aggiunta all'abbonamento mensile alla piattaforma, non post o email illimitati né risultati di posizionamento garantiti.",
          },
        ],
      },
    ],
  },
  trial: {
    eyebrow: "Provi prima del primo pagamento",
    titleLines: ["Inizi con i fatti.", "Non con le promesse."],
    body: "Per tre giorni ha il servizio completo e normale del suo piano: tutte le funzioni, al suo ritmo, più 15 crediti al giorno per le funzioni di distribuzione sui social e di creazione di contenuti. Oggi non viene addebitato nulla e il piano parte dopo la prova, a meno che non disdica prima della fine.",
    points: ["3 giorni gratis", "Tutte le funzioni del piano", "Nessun addebito oggi"],
    cta: "Inizi con RepGet",
    card1Kicker: "IL SUO SPAZIO PER I CONTENUTI",
    card1Title: "Come i clienti scoprono la sua attività online",
    card1Status: "✓ Articolo pronto per la revisione",
    card2Kicker: "CRESCITA CONNESSA",
    card2Title: "Una visione chiara della sua produzione",
    card2Stats: [
      { strong: "SEO", small: "Contenuti" },
      { strong: "IA", small: "Visibilità" },
      { strong: "↗", small: "Backlink" },
    ],
    note: "La prova gratuita dura tre giorni. La fatturazione dell'abbonamento a pagamento segue le condizioni indicate in fase di registrazione. RepGet offre anche una garanzia soddisfatti o rimborsati di 3 giorni sul primo pagamento dell'abbonamento; consulti la nostra",
    noteLink: "politica di rimborso",
    noteEnd: ".",
  },
};

const de: PricingPageWords = {
  bundle: {
    flag: "WACHSTUM, VERSTÄRKT.",
    includes: "DER KOMPLETTE GROW-PLAN + HERVORGEHOBENE SICHTBARKEIT",
    lede: "Der komplette Grow-Tarif. Dazu eine größere Bühne für Ihre Marke.",
    priceLabel: "Paket Grow plus Visibility, {price} pro Monat",
    perMonth: "/ Monat",
    cta: "Grow + Visibility kaufen",
    ctaLabel: "Grow plus Visibility kaufen, {price} pro Monat ohne kostenlose Testphase",
    noteStrong: "Direktkauf.",
    note: "{price} werden beim Bezahlen berechnet, danach monatlich. Die 3-tägige kostenlose Testphase gilt für dieses Angebot nicht.",
    corePill: "Alle Standardfunktionen",
    stats: [
      { strong: "Markenartikel / Monat", small: "1 täglich" },
      { strong: "Social-Media-Beiträge / Monat", small: "Für Ihre Kanäle" },
      { strong: "Suchbegriffe", small: "Recherchiert & gruppiert" },
    ],
    coreFeatures: [
      "Eine verbundene Website",
      "Automatisches Veröffentlichen in gängigen CMS",
      "Wöchentliche Prüfung von KI-Antworten, mit Websuche",
      "Website-Audits & Meta-Beschreibungen der Artikel",
      "Zugang zum Backlink-Partnernetzwerk",
      "SEO-orientierte Inhalte & Keyword-Targeting",
      "**AI Growth Copilot** & datenbasierte Empfehlungen",
      "**AI Social Opportunities** & Antwortvorschläge",
    ],
    bonusIntro: "Zusätzliche Werbung über Ihre eigenen Kanäle hinaus",
    bonuses: [
      { strong: "Präsentiert auf den Social-Media-Kanälen von RepGet", small: "Präsentiert auf den Social-Media-Kanälen von RepGet" },
      { strong: "Beitrag im RepGet-Blog", small: "Stellen Sie Ihr Unternehmen den Lesern unseres Blogs vor" },
      { strong: "E-Mail-Spotlight", small: "Werbung bei den Abonnenten von RepGet" },
    ],
  },
  billing: {
    sectionLabel: "Tarife und Preise",
    label: "Abrechnungszeitraum wählen",
    monthly: "Monatlich",
    yearly: "Jährlich",
    saving: "Jährlich: 2 Monate gratis, dazu 40 % Rabatt",
    savingPlain: "Jährlich: 2 Monate gratis",
  },
  card: {
    offerBadge: "40 % RABATT",
    wasLabel: "regulärer Preis",
    perMonth: "/ Monat",
    monthlyCaption: "40 % Rabatt auf den regulären Preis · monatliche Abrechnung",
    yearlyCaption: "{price}/Jahr berechnet · statt {regular}/Jahr",
    plainMonthlyCaption: "Monatliche Abrechnung",
    plainYearlyCaption: "{price}/Jahr berechnet",
    more: "Zum vollständigen Funktionsvergleich",
    popular: "Am beliebtesten",
    perksTitle: "Enthaltene Sichtbarkeitsvorteile",
    perksLabel: "Enthaltene Werbe- und Sichtbarkeitsvorteile",
    priority: "PRIORITÄT",
  },
  tags: { starter: "Gefunden werden", grow: "Mehr Menschen erreichen", scale: "Maximaler Schwung" },
  figures: [
    "**{articles} SEO-Artikel**",
    "**{posts} Social-Media-Beiträge** auf mehreren Plattformen",
    "**{terms} Suchbegriffe** recherchiert",
    "**1 Website** verbunden",
  ],
  scalePerks: [
    { strong: "Bevorzugter Beitrag im RepGet-Blog", small: "Hervorgehobene redaktionelle Sichtbarkeit" },
    { strong: "Bevorzugte Präsentation auf den RepGet-Kanälen", small: "Werbung bei der Social-Media-Zielgruppe von RepGet" },
    { strong: "Bevorzugtes E-Mail-Spotlight", small: "Werbung bei den Abonnenten von RepGet" },
  ],
  plans: {
    launch: {
      tag: "Gefunden werden",
      desc: "Für Unternehmer, die eine beständige Online-Präsenz aufbauen möchten.",
      cta: "Mit Launch starten",
      includedLabel: "Ihr monatliches Wachstums-Toolkit",
      features: [
        "**{articles} SEO-Artikel**",
        "**{posts} Social-Media-Beiträge**, um präsent zu bleiben",
        "**{terms} Suchbegriffe** recherchiert",
        "**1 Website** verbunden",
        "Wöchentliche Prüfung von KI-Antworten, mit Websuche",
        "SEO-Audit, On-Page-Optimierung und Backlinks",
        "Automatisches Veröffentlichen im CMS",
        "**AI Growth Copilot** mit Erkenntnissen aus Ihren Website-Daten",
        "**AI Social Opportunities**, um Gespräche zu finden und Antworten zu entwerfen",
      ],
    },
  },
  faq: {
    eyebrow: "FAQ",
    titleLines: ["Häufig", "gestellte", "Fragen"],
    description: "Klare Antworten zu Ihrer kostenlosen Testphase, den Preisen, der Erstellung von Inhalten und Ihrer Online-Sichtbarkeit.",
    contactLead: "Noch eine Frage?",
    contact: "Kontaktieren Sie uns",
    panelTop: "IHRE FRAGEN, BEANTWORTET",
    scrollMore: "SCROLLEN FÜR MEHR",
    regionLabel: "RepGet-FAQ, scrollen Sie, um weitere Fragen zu sehen",
    count: "{n} Antworten zum Entdecken",
    scrollInside: "Innerhalb des Feldes scrollen",
    groups: [
      {
        title: "KOSTENLOSE TESTPHASE & ERSTE SCHRITTE",
        items: [
          {
            q: "Was enthält der Starter-Tarif?",
            a: "Starter gilt für eine Website: {starterArticles} SEO-Artikel pro Monat, über den Monat verteilt, {starterPosts} Social-Beiträge und {starterTerms} Suchbegriffe, dazu ein SEO-Audit und eine Momentaufnahme der KI-Sichtbarkeit pro Monat, AI Growth Copilot, Veröffentlichung im CMS und das Backlink-Partnernetzwerk. Automatische Wiederverwendung von Inhalten, Keyword-Themengruppen, Kampagnenkalender, Wachstumsberichte und wöchentliche KI-Prüfungen sind in Grow enthalten.",
          },
          {
            q: "Was passiert nach der kostenlosen Testphase?",
            a: "Wenn Ihre 3-tägige kostenlose Testphase endet, beginnt der bei der Anmeldung gewählte Tarif und die erste Zahlung wird eingezogen, sofern Sie nicht vor dem Ende der Testphase kündigen. Das genaue Startdatum, die Beträge und die Verlängerungsbedingungen werden beim Bezahlen angezeigt.",
          },
          {
            q: "Was ist in der kostenlosen Testphase enthalten?",
            a: "Ihre kostenlose Testphase bietet Ihnen drei Tage lang den vollen, normalen Service Ihres Tarifs: alle Funktionen des Tarifs in seinem Tempo, dazu 15 Credits pro Tag für Funktionen zur Verbreitung in sozialen Netzwerken und zur Erstellung von Inhalten. Heute wird nichts berechnet, per Karte oder PayPal.",
          },
          {
            q: "Brauche ich SEO-Erfahrung, um zu starten?",
            a: "Nein. RepGet vereint Keyword-Recherche, Erstellung von Inhalten, technische SEO-Prüfungen und Veröffentlichung in einem Arbeitsbereich. Sie können mit Ihrer Website beginnen und die vorgeschlagenen Verbesserungen nach und nach prüfen.",
          },
          {
            q: "Welchen Tarif sollte ich wählen?",
            a: "Starter passt zu einem Unternehmen, das zwei Artikel pro Woche und eine regelmäßige Präsenz in sozialen Medien möchte. Grow veröffentlicht täglich einen Artikel, macht aus Artikeln Social-Beiträge und prüft die KI-Antworten jede Woche. Scale verdoppelt das Volumen von Grow für mehrere Kampagnen. Jeder Tarif gilt für eine Website. Vergleichen Sie oben die Grenzen für Artikel, Beiträge und Recherche, um den passenden Tarif zu finden.",
          },
        ],
      },
      {
        title: "ABRECHNUNG & ABONNEMENTS",
        items: [
          {
            q: "Kann ich zwischen monatlicher und jährlicher Abrechnung wählen?",
            a: "Ja. Nutzen Sie den Schalter Monatlich / Jährlich oben, um die Preise zu vergleichen. Die jährliche Option zeigt einen entsprechenden Monatsbetrag; der Jahresbetrag wird je nach gewähltem Tarif im Voraus berechnet.",
          },
          {
            q: "Kann ich mein Abonnement kündigen?",
            a: "Sie können die Kündigung über Ihr Konto verwalten. Zugang und Abrechnung nach der Kündigung richten sich nach den bei der Anmeldung angezeigten Abonnementbedingungen.",
          },
          {
            q: "Gibt es eine Geld-zurück-Garantie?",
            a: "RepGet bietet eine 3-Tage-Geld-zurück-Garantie auf die erste Abonnementzahlung, gemäß der veröffentlichten Erstattungsrichtlinie.",
            link: "Erstattungsrichtlinie lesen.",
          },
          {
            q: "Kann ich upgraden, wenn mein Unternehmen wächst?",
            a: "Sie können einen Tarif mit mehr Inhalten, Social-Media-Beiträgen und Recherchekapazität wählen. Die für Ihr Konto geltenden Upgrade-Bedingungen finden Sie in der Abrechnungsübersicht oder beim Support.",
          },
        ],
      },
      {
        title: "INHALTE, SOCIAL MEDIA & AUTOMATISIERUNG",
        items: [
          {
            q: "Kann RepGet Artikel auf meiner Website veröffentlichen?",
            a: "RepGet unterstützt Veröffentlichungsabläufe für WordPress, Shopify, Ghost, Webflow und weitere unterstützte Plattformen. Verbinden Sie Ihre Website und richten Sie die passenden Veröffentlichungseinstellungen ein.",
          },
          {
            q: "Enthalten die Artikel Bilder und SEO-Metadaten?",
            a: "Jeder Artikel erhält einen Titel, eine Meta-Beschreibung und interne Links zu Seiten, die auf Ihrer Website existieren. Ein Titelbild wird hinzugefügt, wenn die Bilderstellung verfügbar ist; andernfalls wird der Artikel trotzdem geschrieben und veröffentlicht, ohne Bild. RepGet fügt Ihren Artikeln kein Schema-Markup (strukturierte Daten) hinzu.",
          },
          {
            q: "Kann ich Inhalte prüfen, bevor sie veröffentlicht werden?",
            a: "Teilweise. Der erste Artikel einer Website wird veröffentlicht, sobald er geschrieben ist, unabhängig vom Veröffentlichungsmodus, damit Sie einen echten Beitrag auf Ihrer Website sehen. Danach veröffentlichen neue Websites jeden Artikel an seinem geplanten Tag. In den Veröffentlichungseinstellungen der Website können Sie Artikel stattdessen als Entwurf an Ihr CMS senden oder in RepGet behalten, bis Sie sie freigeben.",
          },
          {
            q: "Wofür kann ich meine Test-Credits verwenden?",
            a: "In den ersten drei Tagen stehen die 15 täglichen Test-Credits für berechtigte Funktionen zur Verbreitung in sozialen Netzwerken und zur Erstellung von Inhalten zur Verfügung. Nutzung und Berechtigung werden in Ihrem Arbeitsbereich angezeigt.",
          },
          {
            q: "Was ist AI Growth Copilot?",
            a: "Growth Copilot ist Ihr KI-Assistent in RepGet. Fragen Sie ihn nach dem Traffic Ihrer Website, Ihren Artikeln, dem Zustand der Website, der Sichtbarkeit in der KI-Suche, Backlinks und Social-Media-Aktivität. Er nutzt die verfügbaren Daten Ihres verbundenen Arbeitsbereichs, um zu erklären, was passiert, und kann unterstützte Aktionen vorschlagen oder ausführen, sobald Sie sie bestätigen.",
          },
          {
            q: "Wie funktionieren AI Social Opportunities?",
            a: "RepGet hilft Ihnen, relevante Diskussionen auf unterstützten Social-Media-Kanälen zu finden, entwirft passende Antworten und hält Gespräche in einem Arbeitsbereich geordnet. Sie prüfen und genehmigen, was veröffentlicht wird. Das Verbinden von Kanälen sowie Veröffentlichungen und Antworten können Credits erfordern.",
          },
          {
            q: "Sind die Nachrichten an Growth Copilot unbegrenzt?",
            a: "Der Arbeitsbereich bietet derzeit fünf kostenlose Growth-Copilot-Nachrichten pro Tag, danach kostet jede weitere Nachricht einen Credit. Die aktuellen Kontingente und Credit-Anforderungen sehen Sie in Ihrem Konto.",
          },
        ],
      },
      {
        title: "SEO, KI-SICHTBARKEIT & BACKLINKS",
        items: [
          {
            q: "Wie recherchiert RepGet Keywords in meiner Branche?",
            a: "RepGet recherchiert Suchbegriffe, damit Sie Inhalte zu relevanten Themen planen können, und fasst sie bei Grow und Scale nach Themen zusammen. Der Rechercheumfang hängt von Ihrem Tarif ab: Starter umfasst {starterTerms} Begriffe, Grow {growTerms} und Scale {scaleTerms}.",
          },
          {
            q: "Welche KI-Assistenten prüft RepGet?",
            a: "RepGet prüft {assistants}. Jede Woche stellt RepGet jedem geprüften Assistenten über dessen API mit eingeschalteter Websuche die Fragen, die Sie verfolgen ({growQuestions} bei Grow, {scaleQuestions} bei Scale; Starter macht eine Momentaufnahme mit {starterQuestions} Fragen pro Monat), mehrmals, in Ihrer Sprache, und erfasst, in wie vielen Antworten und an welcher Stelle Ihr Unternehmen genannt wird. {notChecked} werden nicht geprüft. Sehen Sie es als Sicht der hier genannten Assistenten, nicht als Messung der gesamten KI-Suche.",
          },
          {
            q: "Wie funktionieren Backlink-Credits?",
            a: "Alle Tarife nehmen am Backlink-Partnernetzwerk von RepGet teil, dem Backlink-Austausch. Der Credit-Bedarf hängt von der jeweiligen Möglichkeit ab, und zusätzliche Credits können gekauft werden. Ein Eintrag oder ein Credit-Guthaben garantiert keine bestimmte Platzierung.",
          },
          {
            q: "Garantiert RepGet Top-Platzierungen bei Google?",
            a: "Keine Plattform kann eine bestimmte Suchposition oder KI-Erwähnung garantieren. RepGet bietet Werkzeuge für Recherche, Inhalte und Optimierung, die stetige Verbesserungen im Laufe der Zeit unterstützen.",
          },
        ],
      },
      {
        title: "SICHTBARKEITSVORTEILE & WERBUNG",
        items: [
          {
            q: "Enthalten Grow und Scale Werbefunktionen?",
            a: "Scale ja: Der Tarif umfasst bevorzugte Versionen eines Beitrags im RepGet-Blog, der Präsenz auf den Social-Media-Kanälen und eines E-Mail-Spotlights. Grow enthält diese Vorteile nicht. Wenn Sie sie zusammen mit dem Grow-Tarif möchten, wählen Sie Grow + Visibility.",
          },
          {
            q: "Was bedeutet bevorzugte Werbung bei Scale?",
            a: "Scale gibt Ihren Werbeplatzierungen Vorrang vor Standardplatzierungen, je nach Verfügbarkeit. Priorität ist keine Garantie für Suchplatzierungen, Traffic oder Conversions.",
          },
          {
            q: "Was ist in Grow + Visibility enthalten?",
            a: "Grow + Visibility verbindet das Standard-Abonnement Grow mit den oben gezeigten Werbevorteilen: einem Beitrag im RepGet-Blog, Werbung auf den Social-Media-Kanälen und einem E-Mail-Spotlight. Grow allein enthält diese Werbefunktionen nicht; Scale enthält bevorzugte Versionen davon.",
          },
          {
            q: "Enthält Grow + Visibility die 3-tägige kostenlose Testphase?",
            a: "Nein. Grow + Visibility ist ein Abonnement im Direktkauf. Ihre erste Zahlung von {price} wird beim Bezahlen eingezogen, und die monatliche Abrechnung beginnt mit Ihrem Abschluss. Die 3-tägige kostenlose Testphase ist in diesem Aktionspaket nicht enthalten.",
          },
          {
            q: "Wo könnte mein Unternehmen präsentiert werden?",
            a: "Das Angebot umfasst die Social-Media-Kanäle von RepGet, einen redaktionellen Beitrag im RepGet-Blog und Sichtbarkeit in E-Mails an unsere Abonnenten.",
          },
          {
            q: "Sind die Werbevorteile jeden Monat unbegrenzt?",
            a: "Nein. Die Werbefunktionen sind Extras zum monatlichen Abonnement der Plattform, keine unbegrenzten Beiträge oder E-Mails und keine garantierten Platzierungen.",
          },
        ],
      },
    ],
  },
  trial: {
    eyebrow: "Testen Sie vor Ihrer ersten Zahlung",
    titleLines: ["Beweise statt", "Versprechen."],
    body: "Drei Tage lang erhalten Sie den vollen, normalen Service Ihres Tarifs: alle Funktionen in seinem Tempo, dazu 15 Credits pro Tag für Funktionen zur Verbreitung in sozialen Netzwerken und zur Erstellung von Inhalten. Heute wird nichts berechnet, und Ihr Tarif beginnt nach der Testphase, sofern Sie nicht vor deren Ende kündigen.",
    points: ["3 Tage kostenlos", "Alle Tarif-Funktionen", "Heute keine Kosten"],
    cta: "Mit RepGet starten",
    card1Kicker: "IHR CONTENT-ARBEITSBEREICH",
    card1Title: "Wie Kunden Ihr Unternehmen online entdecken",
    card1Status: "✓ Artikel bereit zur Prüfung",
    card2Kicker: "VERNETZTES WACHSTUM",
    card2Title: "Ein klarer Blick auf Ihren Output",
    card2Stats: [
      { strong: "SEO", small: "Inhalte" },
      { strong: "KI", small: "Sichtbarkeit" },
      { strong: "↗", small: "Backlinks" },
    ],
    note: "Ihre kostenlose Testphase dauert drei Tage. Die Abrechnung des kostenpflichtigen Abonnements folgt den bei der Anmeldung angezeigten Bedingungen. RepGet bietet außerdem eine 3-Tage-Geld-zurück-Garantie auf Ihre erste Abonnementzahlung; siehe unsere",
    noteLink: "Erstattungsrichtlinie",
    noteEnd: ".",
  },
};

const ro: PricingPageWords = {
  bundle: {
    flag: "CREȘTERE, AMPLIFICATĂ.",
    includes: "PLANUL GROW COMPLET + VIZIBILITATE PROMOVATĂ",
    lede: "Planul Grow complet. Plus o scenă mai mare pentru brandul dumneavoastră.",
    priceLabel: "Pachetul Grow plus Visibility, {price} pe lună",
    perMonth: "/ lună",
    cta: "Cumpărați Grow + Visibility",
    ctaLabel: "Cumpărați Grow plus Visibility, {price} pe lună, fără perioadă de probă gratuită",
    noteStrong: "Cumpărare directă.",
    note: "{price} se facturează la plată, apoi lunar. Perioada de probă gratuită de 3 zile nu se aplică acestei oferte.",
    corePill: "Toate funcțiile standard",
    stats: [
      { strong: "articole de brand / lună", small: "1 pe zi" },
      { strong: "postări sociale / lună", small: "Pentru canalele dumneavoastră" },
      { strong: "termeni de căutare", small: "Cercetați și grupați" },
    ],
    coreFeatures: [
      "Un site conectat",
      "Publicare automată în principalele CMS-uri",
      "Verificări săptămânale ale răspunsurilor AI, cu căutare web",
      "Audituri ale site-ului și meta descrieri pentru articole",
      "Acces la rețeaua de parteneri pentru backlinkuri",
      "Conținut orientat spre SEO și țintirea cuvintelor-cheie",
      "**AI Growth Copilot** și recomandări bazate pe date",
      "**AI Social Opportunities** și răspunsuri sugerate",
    ],
    bonusIntro: "Promovare suplimentară, dincolo de propriile canale",
    bonuses: [
      { strong: "Prezentare pe rețelele sociale RepGet", small: "Apăreți pe toate rețelele sociale ale RepGet" },
      { strong: "Articol pe blogul RepGet", small: "Prezentați afacerea dumneavoastră cititorilor blogului nostru" },
      { strong: "Mențiune în e-mailul nostru", small: "Promovare către abonații RepGet" },
    ],
  },
  billing: {
    sectionLabel: "Planuri și prețuri",
    label: "Alegeți perioada de facturare",
    monthly: "Lunar",
    yearly: "Anual",
    saving: "Anual: 2 luni gratuite, plus 40% reducere",
    savingPlain: "Anual: 2 luni gratuite",
  },
  card: {
    offerBadge: "40% REDUCERE",
    wasLabel: "preț obișnuit",
    perMonth: "/ lună",
    monthlyCaption: "40% reducere față de prețul obișnuit · facturare lunară",
    yearlyCaption: "Facturat {price}/an · în loc de {regular}/an",
    plainMonthlyCaption: "Facturare lunară",
    plainYearlyCaption: "Facturat {price}/an",
    more: "Vedeți comparația completă a funcțiilor",
    popular: "Cel mai popular",
    perksTitle: "Beneficii de vizibilitate incluse",
    perksLabel: "Beneficii de vizibilitate promoțională incluse",
    priority: "PRIORITAR",
  },
  tags: { starter: "Ieșiți în evidență", grow: "Ajungeți la mai mulți oameni", scale: "Avânt maxim" },
  figures: [
    "**{articles} de articole SEO**",
    "**{posts} de postări sociale** pe mai multe platforme",
    "**{terms} de termeni de căutare** cercetați",
    "**1 site** conectat",
  ],
  scalePerks: [
    { strong: "Articol prioritar pe blogul RepGet", small: "Expunere editorială dedicată" },
    { strong: "Prezentare prioritară pe rețelele sociale RepGet", small: "Promovare către publicul RepGet de pe rețelele sociale" },
    { strong: "Mențiune prioritară în e-mailul nostru", small: "Promovare către abonații RepGet" },
  ],
  plans: {
    launch: {
      tag: "Ieșiți în evidență",
      desc: "Pentru antreprenorii pregătiți să construiască o prezență online constantă.",
      cta: "Începeți cu Launch",
      includedLabel: "Setul dumneavoastră lunar de creștere",
      features: [
        "**{articles} de articole SEO**",
        "**{posts} de postări sociale** pentru o prezență constantă",
        "**{terms} de termeni de căutare** cercetați",
        "**1 site** conectat",
        "Verificări săptămânale ale răspunsurilor AI, cu căutare web",
        "Audit SEO, optimizare on-page și backlinkuri",
        "Publicare automată în CMS",
        "**AI Growth Copilot** cu informații din datele site-ului dumneavoastră",
        "**AI Social Opportunities** pentru a descoperi conversații și a redacta răspunsuri",
      ],
    },
  },
  faq: {
    eyebrow: "Întrebări frecvente",
    titleLines: ["Întrebări", "frecvente"],
    description: "Răspunsuri clare despre perioada de probă gratuită, prețuri, crearea de conținut și vizibilitatea online.",
    contactLead: "Mai aveți o întrebare?",
    contact: "Contactați-ne",
    panelTop: "RĂSPUNSURI LA ÎNTREBĂRILE DUMNEAVOASTRĂ",
    scrollMore: "DERULAȚI PENTRU MAI MULTE",
    regionLabel: "Întrebări frecvente RepGet, derulați pentru mai multe întrebări",
    count: "Răspunsuri de explorat: {n}",
    scrollInside: "Derulați în interiorul panoului",
    groups: [
      {
        title: "PERIOADA DE PROBĂ GRATUITĂ ȘI PRIMII PAȘI",
        items: [
          {
            q: "Ce include planul Starter?",
            a: "Starter acoperă un site: {starterArticles} articole SEO pe lună, distribuite de-a lungul lunii, {starterPosts} de postări sociale și {starterTerms} de termeni de căutare, cu un audit SEO și un instantaneu al vizibilității în AI pe lună, AI Growth Copilot, publicare în CMS și rețeaua de parteneri pentru backlinkuri. Reutilizarea automată a conținutului, gruparea cuvintelor cheie, calendarul de campanii, rapoartele de creștere și verificările AI săptămânale sunt incluse în Grow.",
          },
          {
            q: "Ce se întâmplă după perioada de probă gratuită?",
            a: "Când se încheie perioada de probă gratuită de 3 zile, începe planul ales la înregistrare și se încasează prima plată, cu excepția cazului în care anulați înainte de sfârșitul perioadei de probă. Data exactă de începere, sumele și condițiile de reînnoire sunt afișate la finalizarea plății.",
          },
          {
            q: "Ce include perioada de probă gratuită?",
            a: "Perioada de probă gratuită vă oferă serviciul complet și obișnuit al planului timp de trei zile: toate funcțiile planului, în ritmul planului, plus 15 credite pe zi pentru funcțiile de distribuție pe rețelele sociale și de creare de conținut. Astăzi nu se încasează nimic, nici cu cardul, nici prin PayPal.",
          },
          {
            q: "Am nevoie de experiență în SEO pentru a începe?",
            a: "Nu. RepGet reunește cercetarea cuvintelor-cheie, crearea de conținut, verificările SEO tehnice și publicarea într-un singur spațiu de lucru. Puteți începe cu site-ul dumneavoastră și analiza îmbunătățirile sugerate pe parcurs.",
          },
          {
            q: "Ce plan ar trebui să aleg?",
            a: "Starter se potrivește unei afaceri care vrea două articole pe săptămână și o prezență constantă pe rețelele sociale. Grow publică un articol pe zi, transformă articolele în postări sociale și verifică răspunsurile AI în fiecare săptămână. Scale dublează volumul din Grow pentru mai multe campanii. Fiecare plan acoperă un site. Comparați mai sus limitele pentru articole, postări sociale și cercetare ca să găsiți varianta potrivită.",
          },
        ],
      },
      {
        title: "FACTURARE ȘI ABONAMENTE",
        items: [
          {
            q: "Pot alege facturarea lunară sau anuală?",
            a: "Da. Folosiți comutatorul Lunar / Anual de mai sus pentru a compara prețurile. Opțiunea anuală afișează un preț lunar echivalent; totalul anual se facturează în avans, conform planului ales.",
          },
          {
            q: "Îmi pot anula abonamentul?",
            a: "Puteți gestiona anularea din contul dumneavoastră. Accesul și facturarea după anulare urmează condițiile abonamentului prezentate la înregistrare.",
          },
          {
            q: "Există o garanție de rambursare?",
            a: "RepGet oferă o garanție de rambursare de 3 zile pentru prima plată a abonamentului, conform politicii de rambursare publicate.",
            link: "Citiți politica de rambursare.",
          },
          {
            q: "Pot trece la un plan superior când afacerea crește?",
            a: "Puteți alege un plan cu mai mult conținut, mai multe postări sociale și o capacitate de cercetare mai mare. Consultați pagina de facturare sau contactați asistența pentru condițiile de trecere la un plan superior care se aplică contului dumneavoastră.",
          },
        ],
      },
      {
        title: "CONȚINUT, REȚELE SOCIALE ȘI AUTOMATIZARE",
        items: [
          {
            q: "Poate RepGet să publice articole pe site-ul meu?",
            a: "RepGet acceptă fluxuri de publicare pentru WordPress, Shopify, Ghost, Webflow și alte platforme compatibile. Conectați-vă site-ul și configurați setările de publicare potrivite fluxului dumneavoastră de lucru.",
          },
          {
            q: "Articolele vin cu imagini și metadate SEO?",
            a: "Fiecare articol vine cu un titlu, o meta descriere și linkuri interne către pagini care există pe site-ul dumneavoastră. O imagine de copertă se adaugă atunci când generarea de imagini este disponibilă; dacă nu este, articolul este totuși scris și publicat, fără imagine. RepGet nu adaugă marcaj schema (date structurate) în articolele dumneavoastră.",
          },
          {
            q: "Pot verifica conținutul înainte să fie publicat?",
            a: "Parțial. Primul articol al unui site este publicat imediat ce este scris, indiferent de modul de publicare setat, ca să vedeți o postare reală pe site-ul dumneavoastră. Apoi, site-urile noi publică fiecare articol în ziua planificată. Din setările de publicare ale site-ului puteți alege să trimiteți articolele în CMS ca ciorne sau să le păstrați în RepGet până când le aprobați.",
          },
          {
            q: "Pentru ce pot folosi creditele din perioada de probă?",
            a: "În primele trei zile, cele 15 credite zilnice de probă pot fi folosite pentru funcțiile eligibile de distribuție pe rețelele sociale și de creare de conținut. Consumul și eligibilitatea sunt afișate în spațiul dumneavoastră de lucru.",
          },
          {
            q: "Ce este AI Growth Copilot?",
            a: "Growth Copilot este asistentul dumneavoastră AI din RepGet. Puneți întrebări despre traficul site-ului, articole, sănătatea site-ului, vizibilitatea în căutarea cu AI, backlinkuri și activitatea pe rețelele sociale. Folosește datele disponibile din spațiul de lucru conectat pentru a explica ce se întâmplă și poate sugera sau executa acțiuni compatibile după ce le confirmați.",
          },
          {
            q: "Cum funcționează AI Social Opportunities?",
            a: "RepGet vă ajută să găsiți discuții relevante pe rețelele sociale compatibile, redactează răspunsuri potrivite contextului și păstrează conversațiile organizate într-un singur spațiu de lucru. Dumneavoastră verificați și aprobați ce se publică. Conectarea canalelor și acțiunile de publicare sau de răspuns pot necesita credite.",
          },
          {
            q: "Mesajele Growth Copilot sunt nelimitate?",
            a: "În prezent, spațiul de lucru oferă cinci mesaje Growth Copilot gratuite pe zi, apoi un credit pentru fiecare mesaj suplimentar. Consultați contul dumneavoastră pentru limitele actuale și creditele necesare.",
          },
        ],
      },
      {
        title: "SEO, VIZIBILITATE ÎN AI ȘI BACKLINKURI",
        items: [
          {
            q: "Cum cercetează RepGet cuvintele-cheie din nișa mea?",
            a: "RepGet cercetează termeni de căutare, ca să vă puteți planifica conținutul în jurul subiectelor relevante, iar în Grow și Scale îi grupează pe subiecte. Limitele de cercetare depind de plan: Starter include {starterTerms} de termeni, Grow {growTerms}, iar Scale {scaleTerms}.",
          },
          {
            q: "Ce asistenți AI verifică RepGet?",
            a: "RepGet verifică {assistants}. În fiecare săptămână adresează fiecărui asistent verificat, prin API și cu căutarea web activată, întrebările pe care le urmăriți ({growQuestions} cu Grow, {scaleQuestions} cu Scale; Starter face un instantaneu cu {starterQuestions} întrebări pe lună), de mai multe ori, în limba dumneavoastră, și înregistrează în câte răspunsuri este menționată afacerea dumneavoastră și în ce loc. {notChecked} nu sunt verificați, așa că priviți rezultatul ca imaginea asistenților numiți aici, nu ca o măsură a întregii căutări cu AI.",
          },
          {
            q: "Cum funcționează creditele pentru backlinkuri?",
            a: "Toate planurile participă la rețeaua de parteneri RepGet pentru backlinkuri, Schimbul de backlinkuri. Numărul de credite necesar variază de la o oportunitate la alta și pot fi disponibile credite suplimentare de cumpărat. O listare sau un sold de credite nu garantează un anumit plasament.",
          },
          {
            q: "Garantează RepGet primele poziții în Google?",
            a: "Nicio platformă nu poate garanta o anumită poziție în rezultatele căutării sau o mențiune în AI. RepGet oferă instrumente de cercetare, conținut și optimizare, concepute pentru îmbunătățiri constante în timp.",
          },
        ],
      },
      {
        title: "BENEFICII DE VIZIBILITATE ȘI PROMOVARE",
        items: [
          {
            q: "Grow și Scale includ funcții de promovare?",
            a: "Scale le include: versiuni prioritare ale unui articol pe blogul RepGet, ale expunerii pe rețelele sociale și ale mențiunii în e-mail. Grow nu le include. Pentru a le avea împreună cu planul Grow, alegeți Grow + Visibility.",
          },
          {
            q: "Ce înseamnă promovarea prioritară în Scale?",
            a: "Scale acordă plasamentelor promoționale prioritate față de plasamentele standard, în limita disponibilității. Prioritatea nu garantează poziții în căutare, trafic sau conversii.",
          },
          {
            q: "Ce include Grow + Visibility?",
            a: "Grow + Visibility combină abonamentul Grow standard cu beneficiile de promovare prezentate mai sus: un articol pe blogul RepGet, promovare pe rețelele sociale și o mențiune în e-mail. Grow singur nu include aceste funcții de promovare; Scale include versiunile lor prioritare.",
          },
          {
            q: "Grow + Visibility include perioada de probă gratuită de 3 zile?",
            a: "Nu. Grow + Visibility este un abonament cu cumpărare directă. Prima plată, de {price}, se încasează la finalizarea comenzii, iar facturarea lunară începe când vă abonați. Perioada de probă gratuită de 3 zile nu este inclusă în acest pachet promoțional.",
          },
          {
            q: "Unde ar putea fi prezentată afacerea mea?",
            a: "Oferta include prezentarea pe rețelele sociale RepGet, un articol editorial pe blogul RepGet și expunere prin e-mailurile trimise abonaților.",
          },
          {
            q: "Bonusurile promoționale sunt nelimitate în fiecare lună?",
            a: "Nu. Funcțiile de promovare sunt extra față de abonamentul lunar la platformă; nu înseamnă postări sau e-mailuri nelimitate și nici rezultate garantate în clasament.",
          },
        ],
      },
    ],
  },
  trial: {
    eyebrow: "Încercați înainte de prima plată",
    titleLines: ["Începeți cu dovezi.", "Nu cu promisiuni."],
    body: "Timp de trei zile primiți serviciul complet și obișnuit al planului: toate funcțiile, în ritmul planului, plus 15 credite pe zi pentru funcțiile de distribuție pe rețelele sociale și de creare de conținut. Astăzi nu se încasează nimic, iar planul începe după perioada de probă, cu excepția cazului în care anulați înainte de final.",
    points: ["3 zile gratuit", "Toate funcțiile planului", "Nicio plată astăzi"],
    cta: "Începeți cu RepGet",
    card1Kicker: "SPAȚIUL DUMNEAVOASTRĂ DE CONȚINUT",
    card1Title: "Cum vă descoperă clienții afacerea online",
    card1Status: "✓ Articol gata de verificat",
    card2Kicker: "CREȘTERE CONECTATĂ",
    card2Title: "O imagine clară a producției dumneavoastră",
    card2Stats: [
      { strong: "SEO", small: "Conținut" },
      { strong: "AI", small: "Vizibilitate" },
      { strong: "↗", small: "Backlinkuri" },
    ],
    note: "Perioada de probă gratuită durează trei zile. Facturarea abonamentului plătit urmează condițiile afișate la înregistrare. RepGet oferă și o garanție de rambursare de 3 zile pentru prima plată a abonamentului; consultați",
    noteLink: "politica de rambursare",
    noteEnd: ".",
  },
};

const COPY: Record<Locale, PricingPageWords> = { en, es, fr, it, de, ro };

export type PricingPageCopy = Omit<PricingPageWords, "plans"> & { plans: Record<PricingTierId, PricingPlanWords> };

/**
 * A plan on sale as Billing, the onboarding plan step, /start and the growth
 * plan list it: the figures, then the pricing page's own bullets
 * (lib/i18n/plan-offer.ts), so every screen says what the card says. A bullet
 * that repeats a figure is left out, and so is Scale's line about the
 * visibility perks, which these screens list one by one (`perks`).
 */
function saleWords(locale: Locale, tier: SaleTier): PricingPlanWords {
  const page = COPY[locale];
  const offer = planOfferCopy(locale);
  const { tagline, bullets } = offer.tiers[tier];
  const own = {
    // The connected website is a figure already.
    starter: bullets.slice(1),
    grow: bullets.filter((bullet) => !bullet.includes("{terms}")),
    scale: bullets.slice(0, -1).filter((bullet) => !bullet.includes("{terms}")),
  }[tier];
  const before = { starter: null, grow: "Starter", scale: "Grow" }[tier];
  return {
    tag: page.tags[tier],
    desc: tagline,
    cta: format(offer.choose, { plan: { starter: "Starter", grow: "Grow", scale: "Scale" }[tier] }),
    includedLabel: before ? format(offer.everythingPlus, { plan: before }) : format(offer.includedIn, { plan: "Starter" }),
    features: [...page.figures, ...own],
    ...(tier === "scale" ? { perks: page.scalePerks } : {}),
  };
}

export function pricingPageCopy(locale: Locale): PricingPageCopy {
  const page = COPY[locale];
  return { ...page, plans: { ...page.plans, starter: saleWords(locale, "starter"), grow: saleWords(locale, "grow"), scale: saleWords(locale, "scale") } };
}
