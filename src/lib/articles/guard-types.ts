import { z } from "zod";

/**
 * The shared shapes of the safer article writer (lib/articles/article-guard.ts).
 * Pure: no database, no model. Every stored value is read back through a
 * schema here, and anything malformed reads as "no result", never as "passed".
 */

/** Who the customer is, for deciding whose offer a page or a sentence talks about. */
export const sellerContextSchema = z.object({
  /** The business's name and the other names it goes by. */
  ownNames: z.array(z.string()),
  /** Lower-case hosts of its own website, with and without "www.". */
  ownHosts: z.array(z.string()),
  industry: z.string().nullable(),
  /** What it sells. */
  services: z.array(z.string()),
  country: z.string().nullable(),
  language: z.string().nullable(),
  /** City or region, when it is local. */
  area: z.string().nullable(),
  /** Places it says it works in. */
  places: z.array(z.string()),
  servesWidely: z.boolean(),
  /** Known competitors, from both stores. Either field may be missing. */
  competitors: z.array(z.object({ name: z.string().nullable(), host: z.string().nullable() })),
  /**
   * Competitors the customer itself named in the instructions for THIS
   * article, the only permission to write about one. Never from a topic, a
   * keyword, a predicted format or a web page.
   */
  allowedCompetitors: z.array(z.string()),
});
export type SellerContext = z.infer<typeof sellerContextSchema>;

/** A seller research found and refused as a source (lib/articles/source-policy.ts). */
export const excludedSellerSchema = z.object({ host: z.string(), name: z.string().nullable() });
export type ExcludedSeller = z.infer<typeof excludedSellerSchema>;

/** One thing the customer sells, as its own page states it (lib/quality/offers.ts). */
export const verifiedOfferSchema = z.object({
  /** "O1", "O2"... : how a prompt and a check name it. */
  id: z.string(),
  name: z.string(),
  /** The page's own words, kept with quantity, unit and "from": "Platou pentru 6 persoane, de la 180 lei". */
  quote: z.string(),
  /** The amount as written ("de la 180 lei"), or null when the page gives no price. */
  price: z.string().nullable(),
  /** The page that says so: the customer's own website. Null for a fact the owner typed. */
  url: z.string().nullable(),
  pageTitle: z.string().nullable(),
  origin: z.enum(["page", "customer"]),
  /** When it was read, ISO. */
  observedAt: z.string(),
});
export type VerifiedOffer = z.infer<typeof verifiedOfferSchema>;

/** One grammatical person for the whole article (lib/articles/voice-plan.ts). */
export const voicePlanSchema = z.object({
  person: z.enum(["i", "we", "neutral"]),
  /** What decided it. */
  basis: z.enum(["setting", "site_examples", "default"]),
});
export type VoicePlan = z.infer<typeof voicePlanSchema>;

/** Why research came out as it did: counts per outcome, never page text or addresses. */
export const researchDiagnosticsSchema = z.object({
  outcome: z.string(),
  counts: z.record(z.string(), z.number()),
  searches: z.number(),
  candidates: z.number(),
  read: z.number(),
  sellersExcluded: z.number(),
});
export type ResearchDiagnostics = z.infer<typeof researchDiagnosticsSchema>;

/** What the meaning check (one model call) says about the finished text. */
export const EVIDENCE_FINDING_KINDS = ["unsupported", "competitor", "delivery", "offer", "usefulness", "language", "voice"] as const;
export const evidenceFindingSchema = z.object({ kind: z.enum(EVIDENCE_FINDING_KINDS), text: z.string(), excerpt: z.string().nullable() });
export type EvidenceFinding = z.infer<typeof evidenceFindingSchema>;

/* ----------------------------- the assessment ----------------------------- */

/** pass and not_applicable are the only results that count as fine. */
export const CHECK_STATUSES = ["pass", "warning", "block", "unavailable", "not_applicable"] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

/** What is checked. Every assessment has at least one result for each of MANDATORY_COMPONENTS. */
export const CHECK_COMPONENTS = ["evidence", "research", "competitors", "prices", "conditions", "offer", "links", "voice", "language", "format", "media"] as const;
export type CheckComponent = (typeof CHECK_COMPONENTS)[number];
export const MANDATORY_COMPONENTS: readonly CheckComponent[] = ["evidence", "competitors", "prices", "conditions", "offer", "links", "language", "format"];

export const CHECK_FIELDS = ["title", "slug", "meta", "body", "image", "banner"] as const;
export type CheckField = (typeof CHECK_FIELDS)[number];

export const assessmentCheckSchema = z.object({
  component: z.enum(CHECK_COMPONENTS),
  status: z.enum(CHECK_STATUSES),
  /** A fixed word for counting and for the reviewer's text, e.g. "competitor_named". Never page text. */
  code: z.string(),
  field: z.enum(CHECK_FIELDS).nullable(),
  /** One plain English sentence for the RepGet team. Never shown to the customer. */
  detail: z.string(),
  /** The words of the article it is about, at most 200 characters. */
  excerpt: z.string().nullable(),
});
export type AssessmentCheck = z.infer<typeof assessmentCheckSchema>;

/** What the local checks compare against, kept so an edited text can be checked again without any new call. */
export const assessmentBasisSchema = z.object({
  topic: z.object({ title: z.string(), targetKeyword: z.string().nullable(), intent: z.string().nullable() }),
  language: z.string().nullable(),
  seller: sellerContextSchema,
  excludedSellers: z.array(excludedSellerSchema),
  offers: z.array(verifiedOfferSchema),
  /** Everything else the business states about itself: profile, selling points, owner facts, facts sheet. */
  ownStatements: z.array(z.string()),
  voice: voicePlanSchema,
  links: z.object({
    /** The partner link, carried partner links and the business's social profiles. */
    allowedUrls: z.array(z.string()),
    internalLinkTarget: z.number(),
    /** The "Sources" list is on: links inside that block may go to the research sources. */
    sources: z.boolean(),
  }),
});
export type AssessmentBasis = z.infer<typeof assessmentBasisSchema>;

export const ASSESSMENT_POLICY = "2026-12-17.1";

export const articleAssessmentSchema = z.object({
  version: z.literal(1),
  policy: z.string(),
  /** reviewHash (lib/articles/review.ts) of exactly the text that was checked. */
  revision: z.string().min(1),
  /** A fingerprint of its readable words only (final-check.ts): the meaning check stays valid while they are the same, also when a picture changes. */
  textRevision: z.string().optional(),
  assessedAt: z.string(),
  checks: z.array(assessmentCheckSchema),
  basis: assessmentBasisSchema,
});
export type ArticleAssessment = z.infer<typeof articleAssessmentSchema>;

/** A stored assessment, or null for none or a malformed one (articles.assessment). */
export function readAssessment(value: unknown): ArticleAssessment | null {
  const parsed = articleAssessmentSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * The one verdict every path reads. "clear" only when the assessment is of
 * exactly this text, every mandatory component has a result, and every result
 * is pass or not_applicable. "blocked" when a block stands. Everything else,
 * a missing or stale result included, is "review": a person decides.
 */
export function assessmentVerdict(assessment: ArticleAssessment | null, currentRevision: string): "clear" | "review" | "blocked" {
  if (!assessment) return "review";
  if (assessment.checks.some((check) => check.status === "block")) return "blocked";
  if (assessment.revision !== currentRevision) return "review";
  const present = new Set(assessment.checks.map((check) => check.component));
  if (MANDATORY_COMPONENTS.some((component) => !present.has(component))) return "review";
  return assessment.checks.every((check) => check.status === "pass" || check.status === "not_applicable") ? "clear" : "review";
}

/** The results a person should read, the serious ones first. */
export function openFindings(assessment: ArticleAssessment | null): AssessmentCheck[] {
  const order: Record<CheckStatus, number> = { block: 0, unavailable: 1, warning: 2, pass: 3, not_applicable: 3 };
  return (assessment?.checks ?? []).filter((check) => order[check.status] < 3).sort((a, b) => order[a.status] - order[b.status]);
}
