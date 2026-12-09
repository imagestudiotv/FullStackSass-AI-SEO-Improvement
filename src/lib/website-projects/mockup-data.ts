/**
 * Data ported from the Dec 8 mockups (repget-website-creation-v7.html and
 * repget-website-improvements-v3.html), shared by the admin inbox and the
 * customer screens: the six website types with their artwork (fixed SVG
 * concept pictures, no AI), and the seven improvement focuses with their
 * review checklist. The SVGs are the mockup's own; artworkSvg() makes the ids
 * inside unique per use. English: the admin screens' language.
 */
import type { CreationType, ImprovementFocus } from "./workspace-shared";

export type CreationTypeData = { id: CreationType; title: string; desc: string; bg: string; ink: string; shape: string; mini: string; cta: string };
export type ImprovementFocusData = { id: ImprovementFocus; title: string; desc: string; short: string; goal: string; tasks: string[]; bg: string };

export const CREATION_TYPE_DATA: CreationTypeData[] = [
  {
    "id": "business",
    "title": "Business website",
    "desc": "Build trust, attract enquiries and showcase your services.",
    "bg": "#e9e3d9",
    "ink": "#384139",
    "shape": "#9eaf99",
    "mini": "#fdfbf5",
    "cta": "Explore our services"
  },
  {
    "id": "store",
    "title": "Online store",
    "desc": "Sell products with a brand-led shopping experience.",
    "bg": "#eee1d5",
    "ink": "#71523f",
    "shape": "#c5a88b",
    "mini": "#fffaf3",
    "cta": "Explore the collection"
  },
  {
    "id": "personal",
    "title": "Personal brand",
    "desc": "Make your expertise, story and ideas impossible to miss.",
    "bg": "#e6e3ef",
    "ink": "#55496b",
    "shape": "#a9a0cb",
    "mini": "#faf7ff",
    "cta": "Get to know me"
  },
  {
    "id": "portfolio",
    "title": "Portfolio",
    "desc": "Showcase creative projects and turn visitors into clients.",
    "bg": "#e4e5e6",
    "ink": "#f7f4ed",
    "shape": "#9ba09d",
    "mini": "#292c30",
    "cta": "View our work"
  },
  {
    "id": "landing",
    "title": "Landing page",
    "desc": "Launch a product, campaign, event or new offer.",
    "bg": "#f3dfd1",
    "ink": "#733f2b",
    "shape": "#e3a482",
    "mini": "#fff7ed",
    "cta": "Discover more"
  },
  {
    "id": "other",
    "title": "Something unique",
    "desc": "Have an idea that doesn't fit a category? Let's build it.",
    "bg": "#dfe8eb",
    "ink": "#304856",
    "shape": "#a0c6d1",
    "mini": "#f8fcff",
    "cta": "Explore the idea"
  }
];

export const IMPROVEMENT_FOCUS_DATA: ImprovementFocusData[] = [
  {
    "id": "performance",
    "title": "Speed & performance",
    "desc": "Improve loading times and make pages feel faster.",
    "short": "Slow website",
    "goal": "Faster, smoother page loads",
    "tasks": [
      "Loading and Core Web Vitals",
      "Image and asset optimization",
      "Caching and render performance"
    ],
    "bg": "#805b43"
  },
  {
    "id": "technical",
    "title": "Technical fixes",
    "desc": "Investigate broken links, errors and malfunctioning pages.",
    "short": "Fix errors",
    "goal": "A more reliable website",
    "tasks": [
      "Broken links and error pages",
      "Console and server errors",
      "Forms and key interactions"
    ],
    "bg": "#5c687b"
  },
  {
    "id": "experience",
    "title": "Design & mobile UX",
    "desc": "Refine layouts, mobile usability and visual consistency.",
    "short": "Improve design",
    "goal": "A stronger user experience",
    "tasks": [
      "Responsive layouts and navigation",
      "Visual consistency and readability",
      "Accessibility and interaction checks"
    ],
    "bg": "#52695c"
  },
  {
    "id": "seo",
    "title": "SEO & visibility",
    "desc": "Improve the technical foundations for search discovery.",
    "short": "Improve SEO",
    "goal": "Stronger search foundations",
    "tasks": [
      "Indexability and crawl settings",
      "Page titles and metadata",
      "Structure and internal links"
    ],
    "bg": "#514b73"
  },
  {
    "id": "conversion",
    "title": "Conversion & enquiries",
    "desc": "Reduce friction in the journey from visitor to customer.",
    "short": "More enquiries",
    "goal": "A clearer path to action",
    "tasks": [
      "Calls to action and contact paths",
      "Enquiry forms and checkout friction",
      "Analytics and conversion tracking"
    ],
    "bg": "#8b5844"
  },
  {
    "id": "functionality",
    "title": "Features & integrations",
    "desc": "Add or repair forms, bookings, payments and integrations.",
    "short": "Add a feature",
    "goal": "The functionality your business needs",
    "tasks": [
      "Required features and integrations",
      "Compatibility and implementation scope",
      "End-to-end functionality testing"
    ],
    "bg": "#51636d"
  },
  {
    "id": "review",
    "title": "General website review",
    "desc": "Not sure? Let us help define the right improvements.",
    "short": "Not sure yet",
    "goal": "Find the right priorities",
    "tasks": [
      "Technical and performance review",
      "User experience and search foundations",
      "Prioritized scope and proposal"
    ],
    "bg": "#4b565f"
  }
];

const ARTWORK: Record<CreationType, string> = {
 "business": "<svg viewBox=\"0 0 360 204\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"Modern architecture business website concept\"><defs><linearGradient id=\"b-bg\" x2=\"1\" y2=\"1\"><stop stop-color=\"#d9d4c7\"/><stop offset=\"1\" stop-color=\"#a59e8e\"/></linearGradient><linearGradient id=\"b-sky\" x2=\"0\" y2=\"1\"><stop stop-color=\"#b9c3c4\"/><stop offset=\"1\" stop-color=\"#e3e1d5\"/></linearGradient><linearGradient id=\"b-stone\" x2=\"1\" y2=\"1\"><stop stop-color=\"#dfd6c3\"/><stop offset=\"1\" stop-color=\"#887e6b\"/></linearGradient></defs><rect width=\"360\" height=\"204\" fill=\"url(#b-bg)\"/><path d=\"M0 204 155 0h110L110 204\" fill=\"#fff\" opacity=\".1\"/><g class=\"art-window\"><rect x=\"22\" y=\"17\" width=\"316\" height=\"170\" rx=\"8\" fill=\"#f9f7ef\"/><path d=\"M22 25a8 8 0 0 1 8-8h300a8 8 0 0 1 8 8v14H22\" fill=\"#fffdf8\"/><circle cx=\"33\" cy=\"28\" r=\"2\" fill=\"#bdb7aa\"/><circle cx=\"40\" cy=\"28\" r=\"2\" fill=\"#bdb7aa\"/><circle cx=\"47\" cy=\"28\" r=\"2\" fill=\"#bdb7aa\"/><text x=\"61\" y=\"30\" font-size=\"6\" fill=\"#857e72\" letter-spacing=\"1\">STUDIO NORD</text><text x=\"320\" y=\"30\" text-anchor=\"end\" font-size=\"5.6\" fill=\"#69635a\">WORK    ABOUT    CONTACT</text><rect x=\"183\" y=\"45\" width=\"148\" height=\"135\" rx=\"3\" fill=\"url(#b-sky)\"/><path d=\"M183 150 232 105 331 110v70H183\" fill=\"#9c9983\"/><path d=\"M197 110 247 69 319 85 270 126Z\" fill=\"#ede7d7\"/><path d=\"M197 110v62l73 8v-54z\" fill=\"url(#b-stone)\"/><path d=\"M270 126l49-41v75l-49 20z\" fill=\"#6c6d61\"/><path d=\"M208 121 258 131v38l-50-8z\" fill=\"#353d39\"/><path d=\"M219 123v40m13-37v40m13-37v40\" stroke=\"#b6b0a1\" stroke-width=\"2\"/><path d=\"M283 129 309 110v42l-26 15z\" fill=\"#b0b2a1\"/><path d=\"M183 176h148\" stroke=\"#c8c0aa\"/><text x=\"37\" y=\"64\" fill=\"#777365\" font-size=\"6\" letter-spacing=\"1.7\">INDEPENDENT DESIGN STUDIO</text><text x=\"37\" y=\"94\" font-family=\"Georgia,serif\" font-size=\"26\" fill=\"#292d28\" letter-spacing=\"-1.6\">Spaces with</text><text x=\"37\" y=\"120\" font-family=\"Georgia,serif\" font-size=\"26\" fill=\"#292d28\" letter-spacing=\"-1.6\">intention.</text><path d=\"M38 131h100m-100 5h81\" stroke=\"#b1ac9d\" stroke-width=\"2\"/><rect x=\"37\" y=\"147\" width=\"63\" height=\"16\" rx=\"2\" fill=\"#343d33\"/><text x=\"45\" y=\"157.8\" font-size=\"6\" fill=\"white\">Explore our work</text><path d=\"M109 155h13\" stroke=\"#9c988c\"/></g><text x=\"25\" y=\"198\" font-size=\"6.5\" fill=\"#fff\" letter-spacing=\"1.4\">01 / BUSINESS &amp; SERVICES</text></svg>",
 "store": "<svg viewBox=\"0 0 360 204\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"Editorial skincare online store concept\"><defs><linearGradient id=\"s-bg\" x2=\"1\" y2=\"1\"><stop stop-color=\"#d6b79c\"/><stop offset=\"1\" stop-color=\"#9c6c56\"/></linearGradient><linearGradient id=\"s-photo\" x2=\"0\" y2=\"1\"><stop stop-color=\"#d5b9a2\"/><stop offset=\"1\" stop-color=\"#b18b6e\"/></linearGradient><linearGradient id=\"s-glass\" x2=\"1\" y2=\"0\"><stop stop-color=\"#89562e\"/><stop offset=\".45\" stop-color=\"#d39b59\"/><stop offset=\"1\" stop-color=\"#704826\"/></linearGradient></defs><rect width=\"360\" height=\"204\" fill=\"url(#s-bg)\"/><circle cx=\"320\" cy=\"35\" r=\"93\" fill=\"#fff\" opacity=\".09\"/><g class=\"art-window\"><rect x=\"23\" y=\"16\" width=\"314\" height=\"171\" rx=\"8\" fill=\"#fff9ef\"/><text x=\"38\" y=\"31\" font-size=\"6.4\" fill=\"#604e3c\">SHOP     OUR STORY</text><text x=\"180\" y=\"34\" text-anchor=\"middle\" font-family=\"Georgia,serif\" font-size=\"14\" letter-spacing=\"3\" fill=\"#343027\">AURA</text><text x=\"321\" y=\"31\" text-anchor=\"end\" font-size=\"6.4\" fill=\"#604e3c\">BAG (0)</text><rect x=\"31\" y=\"43\" width=\"298\" height=\"95\" rx=\"2\" fill=\"url(#s-photo)\"/><circle cx=\"255\" cy=\"77\" r=\"34\" fill=\"#f7e7cb\" opacity=\".55\"/><path d=\"M188 138 218 112h92l19 26\" fill=\"#a47857\"/><ellipse cx=\"252\" cy=\"128\" rx=\"63\" ry=\"8\" fill=\"#6a422d\" opacity=\".18\"/><rect x=\"209\" y=\"76\" width=\"34\" height=\"50\" rx=\"5\" fill=\"url(#s-glass)\"/><rect x=\"216\" y=\"64\" width=\"20\" height=\"15\" rx=\"2\" fill=\"#26251e\"/><rect x=\"212\" y=\"90\" width=\"28\" height=\"22\" rx=\"1\" fill=\"#f1e2c6\"/><text x=\"226\" y=\"100\" font-size=\"5\" text-anchor=\"middle\" fill=\"#4c3f31\">AURA</text><rect x=\"254\" y=\"91\" width=\"44\" height=\"35\" rx=\"5\" fill=\"#dfcdb0\"/><rect x=\"252\" y=\"84\" width=\"48\" height=\"10\" rx=\"3\" fill=\"#444136\"/><rect x=\"260\" y=\"103\" width=\"32\" height=\"14\" fill=\"#eae0ca\"/><text x=\"276\" y=\"112\" text-anchor=\"middle\" font-size=\"5\" fill=\"#4c3f31\">BALM</text><text x=\"43\" y=\"59\" font-size=\"6\" fill=\"#503e31\" letter-spacing=\"1.5\">THE DAILY RITUAL</text><text x=\"43\" y=\"84\" font-size=\"22\" font-family=\"Georgia,serif\" fill=\"#332b22\" letter-spacing=\"-.9\">Less, but</text><text x=\"43\" y=\"106\" font-size=\"22\" font-family=\"Georgia,serif\" fill=\"#332b22\" letter-spacing=\"-.9\">better.</text><rect x=\"44\" y=\"115\" width=\"65\" height=\"14\" rx=\"7\" fill=\"#41372b\"/><text x=\"76\" y=\"124.5\" font-size=\"6\" text-anchor=\"middle\" fill=\"#fff\">Shop the ritual</text><g transform=\"translate(32 145)\"><rect width=\"94\" height=\"34\" rx=\"2\" fill=\"#eee2d0\"/><rect x=\"12\" y=\"5\" width=\"12\" height=\"25\" rx=\"3\" fill=\"#a9784b\"/><rect x=\"14\" y=\"2\" width=\"8\" height=\"6\" fill=\"#3e382f\"/><text x=\"32\" y=\"16\" font-size=\"7\" fill=\"#4d4234\">Daily oil</text><text x=\"32\" y=\"25\" font-size=\"6\" fill=\"#827566\">The essentials</text></g><g transform=\"translate(133 145)\"><rect width=\"94\" height=\"34\" rx=\"2\" fill=\"#f2e8d9\"/><rect x=\"10\" y=\"13\" width=\"19\" height=\"15\" rx=\"2\" fill=\"#e2d0b1\"/><rect x=\"9\" y=\"9\" width=\"21\" height=\"5\" rx=\"1\" fill=\"#554b3c\"/><text x=\"36\" y=\"16\" font-size=\"7\" fill=\"#4d4234\">Soft balm</text><text x=\"36\" y=\"25\" font-size=\"6\" fill=\"#827566\">The collection</text></g><g transform=\"translate(234 145)\"><rect width=\"94\" height=\"34\" rx=\"2\" fill=\"#e5d7c5\"/><rect x=\"13\" y=\"4\" width=\"14\" height=\"26\" rx=\"2\" fill=\"#b18c63\"/><text x=\"35\" y=\"16\" font-size=\"7\" fill=\"#4d4234\">Body care</text><text x=\"35\" y=\"25\" font-size=\"6\" fill=\"#827566\">Made for you</text></g></g><text x=\"25\" y=\"198\" font-size=\"6.5\" fill=\"#fff\" letter-spacing=\"1.4\">02 / COMMERCE &amp; COLLECTIONS</text></svg>",
 "personal": "<svg viewBox=\"0 0 360 204\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"Editorial personal brand website concept\"><defs><linearGradient id=\"p-bg\" x2=\"1\" y2=\"1\"><stop stop-color=\"#d5d4de\"/><stop offset=\"1\" stop-color=\"#9a97b0\"/></linearGradient><linearGradient id=\"p-panel\" x2=\"1\" y2=\"1\"><stop stop-color=\"#d8c7b9\"/><stop offset=\"1\" stop-color=\"#7c766f\"/></linearGradient></defs><rect width=\"360\" height=\"204\" fill=\"url(#p-bg)\"/><path d=\"M0 160 360 8v35L0 195\" fill=\"#fff\" opacity=\".11\"/><g class=\"art-window\"><rect x=\"22\" y=\"17\" width=\"316\" height=\"170\" rx=\"8\" fill=\"#f9f7f3\"/><rect x=\"29\" y=\"24\" width=\"302\" height=\"19\" fill=\"#f9f7f3\"/><text x=\"37\" y=\"36\" font-size=\"8\" fill=\"#22262a\" font-weight=\"bold\" letter-spacing=\".7\">ALEX MORGAN.</text><text x=\"322\" y=\"35\" text-anchor=\"end\" font-size=\"6\" fill=\"#5b5b63\">ABOUT    JOURNAL    CONTACT</text><rect x=\"29\" y=\"44\" width=\"132\" height=\"112\" fill=\"url(#p-panel)\"/><path d=\"M29 135 83 63l29 93H29\" fill=\"#f2dfc8\" opacity=\".28\"/><circle cx=\"95\" cy=\"91\" r=\"37\" fill=\"#dfc5ae\" opacity=\".44\"/><path d=\"M49 156c4-29 17-44 36-49 4-2 4-5 4-11 0-5-9-11-9-28 0-19 9-27 21-27 17 0 25 14 25 32 0 14-7 23-10 27-4 5-2 10 5 14 17 10 24 24 26 42z\" fill=\"#3b3e40\"/><path d=\"M86 72c3-14 7-22 15-22 12 0 20 10 21 24l-4 18-12 9-13-11z\" fill=\"#b59480\"/><path d=\"M81 72c-2-19 6-30 20-30 13 0 24 9 25 27l-10-10-22 8-4 14z\" fill=\"#343334\"/><path d=\"M86 114 101 129 116 113l10 43H77z\" fill=\"#ede6dc\"/><path d=\"M46 156h105\" stroke=\"#c2b19f\"/><text x=\"174\" y=\"61\" font-size=\"6\" letter-spacing=\"1.5\" fill=\"#8a777b\">IDEAS. EXPERIENCE. IMPACT.</text><text x=\"173\" y=\"86\" font-size=\"22\" font-family=\"Georgia,serif\" letter-spacing=\"-1.1\" fill=\"#34323e\">A voice</text><text x=\"173\" y=\"110\" font-size=\"22\" font-family=\"Georgia,serif\" font-style=\"italic\" letter-spacing=\"-1.1\" fill=\"#665c83\">of my own.</text><path d=\"M175 121h128m-128 5h103\" stroke=\"#bcb7be\" stroke-width=\"2\"/><rect x=\"173\" y=\"137\" width=\"75\" height=\"15\" rx=\"8\" fill=\"#373440\"/><text x=\"211\" y=\"147\" text-anchor=\"middle\" fill=\"#fff\" font-size=\"6.2\">Get to know me</text><path d=\"M29 165h302\" stroke=\"#ded9d3\"/><text x=\"36\" y=\"178\" font-size=\"6.3\" fill=\"#5c5962\" letter-spacing=\"1\">SELECTED THOUGHTS</text><text x=\"320\" y=\"178\" font-size=\"6.3\" fill=\"#5c5962\" text-anchor=\"end\">READ THE JOURNAL  ↗</text></g><text x=\"25\" y=\"198\" font-size=\"6.5\" fill=\"#fff\" letter-spacing=\"1.4\">03 / AUTHORITY &amp; PERSONAL BRAND</text></svg>",
 "portfolio": "<svg viewBox=\"0 0 360 204\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"Creative studio portfolio website concept\"><defs><linearGradient id=\"f-bg\" x2=\"1\" y2=\"1\"><stop stop-color=\"#60666e\"/><stop offset=\"1\" stop-color=\"#252830\"/></linearGradient><linearGradient id=\"f-img\" x2=\"1\" y2=\"1\"><stop stop-color=\"#d8cbbb\"/><stop offset=\"1\" stop-color=\"#716d67\"/></linearGradient><linearGradient id=\"f-sun\" x2=\"0\" y2=\"1\"><stop stop-color=\"#d7b49c\"/><stop offset=\"1\" stop-color=\"#684638\"/></linearGradient></defs><rect width=\"360\" height=\"204\" fill=\"url(#f-bg)\"/><path d=\"M-30 175 270 0h40L0 204\" fill=\"#fff\" opacity=\".05\"/><g class=\"art-window\"><rect x=\"22\" y=\"17\" width=\"316\" height=\"170\" rx=\"8\" fill=\"#17191b\" stroke=\"#6a6b70\"/><text x=\"36\" y=\"33\" font-size=\"9\" fill=\"#faf8f3\" font-weight=\"bold\" letter-spacing=\"1\">FORM.</text><text x=\"323\" y=\"32\" text-anchor=\"end\" font-size=\"5.8\" fill=\"#b7b9ba\">WORK    STUDIO    CONTACT ↗</text><text x=\"35\" y=\"65\" fill=\"#f8f6f0\" font-size=\"31\" font-weight=\"bold\" letter-spacing=\"-2\">Selected work.</text><text x=\"322\" y=\"63\" text-anchor=\"end\" fill=\"#b4b1ac\" font-size=\"7\" letter-spacing=\".9\">2026 / INDEX</text><rect x=\"35\" y=\"76\" width=\"133\" height=\"88\" fill=\"url(#f-img)\"/><path d=\"M35 164V110l54-34h79v88\" fill=\"#bbb0a2\"/><path d=\"M55 164v-43l41-45 39 88\" fill=\"#5f5e59\"/><path d=\"M73 164v-32l25-38 23 70\" fill=\"#e4d8c6\"/><path d=\"M121 164 161 76h7v88\" fill=\"#958d81\"/><rect x=\"174\" y=\"76\" width=\"81\" height=\"88\" fill=\"#e5d9c7\"/><path d=\"M179 148c0-23 27-24 27-45 0-11-7-18 5-24 9 22 29 38 41 59v26h-73\" fill=\"#a79988\"/><path d=\"M186 145c15-30 40-28 41-53 15 18 23 37 26 56-23-8-44-11-67-3\" fill=\"#eee8db\"/><rect x=\"261\" y=\"76\" width=\"64\" height=\"88\" fill=\"url(#f-sun)\"/><circle cx=\"292\" cy=\"108\" r=\"19\" fill=\"#edc8a9\"/><path d=\"M261 164v-20l18-20 18 18 14-14 14 16v20\" fill=\"#4c4140\"/><text x=\"35\" y=\"177\" font-size=\"6\" fill=\"#e2dfda\" letter-spacing=\".7\">01 / ARCHITECTURE</text><text x=\"174\" y=\"177\" font-size=\"6\" fill=\"#e2dfda\">02 / OBJECT</text><text x=\"261\" y=\"177\" font-size=\"6\" fill=\"#e2dfda\">03 / EDITORIAL</text></g><text x=\"25\" y=\"198\" font-size=\"6.5\" fill=\"#ddd\" letter-spacing=\"1.4\">04 / CREATIVE WORK &amp; PORTFOLIOS</text></svg>",
 "landing": "<svg viewBox=\"0 0 360 204\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"Product launch landing page concept\"><defs><linearGradient id=\"l-bg\" x2=\"1\" y2=\"1\"><stop stop-color=\"#edb49a\"/><stop offset=\"1\" stop-color=\"#c46643\"/></linearGradient><radialGradient id=\"l-glow\"><stop stop-color=\"#ff985d\" stop-opacity=\".6\"/><stop offset=\"1\" stop-color=\"#ff6d40\" stop-opacity=\"0\"/></radialGradient><linearGradient id=\"l-orb\" x2=\"1\" y2=\"1\"><stop stop-color=\"#ffe3c3\"/><stop offset=\".45\" stop-color=\"#ff915d\"/><stop offset=\"1\" stop-color=\"#99483a\"/></linearGradient></defs><rect width=\"360\" height=\"204\" fill=\"url(#l-bg)\"/><circle cx=\"50\" cy=\"180\" r=\"128\" fill=\"#fff\" opacity=\".08\"/><g class=\"art-window\"><rect x=\"22\" y=\"17\" width=\"316\" height=\"170\" rx=\"8\" fill=\"#171a20\" stroke=\"#dcab94\"/><rect x=\"27\" y=\"22\" width=\"306\" height=\"160\" rx=\"5\" fill=\"#1c1d24\"/><circle cx=\"251\" cy=\"103\" r=\"83\" fill=\"url(#l-glow)\"/><text x=\"37\" y=\"35\" font-size=\"9\" font-weight=\"bold\" fill=\"#f5f2ee\" letter-spacing=\"1\">NEXT.</text><text x=\"320\" y=\"34\" text-anchor=\"end\" font-size=\"6\" fill=\"#c8c4c0\">PRODUCT   FEATURES   JOIN</text><text x=\"37\" y=\"57\" fill=\"#ff9e74\" font-size=\"6\" letter-spacing=\"1.5\">INTRODUCING A NEW WAY</text><text x=\"35\" y=\"85\" font-size=\"29\" fill=\"#fff\" font-weight=\"bold\" letter-spacing=\"-2\">Ready for</text><text x=\"35\" y=\"113\" font-size=\"29\" fill=\"#ff9d71\" font-weight=\"bold\" letter-spacing=\"-2\">what's next.</text><path d=\"M37 124h107m-107 5h82\" stroke=\"#777780\" stroke-width=\"2\"/><rect x=\"37\" y=\"142\" width=\"78\" height=\"18\" rx=\"9\" fill=\"#f8e9dc\"/><text x=\"76\" y=\"154\" font-size=\"6.5\" text-anchor=\"middle\" fill=\"#22232a\">Get early access ↗</text><g transform=\"translate(247 107) rotate(-23)\"><ellipse rx=\"67\" ry=\"34\" fill=\"none\" stroke=\"#f7ae89\" stroke-width=\"1\" opacity=\".6\"/><ellipse rx=\"57\" ry=\"27\" fill=\"none\" stroke=\"#ffc29c\" stroke-width=\"1\" opacity=\".35\"/><circle r=\"36\" fill=\"url(#l-orb)\"/><ellipse rx=\"36\" ry=\"13\" fill=\"none\" stroke=\"#ffdcc0\" stroke-width=\"1\" opacity=\".8\"/><ellipse rx=\"13\" ry=\"36\" fill=\"none\" stroke=\"#a74e39\" stroke-width=\"1\" opacity=\".6\"/><circle cx=\"61\" cy=\"-13\" r=\"4\" fill=\"#ffb98e\"/></g><path d=\"M198 153h105\" stroke=\"#fff\" opacity=\".1\"/><text x=\"300\" y=\"170\" text-anchor=\"end\" font-size=\"6\" fill=\"#b6b5b9\" letter-spacing=\"1\">BUILT FOR MOMENTUM</text></g><text x=\"25\" y=\"198\" font-size=\"6.5\" fill=\"#fff\" letter-spacing=\"1.4\">05 / LAUNCHES &amp; CAMPAIGNS</text></svg>",
 "other": "<svg viewBox=\"0 0 360 204\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"Custom digital platform website concept\"><defs><linearGradient id=\"o-bg\" x2=\"1\" y2=\"1\"><stop stop-color=\"#b8c5c6\"/><stop offset=\"1\" stop-color=\"#688589\"/></linearGradient><linearGradient id=\"o-card\" x2=\"1\" y2=\"1\"><stop stop-color=\"#d1e4e0\"/><stop offset=\"1\" stop-color=\"#88b5ab\"/></linearGradient></defs><rect width=\"360\" height=\"204\" fill=\"url(#o-bg)\"/><path d=\"M0 175 360 0m-360 200 360-175\" stroke=\"#fff\" opacity=\".16\"/><g class=\"art-window\"><rect x=\"22\" y=\"17\" width=\"316\" height=\"170\" rx=\"8\" fill=\"#f6f7f4\"/><rect x=\"22\" y=\"17\" width=\"316\" height=\"22\" rx=\"8\" fill=\"#fbfcf9\"/><text x=\"36\" y=\"32\" fill=\"#1e3d3c\" font-size=\"10\" font-weight=\"bold\">merge.</text><text x=\"322\" y=\"31\" text-anchor=\"end\" font-size=\"6\" fill=\"#536763\">DISCOVER    COMMUNITY    JOIN</text><text x=\"36\" y=\"63\" font-size=\"6\" letter-spacing=\"1.4\" fill=\"#69928a\">A SPACE FOR SOMETHING NEW</text><text x=\"35\" y=\"90\" font-size=\"25\" font-weight=\"bold\" letter-spacing=\"-1.5\" fill=\"#213f3d\">Make room</text><text x=\"35\" y=\"115\" font-size=\"25\" font-weight=\"bold\" letter-spacing=\"-1.5\" fill=\"#213f3d\">for possibility.</text><path d=\"M37 127h112m-112 6h89\" stroke=\"#a2b3aa\" stroke-width=\"2\"/><rect x=\"36\" y=\"143\" width=\"66\" height=\"15\" rx=\"8\" fill=\"#234440\"/><text x=\"69\" y=\"153\" text-anchor=\"middle\" fill=\"#fff\" font-size=\"6\">Explore the idea</text><rect x=\"186\" y=\"45\" width=\"143\" height=\"132\" rx=\"7\" fill=\"#e8efeb\" stroke=\"#d5e0d9\"/><rect x=\"194\" y=\"53\" width=\"127\" height=\"25\" rx=\"5\" fill=\"url(#o-card)\"/><circle cx=\"205\" cy=\"65\" r=\"6\" fill=\"#43746c\"/><path d=\"M218 61h51m-51 6h32\" stroke=\"#638c82\" stroke-width=\"2\"/><rect x=\"194\" y=\"84\" width=\"60\" height=\"42\" rx=\"4\" fill=\"#fff\"/><rect x=\"260\" y=\"84\" width=\"61\" height=\"42\" rx=\"4\" fill=\"#fff\"/><circle cx=\"211\" cy=\"99\" r=\"8\" fill=\"#bdd7cb\"/><path d=\"M200 119h44m22-22h43m-43 8h26m-26 8h34\" stroke=\"#afc4b8\" stroke-width=\"2\"/><rect x=\"194\" y=\"132\" width=\"127\" height=\"37\" rx=\"5\" fill=\"#fff\"/><path d=\"M204 159 223 149 241 154 265 142 288 146 311 137\" fill=\"none\" stroke=\"#639787\" stroke-width=\"2.5\"/><circle cx=\"311\" cy=\"137\" r=\"3\" fill=\"#639787\"/><text x=\"36\" y=\"178\" fill=\"#718d83\" font-size=\"6\" letter-spacing=\".8\">DESIGNED AROUND YOUR VISION</text></g><text x=\"25\" y=\"198\" font-size=\"6.5\" fill=\"#fff\" letter-spacing=\"1.4\">06 / CUSTOM DIGITAL EXPERIENCES</text></svg>"
};

/** The artwork of a website type, with its SVG ids suffixed by `key` so several can share a page (the same on server and browser). */
export function artworkSvg(type: string | null | undefined, key: string): string {
  const svg = type && type in ARTWORK ? ARTWORK[type as CreationType] : ARTWORK.business;
  const suffix = `-${key.replace(/[^a-z0-9]/gi, "").slice(0, 12)}`;
  return svg.replace(/id="([^" ]+)"/g, (_, id) => `id="${id}${suffix}"`).replace(/url\(#([^)]*)\)/g, (_, id) => `url(#${id}${suffix})`);
}
