import { emailButton, emailFallback, emailLayout, emailNote, emailText, escapeHtml } from "@/lib/email/layout";
import { NETWORK_EMAIL_COPY, type NetworkEmailCopy } from "@/lib/club/email-copy";
import { FREE_FLOW_EMAIL_COPY, type FreeFlowEmailCopy } from "@/lib/i18n/dec12-s2";
import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";
import { OPPORTUNITY_EMAIL_COPY, type OpportunityEmailCopy } from "@/lib/i18n/dec12-s4";
import { MONTHLY_BANNER_EMAIL_COPY, type MonthlyBannerEmailCopy } from "@/lib/i18n/monthly-banner";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { improvementProofCopy } from "@/lib/i18n/improvement-proof";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { proofText, proofTitle, type Proof } from "@/lib/opportunities/proof";
import { TRIAL_DAYS } from "@/lib/plans/features";

/**
 * The lifecycle emails' words and templates (docs/emails.md), in the five
 * languages the app speaks - formal address throughout (usted / vous / Lei /
 * Sie), the same vocabulary as the dashboard ("free trial", "Billing",
 * "plan" / "forfait" / "piano" / "Tarif").
 *
 * KEPT AS DATA. Every sentence is a template with {placeholders} filled by
 * format(), never a function, so lifecycle-copy.test.ts can check that each
 * language has every sentence and the same placeholders - a translation that
 * dropped {date} would otherwise ship a promise with no date in it.
 *
 * NO NUMBER IS WRITTEN HERE. Every figure in these emails - a date, a plan's
 * name, a view count, a credit balance - comes from the caller, read from the
 * database at send time; a metric that is zero or unknown is left out rather
 * than shown. No metric about RepGet itself is claimed either (a domain
 * rating, a follower count): conservative copy, 2026-11-18.
 *
 * Every email has ONE button, to the page in the app where the reader acts on
 * it, and the same link written out under it for clients that strip buttons.
 */

export const LIFECYCLE_KINDS = [
  "welcome",
  "setup_reminder",
  "confirm_reminder",
  "trial_started",
  "trial_progress",
  "trial_ending",
  "trial_ended",
  "plan_started",
  "payment_failed",
  "cancellation_confirmed",
  "first_article_ready",
  "article_published",
  "article_failed",
  "free_publish_hold",
  "video_views",
  "referral_reward",
  "weekly_summary",
  "winback",
  // The Network (docs/network.md; copy in lib/club/email-copy.ts).
  "network_profile_live",
  "network_upvote",
  "network_dofollow_offer",
  // The Free 3-article flow (lib/plans/free-flow.ts; copy in lib/i18n/dec12-s2.ts).
  "free_flow_ready",
  "free_flow_unlock",
  // A website improvement RepGet found (lib/opportunities; copy in lib/i18n/dec12-s4.ts).
  "website_opportunity",
  // The monthly banner (lib/monthly-banner; copy in lib/i18n/monthly-banner.ts).
  "monthly_banner",
] as const;

export type LifecycleKind = (typeof LIFECYCLE_KINDS)[number];

/**
 * Whether a kind is always sent. Essential: the account, money, the free
 * period and things that went wrong - what a person would be upset NOT to
 * be told. Everything else is "tips and reports", which a person can turn
 * off (Settings, or the link in each one). Decided here, per kind, rather
 * than by each caller, so no caller can label a report essential.
 */
export const ESSENTIAL: Record<LifecycleKind, boolean> = {
  welcome: true,
  setup_reminder: false,
  // The account itself: nothing is written for their website until it is confirmed.
  confirm_reminder: true,
  trial_started: true,
  trial_progress: false,
  trial_ending: true,
  trial_ended: true,
  plan_started: true,
  payment_failed: true,
  cancellation_confirmed: true,
  first_article_ready: false,
  article_published: false,
  article_failed: true,
  // Writing stopped for their website: the service changed, and how to restart it.
  free_publish_hold: true,
  video_views: false,
  referral_reward: true,
  weekly_summary: false,
  winback: false,
  // A business made public without being asked is told so, with the way to hide it.
  network_profile_live: true,
  network_upvote: false,
  network_dofollow_offer: false,
  // Nothing more is written for their website until this article is live: the service waits on them.
  free_flow_ready: true,
  // An upgrade reminder: tips, so it can be turned off.
  free_flow_unlock: false,
  website_opportunity: false,
  // A free picture: tips, so it can be turned off.
  monthly_banner: false,
};

/** What each email says about itself, by kind. */
export type LifecycleEmail =
  | { kind: "welcome"; invited: boolean }
  | { kind: "setup_reminder" }
  /** 1 hour, then 24 hours, after sign-up (lifecycle-confirm-reminder); `last` is the 24-hour one. */
  | { kind: "confirm_reminder"; domain: string; last: boolean }
  | { kind: "trial_started"; websiteId: string; domain: string; plan: string; endsOn: Date; provider: "stripe" | "paypal" }
  | {
      kind: "trial_progress";
      websiteId: string;
      domain: string;
      /** Each figure only when it is above zero; the caller leaves the others out. */
      articlesWritten?: number;
      articlesLive?: number;
      topicsPlanned?: number;
    }
  | {
      kind: "trial_ending";
      websiteId: string;
      domain: string;
      plan: string;
      endsOn: Date;
      /**
       * The plan's /pricing card lists visibility perks (lib/plans/benefits.ts
       * planHasVisibilityPerks): only then are the blog post and social lines said.
       */
      visibilityPerks: boolean;
    }
  | { kind: "trial_ended"; websiteId: string; domain: string }
  | { kind: "plan_started"; websiteId: string; domain: string; plan: string }
  | { kind: "payment_failed"; websiteId: string; domain: string; plan: string }
  | {
      kind: "cancellation_confirmed";
      websiteId: string;
      domain: string;
      plan: string;
      /** The day access ends; null when it already has. */
      endsOn: Date | null;
      /** Cancelled during the free period: nothing was ever charged. */
      trial: boolean;
    }
  | {
      kind: "first_article_ready";
      websiteId: string;
      articleId: string;
      domain: string;
      title: string;
      /** Going out by itself now; otherwise it waits for the customer. */
      publishing: boolean;
      /** The website has somewhere to publish. */
      connected: boolean;
    }
  | { kind: "article_published"; websiteId: string; articleId: string; domain: string; title: string; url: string }
  | { kind: "article_failed"; websiteId: string; articleId: string; domain: string; title: string; error: string | null }
  /** Free's written articles all wait to be published, so no new one is written (lib/plans/free-publish-hold.ts). */
  | { kind: "free_publish_hold"; websiteId: string; domain: string; waiting: number }
  | { kind: "video_views"; websiteId: string; domain: string; title: string; views: number }
  | { kind: "referral_reward"; credits: number }
  | {
      kind: "weekly_summary";
      /** Each figure only when it is above zero; the caller leaves the others out. */
      articlesPublished?: number;
      liveArticles?: number;
      socialPosts?: number;
      videosPosted?: number;
      credits?: number;
    }
  | {
      kind: "winback";
      /** The website whose Billing the button opens; null when it is gone (Billing then picks one). */
      websiteId: string | null;
      /** What ended: a paid plan, or a free period that never became one. */
      ended: "plan" | "trial";
      /** The offer's terms (lib/billing/winback-offer.ts), never written in the copy. */
      percentOff: number;
      credits: number;
    }
  | {
      kind: "network_profile_live";
      /** The business's name and its profile's path (/@handle). */
      name: string;
      profilePath: string;
      /** The absolute one-click hide page (lib/club/hide-token.ts). */
      hideUrl: string;
    }
  | { kind: "network_upvote"; name: string; profilePath: string; count: number; total: number }
  | { kind: "network_dofollow_offer"; name: string; domain: string }
  /** A Free article waits to be published (the flow's reminder on day 0, 1, 3 or 7, lib/plans/free-flow.ts). */
  | { kind: "free_flow_ready"; websiteId: string; articleId: string; domain: string; title: string; step: 0 | 1 | 3 | 7; /** The last free article: a plan continues after it, not another free one. */ last?: boolean }
  /** The free articles are written: the next planned topic, and how many more wait locked. */
  | { kind: "free_flow_unlock"; websiteId: string; domain: string; title: string; more: number }
  | {
      kind: "website_opportunity";
      websiteId: string;
      opportunityId: string;
      domain: string;
      headline: string;
      problem: string;
      solution: string;
      /** What was measured or looked for on their website (lib/opportunities/proof.ts); null when nothing was kept. */
      proof: Proof | null;
      /** An absolute, signed, long-lived address of their own page as the scan saw it; null for none. */
      pictureUrl: string | null;
      pictureDevice: "desktop" | "mobile";
    }
  | {
      kind: "monthly_banner";
      websiteId: string;
      brandName: string;
      /** "2027-01": written as the month's name in the reader's language. */
      month: string;
      /** An absolute, signed address of the banner's picture (lib/monthly-banner/token.ts); null for none. */
      pictureUrl: string | null;
    };

type BaseCopy = {
  greeting: string;
  greetingNamed: string;
  signOff: string;
  fallback: string;
  /** Under an essential email. */
  noteEssential: string;
  /** Under a tips-and-reports email; followed by the unsubscribe link. */
  noteTips: string;
  unsubscribe: string;
  welcome: { subject: string; heading: string; preheader: string; intro: string; next: string; nextInvited: string; button: string };
  setup_reminder: { subject: string; heading: string; preheader: string; body: string; button: string };
  confirm_reminder: { subject: string; heading: string; preheader: string; body: string; code: string; last: string; button: string };
  trial_started: {
    subject: string;
    heading: string;
    preheader: string;
    intro: string;
    /** By card: the plan starts, and is charged, on the date the trial ends ({days} is TRIAL_DAYS). */
    card: string;
    /** Through PayPal: the plan starts on the date the trial ends, or earlier from Billing. */
    paypal: string;
    cancel: string;
    button: string;
  };
  trial_progress: {
    subject: string;
    heading: string;
    preheader: string;
    intro: string;
    statsIntro: string;
    articlesWritten: string;
    articlesLive: string;
    topicsPlanned: string;
    /** When there is no figure yet. */
    noStats: string;
    button: string;
  };
  trial_ending: {
    subject: string;
    heading: string;
    preheader: string;
    /** The billing facts: when it ends, that the plan starts and is charged. */
    body: string;
    /** "Continue growing with RepGet", introducing the lines below. */
    growth: string;
    /** This and `social`: only for a plan whose /pricing card lists visibility perks. */
    blogPost: string;
    social: string;
    /** The partner network, which every plan has; no domain rating is claimed. */
    backlink: string;
    cancel: string;
    button: string;
  };
  trial_ended: { subject: string; heading: string; preheader: string; body: string; button: string };
  plan_started: { subject: string; heading: string; preheader: string; body: string; next: string; button: string };
  payment_failed: { subject: string; heading: string; preheader: string; body: string; next: string; button: string };
  cancellation_confirmed: {
    subject: string;
    heading: string;
    preheader: string;
    paid: string;
    ended: string;
    trial: string;
    comeBack: string;
    button: string;
  };
  first_article_ready: {
    subject: string;
    /** When it is being published by itself right now. */
    subjectPublishing: string;
    heading: string;
    preheader: string;
    body: string;
    /** What happens next: going out by itself, waiting for the customer's press, or for a connection. */
    publishing: string;
    review: string;
    connect: string;
    button: string;
  };
  article_published: { subject: string; heading: string; preheader: string; body: string; live: string; button: string };
  article_failed: { subject: string; heading: string; preheader: string; body: string; details: string; next: string; button: string };
  free_publish_hold: { subject: string; heading: string; preheader: string; body: string; how: string; upgrade: string; button: string };
  video_views: { subject: string; heading: string; preheader: string; body: string; button: string };
  referral_reward: { subject: string; heading: string; preheader: string; body: string; button: string };
  weekly_summary: {
    subject: string;
    heading: string;
    preheader: string;
    intro: string;
    articlesPublished: string;
    liveArticles: string;
    socialPosts: string;
    videosPosted: string;
    credits: string;
    button: string;
  };
  winback: {
    subject: string;
    heading: string;
    preheader: string;
    endedPlan: string;
    endedTrial: string;
    offer: string;
    discount: string;
    credits: string;
    terms: string;
    button: string;
  };
};

type Copy = BaseCopy & NetworkEmailCopy & FreeFlowEmailCopy & OpportunityEmailCopy & MonthlyBannerEmailCopy;

const BASE_COPY: Record<Locale, BaseCopy> = {
  en: {
    greeting: "Hello,",
    greetingNamed: "Hello {name},",
    signOff: "The RepGet team",
    fallback: "Or paste this link into your browser:",
    noteEssential: "You are receiving this email because it concerns your RepGet account.",
    noteTips: "You are receiving tips and reports because you have a RepGet account. Emails about billing and anything that goes wrong are always sent.",
    unsubscribe: "Unsubscribe from tips and reports",
    welcome: {
      subject: "Welcome to RepGet",
      heading: "Welcome to RepGet",
      preheader: "Your account is ready.",
      intro: "Your RepGet account is ready. RepGet plans, writes and publishes articles that bring your website visitors from Google and AI search.",
      next: "The next step is to add your website. It takes a few minutes, and RepGet then suggests what to write first.",
      nextInvited: "The websites shared with you are on your dashboard.",
      button: "Open RepGet",
    },
    setup_reminder: {
      subject: "Your website is not added yet",
      heading: "Add your website to get started",
      preheader: "It takes a few minutes.",
      body: "You created your RepGet account a little while ago, but no website has been added yet. Add it now: RepGet checks it and plans your first articles.",
      button: "Add your website",
    },
    confirm_reminder: {
      subject: "Confirm your email so RepGet can start writing for {domain}",
      heading: "One step left: confirm your email",
      preheader: "Your first article follows within about 10 minutes.",
      body: "You added {domain} to RepGet, but your email address is not confirmed yet, so nothing has been written for it. Sign in and confirm your address: RepGet then plans your content and writes your first article, usually within about 10 minutes.",
      code: "After you sign in, press the button to receive a 6-digit code by email and type it on the page. No email? Check your spam folder, or ask for a new code on the same page.",
      last: "This is the last reminder about this.",
      button: "Confirm my email",
    },
    trial_started: {
      subject: "Your free trial has started",
      heading: "Your free trial has started",
      preheader: "{days} days of your plan's full service for {domain}.",
      intro: "Your free trial for {domain} has started: for {days} days you get your plan's full, normal service.",
      card: "Your {plan} plan starts, and is first charged, on {date}.",
      paypal: "Your {plan} plan starts, and is first charged, on {date}. You can start it earlier in Billing.",
      cancel: "If you cancel in Billing before then, you pay nothing.",
      button: "Write your first article",
    },
    trial_progress: {
      subject: "Fingers crossed! {domain} has started its journey with RepGet",
      heading: "Your journey with RepGet has started",
      preheader: "The first updates and stats for {domain}.",
      intro: "Fingers crossed! {domain} has started its journey with RepGet. We will share its updates and stats with you here.",
      statsIntro: "So far, during the free trial:",
      articlesWritten: "Articles written: {count}",
      articlesLive: "Articles live on your website: {count}",
      topicsPlanned: "Topics planned: {count}",
      noStats: "RepGet is preparing the first articles now. You will see them here as soon as they are written.",
      button: "Open your website",
    },
    trial_ending: {
      subject: "Your free trial ends tomorrow: continue growing with RepGet",
      heading: "Continue growing with RepGet",
      preheader: "Your {plan} plan for {domain} starts on {date}.",
      body: "The free trial for {domain} ends on {date}. Your {plan} plan then starts and the first payment is taken.",
      growth: "Continue growing with RepGet. With your plan:",
      blogPost: "We publish and share a great blog post about your business.",
      social: "We mention you on RepGet's social channels for a brand boost.",
      backlink: "You can earn links from relevant websites in RepGet's partner network.",
      cancel: "To change plan or cancel, open Billing before then.",
      button: "Open Billing",
    },
    trial_ended: {
      subject: "Your free period has ended",
      heading: "Your free period has ended",
      preheader: "Choose a plan to keep writing for {domain}.",
      body: "The free period for {domain} has ended without a plan starting. Choose a plan in Billing to keep writing articles for it.",
      button: "Choose a plan",
    },
    plan_started: {
      subject: "Welcome to your {plan} plan",
      heading: "Welcome to your {plan} plan",
      preheader: "Your plan for {domain} is active.",
      body: "Thank you. Your first payment went through and your {plan} plan for {domain} is now active.",
      next: "Everything in your plan is available from today.",
      button: "Open your website",
    },
    payment_failed: {
      subject: "Your payment did not go through",
      heading: "Your payment did not go through",
      preheader: "Please update your payment method for {domain}.",
      body: "We could not take the payment for your {plan} plan for {domain}.",
      next: "Please check or update your payment method in Billing so your plan carries on.",
      button: "Update payment",
    },
    cancellation_confirmed: {
      subject: "Your cancellation is confirmed",
      heading: "Your cancellation is confirmed",
      preheader: "Your {plan} plan for {domain} is cancelled.",
      paid: "Your {plan} plan for {domain} is cancelled. You keep everything in it until {date}, and you will not be charged again.",
      ended: "Your {plan} plan for {domain} is cancelled and has ended. You will not be charged again.",
      trial: "Your free trial for {domain} is cancelled: your plan will not start and nothing will be charged. You can keep using it until {date}.",
      comeBack: "If you change your mind, you can choose a plan again in Billing at any time.",
      button: "Open Billing",
    },
    first_article_ready: {
      subject: "Your first article is ready to publish",
      subjectPublishing: "Your first article is ready",
      heading: "Your first article is ready",
      preheader: "{title}, for {domain}.",
      body: "\"{title}\", the first article for {domain}, is written and waiting for you in your dashboard.",
      publishing: "It is being published on your website now. You can read it and change it in RepGet at any time.",
      review: "Read it, change anything you like, and publish it when you are happy with it.",
      connect: "Read it and change anything you like. To have RepGet post it, and the next ones, automatically, connect your website.",
      button: "Read your article",
    },
    article_published: {
      subject: "Your article is live: {title}",
      heading: "Your article is live",
      preheader: "{title} is now live on {domain}.",
      body: "\"{title}\" is now live on {domain}.",
      live: "Read it on your website:",
      button: "Open the article",
    },
    article_failed: {
      subject: "An article could not be published",
      heading: "An article could not be published",
      preheader: "{title} is not live on {domain}.",
      body: "\"{title}\" could not be published to {domain}, so it is not live yet.",
      details: "What the website answered: {error}",
      next: "Open the article to see what happened and publish it again.",
      button: "See what happened",
    },
    free_publish_hold: {
      subject: "Publish an article to keep getting new ones for {domain}",
      heading: "Your articles are waiting to be published",
      preheader: "New articles start again as soon as one is live.",
      body: "RepGet has written {count} articles for {domain} that are not on your website yet. On the Free plan, new articles are written once one of them is published, so nothing new is being written for now.",
      how: "Publish one of them on your website. RepGet checks your website every day and starts writing again as soon as it finds the article. Already published it? Open the article in RepGet and paste its link.",
      upgrade: "Paid plans write without this limit and start with a {days}-day free trial.",
      button: "See my articles",
    },
    video_views: {
      subject: "Your video passed {views} views",
      heading: "{views} views",
      preheader: "{title} on {domain} is taking off.",
      body: "Your video \"{title}\" for {domain} has passed {views} views.",
      button: "See the results",
    },
    referral_reward: {
      subject: "You earned {credits} credits",
      heading: "You earned {credits} credits",
      preheader: "Someone you referred paid for their first month.",
      body: "Someone you referred paid for their first month, so {credits} credits were added to your account. Thank you.",
      button: "See your referrals",
    },
    weekly_summary: {
      subject: "Your week on RepGet",
      heading: "Your week on RepGet",
      preheader: "What RepGet did for you in the last 7 days.",
      intro: "Here is what happened in the last 7 days:",
      articlesPublished: "Articles published: {count}",
      liveArticles: "Articles live in total: {count}",
      socialPosts: "Social posts published: {count}",
      videosPosted: "Videos posted: {count}",
      credits: "Credit balance: {count}",
      button: "Open your dashboard",
    },
    winback: {
      subject: "Come back to RepGet: {credits} extra credits and {percent}% off",
      heading: "Come back to RepGet",
      preheader: "{percent}% off your first payment and {credits} extra credits when you restart a plan.",
      endedPlan: "Your RepGet plan has ended.",
      endedTrial: "Your RepGet free period has ended.",
      offer: "If you would like to keep growing your website, here is a welcome-back offer for you:",
      discount: "{percent}% off your first payment when you restart a plan, monthly or yearly.",
      credits: "{credits} extra credits, added as soon as that first payment goes through.",
      terms: "The discount is applied automatically at checkout on Starter, Grow and Scale. It can be used once per account and is not combined with other discounts.",
      button: "Choose a plan",
    },
  },
  es: {
    greeting: "Hola:",
    greetingNamed: "Hola, {name}:",
    signOff: "El equipo de RepGet",
    fallback: "O pegue este enlace en su navegador:",
    noteEssential: "Recibe este correo porque se refiere a su cuenta de RepGet.",
    noteTips: "Recibe consejos e informes porque tiene una cuenta de RepGet. Los correos sobre facturación y sobre cualquier problema se envían siempre.",
    unsubscribe: "Dejar de recibir consejos e informes",
    welcome: {
      subject: "Bienvenido a RepGet",
      heading: "Bienvenido a RepGet",
      preheader: "Su cuenta está lista.",
      intro: "Su cuenta de RepGet está lista. RepGet planifica, escribe y publica artículos que atraen visitas a su sitio web desde Google y la búsqueda con IA.",
      next: "El siguiente paso es añadir su sitio web. Se tarda unos minutos y después RepGet le sugiere qué escribir primero.",
      nextInvited: "Los sitios web compartidos con usted están en su panel.",
      button: "Abrir RepGet",
    },
    setup_reminder: {
      subject: "Aún no ha añadido su sitio web",
      heading: "Añada su sitio web para empezar",
      preheader: "Se tarda unos minutos.",
      body: "Creó su cuenta de RepGet hace un rato, pero todavía no ha añadido ningún sitio web. Añádalo ahora: RepGet lo revisa y planifica sus primeros artículos.",
      button: "Añadir su sitio web",
    },
    confirm_reminder: {
      subject: "Confirma tu email para que RepGet empiece a escribir para {domain}",
      heading: "Te queda un paso: confirma tu email",
      preheader: "Tu primer artículo llega en unos 10 minutos.",
      body: "Has añadido {domain} a RepGet, pero tu dirección de email aún no está confirmada, así que todavía no se ha escrito nada para ella. Inicia sesión y confirma tu dirección: RepGet planifica tu contenido y escribe tu primer artículo, normalmente en unos 10 minutos.",
      code: "Después de iniciar sesión, pulsa el botón para recibir un código de 6 cifras por email y escríbelo en la página. ¿No te llega? Revisa la carpeta de spam o pide un código nuevo en la misma página.",
      last: "Este es el último recordatorio sobre esto.",
      button: "Confirmar mi email",
    },
    trial_started: {
      subject: "Su prueba gratuita ha empezado",
      heading: "Su prueba gratuita ha empezado",
      preheader: "{days} días con el servicio completo de su plan para {domain}.",
      intro: "Su prueba gratuita para {domain} ha empezado: durante {days} días tiene el servicio completo y normal de su plan.",
      card: "Su plan {plan} empieza, y se cobra por primera vez, el {date}.",
      paypal: "Su plan {plan} empieza, y se cobra por primera vez, el {date}. Puede empezarlo antes en Facturación.",
      cancel: "Si cancela en Facturación antes de esa fecha, no paga nada.",
      button: "Escribir su primer artículo",
    },
    trial_progress: {
      subject: "¡Crucemos los dedos! {domain} ha empezado su camino con RepGet",
      heading: "Su camino con RepGet ha empezado",
      preheader: "Las primeras novedades y estadísticas de {domain}.",
      intro: "¡Crucemos los dedos! {domain} ha empezado su camino con RepGet. Aquí le compartiremos sus novedades y estadísticas.",
      statsIntro: "Hasta ahora, durante la prueba gratuita:",
      articlesWritten: "Artículos escritos: {count}",
      articlesLive: "Artículos publicados en su sitio web: {count}",
      topicsPlanned: "Temas planificados: {count}",
      noStats: "RepGet está preparando ahora los primeros artículos. Los verá aquí en cuanto estén escritos.",
      button: "Abrir su sitio web",
    },
    trial_ending: {
      subject: "Su prueba gratuita termina mañana: siga creciendo con RepGet",
      heading: "Siga creciendo con RepGet",
      preheader: "Su plan {plan} para {domain} empieza el {date}.",
      body: "La prueba gratuita de {domain} termina el {date}. Entonces empieza su plan {plan} y se cobra el primer pago.",
      growth: "Siga creciendo con RepGet. Con su plan:",
      blogPost: "Publicamos y difundimos un excelente artículo de blog sobre su negocio.",
      social: "Le mencionamos en las redes sociales de RepGet para impulsar su marca.",
      backlink: "Puede conseguir enlaces desde sitios web relevantes de la red de socios de RepGet.",
      cancel: "Para cambiar de plan o cancelar, abra Facturación antes de esa fecha.",
      button: "Abrir Facturación",
    },
    trial_ended: {
      subject: "Su periodo gratuito ha terminado",
      heading: "Su periodo gratuito ha terminado",
      preheader: "Elija un plan para seguir escribiendo para {domain}.",
      body: "El periodo gratuito de {domain} ha terminado sin que empiece ningún plan. Elija un plan en Facturación para seguir escribiendo artículos para este sitio.",
      button: "Elegir un plan",
    },
    plan_started: {
      subject: "Bienvenido a su plan {plan}",
      heading: "Bienvenido a su plan {plan}",
      preheader: "Su plan para {domain} está activo.",
      body: "Gracias. Su primer pago se ha realizado y su plan {plan} para {domain} ya está activo.",
      next: "Todo lo incluido en su plan está disponible desde hoy.",
      button: "Abrir su sitio web",
    },
    payment_failed: {
      subject: "Su pago no se ha podido realizar",
      heading: "Su pago no se ha podido realizar",
      preheader: "Actualice su método de pago para {domain}.",
      body: "No hemos podido cobrar el pago de su plan {plan} para {domain}.",
      next: "Revise o actualice su método de pago en Facturación para que su plan continúe.",
      button: "Actualizar el pago",
    },
    cancellation_confirmed: {
      subject: "Su cancelación está confirmada",
      heading: "Su cancelación está confirmada",
      preheader: "Su plan {plan} para {domain} está cancelado.",
      paid: "Su plan {plan} para {domain} está cancelado. Conserva todo lo incluido hasta el {date} y no se le volverá a cobrar.",
      ended: "Su plan {plan} para {domain} está cancelado y ha terminado. No se le volverá a cobrar.",
      trial: "Su prueba gratuita de {domain} está cancelada: su plan no empezará y no se cobrará nada. Puede seguir usándola hasta el {date}.",
      comeBack: "Si cambia de opinión, puede volver a elegir un plan en Facturación en cualquier momento.",
      button: "Abrir Facturación",
    },
    first_article_ready: {
      subject: "Su primer artículo está listo para publicar",
      subjectPublishing: "Su primer artículo está listo",
      heading: "Su primer artículo está listo",
      preheader: "{title}, para {domain}.",
      body: "«{title}», el primer artículo para {domain}, está escrito y le espera en su panel.",
      publishing: "Se está publicando ahora en su sitio web. Puede leerlo y cambiarlo en RepGet cuando quiera.",
      review: "Léalo, cambie lo que desee y publíquelo cuando esté conforme.",
      connect: "Léalo y cambie lo que desee. Para que RepGet lo publique automáticamente, y también los siguientes, conecte su sitio web.",
      button: "Leer su artículo",
    },
    article_published: {
      subject: "Su artículo está publicado: {title}",
      heading: "Su artículo está publicado",
      preheader: "{title} ya está publicado en {domain}.",
      body: "«{title}» ya está publicado en {domain}.",
      live: "Léalo en su sitio web:",
      button: "Abrir el artículo",
    },
    article_failed: {
      subject: "No se ha podido publicar un artículo",
      heading: "No se ha podido publicar un artículo",
      preheader: "{title} no está publicado en {domain}.",
      body: "«{title}» no se ha podido publicar en {domain}, así que todavía no está en línea.",
      details: "Lo que respondió el sitio web: {error}",
      next: "Abra el artículo para ver qué ha pasado y vuelva a publicarlo.",
      button: "Ver qué ha pasado",
    },
    free_publish_hold: {
      subject: "Publique un artículo para seguir recibiendo nuevos para {domain}",
      heading: "Sus artículos esperan a ser publicados",
      preheader: "Los artículos nuevos vuelven en cuanto uno esté publicado.",
      body: "RepGet ha escrito {count} artículos para {domain} que aún no están en su web. En el plan Free, los artículos nuevos se escriben cuando uno de ellos está publicado, así que por ahora no se escribe nada nuevo.",
      how: "Publique uno de ellos en su web. RepGet revisa su web cada día y vuelve a escribir en cuanto encuentra el artículo. ¿Ya lo ha publicado? Abra el artículo en RepGet y pegue su enlace.",
      upgrade: "Los planes de pago escriben sin este límite y empiezan con una prueba gratuita de {days} días.",
      button: "Ver mis artículos",
    },
    video_views: {
      subject: "Su vídeo ha superado las {views} visualizaciones",
      heading: "{views} visualizaciones",
      preheader: "{title} en {domain} está despegando.",
      body: "Su vídeo «{title}» para {domain} ha superado las {views} visualizaciones.",
      button: "Ver los resultados",
    },
    referral_reward: {
      subject: "Ha ganado {credits} créditos",
      heading: "Ha ganado {credits} créditos",
      preheader: "Alguien a quien recomendó ha pagado su primer mes.",
      body: "Alguien a quien recomendó ha pagado su primer mes, así que se han añadido {credits} créditos a su cuenta. Gracias.",
      button: "Ver sus recomendaciones",
    },
    weekly_summary: {
      subject: "Su semana en RepGet",
      heading: "Su semana en RepGet",
      preheader: "Lo que RepGet ha hecho por usted en los últimos 7 días.",
      intro: "Esto es lo que ha pasado en los últimos 7 días:",
      articlesPublished: "Artículos publicados: {count}",
      liveArticles: "Artículos publicados en total: {count}",
      socialPosts: "Publicaciones en redes sociales: {count}",
      videosPosted: "Vídeos publicados: {count}",
      credits: "Saldo de créditos: {count}",
      button: "Abrir su panel",
    },
    winback: {
      subject: "Vuelva a RepGet: {credits} créditos extra y un {percent} % de descuento",
      heading: "Vuelva a RepGet",
      preheader: "Un {percent} % de descuento en su primer pago y {credits} créditos extra al volver a contratar un plan.",
      endedPlan: "Su plan de RepGet ha terminado.",
      endedTrial: "Su periodo gratuito de RepGet ha terminado.",
      offer: "Si desea seguir haciendo crecer su sitio web, tenemos una oferta de bienvenida para usted:",
      discount: "Un {percent} % de descuento en su primer pago al volver a contratar un plan, mensual o anual.",
      credits: "{credits} créditos extra, que se añaden en cuanto se realice ese primer pago.",
      terms: "El descuento se aplica automáticamente al pagar en Starter, Grow y Scale. Puede usarse una vez por cuenta y no se combina con otros descuentos.",
      button: "Elegir un plan",
    },
  },
  fr: {
    greeting: "Bonjour,",
    greetingNamed: "Bonjour {name},",
    signOff: "L’équipe RepGet",
    fallback: "Ou collez ce lien dans votre navigateur :",
    noteEssential: "Vous recevez cet e-mail parce qu’il concerne votre compte RepGet.",
    noteTips: "Vous recevez des conseils et des bilans parce que vous avez un compte RepGet. Les e-mails sur la facturation et sur tout problème sont toujours envoyés.",
    unsubscribe: "Ne plus recevoir les conseils et les bilans",
    welcome: {
      subject: "Bienvenue sur RepGet",
      heading: "Bienvenue sur RepGet",
      preheader: "Votre compte est prêt.",
      intro: "Votre compte RepGet est prêt. RepGet planifie, rédige et publie des articles qui amènent des visiteurs sur votre site depuis Google et la recherche par IA.",
      next: "L’étape suivante consiste à ajouter votre site. Cela prend quelques minutes, puis RepGet vous suggère quoi écrire en premier.",
      nextInvited: "Les sites partagés avec vous se trouvent sur votre tableau de bord.",
      button: "Ouvrir RepGet",
    },
    setup_reminder: {
      subject: "Votre site n’est pas encore ajouté",
      heading: "Ajoutez votre site pour commencer",
      preheader: "Cela prend quelques minutes.",
      body: "Vous avez créé votre compte RepGet il y a peu, mais aucun site n’a encore été ajouté. Ajoutez-le maintenant : RepGet l’analyse et planifie vos premiers articles.",
      button: "Ajouter votre site",
    },
    confirm_reminder: {
      subject: "Confirmez votre e-mail pour que RepGet commence à écrire pour {domain}",
      heading: "Plus qu'une étape : confirmez votre e-mail",
      preheader: "Votre premier article suit en 10 minutes environ.",
      body: "Vous avez ajouté {domain} à RepGet, mais votre adresse e-mail n'est pas encore confirmée : rien n'a donc encore été écrit pour ce site. Connectez-vous et confirmez votre adresse : RepGet planifie alors votre contenu et écrit votre premier article, généralement en 10 minutes environ.",
      code: "Une fois connecté, appuyez sur le bouton pour recevoir un code à 6 chiffres par e-mail, puis saisissez-le sur la page. Pas d'e-mail ? Vérifiez vos spams, ou demandez un nouveau code sur la même page.",
      last: "C'est le dernier rappel à ce sujet.",
      button: "Confirmer mon e-mail",
    },
    trial_started: {
      subject: "Votre essai gratuit a commencé",
      heading: "Votre essai gratuit a commencé",
      preheader: "{days} jours avec le service complet de votre forfait pour {domain}.",
      intro: "Votre essai gratuit pour {domain} a commencé : pendant {days} jours, vous profitez du service complet et normal de votre forfait.",
      card: "Votre forfait {plan} démarre, et est facturé pour la première fois, le {date}.",
      paypal: "Votre forfait {plan} démarre, et est facturé pour la première fois, le {date}. Vous pouvez le démarrer plus tôt dans Facturation.",
      cancel: "Si vous annulez dans Facturation avant cette date, vous ne payez rien.",
      button: "Rédiger votre premier article",
    },
    trial_progress: {
      subject: "Croisons les doigts ! {domain} a commencé son parcours avec RepGet",
      heading: "Votre parcours avec RepGet a commencé",
      preheader: "Les premières nouvelles et statistiques de {domain}.",
      intro: "Croisons les doigts ! {domain} a commencé son parcours avec RepGet. Nous vous communiquerons ici ses nouvelles et ses statistiques.",
      statsIntro: "Jusqu’à présent, pendant l’essai gratuit :",
      articlesWritten: "Articles rédigés : {count}",
      articlesLive: "Articles en ligne sur votre site : {count}",
      topicsPlanned: "Sujets planifiés : {count}",
      noStats: "RepGet prépare en ce moment les premiers articles. Vous les verrez ici dès qu’ils seront rédigés.",
      button: "Ouvrir votre site",
    },
    trial_ending: {
      subject: "Votre essai gratuit se termine demain : continuez à grandir avec RepGet",
      heading: "Continuez à grandir avec RepGet",
      preheader: "Votre forfait {plan} pour {domain} démarre le {date}.",
      body: "L’essai gratuit de {domain} se termine le {date}. Votre forfait {plan} démarre alors et le premier paiement est prélevé.",
      growth: "Continuez à grandir avec RepGet. Avec votre forfait :",
      blogPost: "Nous publions et diffusons un excellent article de blog sur votre entreprise.",
      social: "Nous vous mentionnons sur les réseaux sociaux de RepGet pour donner de la visibilité à votre marque.",
      backlink: "Vous pouvez obtenir des liens depuis des sites web pertinents du réseau partenaire de RepGet.",
      cancel: "Pour changer de forfait ou annuler, ouvrez Facturation avant cette date.",
      button: "Ouvrir Facturation",
    },
    trial_ended: {
      subject: "Votre période gratuite est terminée",
      heading: "Votre période gratuite est terminée",
      preheader: "Choisissez un forfait pour continuer à écrire pour {domain}.",
      body: "La période gratuite de {domain} est terminée sans qu’aucun forfait n’ait démarré. Choisissez un forfait dans Facturation pour continuer à rédiger des articles pour ce site.",
      button: "Choisir un forfait",
    },
    plan_started: {
      subject: "Bienvenue dans votre forfait {plan}",
      heading: "Bienvenue dans votre forfait {plan}",
      preheader: "Votre forfait pour {domain} est actif.",
      body: "Merci. Votre premier paiement a été effectué et votre forfait {plan} pour {domain} est désormais actif.",
      next: "Tout ce que comprend votre forfait est disponible dès aujourd’hui.",
      button: "Ouvrir votre site",
    },
    payment_failed: {
      subject: "Votre paiement n’a pas abouti",
      heading: "Votre paiement n’a pas abouti",
      preheader: "Veuillez mettre à jour votre moyen de paiement pour {domain}.",
      body: "Nous n’avons pas pu prélever le paiement de votre forfait {plan} pour {domain}.",
      next: "Veuillez vérifier ou mettre à jour votre moyen de paiement dans Facturation pour que votre forfait continue.",
      button: "Mettre à jour le paiement",
    },
    cancellation_confirmed: {
      subject: "Votre résiliation est confirmée",
      heading: "Votre résiliation est confirmée",
      preheader: "Votre forfait {plan} pour {domain} est résilié.",
      paid: "Votre forfait {plan} pour {domain} est résilié. Vous gardez tout ce qu’il comprend jusqu’au {date}, et vous ne serez plus facturé.",
      ended: "Votre forfait {plan} pour {domain} est résilié et a pris fin. Vous ne serez plus facturé.",
      trial: "Votre essai gratuit pour {domain} est annulé : votre forfait ne démarrera pas et rien ne sera facturé. Vous pouvez continuer à l’utiliser jusqu’au {date}.",
      comeBack: "Si vous changez d’avis, vous pouvez à tout moment choisir à nouveau un forfait dans Facturation.",
      button: "Ouvrir Facturation",
    },
    first_article_ready: {
      subject: "Votre premier article est prêt à être publié",
      subjectPublishing: "Votre premier article est prêt",
      heading: "Votre premier article est prêt",
      preheader: "{title}, pour {domain}.",
      body: "« {title} », le premier article pour {domain}, est rédigé et vous attend dans votre tableau de bord.",
      publishing: "Il est en cours de publication sur votre site. Vous pouvez le lire et le modifier dans RepGet à tout moment.",
      review: "Lisez-le, modifiez ce que vous souhaitez et publiez-le quand il vous convient.",
      connect: "Lisez-le et modifiez ce que vous souhaitez. Pour que RepGet le publie automatiquement, ainsi que les suivants, connectez votre site.",
      button: "Lire votre article",
    },
    article_published: {
      subject: "Votre article est en ligne : {title}",
      heading: "Votre article est en ligne",
      preheader: "{title} est maintenant en ligne sur {domain}.",
      body: "« {title} » est maintenant en ligne sur {domain}.",
      live: "Lisez-le sur votre site :",
      button: "Ouvrir l’article",
    },
    article_failed: {
      subject: "Un article n’a pas pu être publié",
      heading: "Un article n’a pas pu être publié",
      preheader: "{title} n’est pas en ligne sur {domain}.",
      body: "« {title} » n’a pas pu être publié sur {domain} : il n’est donc pas encore en ligne.",
      details: "Réponse du site : {error}",
      next: "Ouvrez l’article pour voir ce qui s’est passé et publiez-le à nouveau.",
      button: "Voir ce qui s’est passé",
    },
    free_publish_hold: {
      subject: "Publiez un article pour continuer à en recevoir pour {domain}",
      heading: "Vos articles attendent d'être publiés",
      preheader: "Les nouveaux articles reprennent dès que l'un d'eux est en ligne.",
      body: "RepGet a écrit {count} articles pour {domain} qui ne sont pas encore sur votre site. Avec le plan Free, de nouveaux articles sont écrits dès que l'un d'eux est publié : rien de nouveau n'est donc écrit pour l'instant.",
      how: "Publiez l'un d'eux sur votre site. RepGet vérifie votre site chaque jour et reprend l'écriture dès qu'il trouve l'article. Déjà publié ? Ouvrez l'article dans RepGet et collez son lien.",
      upgrade: "Les plans payants écrivent sans cette limite et commencent par un essai gratuit de {days} jours.",
      button: "Voir mes articles",
    },
    video_views: {
      subject: "Votre vidéo a dépassé {views} vues",
      heading: "{views} vues",
      preheader: "{title} sur {domain} décolle.",
      body: "Votre vidéo « {title} » pour {domain} a dépassé {views} vues.",
      button: "Voir les résultats",
    },
    referral_reward: {
      subject: "Vous avez gagné {credits} crédits",
      heading: "Vous avez gagné {credits} crédits",
      preheader: "Une personne que vous avez parrainée a payé son premier mois.",
      body: "Une personne que vous avez parrainée a payé son premier mois : {credits} crédits ont donc été ajoutés à votre compte. Merci.",
      button: "Voir vos parrainages",
    },
    weekly_summary: {
      subject: "Votre semaine sur RepGet",
      heading: "Votre semaine sur RepGet",
      preheader: "Ce que RepGet a fait pour vous ces 7 derniers jours.",
      intro: "Voici ce qui s’est passé ces 7 derniers jours :",
      articlesPublished: "Articles publiés : {count}",
      liveArticles: "Articles en ligne au total : {count}",
      socialPosts: "Publications sur les réseaux sociaux : {count}",
      videosPosted: "Vidéos publiées : {count}",
      credits: "Solde de crédits : {count}",
      button: "Ouvrir votre tableau de bord",
    },
    winback: {
      subject: "Revenez sur RepGet : {credits} crédits offerts et {percent} % de réduction",
      heading: "Revenez sur RepGet",
      preheader: "{percent} % de réduction sur votre premier paiement et {credits} crédits offerts en reprenant un forfait.",
      endedPlan: "Votre forfait RepGet a pris fin.",
      endedTrial: "Votre période gratuite RepGet a pris fin.",
      offer: "Si vous souhaitez continuer à développer votre site, voici une offre de bienvenue pour votre retour :",
      discount: "{percent} % de réduction sur votre premier paiement en reprenant un forfait, mensuel ou annuel.",
      credits: "{credits} crédits offerts, ajoutés dès que ce premier paiement est effectué.",
      terms: "La réduction est appliquée automatiquement au paiement sur Starter, Grow et Scale. Elle est utilisable une fois par compte et ne se cumule pas avec d’autres réductions.",
      button: "Choisir un forfait",
    },
  },
  it: {
    greeting: "Buongiorno,",
    greetingNamed: "Buongiorno {name},",
    signOff: "Il team di RepGet",
    fallback: "Oppure incolli questo link nel Suo browser:",
    noteEssential: "Riceve questa email perché riguarda il Suo account RepGet.",
    noteTips: "Riceve consigli e resoconti perché ha un account RepGet. Le email sulla fatturazione e su qualsiasi problema vengono sempre inviate.",
    unsubscribe: "Non ricevere più consigli e resoconti",
    welcome: {
      subject: "Benvenuto in RepGet",
      heading: "Benvenuto in RepGet",
      preheader: "Il Suo account è pronto.",
      intro: "Il Suo account RepGet è pronto. RepGet pianifica, scrive e pubblica articoli che portano visitatori al Suo sito da Google e dalla ricerca con l’IA.",
      next: "Il prossimo passo è aggiungere il Suo sito. Bastano pochi minuti, poi RepGet Le suggerisce cosa scrivere per primo.",
      nextInvited: "I siti condivisi con Lei si trovano nella Sua dashboard.",
      button: "Apri RepGet",
    },
    setup_reminder: {
      subject: "Il Suo sito non è ancora stato aggiunto",
      heading: "Aggiunga il Suo sito per iniziare",
      preheader: "Bastano pochi minuti.",
      body: "Ha creato il Suo account RepGet poco fa, ma non ha ancora aggiunto nessun sito. Lo aggiunga ora: RepGet lo analizza e pianifica i Suoi primi articoli.",
      button: "Aggiungi il Suo sito",
    },
    confirm_reminder: {
      subject: "Conferma la tua email perché RepGet inizi a scrivere per {domain}",
      heading: "Manca un passo: conferma la tua email",
      preheader: "Il tuo primo articolo arriva in circa 10 minuti.",
      body: "Hai aggiunto {domain} a RepGet, ma il tuo indirizzo email non è ancora confermato, quindi non è stato scritto ancora nulla. Accedi e conferma il tuo indirizzo: RepGet pianifica i tuoi contenuti e scrive il tuo primo articolo, di solito in circa 10 minuti.",
      code: "Dopo l'accesso, premi il pulsante per ricevere un codice di 6 cifre via email e inseriscilo nella pagina. Nessuna email? Controlla la cartella spam, oppure chiedi un nuovo codice nella stessa pagina.",
      last: "Questo è l'ultimo promemoria.",
      button: "Conferma la mia email",
    },
    trial_started: {
      subject: "La Sua prova gratuita è iniziata",
      heading: "La Sua prova gratuita è iniziata",
      preheader: "{days} giorni con il servizio completo del Suo piano per {domain}.",
      intro: "La Sua prova gratuita per {domain} è iniziata: per {days} giorni ha il servizio completo e normale del Suo piano.",
      card: "Il Suo piano {plan} inizia, e viene addebitato per la prima volta, il {date}.",
      paypal: "Il Suo piano {plan} inizia, e viene addebitato per la prima volta, il {date}. Può avviarlo prima in Fatturazione.",
      cancel: "Se annulla in Fatturazione prima di quella data, non paga nulla.",
      button: "Scrivi il primo articolo",
    },
    trial_progress: {
      subject: "Incrociamo le dita! {domain} ha iniziato il suo percorso con RepGet",
      heading: "Il Suo percorso con RepGet è iniziato",
      preheader: "I primi aggiornamenti e le prime statistiche di {domain}.",
      intro: "Incrociamo le dita! {domain} ha iniziato il suo percorso con RepGet. Qui Le condivideremo i suoi aggiornamenti e le sue statistiche.",
      statsIntro: "Finora, durante la prova gratuita:",
      articlesWritten: "Articoli scritti: {count}",
      articlesLive: "Articoli online sul Suo sito web: {count}",
      topicsPlanned: "Argomenti pianificati: {count}",
      noStats: "RepGet sta preparando ora i primi articoli. Li vedrà qui non appena saranno scritti.",
      button: "Apri il Suo sito",
    },
    trial_ending: {
      subject: "La Sua prova gratuita termina domani: continui a crescere con RepGet",
      heading: "Continui a crescere con RepGet",
      preheader: "Il Suo piano {plan} per {domain} inizia il {date}.",
      body: "La prova gratuita di {domain} termina il {date}. Poi inizia il Suo piano {plan} e viene addebitato il primo pagamento.",
      growth: "Continui a crescere con RepGet. Con il Suo piano:",
      blogPost: "Pubblichiamo e condividiamo un ottimo articolo di blog sulla Sua attività.",
      social: "La menzioniamo sui canali social di RepGet per dare slancio al Suo marchio.",
      backlink: "Può ottenere link da siti web pertinenti della rete partner di RepGet.",
      cancel: "Per cambiare piano o annullare, apra Fatturazione prima di quella data.",
      button: "Apri Fatturazione",
    },
    trial_ended: {
      subject: "Il Suo periodo gratuito è terminato",
      heading: "Il Suo periodo gratuito è terminato",
      preheader: "Scelga un piano per continuare a scrivere per {domain}.",
      body: "Il periodo gratuito di {domain} è terminato senza che sia iniziato un piano. Scelga un piano in Fatturazione per continuare a scrivere articoli per questo sito.",
      button: "Scegli un piano",
    },
    plan_started: {
      subject: "Benvenuto nel Suo piano {plan}",
      heading: "Benvenuto nel Suo piano {plan}",
      preheader: "Il Suo piano per {domain} è attivo.",
      body: "Grazie. Il Suo primo pagamento è andato a buon fine e il Suo piano {plan} per {domain} è ora attivo.",
      next: "Tutto ciò che è incluso nel Suo piano è disponibile da oggi.",
      button: "Apri il Suo sito",
    },
    payment_failed: {
      subject: "Il Suo pagamento non è andato a buon fine",
      heading: "Il Suo pagamento non è andato a buon fine",
      preheader: "Aggiorni il Suo metodo di pagamento per {domain}.",
      body: "Non siamo riusciti a riscuotere il pagamento del Suo piano {plan} per {domain}.",
      next: "Controlli o aggiorni il Suo metodo di pagamento in Fatturazione, così il Suo piano continua.",
      button: "Aggiorna il pagamento",
    },
    cancellation_confirmed: {
      subject: "La Sua disdetta è confermata",
      heading: "La Sua disdetta è confermata",
      preheader: "Il Suo piano {plan} per {domain} è disdetto.",
      paid: "Il Suo piano {plan} per {domain} è disdetto. Mantiene tutto ciò che include fino al {date} e non Le verrà addebitato altro.",
      ended: "Il Suo piano {plan} per {domain} è disdetto ed è terminato. Non Le verrà addebitato altro.",
      trial: "La Sua prova gratuita per {domain} è annullata: il piano non inizierà e non verrà addebitato nulla. Può continuare a usarla fino al {date}.",
      comeBack: "Se cambia idea, può scegliere di nuovo un piano in Fatturazione in qualsiasi momento.",
      button: "Apri Fatturazione",
    },
    first_article_ready: {
      subject: "Il Suo primo articolo è pronto per la pubblicazione",
      subjectPublishing: "Il Suo primo articolo è pronto",
      heading: "Il Suo primo articolo è pronto",
      preheader: "{title}, per {domain}.",
      body: "«{title}», il primo articolo per {domain}, è scritto e La aspetta nella Sua dashboard.",
      publishing: "È in corso di pubblicazione sul Suo sito. Può leggerlo e modificarlo in RepGet in qualsiasi momento.",
      review: "Lo legga, modifichi ciò che desidera e lo pubblichi quando Le va bene.",
      connect: "Lo legga e modifichi ciò che desidera. Perché RepGet lo pubblichi automaticamente, insieme ai prossimi, colleghi il Suo sito.",
      button: "Leggi il Suo articolo",
    },
    article_published: {
      subject: "Il Suo articolo è online: {title}",
      heading: "Il Suo articolo è online",
      preheader: "{title} è ora online su {domain}.",
      body: "«{title}» è ora online su {domain}.",
      live: "Lo legga sul Suo sito:",
      button: "Apri l’articolo",
    },
    article_failed: {
      subject: "Non è stato possibile pubblicare un articolo",
      heading: "Non è stato possibile pubblicare un articolo",
      preheader: "{title} non è online su {domain}.",
      body: "Non è stato possibile pubblicare «{title}» su {domain}, quindi non è ancora online.",
      details: "La risposta del sito: {error}",
      next: "Apra l’articolo per vedere cosa è successo e lo pubblichi di nuovo.",
      button: "Vedi cosa è successo",
    },
    free_publish_hold: {
      subject: "Pubblichi un articolo per continuare a riceverne di nuovi per {domain}",
      heading: "I suoi articoli aspettano di essere pubblicati",
      preheader: "I nuovi articoli ripartono appena uno è online.",
      body: "RepGet ha scritto {count} articoli per {domain} che non sono ancora sul suo sito. Con il piano Free, i nuovi articoli vengono scritti quando uno di questi è pubblicato, quindi per ora non viene scritto nulla di nuovo.",
      how: "Pubblichi uno di questi sul suo sito. RepGet controlla il suo sito ogni giorno e riprende a scrivere appena trova l'articolo. L'ha già pubblicato? Apra l'articolo in RepGet e incolli il link.",
      upgrade: "I piani a pagamento scrivono senza questo limite e iniziano con una prova gratuita di {days} giorni.",
      button: "Vedi i miei articoli",
    },
    video_views: {
      subject: "Il Suo video ha superato {views} visualizzazioni",
      heading: "{views} visualizzazioni",
      preheader: "{title} su {domain} sta decollando.",
      body: "Il Suo video «{title}» per {domain} ha superato {views} visualizzazioni.",
      button: "Vedi i risultati",
    },
    referral_reward: {
      subject: "Ha guadagnato {credits} crediti",
      heading: "Ha guadagnato {credits} crediti",
      preheader: "Una persona che ha invitato ha pagato il primo mese.",
      body: "Una persona che ha invitato ha pagato il primo mese, quindi sono stati aggiunti {credits} crediti al Suo account. Grazie.",
      button: "Vedi i Suoi inviti",
    },
    weekly_summary: {
      subject: "La Sua settimana su RepGet",
      heading: "La Sua settimana su RepGet",
      preheader: "Cosa ha fatto RepGet per Lei negli ultimi 7 giorni.",
      intro: "Ecco cosa è successo negli ultimi 7 giorni:",
      articlesPublished: "Articoli pubblicati: {count}",
      liveArticles: "Articoli online in totale: {count}",
      socialPosts: "Post pubblicati sui social: {count}",
      videosPosted: "Video pubblicati: {count}",
      credits: "Saldo crediti: {count}",
      button: "Apri la Sua dashboard",
    },
    winback: {
      subject: "Torni su RepGet: {credits} crediti extra e il {percent}% di sconto",
      heading: "Torni su RepGet",
      preheader: "Il {percent}% di sconto sul primo pagamento e {credits} crediti extra se riattiva un piano.",
      endedPlan: "Il Suo piano RepGet è terminato.",
      endedTrial: "Il Suo periodo gratuito RepGet è terminato.",
      offer: "Se desidera continuare a far crescere il Suo sito web, ecco un’offerta di bentornato per Lei:",
      discount: "Il {percent}% di sconto sul primo pagamento quando riattiva un piano, mensile o annuale.",
      credits: "{credits} crediti extra, aggiunti non appena quel primo pagamento va a buon fine.",
      terms: "Lo sconto viene applicato automaticamente al pagamento su Starter, Grow e Scale. È utilizzabile una volta per account e non si cumula con altri sconti.",
      button: "Scegli un piano",
    },
  },
  de: {
    greeting: "Guten Tag,",
    greetingNamed: "Guten Tag {name},",
    signOff: "Ihr RepGet-Team",
    fallback: "Oder fügen Sie diesen Link in Ihren Browser ein:",
    noteEssential: "Sie erhalten diese E-Mail, weil sie Ihr RepGet-Konto betrifft.",
    noteTips: "Sie erhalten Tipps und Berichte, weil Sie ein RepGet-Konto haben. E-Mails zur Abrechnung und zu Problemen werden immer gesendet.",
    unsubscribe: "Tipps und Berichte abbestellen",
    welcome: {
      subject: "Willkommen bei RepGet",
      heading: "Willkommen bei RepGet",
      preheader: "Ihr Konto ist bereit.",
      intro: "Ihr RepGet-Konto ist bereit. RepGet plant, schreibt und veröffentlicht Artikel, die Ihrer Website Besucher aus Google und der KI-Suche bringen.",
      next: "Im nächsten Schritt fügen Sie Ihre Website hinzu. Das dauert nur wenige Minuten, danach schlägt RepGet vor, was Sie zuerst schreiben.",
      nextInvited: "Die Websites, die mit Ihnen geteilt wurden, finden Sie in Ihrem Dashboard.",
      button: "RepGet öffnen",
    },
    setup_reminder: {
      subject: "Ihre Website ist noch nicht hinzugefügt",
      heading: "Fügen Sie Ihre Website hinzu",
      preheader: "Das dauert nur wenige Minuten.",
      body: "Sie haben Ihr RepGet-Konto vor Kurzem erstellt, aber noch keine Website hinzugefügt. Fügen Sie sie jetzt hinzu: RepGet prüft sie und plant Ihre ersten Artikel.",
      button: "Website hinzufügen",
    },
    confirm_reminder: {
      subject: "Bestätigen Sie Ihre E-Mail, damit RepGet für {domain} schreiben kann",
      heading: "Nur noch ein Schritt: Bestätigen Sie Ihre E-Mail",
      preheader: "Ihr erster Artikel folgt in etwa 10 Minuten.",
      body: "Sie haben {domain} zu RepGet hinzugefügt, aber Ihre E-Mail-Adresse ist noch nicht bestätigt. Deshalb wurde noch nichts dafür geschrieben. Melden Sie sich an und bestätigen Sie Ihre Adresse: RepGet plant dann Ihre Inhalte und schreibt Ihren ersten Artikel, meist innerhalb von etwa 10 Minuten.",
      code: "Nach der Anmeldung drücken Sie die Schaltfläche, um einen 6-stelligen Code per E-Mail zu erhalten, und geben ihn auf der Seite ein. Keine E-Mail? Sehen Sie im Spam-Ordner nach oder fordern Sie auf derselben Seite einen neuen Code an.",
      last: "Dies ist die letzte Erinnerung dazu.",
      button: "E-Mail bestätigen",
    },
    trial_started: {
      subject: "Ihre kostenlose Testphase hat begonnen",
      heading: "Ihre kostenlose Testphase hat begonnen",
      preheader: "{days} Tage mit dem vollen Service Ihres Tarifs für {domain}.",
      intro: "Ihre kostenlose Testphase für {domain} hat begonnen: {days} Tage lang erhalten Sie den vollen, normalen Service Ihres Tarifs.",
      card: "Ihr Tarif {plan} beginnt und wird zum ersten Mal abgerechnet am {date}.",
      paypal: "Ihr Tarif {plan} beginnt und wird zum ersten Mal abgerechnet am {date}. Sie können ihn unter Abrechnung früher starten.",
      cancel: "Wenn Sie vorher unter Abrechnung kündigen, zahlen Sie nichts.",
      button: "Ersten Artikel schreiben",
    },
    trial_progress: {
      subject: "Daumen drücken! {domain} hat seine Reise mit RepGet begonnen",
      heading: "Ihre Reise mit RepGet hat begonnen",
      preheader: "Die ersten Neuigkeiten und Zahlen zu {domain}.",
      intro: "Daumen drücken! {domain} hat seine Reise mit RepGet begonnen. Hier teilen wir Ihnen die Neuigkeiten und Zahlen dazu mit.",
      statsIntro: "Bisher, in der kostenlosen Testphase:",
      articlesWritten: "Geschriebene Artikel: {count}",
      articlesLive: "Artikel online auf Ihrer Website: {count}",
      topicsPlanned: "Geplante Themen: {count}",
      noStats: "RepGet bereitet gerade die ersten Artikel vor. Sie sehen sie hier, sobald sie geschrieben sind.",
      button: "Website öffnen",
    },
    trial_ending: {
      subject: "Ihre kostenlose Testphase endet morgen: Wachsen Sie weiter mit RepGet",
      heading: "Wachsen Sie weiter mit RepGet",
      preheader: "Ihr Tarif {plan} für {domain} beginnt am {date}.",
      body: "Die kostenlose Testphase für {domain} endet am {date}. Danach beginnt Ihr Tarif {plan} und die erste Zahlung wird eingezogen.",
      growth: "Wachsen Sie weiter mit RepGet. Mit Ihrem Tarif:",
      blogPost: "Wir veröffentlichen und teilen einen starken Blogartikel über Ihr Unternehmen.",
      social: "Wir erwähnen Sie auf den Social-Media-Kanälen von RepGet, um Ihre Marke zu stärken.",
      backlink: "Sie können Links von passenden Websites im Partnernetzwerk von RepGet erhalten.",
      cancel: "Um den Tarif zu wechseln oder zu kündigen, öffnen Sie vorher die Abrechnung.",
      button: "Abrechnung öffnen",
    },
    trial_ended: {
      subject: "Ihr kostenloser Zeitraum ist beendet",
      heading: "Ihr kostenloser Zeitraum ist beendet",
      preheader: "Wählen Sie einen Tarif, um weiter für {domain} zu schreiben.",
      body: "Der kostenlose Zeitraum für {domain} ist beendet, ohne dass ein Tarif begonnen hat. Wählen Sie unter Abrechnung einen Tarif, um weiter Artikel für diese Website zu schreiben.",
      button: "Tarif wählen",
    },
    plan_started: {
      subject: "Willkommen in Ihrem Tarif {plan}",
      heading: "Willkommen in Ihrem Tarif {plan}",
      preheader: "Ihr Tarif für {domain} ist aktiv.",
      body: "Vielen Dank. Ihre erste Zahlung ist eingegangen und Ihr Tarif {plan} für {domain} ist jetzt aktiv.",
      next: "Alles, was Ihr Tarif enthält, steht Ihnen ab heute zur Verfügung.",
      button: "Website öffnen",
    },
    payment_failed: {
      subject: "Ihre Zahlung ist fehlgeschlagen",
      heading: "Ihre Zahlung ist fehlgeschlagen",
      preheader: "Bitte aktualisieren Sie Ihre Zahlungsmethode für {domain}.",
      body: "Wir konnten die Zahlung für Ihren Tarif {plan} für {domain} nicht einziehen.",
      next: "Bitte prüfen oder aktualisieren Sie Ihre Zahlungsmethode unter Abrechnung, damit Ihr Tarif weiterläuft.",
      button: "Zahlung aktualisieren",
    },
    cancellation_confirmed: {
      subject: "Ihre Kündigung ist bestätigt",
      heading: "Ihre Kündigung ist bestätigt",
      preheader: "Ihr Tarif {plan} für {domain} ist gekündigt.",
      paid: "Ihr Tarif {plan} für {domain} ist gekündigt. Sie behalten alle Leistungen bis zum {date}, und es wird nichts mehr abgerechnet.",
      ended: "Ihr Tarif {plan} für {domain} ist gekündigt und beendet. Es wird nichts mehr abgerechnet.",
      trial: "Ihre kostenlose Testphase für {domain} ist gekündigt: Ihr Tarif beginnt nicht und es wird nichts abgerechnet. Sie können sie bis zum {date} weiter nutzen.",
      comeBack: "Wenn Sie es sich anders überlegen, können Sie jederzeit unter Abrechnung wieder einen Tarif wählen.",
      button: "Abrechnung öffnen",
    },
    first_article_ready: {
      subject: "Ihr erster Artikel ist bereit zur Veröffentlichung",
      subjectPublishing: "Ihr erster Artikel ist fertig",
      heading: "Ihr erster Artikel ist fertig",
      preheader: "{title}, für {domain}.",
      body: "„{title}“, der erste Artikel für {domain}, ist geschrieben und wartet in Ihrem Dashboard auf Sie.",
      publishing: "Er wird gerade auf Ihrer Website veröffentlicht. Sie können ihn jederzeit in RepGet lesen und ändern.",
      review: "Lesen Sie ihn, ändern Sie, was Sie möchten, und veröffentlichen Sie ihn, wenn er Ihnen gefällt.",
      connect: "Lesen Sie ihn und ändern Sie, was Sie möchten. Damit RepGet ihn und die nächsten automatisch veröffentlicht, verbinden Sie Ihre Website.",
      button: "Artikel lesen",
    },
    article_published: {
      subject: "Ihr Artikel ist online: {title}",
      heading: "Ihr Artikel ist online",
      preheader: "{title} ist jetzt auf {domain} online.",
      body: "„{title}“ ist jetzt auf {domain} online.",
      live: "Lesen Sie ihn auf Ihrer Website:",
      button: "Artikel öffnen",
    },
    article_failed: {
      subject: "Ein Artikel konnte nicht veröffentlicht werden",
      heading: "Ein Artikel konnte nicht veröffentlicht werden",
      preheader: "{title} ist auf {domain} nicht online.",
      body: "„{title}“ konnte nicht auf {domain} veröffentlicht werden und ist daher noch nicht online.",
      details: "Antwort der Website: {error}",
      next: "Öffnen Sie den Artikel, um zu sehen, was passiert ist, und veröffentlichen Sie ihn erneut.",
      button: "Details ansehen",
    },
    free_publish_hold: {
      subject: "Veröffentlichen Sie einen Artikel, um weiter neue für {domain} zu erhalten",
      heading: "Ihre Artikel warten auf die Veröffentlichung",
      preheader: "Neue Artikel kommen wieder, sobald einer live ist.",
      body: "RepGet hat {count} Artikel für {domain} geschrieben, die noch nicht auf Ihrer Website sind. Im Free-Plan werden neue Artikel geschrieben, sobald einer davon veröffentlicht ist. Deshalb wird gerade nichts Neues geschrieben.",
      how: "Veröffentlichen Sie einen davon auf Ihrer Website. RepGet prüft Ihre Website jeden Tag und schreibt weiter, sobald es den Artikel findet. Schon veröffentlicht? Öffnen Sie den Artikel in RepGet und fügen Sie den Link ein.",
      upgrade: "Bezahlte Pläne schreiben ohne diese Grenze und beginnen mit einer {days}-tägigen kostenlosen Testphase.",
      button: "Meine Artikel ansehen",
    },
    video_views: {
      subject: "Ihr Video hat {views} Aufrufe überschritten",
      heading: "{views} Aufrufe",
      preheader: "{title} auf {domain} hebt ab.",
      body: "Ihr Video „{title}“ für {domain} hat {views} Aufrufe überschritten.",
      button: "Ergebnisse ansehen",
    },
    referral_reward: {
      subject: "Sie haben {credits} Credits verdient",
      heading: "Sie haben {credits} Credits verdient",
      preheader: "Eine von Ihnen empfohlene Person hat ihren ersten Monat bezahlt.",
      body: "Eine von Ihnen empfohlene Person hat ihren ersten Monat bezahlt, daher wurden Ihrem Konto {credits} Credits gutgeschrieben. Vielen Dank.",
      button: "Empfehlungen ansehen",
    },
    weekly_summary: {
      subject: "Ihre Woche bei RepGet",
      heading: "Ihre Woche bei RepGet",
      preheader: "Was RepGet in den letzten 7 Tagen für Sie getan hat.",
      intro: "Das ist in den letzten 7 Tagen passiert:",
      articlesPublished: "Veröffentlichte Artikel: {count}",
      liveArticles: "Artikel online insgesamt: {count}",
      socialPosts: "Veröffentlichte Social-Media-Beiträge: {count}",
      videosPosted: "Veröffentlichte Videos: {count}",
      credits: "Credit-Guthaben: {count}",
      button: "Dashboard öffnen",
    },
    winback: {
      subject: "Kommen Sie zurück zu RepGet: {credits} zusätzliche Credits und {percent} % Rabatt",
      heading: "Kommen Sie zurück zu RepGet",
      preheader: "{percent} % Rabatt auf Ihre erste Zahlung und {credits} zusätzliche Credits, wenn Sie wieder einen Tarif starten.",
      endedPlan: "Ihr RepGet-Tarif ist beendet.",
      endedTrial: "Ihr kostenloser Zeitraum bei RepGet ist beendet.",
      offer: "Wenn Sie Ihre Website weiter wachsen lassen möchten, haben wir ein Angebot für Ihre Rückkehr:",
      discount: "{percent} % Rabatt auf Ihre erste Zahlung, wenn Sie wieder einen Tarif starten, monatlich oder jährlich.",
      credits: "{credits} zusätzliche Credits, gutgeschrieben, sobald diese erste Zahlung eingegangen ist.",
      terms: "Der Rabatt wird beim Bezahlen für Starter, Grow und Scale automatisch angewendet. Er gilt einmal pro Konto und ist nicht mit anderen Rabatten kombinierbar.",
      button: "Tarif wählen",
    },
  },
  ro: {
    greeting: "Bună ziua,",
    greetingNamed: "Bună ziua, {name},",
    signOff: "Echipa RepGet",
    fallback: "Sau lipiți acest link în browser:",
    noteEssential: "Primiți acest e-mail pentru că se referă la contul dumneavoastră RepGet.",
    noteTips: "Primiți sfaturi și rapoarte pentru că aveți un cont RepGet. E-mailurile despre facturare și orice problemă sunt trimise întotdeauna.",
    unsubscribe: "Dezabonați-vă de la sfaturi și rapoarte",
    welcome: {
      subject: "Bun venit la RepGet",
      heading: "Bun venit la RepGet",
      preheader: "Contul dumneavoastră este gata.",
      intro: "Contul dumneavoastră RepGet este gata. RepGet planifică, scrie și publică articole care aduc vizitatori pe site-ul dumneavoastră din Google și din căutarea cu AI.",
      next: "Următorul pas este să adăugați site-ul. Durează câteva minute, iar apoi RepGet vă sugerează despre ce să scrieți mai întâi.",
      nextInvited: "Site-urile partajate cu dumneavoastră se află în panoul de control.",
      button: "Deschideți RepGet",
    },
    setup_reminder: {
      subject: "Site-ul dumneavoastră nu este adăugat încă",
      heading: "Adăugați site-ul pentru a începe",
      preheader: "Durează doar câteva minute.",
      body: "Ați creat contul RepGet de puțin timp, dar încă nu ați adăugat niciun site. Adăugați-l acum: RepGet îl analizează și vă planifică primele articole.",
      button: "Adăugați site-ul",
    },
    confirm_reminder: {
      subject: "Confirmă emailul ca RepGet să înceapă să scrie pentru {domain}",
      heading: "Mai e un pas: confirmă-ți emailul",
      preheader: "Primul tău articol urmează în aproximativ 10 minute.",
      body: "Ai adăugat {domain} în RepGet, dar adresa ta de email nu este încă confirmată, așa că încă nu s-a scris nimic pentru site. Autentifică-te și confirmă adresa: RepGet îți planifică apoi conținutul și scrie primul articol, de obicei în aproximativ 10 minute.",
      code: "După autentificare, apasă butonul ca să primești pe email un cod de 6 cifre și introdu-l pe pagină. Nu ai primit emailul? Verifică folderul spam sau cere un cod nou pe aceeași pagină.",
      last: "Acesta este ultimul memento despre acest lucru.",
      button: "Confirmă emailul",
    },
    trial_started: {
      subject: "Perioada de probă gratuită a început",
      heading: "Perioada de probă gratuită a început",
      preheader: "{days} zile cu serviciul complet al planului dumneavoastră pentru {domain}.",
      intro: "Perioada de probă gratuită pentru {domain} a început: timp de {days} zile beneficiați de serviciul complet și normal al planului dumneavoastră.",
      card: "Planul {plan} începe, iar prima plată se efectuează, pe {date}.",
      paypal: "Planul {plan} începe, iar prima plată se efectuează, pe {date}. Îl puteți porni mai devreme din Facturare.",
      cancel: "Dacă anulați din Facturare înainte de această dată, nu plătiți nimic.",
      button: "Scrieți primul articol",
    },
    trial_progress: {
      subject: "Țineți-ne pumnii! {domain} și-a început drumul cu RepGet",
      heading: "Drumul dumneavoastră cu RepGet a început",
      preheader: "Primele noutăți și statistici pentru {domain}.",
      intro: "Țineți-ne pumnii! {domain} și-a început drumul cu RepGet. Vă vom trimite aici noutățile și statisticile.",
      statsIntro: "Până acum, în perioada de probă gratuită:",
      articlesWritten: "Articole scrise: {count}",
      articlesLive: "Articole publicate pe site-ul dumneavoastră: {count}",
      topicsPlanned: "Subiecte planificate: {count}",
      noStats: "RepGet pregătește acum primele articole. Le veți vedea aici imediat ce sunt scrise.",
      button: "Deschideți site-ul",
    },
    trial_ending: {
      subject: "Perioada de probă gratuită se încheie mâine: continuați să creșteți cu RepGet",
      heading: "Continuați să creșteți cu RepGet",
      preheader: "Planul {plan} pentru {domain} începe pe {date}.",
      body: "Perioada de probă gratuită pentru {domain} se încheie pe {date}. Atunci începe planul {plan} și se efectuează prima plată.",
      growth: "Continuați să creșteți cu RepGet. Cu planul dumneavoastră:",
      blogPost: "Publicăm și distribuim un articol de blog excelent despre afacerea dumneavoastră.",
      social: "Vă menționăm pe canalele sociale RepGet, pentru a vă pune brandul în valoare.",
      backlink: "Puteți obține linkuri de la site-uri relevante din rețeaua de parteneri RepGet.",
      cancel: "Pentru a schimba planul sau a anula, deschideți Facturare înainte de această dată.",
      button: "Deschideți Facturare",
    },
    trial_ended: {
      subject: "Perioada gratuită s-a încheiat",
      heading: "Perioada gratuită s-a încheiat",
      preheader: "Alegeți un plan pentru a continua să scrieți pentru {domain}.",
      body: "Perioada gratuită pentru {domain} s-a încheiat fără să înceapă un plan. Alegeți un plan din Facturare pentru a continua să scrieți articole pentru acest site.",
      button: "Alegeți un plan",
    },
    plan_started: {
      subject: "Bun venit în planul {plan}",
      heading: "Bun venit în planul {plan}",
      preheader: "Planul dumneavoastră pentru {domain} este activ.",
      body: "Vă mulțumim. Prima plată a fost efectuată, iar planul {plan} pentru {domain} este acum activ.",
      next: "Tot ce include planul dumneavoastră este disponibil de astăzi.",
      button: "Deschideți site-ul",
    },
    payment_failed: {
      subject: "Plata dumneavoastră nu a reușit",
      heading: "Plata dumneavoastră nu a reușit",
      preheader: "Vă rugăm să actualizați metoda de plată pentru {domain}.",
      body: "Nu am putut încasa plata pentru planul {plan} pentru {domain}.",
      next: "Vă rugăm să verificați sau să actualizați metoda de plată din Facturare, ca planul să continue.",
      button: "Actualizați plata",
    },
    cancellation_confirmed: {
      subject: "Anularea dumneavoastră este confirmată",
      heading: "Anularea dumneavoastră este confirmată",
      preheader: "Planul {plan} pentru {domain} este anulat.",
      paid: "Planul {plan} pentru {domain} este anulat. Păstrați tot ce include până pe {date} și nu vi se va mai percepe nicio plată.",
      ended: "Planul {plan} pentru {domain} este anulat și s-a încheiat. Nu vi se va mai percepe nicio plată.",
      trial: "Perioada de probă gratuită pentru {domain} este anulată: planul nu va începe și nu se va percepe nimic. O puteți folosi în continuare până pe {date}.",
      comeBack: "Dacă vă răzgândiți, puteți alege oricând din nou un plan din Facturare.",
      button: "Deschideți Facturare",
    },
    first_article_ready: {
      subject: "Primul articol este gata de publicare",
      subjectPublishing: "Primul articol este gata",
      heading: "Primul articol este gata",
      preheader: "{title}, pentru {domain}.",
      body: "„{title}”, primul articol pentru {domain}, este scris și vă așteaptă în panoul de control.",
      publishing: "Se publică acum pe site-ul dumneavoastră. Îl puteți citi și modifica oricând în RepGet.",
      review: "Citiți-l, modificați ce doriți și publicați-l când totul vă convine.",
      connect: "Citiți-l și modificați ce doriți. Pentru ca RepGet să îl publice automat, pe el și pe următoarele, conectați site-ul.",
      button: "Citiți articolul",
    },
    article_published: {
      subject: "Articolul dumneavoastră este publicat: {title}",
      heading: "Articolul dumneavoastră este publicat",
      preheader: "{title} este acum publicat pe {domain}.",
      body: "„{title}” este acum publicat pe {domain}.",
      live: "Citiți-l pe site-ul dumneavoastră:",
      button: "Deschideți articolul",
    },
    article_failed: {
      subject: "Un articol nu a putut fi publicat",
      heading: "Un articol nu a putut fi publicat",
      preheader: "{title} nu este publicat pe {domain}.",
      body: "„{title}” nu a putut fi publicat pe {domain}, așa că nu este încă online.",
      details: "Răspunsul site-ului: {error}",
      next: "Deschideți articolul pentru a vedea ce s-a întâmplat și publicați-l din nou.",
      button: "Vedeți ce s-a întâmplat",
    },
    free_publish_hold: {
      subject: "Publicați un articol ca să primiți în continuare articole noi pentru {domain}",
      heading: "Articolele dumneavoastră așteaptă să fie publicate",
      preheader: "Articolele noi revin imediat ce unul este live.",
      body: "RepGet a scris {count} articole pentru {domain} care nu sunt încă pe site-ul dumneavoastră. În planul Free, articolele noi se scriu după ce unul dintre ele este publicat, așa că deocamdată nu se scrie nimic nou.",
      how: "Publicați unul dintre ele pe site. RepGet verifică site-ul în fiecare zi și reîncepe să scrie imediat ce găsește articolul. L-ați publicat deja? Deschideți articolul în RepGet și lipiți linkul lui.",
      upgrade: "Planurile plătite scriu fără această limită și încep cu o perioadă de probă gratuită de {days} zile.",
      button: "Vezi articolele mele",
    },
    video_views: {
      subject: "Videoclipul dumneavoastră a depășit {views} de vizualizări",
      heading: "{views} de vizualizări",
      preheader: "{title} pe {domain} prinde avânt.",
      body: "Videoclipul „{title}” pentru {domain} a depășit {views} de vizualizări.",
      button: "Vedeți rezultatele",
    },
    referral_reward: {
      subject: "Ați câștigat {credits} de credite",
      heading: "Ați câștigat {credits} de credite",
      preheader: "O persoană recomandată de dumneavoastră și-a plătit prima lună.",
      body: "O persoană recomandată de dumneavoastră și-a plătit prima lună, așa că în cont v-au fost adăugate {credits} de credite. Vă mulțumim.",
      button: "Vedeți recomandările",
    },
    weekly_summary: {
      subject: "Săptămâna dumneavoastră pe RepGet",
      heading: "Săptămâna dumneavoastră pe RepGet",
      preheader: "Ce a făcut RepGet pentru dumneavoastră în ultimele 7 zile.",
      intro: "Iată ce s-a întâmplat în ultimele 7 zile:",
      articlesPublished: "Articole publicate: {count}",
      liveArticles: "Articole online în total: {count}",
      socialPosts: "Postări publicate pe rețelele sociale: {count}",
      videosPosted: "Videoclipuri publicate: {count}",
      credits: "Sold de credite: {count}",
      button: "Deschideți panoul de control",
    },
    winback: {
      subject: "Reveniți la RepGet: {credits} de credite în plus și {percent}% reducere",
      heading: "Reveniți la RepGet",
      preheader: "{percent}% reducere la prima plată și {credits} de credite în plus când reporniți un plan.",
      endedPlan: "Planul dumneavoastră RepGet s-a încheiat.",
      endedTrial: "Perioada gratuită RepGet s-a încheiat.",
      offer: "Dacă doriți să vă dezvoltați în continuare site-ul, avem o ofertă de revenire pentru dumneavoastră:",
      discount: "{percent}% reducere la prima plată când reporniți un plan, lunar sau anual.",
      credits: "{credits} de credite în plus, adăugate imediat ce prima plată este efectuată.",
      terms: "Reducerea se aplică automat la plată pentru Starter, Grow și Scale. Poate fi folosită o singură dată per cont și nu se cumulează cu alte reduceri.",
      button: "Alegeți un plan",
    },
  },
};

export const LIFECYCLE_COPY: Record<Locale, Copy> = Object.fromEntries(
  LOCALES.map((locale) => [locale, { ...BASE_COPY[locale], ...NETWORK_EMAIL_COPY[locale], ...FREE_FLOW_EMAIL_COPY[locale], ...OPPORTUNITY_EMAIL_COPY[locale], ...MONTHLY_BANNER_EMAIL_COPY[locale] }]),
) as Record<Locale, Copy>;

export type LifecycleContext = {
  locale: Locale;
  /** The recipient's name, for the greeting; null for "Hello,". */
  name: string | null;
  /** The app's absolute address, no trailing slash (siteUrl()). */
  appUrl: string;
  /** The signed unsubscribe page; null for an essential email. */
  unsubscribeUrl: string | null;
};

export type RenderedEmail = { subject: string; html: string; text: string };

/** What one email is made of, before it is laid out as HTML and as text. */
type Parts = {
  subject: string;
  heading: string;
  preheader: string;
  paragraphs: string[];
  /** Label: value lines, shown as a list (the weekly summary). */
  facts?: string[];
  /** Paragraphs after the list (what to do before a date, an offer's terms). */
  closing?: string[];
  /** What RepGet's team would do about it, under its own small heading. */
  fix?: { title: string; text: string };
  /** A link written out in the body (an article's live address). */
  link?: { label: string; href: string };
  /** The proof of a website improvement, after the paragraphs. */
  proof?: ProofBlock;
  /** A picture after the paragraphs, linked to the button's page (the monthly banner). */
  picture?: { src: string; alt: string; width: number };
  button: { label: string; path: string };
};

/** What RepGet saw on the customer's website: measured bars, or a short list, and the picture of their page. */
type ProofBlock = {
  /** The same facts as sentences, for the plain-text part. */
  text: { title: string | null; lines: string[]; note: string | null };
  /** Two bars to compare, `share` of the longest (0-100). */
  bars?: { label: string; value: string; share: number; tone: "bad" | "good" }[];
  picture?: { src: string; alt: string; phone: boolean };
};

/** Lines of proof in an email; the rest is in the dashboard. */
const PROOF_LINES = 5;

function proofBlock(email: Extract<LifecycleEmail, { kind: "website_opportunity" }>, more: string, locale: Locale): ProofBlock | undefined {
  const copy = improvementProofCopy(locale);
  const picture = email.pictureUrl ? { src: email.pictureUrl, alt: format(copy.pictureAlt, { domain: email.domain }), phone: email.pictureDevice === "mobile" } : undefined;
  const proof = email.proof;
  if (!proof) return picture ? { text: { title: null, lines: [], note: null }, picture } : undefined;
  const title = proofTitle(proof, copy);
  const all = proofText(proof, copy, locale);
  // Pages and facts are counted in full by the scan, which keeps the first ones.
  const left = Math.max(all.length, proof.type === "pages" || proof.type === "facts" ? proof.total : 0) - PROOF_LINES;
  // One more line takes no more room than saying there is one more.
  const lines = left > 1 || (left === 1 && all.length === PROOF_LINES) ? [...all.slice(0, PROOF_LINES), format(more, { count: formatNumber(left, locale) })] : all;
  if (proof.type !== "speed") return { text: { title, lines, note: null }, picture };
  const seconds = (value: number) => format(copy.seconds, { seconds: formatNumber(value, locale) });
  const share = (value: number) => Math.max(4, Math.min(100, Math.round((value / Math.max(proof.seconds, proof.goodSeconds)) * 100)));
  return {
    text: { title, lines, note: copy.speedSource },
    bars: [
      { label: copy.speedToday, value: seconds(proof.seconds), share: share(proof.seconds), tone: "bad" },
      { label: copy.speedFast, value: seconds(proof.goodSeconds), share: share(proof.goodSeconds), tone: "good" },
    ],
    picture,
  };
}

/** The proof as a framed table: email clients have no flex, grid or <style>. Only the picture depends on a picture. */
function proofHtml(proof: ProofBlock, href: string): string {
  const bar = (item: NonNullable<ProofBlock["bars"]>[number]) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 12px 0;"><tr><td style="padding:0 0 5px 0;font-size:14px;line-height:1.4;color:#3f3f46;">${escapeHtml(item.label)}</td><td align="right" style="padding:0 0 5px 12px;font-size:14px;line-height:1.4;font-weight:700;color:${item.tone === "bad" ? "#b91c1c" : "#15803d"};white-space:nowrap;">${escapeHtml(item.value)}</td></tr><tr><td colspan="2" style="background-color:#e4e4e7;border-radius:5px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${item.share}%"><tr><td height="10" style="height:10px;font-size:0;line-height:0;background-color:${item.tone === "bad" ? "#dc2626" : "#16a34a"};border-radius:5px;">&nbsp;</td></tr></table></td></tr></table>`;
  const line = (text: string) =>
    `<tr><td valign="top" width="16" style="padding:0 0 7px 0;font-size:14px;line-height:1.5;color:#ec642e;">&bull;</td><td style="padding:0 0 7px 0;font-size:14px;line-height:1.5;color:#3f3f46;word-break:break-word;">${escapeHtml(text)}</td></tr>`;
  const { title, lines, note } = proof.text;
  const facts = proof.bars
    ? `${proof.bars.map(bar).join("")}${note ? `<p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">${escapeHtml(note)}</p>` : ""}`
    : lines.length
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${lines.map(line).join("")}</table>`
      : "";
  const frame = facts
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px 0;background-color:#fafafa;border:1px solid #e4e4e7;border-radius:10px;"><tr><td style="padding:16px 18px ${proof.bars ? 16 : 9}px 18px;">${title ? `<p style="margin:0 0 12px 0;font-size:14px;line-height:1.4;font-weight:700;color:#18181b;">${escapeHtml(title)}</p>` : ""}${facts}</td></tr></table>`
    : "";
  const width = proof.picture?.phone ? 240 : 450;
  const picture = proof.picture
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px 0;"><tr><td align="center"><a href="${escapeHtml(href)}" style="text-decoration:none;"><img src="${escapeHtml(proof.picture.src)}" alt="${escapeHtml(proof.picture.alt)}" width="${width}" style="display:block;width:100%;max-width:${width}px;height:auto;margin:0 auto;border:1px solid #e4e4e7;border-radius:${proof.picture.phone ? 18 : 8}px;font-size:13px;line-height:1.5;color:#71717a;"></a></td></tr></table>`
    : "";
  return frame + picture;
}

/** One picture, as wide as the text, linked to the email's button page. */
function pictureHtml(picture: NonNullable<Parts["picture"]>, href: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px 0;"><tr><td align="center"><a href="${escapeHtml(href)}" style="text-decoration:none;"><img src="${escapeHtml(picture.src)}" alt="${escapeHtml(picture.alt)}" width="${picture.width}" style="display:block;width:100%;max-width:${picture.width}px;height:auto;margin:0 auto;border:1px solid #e4e4e7;border-radius:10px;font-size:13px;line-height:1.5;color:#71717a;"></a></td></tr></table>`;
}

/** A long date in the reader's language, read the same everywhere (UTC). */
function longDate(value: Date, locale: Locale): string {
  return formatDate(value, locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** An error message is the website's own words, cut to a sentence or two. */
function shortError(error: string): string {
  const flat = error.replace(/\s+/g, " ").trim();
  return flat.length > 200 ? `${flat.slice(0, 199)}…` : flat;
}

function parts(email: LifecycleEmail, locale: Locale): Parts {
  const copy = LIFECYCLE_COPY[locale];
  const billing = (websiteId: string) => `/billing?site=${encodeURIComponent(websiteId)}`;
  switch (email.kind) {
    case "welcome": {
      const c = copy.welcome;
      return {
        subject: c.subject,
        heading: c.heading,
        preheader: c.preheader,
        paragraphs: [c.intro, email.invited ? c.nextInvited : c.next],
        // /onboarding routes to the next step, and sends someone invited to a shared site to the dashboard.
        button: { label: c.button, path: email.invited ? "/dashboard" : "/onboarding" },
      };
    }
    case "setup_reminder": {
      const c = copy.setup_reminder;
      return {
        subject: c.subject,
        heading: c.heading,
        preheader: c.preheader,
        paragraphs: [c.body],
        button: { label: c.button, path: "/onboarding" },
      };
    }
    case "confirm_reminder": {
      const c = copy.confirm_reminder;
      const values = { domain: email.domain };
      return {
        subject: format(c.subject, values),
        heading: c.heading,
        preheader: c.preheader,
        paragraphs: [format(c.body, values), c.code, ...(email.last ? [c.last] : [])],
        /*
          No code and no sign-in link in it (lib/email/otp.ts: codes only, typed
          into the page). Sign-in leads on to the plan step, which sends a fresh
          code - one sent now would have expired long before it is read.
        */
        button: { label: c.button, path: `/sign-in?next=${encodeURIComponent("/onboarding/plan")}` },
      };
    }
    case "trial_started": {
      const c = copy.trial_started;
      const values = { days: TRIAL_DAYS, domain: email.domain, plan: email.plan, date: longDate(email.endsOn, locale) };
      return {
        subject: c.subject,
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [
          format(c.intro, values),
          format(email.provider === "paypal" ? c.paypal : c.card, values),
          c.cancel,
        ],
        button: { label: c.button, path: `/websites/${email.websiteId}` },
      };
    }
    case "trial_progress": {
      const c = copy.trial_progress;
      const values = { domain: email.domain };
      const line = (template: string, value: number | undefined) =>
        value !== undefined && value > 0 ? [format(template, { count: formatNumber(value, locale) })] : [];
      const facts = [
        ...line(c.articlesWritten, email.articlesWritten),
        ...line(c.articlesLive, email.articlesLive),
        ...line(c.topicsPlanned, email.topicsPlanned),
      ];
      return {
        subject: format(c.subject, values),
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.intro, values), facts.length > 0 ? c.statsIntro : c.noStats],
        facts,
        button: { label: c.button, path: `/websites/${email.websiteId}` },
      };
    }
    case "trial_ending": {
      const c = copy.trial_ending;
      const values = { domain: email.domain, plan: email.plan, date: longDate(email.endsOn, locale) };
      return {
        subject: c.subject,
        heading: c.heading,
        preheader: format(c.preheader, values),
        // The billing facts first: it stays an essential email about money.
        paragraphs: [format(c.body, values), c.growth],
        // The blog post and the social mention are perks of the plans whose card lists them (Scale, Grow + Visibility), not Launch or Grow.
        facts: email.visibilityPerks ? [c.blogPost, c.social, c.backlink] : [c.backlink],
        closing: [c.cancel],
        button: { label: c.button, path: billing(email.websiteId) },
      };
    }
    case "trial_ended": {
      const c = copy.trial_ended;
      const values = { domain: email.domain };
      return {
        subject: c.subject,
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values)],
        button: { label: c.button, path: billing(email.websiteId) },
      };
    }
    case "plan_started": {
      const c = copy.plan_started;
      const values = { domain: email.domain, plan: email.plan };
      return {
        subject: format(c.subject, values),
        heading: format(c.heading, values),
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values), c.next],
        button: { label: c.button, path: `/websites/${email.websiteId}` },
      };
    }
    case "payment_failed": {
      const c = copy.payment_failed;
      const values = { domain: email.domain, plan: email.plan };
      return {
        subject: c.subject,
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values), c.next],
        button: { label: c.button, path: billing(email.websiteId) },
      };
    }
    case "cancellation_confirmed": {
      const c = copy.cancellation_confirmed;
      const values = { domain: email.domain, plan: email.plan, date: email.endsOn ? longDate(email.endsOn, locale) : "" };
      const sentence = email.endsOn ? (email.trial ? c.trial : c.paid) : c.ended;
      return {
        subject: c.subject,
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(sentence, values), c.comeBack],
        button: { label: c.button, path: billing(email.websiteId) },
      };
    }
    case "first_article_ready": {
      const c = copy.first_article_ready;
      const values = { domain: email.domain, title: email.title };
      return {
        subject: email.publishing ? c.subjectPublishing : c.subject,
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values), email.publishing ? c.publishing : email.connected ? c.review : c.connect],
        // Through sign-in, which comes back to the article: a signed-out reader would otherwise land on the dashboard.
        button: { label: c.button, path: `/sign-in?next=${encodeURIComponent(`/websites/${email.websiteId}/articles/${email.articleId}`)}` },
      };
    }
    case "article_published": {
      const c = copy.article_published;
      const values = { domain: email.domain, title: email.title };
      return {
        subject: format(c.subject, values),
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values)],
        link: { label: c.live, href: email.url },
        button: { label: c.button, path: `/websites/${email.websiteId}/articles/${email.articleId}` },
      };
    }
    case "article_failed": {
      const c = copy.article_failed;
      const values = { domain: email.domain, title: email.title, error: email.error ? shortError(email.error) : "" };
      return {
        subject: c.subject,
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values), ...(email.error ? [format(c.details, values)] : []), c.next],
        button: { label: c.button, path: `/websites/${email.websiteId}/articles/${email.articleId}` },
      };
    }
    case "free_publish_hold": {
      const c = copy.free_publish_hold;
      const values = { domain: email.domain, count: formatNumber(email.waiting, locale), days: TRIAL_DAYS };
      return {
        subject: format(c.subject, values),
        heading: c.heading,
        preheader: c.preheader,
        paragraphs: [format(c.body, values), c.how, format(c.upgrade, values)],
        // The Articles tab, on the ones ready to publish.
        button: { label: c.button, path: `/websites/${email.websiteId}/content?tab=articles&filter=ready` },
      };
    }
    case "video_views": {
      const c = copy.video_views;
      const values = { domain: email.domain, title: email.title, views: formatNumber(email.views, locale) };
      return {
        subject: format(c.subject, values),
        heading: format(c.heading, values),
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values)],
        button: { label: c.button, path: `/websites/${email.websiteId}/videos?tab=posted` },
      };
    }
    case "referral_reward": {
      const c = copy.referral_reward;
      const values = { credits: formatNumber(email.credits, locale) };
      return {
        subject: format(c.subject, values),
        heading: format(c.heading, values),
        preheader: c.preheader,
        paragraphs: [format(c.body, values)],
        button: { label: c.button, path: "/settings#referral" },
      };
    }
    case "weekly_summary": {
      const c = copy.weekly_summary;
      const line = (template: string, value: number | undefined) =>
        value !== undefined && value > 0 ? [format(template, { count: formatNumber(value, locale) })] : [];
      return {
        subject: c.subject,
        heading: c.heading,
        preheader: c.preheader,
        paragraphs: [c.intro],
        facts: [
          ...line(c.articlesPublished, email.articlesPublished),
          ...line(c.liveArticles, email.liveArticles),
          ...line(c.socialPosts, email.socialPosts),
          ...line(c.videosPosted, email.videosPosted),
          ...line(c.credits, email.credits),
        ],
        button: { label: c.button, path: "/dashboard" },
      };
    }
    case "winback": {
      const c = copy.winback;
      const values = { percent: formatNumber(email.percentOff, locale), credits: formatNumber(email.credits, locale) };
      return {
        subject: format(c.subject, values),
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [`${email.ended === "trial" ? c.endedTrial : c.endedPlan} ${c.offer}`],
        facts: [format(c.discount, values), format(c.credits, values)],
        closing: [c.terms],
        button: { label: c.button, path: email.websiteId ? billing(email.websiteId) : "/billing" },
      };
    }
    case "network_profile_live": {
      const c = copy.network_profile_live;
      const values = { name: email.name };
      return {
        subject: c.subject,
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values), c.details, c.hide],
        link: { label: c.hideLink, href: email.hideUrl },
        button: { label: c.button, path: email.profilePath },
      };
    }
    case "network_upvote": {
      const c = copy.network_upvote;
      const values = { name: email.name, count: formatNumber(email.count, locale), total: formatNumber(email.total, locale) };
      const one = email.count === 1;
      return {
        subject: format(one ? c.subjectOne : c.subjectMany, values),
        heading: format(c.heading, values),
        preheader: c.preheader,
        paragraphs: [format(one ? c.bodyOne : c.bodyMany, values), c.next],
        button: { label: c.button, path: email.profilePath },
      };
    }
    case "free_flow_ready": {
      const c = copy.free_flow_ready;
      const values = { domain: email.domain, title: email.title };
      const words = email.last ? { ...c, ...DEC16_FREE_FLOW[locale].email } : c;
      const subject = { 0: words.subject0, 1: words.subject1, 3: words.subject3, 7: words.subject7 }[email.step];
      return {
        subject: format(subject, values),
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values), words.how, c.paste],
        closing: [words.next],
        // Through sign-in, back to the article, where it is copied, published or its link pasted.
        button: { label: c.button, path: `/sign-in?next=${encodeURIComponent(`/websites/${email.websiteId}/articles/${email.articleId}`)}` },
      };
    }
    case "free_flow_unlock": {
      const c = copy.free_flow_unlock;
      const values = { domain: email.domain, title: email.title, count: formatNumber(email.more, locale) };
      return {
        subject: format(c.subject, values),
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values), ...(email.more > 0 ? [format(c.more, values)] : []), c.plan],
        button: { label: c.button, path: `${billing(email.websiteId)}#plan` },
      };
    }
    case "network_dofollow_offer": {
      const c = copy.network_dofollow_offer;
      const values = { name: email.name, domain: email.domain };
      return {
        subject: format(c.subject, values),
        heading: c.heading,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.body, values), c.waysIntro],
        facts: [c.plan, c.badge],
        button: { label: c.button, path: "/network/profile" },
      };
    }
    case "website_opportunity": {
      const c = copy.website_opportunity;
      const values = { domain: email.domain, headline: email.headline, problem: email.problem };
      return {
        subject: format(c.subject, values),
        heading: email.headline,
        preheader: format(c.preheader, values),
        paragraphs: [format(c.intro, values), email.problem],
        proof: proofBlock(email, c.more, locale),
        fix: email.solution ? { title: c.solution, text: email.solution } : undefined,
        button: { label: c.button, path: `/websites/${encodeURIComponent(email.websiteId)}/improvements?o=${encodeURIComponent(email.opportunityId)}` },
      };
    }
    case "monthly_banner": {
      const c = copy.monthly_banner;
      const month = formatDate(monthStartUtc(email.month), locale, { month: "long", year: "numeric", timeZone: "UTC" });
      const values = { brand: email.brandName, month };
      return {
        subject: format(c.subject, values),
        heading: format(c.subject, values),
        preheader: c.preheader,
        paragraphs: [format(c.intro, values), c.sizes],
        picture: email.pictureUrl ? { src: email.pictureUrl, alt: format(c.pictureAlt, values), width: 480 } : undefined,
        closing: [c.ideas],
        button: { label: c.button, path: `/websites/${encodeURIComponent(email.websiteId)}/banners` },
      };
    }
  }
}

/** The first day of a "YYYY-MM" month, UTC. */
function monthStartUtc(month: string): Date {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year || 1970, (number || 1) - 1, 1));
}

/**
 * One email, as HTML and plain text, in the reader's language: greeting, the
 * body, the one button (and its link written out), the sign-off, and the note
 * that says why it was sent - with the unsubscribe link when it can be
 * unsubscribed from.
 */
export function renderLifecycleEmail(email: LifecycleEmail, context: LifecycleContext): RenderedEmail {
  const copy = LIFECYCLE_COPY[context.locale];
  const part = parts(email, context.locale);
  const href = `${context.appUrl}${part.button.path}`;
  const greeting = context.name ? format(copy.greetingNamed, { name: context.name }) : copy.greeting;
  const note = ESSENTIAL[email.kind] || !context.unsubscribeUrl ? copy.noteEssential : copy.noteTips;

  const html = emailLayout({
    lang: context.locale,
    heading: part.heading,
    preheader: part.preheader,
    body: [
      emailText(escapeHtml(greeting)),
      ...part.paragraphs.map((paragraph) => emailText(escapeHtml(paragraph))),
      part.picture ? pictureHtml(part.picture, href) : "",
      part.facts?.length ? emailText(part.facts.map((fact) => `&bull; ${escapeHtml(fact)}`).join("<br>")) : "",
      ...(part.closing ?? []).map((paragraph) => emailText(escapeHtml(paragraph))),
      part.proof ? proofHtml(part.proof, href) : "",
      part.fix ? emailText(`<strong style="color:#18181b;">${escapeHtml(part.fix.title)}</strong><br>${escapeHtml(part.fix.text)}`) : "",
      part.link
        ? emailText(
            `${escapeHtml(part.link.label)}<br><a href="${escapeHtml(part.link.href)}" style="color:#3f3f46;word-break:break-all;">${escapeHtml(part.link.href)}</a>`,
          )
        : "",
      emailButton(href, part.button.label),
      emailText(escapeHtml(copy.signOff)),
      emailFallback(href, copy.fallback),
      emailNote(
        context.unsubscribeUrl && !ESSENTIAL[email.kind]
          ? `${escapeHtml(note)} <a href="${escapeHtml(context.unsubscribeUrl)}" style="color:#71717a;text-decoration:underline;">${escapeHtml(copy.unsubscribe)}</a>`
          : escapeHtml(note),
      ),
    ].join(""),
  });

  const text = [
    greeting,
    ...part.paragraphs,
    ...(part.facts?.length ? [part.facts.map((fact) => `- ${fact}`).join("\n")] : []),
    ...(part.closing ?? []),
    ...(part.proof?.text.lines.length ? [[part.proof.text.title, ...part.proof.text.lines.map((line) => `- ${line}`), part.proof.text.note].filter(Boolean).join("\n")] : []),
    ...(part.fix ? [`${part.fix.title}\n${part.fix.text}`] : []),
    ...(part.link ? [`${part.link.label}\n${part.link.href}`] : []),
    `${part.button.label}:\n${href}`,
    copy.signOff,
    "--",
    context.unsubscribeUrl && !ESSENTIAL[email.kind] ? `${note}\n${copy.unsubscribe}: ${context.unsubscribeUrl}` : note,
  ].join("\n\n");

  return { subject: part.subject, html, text };
}
