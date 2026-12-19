import type { Counts, ReportRow } from "./calc";

/**
 * The design's HORA report (RepGet-Impact-v11), as data: the sample that
 * shows what a report looks like. The press articles are real; every social
 * post, relationship and number is made up, and each page that shows them
 * says so. Used by the tests (the design's own totals are the expected
 * answers) and by scripts/impact-sample.mjs, which puts it in a local test
 * database. Type-only imports, so that script can read it without a build.
 */
export const HORA_SAMPLE = {
  name: "HORA",
  subtitle: "Arta care ne unește",
  preparedBy: "Dumitru Culiuc × Image Studio",
  slug: "hora-sample",
  reference: "RGI-HORA-2026",
  topic: "HORAproject",
  cover: "/images/impact/hora-mural.webp",
  periodStart: "2026-10-01",
  periodEnd: "2026-12-31",
  recordedOn: "2026-12-18",
} as const;

export type SampleRow = Pick<ReportRow, "channel" | "relationship" | "publisher" | "title"> & {
  counts: Counts;
  url?: string;
  credit?: boolean;
  summary?: string;
  language?: string;
  /** The title of the post it reposts. */
  original?: string;
};

export const HORA_ROWS: SampleRow[] = [
  { channel: "instagram", relationship: "owned", publisher: "Dumitru Culiuc", title: "HORA in Aielli • Reel", counts: [58320, 3610, 187, 492, 321] },
  { channel: "youtube", relationship: "owned", publisher: "Dumitru Culiuc", title: "Radu Dumbrava | Full episode", counts: [35200, 1820, 134, 221, null] },
  { channel: "facebook", relationship: "owned", publisher: "Image Studio", title: "Behind the mural", counts: [22800, 1140, 108, 308, null] },
  { channel: "tiktok", relationship: "owned", publisher: "Dumitru Culiuc", title: "The final brushstroke", counts: [12080, 820, 49, 82, 92] },
  { channel: "instagram", relationship: "owned", publisher: "Image Studio", title: "A conversation with Radu", counts: [8430, 570, 64, 76, 51] },
  { channel: "network", relationship: "owned", publisher: "Image Studio", title: "The story of HORA", counts: [13800, 830, 74, 96, 44] },
  { channel: "network", relationship: "owned", publisher: "Dumitru Culiuc", title: "HORA • From the director", counts: [6900, 396, 28, 44, 12] },
  { channel: "linkedin", relationship: "owned", publisher: "Dumitru Culiuc", title: "Creating a documentary in Aielli", counts: [3670, 97, 5, 8, null] },
  { channel: "pinterest", relationship: "owned", publisher: "Image Studio", title: "Public art in Abruzzo", counts: [null, null, 3, null, 115] },
  { channel: "x", relationship: "owned", publisher: "Dumitru Culiuc", title: "HORA in Italy", counts: [2350, 66, 8, 4, 8] },
  { channel: "threads", relationship: "owned", publisher: "Image Studio", title: "Filming the mural", counts: [3980, 330, 38, 72, null] },
  { channel: "reddit", relationship: "owned", publisher: "Dumitru Culiuc", title: "Street art in Aielli", counts: [3100, null, 35, 7, null] },
  { channel: "quora", relationship: "owned", publisher: "Dumitru Culiuc", title: "Where to see murals in Italy", counts: [730, null, 3, null, null] },
  { channel: "bluesky", relationship: "owned", publisher: "Image Studio", title: "HORA • A first look", counts: [null, 67, 13, 22, null] },
  { channel: "instagram", relationship: "contributor", publisher: "Radu Dumbrava", title: "A mural for Aielli", counts: [18420, 1200, 88, 102, 320] },
  { channel: "tiktok", relationship: "mention", publisher: "Arte Urbana", title: "The colors of HORA", counts: [24500, 901, 34, 120, 48] },
  { channel: "facebook", relationship: "repost", publisher: "Abruzzo Culture", title: "A new perspective on Aielli", counts: [8340, 305, 41, null, null], original: "Behind the mural" },
  { channel: "network", relationship: "repost", publisher: "Creative Italy", title: "Discover HORA in Abruzzo", counts: [3280, 104, 22, null, null], original: "The story of HORA" },
  { channel: "network", relationship: "mention", publisher: "Art Journal", title: "The people behind HORA", counts: [2150, 204, 10, 36, 19] },
  { channel: "facebook", relationship: "repost", publisher: "Aielli Stories", title: "Watch the making of HORA", counts: [null, null, null, null, null], original: "Behind the mural" },
  { channel: "article", relationship: "mention", publisher: "Ministry of Culture of Moldova", title: "HORA unveiled in Aielli", counts: [null, null, null, null, null], url: "https://mc.gov.md/ro/content/muralul-hora-realizat-de-artistul-moldovean-radu-dumbrava-fost-inaugurat-italia", credit: true, summary: "The Ministry names Dumitru Culiuc as the director who filmed the mural’s creation and is preparing a documentary.", language: "RO" },
  { channel: "article", relationship: "mention", publisher: "Moldova 1", title: "The Moldovan hora at Borgo Universo", counts: [null, null, null, null, null], url: "https://www.moldova1.md/p/87424/", summary: "English language coverage of Radu Dumbrava’s mural and its connection to Moldovan tradition.", language: "EN" },
  { channel: "article", relationship: "mention", publisher: "Ziar.md", title: "A Moldovan dance on the walls of Aielli", counts: [null, null, null, null, null], url: "https://www.ziar.md/foto-hora-moldoveneasca-pictata-pe-zidurile-unei-localitati-din-italia-muralul-a-fost-realizat-de-artistul-radu-dumbrava/", summary: "A photo story about the mural and the collaboration behind it.", language: "RO" },
  { channel: "article", relationship: "mention", publisher: "Radio Moldova", title: "A new mural at the open air museum", counts: [null, null, null, null, null], url: "https://www.radiomoldova.md/p/87058/hora-moldoveneasca-celebrata-in-italia-un-mural-inaugurat-la-faimosul-muzeu-in-aer-liber-borgo-universo", summary: "A report on the unveiling and the town’s collection of contemporary art.", language: "RO" },
  { channel: "article", relationship: "mention", publisher: "Realitatea.md", title: "A mural dedicated to the hora in Abruzzo", counts: [null, null, null, null, null], url: "https://realitatea.md/un-mural-dedicat-horei-moldovenesti-inaugurat-in-regiunea-abruzzo-din-italia/", summary: "Coverage of the artwork as part of the Borgo Universo project.", language: "RO" },
  { channel: "article", relationship: "mention", publisher: "TV8 Moldova", title: "A painted invitation to discover Moldova", counts: [null, null, null, null, null], url: "https://tv8.md/2026/10/12/foto-hora-din-moldova-ilustrata-pe-un-perete-din-italia-invitatie-de-a-ne-descoperi-tara/310641", summary: "Coverage of the mural and the cultural invitation behind the project.", language: "RO" },
];

/** The design's curve: social views per day. Invented, like the numbers above. */
export const HORA_HISTORY: [day: string, views: number][] = [
  ["2026-12-05", 2000],
  ["2026-12-06", 8500],
  ["2026-12-07", 13667],
  ["2026-12-08", 39067],
  ["2026-12-09", 51667],
  ["2026-12-10", 57500],
  ["2026-12-11", 84667],
  ["2026-12-12", 103500],
  ["2026-12-13", 108000],
  ["2026-12-14", 118500],
  ["2026-12-15", 156000],
  ["2026-12-16", 183667],
  ["2026-12-17", 193667],
  ["2026-12-18", 228050],
];
