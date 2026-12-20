import type { ReportRow } from "./calc";
import { HORA_HISTORY, HORA_ROWS, HORA_SAMPLE } from "./hora-sample";
import { SAMPLE_SLUG } from "./page-links";
import type { PublicReport } from "./report";

/**
 * The report everybody can open before they have one: /impact/sample, built
 * from the design's HORA data without the database, so it is there on every
 * installation and no customer's project is ever used as an example. Its
 * address and reference are reserved: "sample" is in RESERVED_SLUGS, and no
 * project gets a reference that ends in a word. Pure.
 */
export const SAMPLE_REFERENCE = "RGI-HORA-SAMPLE";
/** The sample portfolio's heading: the business in the design. */
export const SAMPLE_BUSINESS = "Image Studio";
/** The story behind the sample, on the photographer's own website (the design's link). */
export const SAMPLE_STORY_URL = "https://imagestudio.com/editorial/post/hora-documentary-moldova-italy/";

const rows: ReportRow[] = HORA_ROWS.map((row, index) => ({
  id: `sample-${index}`,
  channel: row.channel,
  relationship: row.relationship,
  publisher: row.publisher,
  handle: null,
  title: row.title,
  url: row.url ?? null,
  evidenceUrl: null,
  recordedOn: HORA_SAMPLE.recordedOn,
  counts: row.counts,
  source: "manual",
  backlink: false,
  credit: row.credit ?? false,
  summary: row.summary ?? null,
  original: row.original ?? null,
}));

export const SAMPLE_REPORT: PublicReport = {
  slug: SAMPLE_SLUG,
  name: HORA_SAMPLE.name,
  subtitle: HORA_SAMPLE.subtitle,
  preparedBy: HORA_SAMPLE.preparedBy,
  reference: SAMPLE_REFERENCE,
  coverUrl: HORA_SAMPLE.cover,
  topic: HORA_SAMPLE.topic,
  sample: true,
  date: HORA_SAMPLE.recordedOn,
  rows,
  trend: HORA_HISTORY.map(([day, views]) => ({ day, views })),
};
