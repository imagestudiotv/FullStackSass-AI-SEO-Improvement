/**
 * The writing sample on /ai-blog-writer: Image Studio's "Film Production in
 * Rome: Studios, Crews and Permits Explained", as published on imagestudio.com
 * on 4 December 2026 (Daniel, 2026-12-08: "update our current writing example
 * article with this new one more updated sample"). It replaced the Lake Como
 * wedding excerpt of the 2026-11-27 mockup.
 *
 * THE WHOLE ARTICLE, word for word: the standfirst, the opening, the TL;DR,
 * every heading, paragraph, list and table, the FAQ, its pictures with their
 * own alt text, its links to Image Studio's pages, and the boxes RepGet adds
 * to an article (the brand box, the process graphic, the visit box, the
 * closing banner and the contact box). Left out: the site's own frame (menu,
 * byline, "Get Featured", the advertisement slot, "Recommended"), and the
 * contact box's e-mail address and phone number - the box links to Image
 * Studio's contact page instead.
 *
 * The pictures are copies in public/images/ai-blog-writer-sample/ (webp, at
 * most 1200px wide), as the earlier sample's picture was: a page of ours never
 * depends on another site's files. `source` credits and links the original.
 *
 * In English on every language's page (lang="en"), as before.
 *
 * Inline markup in the text: [words](https://...) is a link, **words** bold.
 * Nothing else is interpreted (sampleInline).
 */

export type SampleImage = { src: string; alt: string; width: number; height: number };

export type SampleBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "image"; image: SampleImage }
  /** The boxes RepGet places in an article: brand, visit (with an address), closing banner, contact. */
  | { kind: "box"; label?: string; title?: string; body: string; address?: string; logo?: boolean; link?: { label: string; href: string } };

export type SampleSection = {
  id: string;
  heading: string;
  blocks: SampleBlock[];
  subsections: { id: string; heading: string; blocks: SampleBlock[] }[];
};

export type AiBlogWriterSample = {
  lang: "en";
  title: string;
  credit: string;
  /** The published original: credited and linked under the article. */
  source: { name: string; url: string; label: string };
  tldr: string[];
  /** The standfirst and the opening paragraphs. */
  intro: string[];
  image: SampleImage;
  /** Between the cover and the first heading: the brand box. */
  afterCover: SampleBlock[];
  sections: SampleSection[];
  faqHeading: string;
  faq: { question: string; answer: string }[];
  /** After the FAQ: the closing banner and the contact box. */
  closing: { heading: string; id: string; blocks: SampleBlock[] }[];
};

const IMAGES = "/images/ai-blog-writer-sample";
const SITE = "https://imagestudio.com";
const LOGO = `${IMAGES}/image-studio-logo.webp`;

/** The logo inside the boxes; it has no alt of its own here (the box names Image Studio), so it is not counted as a picture. */
export const SAMPLE_BOX_LOGO = LOGO;

export const AI_BLOG_WRITER_SAMPLE: AiBlogWriterSample = {
  lang: "en",
  title: "Film Production in Rome: Studios, Crews and Permits Explained",
  credit: "Image Studio / Film production · imagestudio.com",
  source: {
    name: "Image Studio",
    url: `${SITE}/editorial/post/film-production-in-rome-studios-crews-and-permits-explained/`,
    label: "Read the original on imagestudio.com",
  },
  tldr: [
    "Decide first whether you need full production or only a crew, because that choice sets your budget and timeline.",
    "Assume any street, monument or private venue needs its own permission, and ask each company how much lead time it needs.",
    "Treat drone shots over Rome as a separate clearance task, never as something added on the day.",
    "Judge a company by portfolio fit, a named creative lead and a transparent proposal, not by its size.",
    "Choose Rome for heritage, narrative and destination storytelling, and Milan for fashion, design and contemporary settings.",
  ],
  intro: [
    "Planning film production in Rome? We explain how studios, local crews and permits work, what drives cost, and when Milan is the better base for your shoot.",
    `If you are planning [film production in Rome](${SITE}/film-production/) for a brand, agency or artist, this guide explains what a local production company takes on, how permits and drone clearance work in general terms, and when a studio beats a real location. It also covers what drives cost, which questions to ask before signing, and whether Rome or Milan suits your campaign better.`,
    "I have written it for people who need to make a decision, not for people browsing. Where a choice depends on your project, I say so and recommend a direction.",
  ],
  image: {
    src: `${IMAGES}/film-production-rome-cover.webp`,
    alt: "Film Production in Rome: Studios, Crews and Permits Explained",
    width: 1200,
    height: 675,
  },
  afterCover: [
    {
      kind: "box",
      logo: true,
      body: "Image Studio produces films, commercials, music videos and documentaries in Rome, Milan and across Italy.",
      link: { label: "Visit Image Studio", href: `${SITE}/` },
    },
  ],
  sections: [
    {
      id: "sample-what-hiring-covers",
      heading: "What Hiring a Film Production Company in Rome Actually Covers",
      blocks: [
        { kind: "p", text: `A [production company in Rome](${SITE}/film-production/) handles creative direction, crew, locations, permits, logistics and post-production, so that an international brand or agency arrives to a shoot that is already prepared. You should be walking onto a set that works, not solving problems in a language you do not speak.` },
        { kind: "p", text: `A full-service company manages every phase. At [Image Studio](${SITE}/), for example, the process runs from concept and pre-production to filming, editing, colour grading and delivery. Each phase has its own decisions: casting and location scouting in pre-production, crew and equipment on the day, and format and platform versions in post.` },
        { kind: "p", text: "For foreign clients, a locally based creative and production team is the practical difference. Local producers know the suppliers, speak the language of the permit offices and schedule realistically around a city where traffic, closures and tourist flows can quietly ruin a call sheet." },
        { kind: "p", text: "My recommendation: decide early whether you need full production or only a crew. Everything else, from cost to the number of people you need to coordinate, follows from that choice." },
      ],
      subsections: [],
    },
    {
      id: "sample-full-service-or-freelance",
      heading: "Full-Service Production Company or Freelance Crew in Rome",
      blocks: [],
      subsections: [
        {
          id: "sample-full-service-right-call",
          heading: "When a full-service company is the right call",
          blocks: [
            { kind: "p", text: "A full-service production company takes on creative direction, insurance, permits, crew coordination and post-production under one contract. You deal with one producer, and one party is accountable when something changes." },
            {
              kind: "image",
              image: {
                src: `${IMAGES}/film-production-set.webp`,
                alt: "Professional camera crew filming an action scene on a cinematic film production set",
                width: 1200,
                height: 688,
              },
            },
            { kind: "p", text: `This model suits campaigns, [branded content](${SITE}/commercial/) and [music videos](${SITE}/music-video/) with several locations, talent, wardrobe and multiple deliverables. The more moving parts, the more you benefit from a single team that owns the whole result.` },
          ],
        },
        {
          id: "sample-freelancers-or-fixer",
          heading: "When booking freelancers or a fixer works",
          blocks: [
            { kind: "p", text: `If your team brings its own director and producer, a local fixer plus a freelance crew can be enough. The fixer handles permits, locations and local contacts, while you [hire a director of photography](${SITE}/author/dumitru-culiuc/), sound recordist and editor individually.` },
            { kind: "p", text: "The risk is gaps in accountability. When the permit, the location and the camera crew each sit with a different person, nobody owns the problem that falls between them. Be clear in writing about who carries insurance and who answers for delays." },
          ],
        },
        {
          id: "sample-full-service-vs-freelance-table",
          heading: "Full-Service Production Company vs Freelance Crew at a Glance",
          blocks: [
            {
              kind: "table",
              head: ["Attribute", "Full-service production company", "Freelance crew with fixer"],
              rows: [
                ["Scope", "Concept to delivery", "Specific roles you book"],
                ["Who holds responsibility", "One producer and company", "Split across individuals"],
                ["Cost factors", "Production fee plus line items", "Day rates plus your own management time"],
                ["Coordination effort", "Low for the client", "High for the client"],
                ["Creative direction", "Provided in-house", "Brought by the client"],
                ["Best fit", "Campaigns and branded content", "Small shoots with an experienced visiting team"],
                ["Main risk", "Choosing a poor creative match", "Gaps in accountability"],
              ],
            },
            { kind: "p", text: `My view by project type: for campaigns, branded content and anything with talent or several locations, hire a full-service company. For a [short social media](${SITE}/social-media/) shoot where your own producer is travelling with you, a fixer and a small freelance crew is often the more proportionate option.` },
            {
              kind: "image",
              image: {
                src: `${IMAGES}/how-image-studio-manages-a-production.webp`,
                alt: "How Image Studio Manages a Production. 1. Initial consultation; 2. Tailored production strategy and proposal; 3. Concept and pre-production; 4. Filming; 5. Editing, colour grading and delivery",
                width: 1200,
                height: 675,
              },
            },
          ],
        },
      ],
    },
    {
      id: "sample-filming-permits",
      heading: "Filming Permits in Rome: Who Grants Them and What to Plan For",
      blocks: [
        { kind: "p", text: "Permits are where foreign productions most often underestimate Rome. The rules depend on where you shoot, who owns the space and what equipment you bring, so treat the points below as orientation rather than a checklist." },
      ],
      subsections: [
        {
          id: "sample-public-spaces",
          heading: "Public spaces and the historic centre",
          blocks: [
            { kind: "p", text: "Filming on public land in Rome generally requires authorisation from the municipality, particularly when you occupy space with crew, equipment or vehicles. The Roma Lazio Film Commission is the regional reference point for productions working in the city and the wider region." },
            { kind: "p", text: "The historic centre adds complexity: heavy pedestrian flows, traffic-limited zones and sensitive sites close to one another. Fees and lead times vary, which is why I would not trust anyone quoting a universal figure." },
          ],
        },
        {
          id: "sample-monuments-venues",
          heading: "Monuments, archaeological sites and private venues",
          blocks: [
            { kind: "p", text: "Heritage sites, churches, museums and private properties need separate permission from their owners or managing bodies. A municipal permit for the street outside does not cover the courtyard, the nave or the gallery inside." },
            { kind: "p", text: "Conditions differ site by site. Some restrict hours, crew size or lighting, and some refuse commercial filming altogether. Your production company should confirm the rules for each location before it reaches your mood board." },
          ],
        },
        {
          id: "sample-drones",
          heading: "Drones over the city",
          blocks: [
            { kind: "p", text: `[Drone cinematography in Rome](${SITE}/drone/) needs specific clearance. Italian aviation rules apply, and large parts of the city sit within restricted airspace, including the area around the historic centre. Vatican City is a separate state with its own rules entirely.` },
            { kind: "p", text: "An experienced local team plans drone shots as a distinct task, with its own approvals and backup options if clearance is not granted." },
            { kind: "p", text: "The most useful question you can ask any company: how do you handle permits, and how much lead time do you need for this specific plan? A clear, site-by-site answer is a good sign." },
          ],
        },
      ],
    },
    {
      id: "sample-studios-or-locations",
      heading: "Studios or Real Locations: Choosing Where Your Rome Shoot Happens",
      blocks: [],
      subsections: [
        {
          id: "sample-soundstages",
          heading: "Soundstages and studio spaces",
          blocks: [
            { kind: "p", text: "Rome has a long studio heritage, and Cinecittà is its best-known example. Beyond the famous name, the point is control: you set the light, the sound, the schedule and the set." },
            {
              kind: "image",
              image: {
                src: `${IMAGES}/director-on-italian-street.webp`,
                alt: "Director coordinating a shoot with crew adjusting cameras and lighting on an urban Italian street",
                width: 1200,
                height: 675,
              },
            },
            { kind: "p", text: "Controlled studio space suits product-led commercials, music videos built around a constructed look, and any shoot that cannot afford weather or crowd delays." },
          ],
        },
        {
          id: "sample-on-location",
          heading: "Shooting on location in Rome and Lazio",
          blocks: [
            { kind: "p", text: "Real locations give you what no set can fully reproduce: architecture with centuries of texture, natural light across stone and the atmosphere of a working city. Lazio adds coastline, countryside and hill towns within reach of Rome." },
            { kind: "p", text: "The trade-offs are real. Crowds, tourist seasons, summer heat, weather and permit complexity all affect how much you can shoot in a day." },
          ],
        },
        {
          id: "sample-studio-vs-location-table",
          heading: "Studio Shoot vs Location Shoot at a Glance",
          blocks: [
            {
              kind: "table",
              head: ["Attribute", "Studio shoot", "Location shoot"],
              rows: [
                ["Control", "Full control of light and sound", "Limited, depends on site and time"],
                ["Atmosphere", "Built through set design", "Comes from the place itself"],
                ["Permits", "Usually simple", "Often several, per site"],
                ["Weather risk", "Minimal", "Significant"],
                ["Crowd management", "Not needed", "Often essential"],
                ["Cost factors", "Stage hire, set build, lighting", "Permits, location fees, logistics, contingency"],
                ["Best fit", "Product, music video, controlled looks", "Destination, narrative and luxury storytelling"],
              ],
            },
            { kind: "p", text: "For many campaigns, I think a hybrid is the most considered choice: studio days for product and dialogue, plus one or two carefully chosen locations that give the film its sense of place. You get atmosphere without staking the whole schedule on the weather." },
          ],
        },
      ],
    },
    {
      id: "sample-costs-and-choosing",
      heading: "What Film Production in Italy Costs and How to Choose a Company",
      blocks: [],
      subsections: [
        {
          id: "sample-budget-factors",
          heading: "The factors that shape a production budget",
          blocks: [
            { kind: "p", text: "There is no honest single price for a film production company in Italy. The budget is built from these drivers:" },
            {
              kind: "list",
              items: [
                "**Shoot days:** the largest multiplier for crew and equipment.",
                "**Crew size:** a lean documentary unit and a full commercial crew are very different budgets.",
                "**Locations and permits:** fees, site requirements and the number of moves per day.",
                "**Equipment:** cameras, lenses, lighting, grip and drone units.",
                "**Travel and accommodation:** especially for productions spread across regions.",
                "**Talent:** casting, fees and usage terms.",
                "**Post-production scope:** editing, colour grading, sound and graphics.",
                "**Deliverables:** each platform version and aspect ratio adds work.",
              ],
            },
          ],
        },
        {
          id: "sample-questions-to-ask",
          heading: "Questions to ask before you hire",
          blocks: [
            {
              kind: "list",
              items: [
                "Who directs, and will that person be on set?",
                "Who handles permits and insurance, and what does each cover?",
                "What is included in post-production and colour grading?",
                "How many revision rounds are included, and what happens after that?",
                "Which usage rights come with the final film and imagery, and for how long?",
              ],
            },
            { kind: "p", text: "To judge the best film production in Italy for your project, look at portfolio fit and editorial direction before size. A large company with the wrong visual language is a worse choice than a smaller team whose work already looks like your brief. Track record matters too: Image Studio, for its part, brings more than 14 years of experience, over 250 productions and more than 150 million online views." },
          ],
        },
        {
          id: "sample-red-flags",
          heading: "Red flags in a proposal",
          blocks: [
            { kind: "p", text: "Be cautious with vague line items such as “production costs” without breakdown, no clarity on who obtains permits, and no named creative lead. A proposal that cannot tell you who is responsible for the image is telling you something important." },
            {
              kind: "box",
              label: "Image Studio",
              title: "Plan Your Rome Shoot With Us",
              body: "Visit Image Studio in Rome to talk through locations, permits and crew for your production.",
              address: "Image Studio, Via Della Stazione di Cesano 542, 00123 Rome, Italy",
              link: {
                label: "Get directions",
                href: "https://www.google.com/maps/dir/?api=1&destination=Image%20Studio%2C%20Via%20Della%20Stazione%20di%20Cesano%20542%2C%2000123%20Rome%2C%20Italy",
              },
            },
          ],
        },
      ],
    },
    {
      id: "sample-rome-or-milan",
      heading: "Rome or Milan: Which City Suits Your Commercial Production",
      blocks: [],
      subsections: [
        {
          id: "sample-why-rome",
          heading: "Why brands choose Rome",
          blocks: [
            { kind: "p", text: "Rome offers historic and cinematic locations, a deep film heritage and established studio infrastructure. It suits narrative work, destination storytelling and luxury brands that want a sense of history and place in the frame." },
            {
              kind: "image",
              image: {
                src: `${IMAGES}/lakeside-convertible-campaign.webp`,
                alt: "Editorial commercial campaign with a couple in a vintage convertible on an Italian lakeside road",
                width: 1200,
                height: 688,
              },
            },
          ],
        },
        {
          id: "sample-why-milan",
          heading: "Why brands choose Milan",
          blocks: [
            { kind: "p", text: "Milan is Italy’s fashion and design capital, with contemporary architecture, agencies and many brand headquarters close at hand. It suits fashion, product and corporate work, and projects that need a clean, modern visual character." },
          ],
        },
        {
          id: "sample-rome-vs-milan-table",
          heading: "Rome vs Milan at a Glance",
          blocks: [
            {
              kind: "table",
              head: ["Attribute", "Rome", "Milan"],
              rows: [
                ["Visual character", "Historic, warm, cinematic", "Contemporary, architectural, refined"],
                ["Typical projects", "Narrative, destination, luxury hospitality", "Fashion, design, product, corporate"],
                ["Location style", "Piazzas, ruins, palazzi, coast nearby", "Modern districts, showrooms, design spaces"],
                ["Industry ecosystem", "Film heritage and studio infrastructure", "Fashion houses, agencies, brand offices"],
                ["Logistics", "Dense historic centre, heavy tourism", "Compact business city, easier access"],
                ["Best fit", "Storytelling built on place", "Brand work built on style and product"],
              ],
            },
            { kind: "p", text: `You do not always have to choose. A company with offices in both cities, as Image Studio has in Rome and Milan, can shoot in either or split a campaign across both, for example fashion stills in Milan and a narrative film in Rome under the same [creative direction](${SITE}/editorial/post/building-a-music-video-production-crew-key-roles/).` },
          ],
        },
      ],
    },
    {
      id: "sample-our-perspective",
      heading: "Our Perspective",
      blocks: [
        { kind: "p", text: "We believe editorial direction comes before the camera. For us, creative direction, production and visual storytelling are one connected process, so the decisions made at concept stage are still guiding the frame on the shoot day and the grade in the edit suite." },
        { kind: "p", text: "Photography and film can be developed under one creative vision, which keeps a campaign consistent across every format. For international clients producing in Italy, we provide a locally based creative and production team from our offices in Rome and Milan, working throughout Italy and internationally." },
        { kind: "p", text: `We bring together a network of directors, cinematographers, editors and creative collaborators, and we can manage the full process from concept and pre-production to filming, editing, colour grading and delivery, with AI-assisted creative production alongside film and photography where it serves the work. If you are weighing a shoot in Rome or Milan, you can [tell us about your project through our contact page](${SITE}/contact/).` },
      ],
      subsections: [],
    },
  ],
  faqHeading: "Frequently asked questions",
  faq: [
    {
      question: "Do I need a permit to film on the streets of Rome for a commercial?",
      answer: "In most cases, yes. Commercial filming on public land generally requires authorisation from the municipality, and the requirements depend on the location, crew size and equipment involved.",
    },
    {
      question: "Can a foreign brand shoot in Italy without hiring an Italian production company?",
      answer: "It is possible, but you will still need someone local to handle permits, suppliers and logistics. Many foreign teams use a fixer at minimum, while larger campaigns usually work with a full-service local company.",
    },
    {
      question: "How far in advance should we start planning a shoot in Rome?",
      answer: "Start as early as you can, because permit lead times vary by site and by type of request. Ask your production company for a timeline based on your actual locations rather than relying on a general rule.",
    },
    {
      question: "Is it possible to fly a drone over Rome’s historic centre?",
      answer: "Only with specific clearance, and it is not always granted. Much of central Rome sits within restricted airspace, so drone shots need early planning and a fallback option.",
    },
    {
      question: "Can the same team shoot the campaign photography and the film on the same days?",
      answer: "Yes, when both are planned under one creative vision with separate photo and film units. Image Studio develops photography and film together, which keeps the imagery consistent and makes efficient use of locations and talent.",
    },
    {
      question: "Which time of year is easiest for shooting on location in Rome?",
      answer: "Spring and autumn are generally the most comfortable, with milder light and temperatures than high summer. Crowds remain a factor in any season, so schedule around early mornings and plan for permits regardless of the month.",
    },
  ],
  closing: [
    {
      id: "sample-talk-to-us",
      heading: "Talk to Us About Your Rome Production",
      blocks: [
        {
          kind: "box",
          logo: true,
          title: "Planning a film production in Rome?",
          body: "Talk to Image Studio about bringing creative direction, production and drone cinematography together under one vision for your project.",
          link: { label: "Visit Image Studio", href: `${SITE}/` },
        },
        {
          kind: "box",
          label: "Image Studio",
          body: "Get in touch with Image Studio for a tailored production proposal covering crew, permits and locations in Rome.",
          link: { label: "Contact Image Studio", href: `${SITE}/contact/` },
        },
      ],
    },
  ],
};

/** A piece of a line of sample text: words, bold words, or a link. */
export type InlinePart = { text: string; bold?: true; href?: string };

const INLINE = /\[([^\]]+)\]\((https:\/\/[^)\s]+)\)|\*\*([^*]+)\*\*/g;

/** Splits a line's [link](url) and **bold** markup into parts; everything else is plain text. */
export function sampleInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let at = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > at) parts.push({ text: text.slice(at, index) });
    if (match[1] !== undefined) parts.push({ text: match[1], href: match[2] });
    else parts.push({ text: match[3], bold: true });
    at = index + match[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/** The plain words of a line, markup removed. */
export function samplePlain(text: string): string {
  return sampleInline(text)
    .map((part) => part.text)
    .join("");
}

/** Every block of the sample, in reading order. */
export function sampleBlocks(sample: AiBlogWriterSample): SampleBlock[] {
  return [
    ...sample.afterCover,
    ...sample.sections.flatMap((section) => [...section.blocks, ...section.subsections.flatMap((sub) => sub.blocks)]),
    ...sample.closing.flatMap((part) => part.blocks),
  ];
}

/** The text of a block, for counting words. */
function blockText(block: SampleBlock): string[] {
  switch (block.kind) {
    case "p":
      return [samplePlain(block.text)];
    case "list":
      return block.items.map(samplePlain);
    case "table":
      return [...block.head, ...block.rows.flat()];
    case "image":
      return [];
    case "box":
      return [block.label ?? "", block.title ?? "", block.body, block.address ?? "", block.link?.label ?? ""];
  }
}

/** Every link in the sample's text and boxes. */
export function sampleLinks(sample: AiBlogWriterSample): string[] {
  const lines = [
    ...sample.intro,
    ...sample.tldr,
    ...sampleBlocks(sample).flatMap((block) => (block.kind === "p" ? [block.text] : block.kind === "list" ? block.items : [])),
  ];
  const inText = lines.flatMap((line) => sampleInline(line).flatMap((part) => (part.href ? [part.href] : [])));
  const inBoxes = sampleBlocks(sample).flatMap((block) => (block.kind === "box" && block.link ? [block.link.href] : []));
  return [...inText, ...inBoxes];
}

/** What the sample's side panel counts: measured from the sample itself, never typed in. */
export type SampleStats = {
  words: number;
  sections: number;
  subheadings: number;
  questions: number;
  picturesWithAlt: number;
  outsideLinks: number;
};

export function sampleStats(sample: AiBlogWriterSample): SampleStats {
  const text = [
    ...sample.tldr,
    ...sample.intro.map(samplePlain),
    ...sample.sections.flatMap((section) => [
      section.heading,
      ...section.subsections.map((sub) => sub.heading),
    ]),
    ...sampleBlocks(sample).flatMap(blockText),
    sample.faqHeading,
    ...sample.faq.flatMap((item) => [item.question, item.answer]),
    ...sample.closing.map((part) => part.heading),
  ].join(" ");
  const pictures = [sample.image, ...sampleBlocks(sample).flatMap((block) => (block.kind === "image" ? [block.image] : []))];
  const home = new URL(sample.source.url).host;
  return {
    words: text.split(/\s+/).filter(Boolean).length,
    // The FAQ and the closing contact are H2s of their own, as in the published article.
    sections: sample.sections.length + (sample.faq.length > 0 ? 1 : 0) + sample.closing.length,
    subheadings: sample.sections.reduce((sum, section) => sum + section.subsections.length, 0),
    questions: sample.faq.length,
    picturesWithAlt: pictures.filter((picture) => picture.alt.trim()).length,
    // Links that leave the article's own website (its links to Image Studio's pages are internal links there).
    outsideLinks: sampleLinks(sample).filter((href) => new URL(href).host !== home).length,
  };
}
