import type { ComposeInput } from "./feed-actions";
import { cleanMentionName, decodeMentions, encodeMentions, MENTIONS_MAX, type MentionRef } from "./mention-rules";
import {
  checkKindPost,
  KIND_BODY_MAX,
  OPPORTUNITY_CATEGORIES,
  readGrowthDetails,
  readIntroDetails,
  type KindError,
  type KindInput,
  type OpportunityCategory,
  type OpportunityView,
  type PostKind,
} from "./post-kinds";
import { BACKGROUND_TEXT_MAX, firstPhoto, isBackgroundKey, POLL_TEXT_MAX, pollDraftValid, POST_TEXT_MAX, type BackgroundKey, type PostImage } from "./post-rules";

/**
 * The post window's nine formats (16 Dec 2026 ticket; design `formats` and
 * `formFields`), pure and browser-safe: what each one asks for, what is
 * missing before it can be published, what is sent to the server, and how an
 * existing post opens in it. The server checks everything again.
 */

export const COMPOSE_FORMATS = ["post", "photo", "video", "background", "intro", "opportunity", "launch", "growth", "poll"] as const;
export type ComposeFormat = (typeof COMPOSE_FORMATS)[number];

export function isComposeFormat(value: unknown): value is ComposeFormat {
  return typeof value === "string" && (COMPOSE_FORMATS as readonly string[]).includes(value);
}

/** The formats that are one text with or without media: they share what was typed, and an edited post may move between them. */
const TEXT_FORMATS: readonly ComposeFormat[] = ["post", "photo", "video", "background"];
const isTextFormat = (format: ComposeFormat) => TEXT_FORMATS.includes(format);

/** The kind a format is stored as. */
export function kindOfFormat(format: ComposeFormat): PostKind {
  return isTextFormat(format) ? "post" : (format as PostKind);
}

export type ComposeFields = {
  text: string;
  background: BackgroundKey;
  title: string;
  link: string;
  openTo: string;
  category: OpportunityCategory;
  location: string;
  /** "auto": the category's drawn card; "custom": the member's picture over it. */
  visual: "auto" | "custom";
  period: string;
  metric1: string;
  value1: string;
  metric2: string;
  value2: string;
  trend: string;
  source: string;
  options: string[];
  /** The businesses @mentioned in `text` (22 Dec 2026): the text shows "@Name", these become tokens when it is sent. */
  mentions: MentionRef[];
  /** The businesses tagged on the post (22 Dec 2026, tag-rules.ts): id and name, in the order chosen. */
  tags: MentionRef[];
};

export type ComposeDrafts = Partial<Record<ComposeFormat, ComposeFields>>;

/** The design's first three backgrounds (purple, dark, orange) lead the palette. */
export const FIRST_BACKGROUNDS: readonly BackgroundKey[] = ["bg7", "bg1", "bg9"];

export function emptyFields(): ComposeFields {
  return {
    text: "",
    background: FIRST_BACKGROUNDS[0],
    title: "",
    link: "",
    openTo: "new_clients",
    category: OPPORTUNITY_CATEGORIES[0],
    location: "",
    visual: "auto",
    period: "",
    metric1: "",
    value1: "",
    metric2: "",
    value2: "",
    trend: "",
    source: "",
    options: ["", "", "", ""],
    mentions: [],
    tags: [],
  };
}

/** The fields a format opens with when the window moves from another one: its own draft, or - between the text formats - the text typed so far. */
export function switchFields(drafts: ComposeDrafts, from: ComposeFormat, to: ComposeFormat): ComposeFields {
  const own = drafts[to];
  if (!isTextFormat(from) || !isTextFormat(to)) return own ?? emptyFields();
  const text = drafts[from]?.text ?? own?.text ?? "";
  return { ...(own ?? emptyFields()), text, mentions: drafts[from]?.text !== undefined ? (drafts[from]?.mentions ?? []) : (own?.mentions ?? []), tags: drafts[from]?.tags ?? own?.tags ?? [] };
}

/** Whether something was typed (the window keeps it when it closes by accident). */
export function hasContent(drafts: ComposeDrafts): boolean {
  return Object.values(drafts).some((fields) => [fields.text, fields.title, fields.link, fields.location, fields.period, fields.metric1, fields.value1, fields.trend, fields.source, ...fields.options].some((value) => value.trim() !== ""));
}

/** A format's main text limit. */
export function composeTextLimit(format: ComposeFormat): number {
  if (format === "poll") return POLL_TEXT_MAX;
  if (format === "background") return BACKGROUND_TEXT_MAX;
  return isTextFormat(format) ? POST_TEXT_MAX : KIND_BODY_MAX;
}

/** The text as it is sent: the chosen @mentions as tokens (mention-rules.ts). */
export function sentText(fields: Pick<ComposeFields, "text" | "mentions">): string {
  return encodeMentions(fields.text, fields.mentions ?? []);
}

const pollOptions = (fields: ComposeFields) => fields.options.map((option) => option.trim()).filter(Boolean);

function kindInput(format: KindInput["kind"], fields: ComposeFields): KindInput {
  return {
    kind: format,
    title: fields.title,
    body: sentText(fields),
    link: fields.link,
    openTo: [fields.openTo],
    category: fields.category,
    location: fields.location,
    period: fields.period,
    metrics: [
      { name: fields.metric1, value: fields.value1 },
      { name: fields.metric2, value: fields.value2 },
    ],
    trend: fields.trend,
    source: fields.source,
  };
}

/** The field a problem belongs to, so the window can say it there. */
export type ComposeField = keyof ComposeFields | "media" | "picture" | `option${number}`;
export type ComposeProblem = { field: ComposeField; error: KindError | "empty" | "options" | "photo" | "video" | "picture" };

export type ComposeMedia = { photos: number; video: boolean; picture: boolean };

const FIELD_OF: Record<KindError, ComposeField> = {
  title: "title",
  body: "text",
  too_long: "text",
  link: "link",
  category: "category",
  location: "location",
  period: "period",
  metric: "metric1",
  metric_pair: "metric2",
  trend: "trend",
  source: "source",
};

/** What is still missing or wrong, the first thing first; null when it can be published. */
export function composeProblem(format: ComposeFormat, fields: ComposeFields, media: ComposeMedia): ComposeProblem | null {
  // Measured as sent: a mention is a little longer than the name shown.
  const text = sentText(fields).trim();
  if (isTextFormat(format)) {
    if (format === "photo" && media.photos === 0) return { field: "media", error: "photo" };
    if (format === "video" && !media.video) return { field: "media", error: "video" };
    if (!text && (format === "post" || format === "background")) return { field: "text", error: "empty" };
    return text.length > composeTextLimit(format) ? { field: "text", error: "too_long" } : null;
  }
  if (format === "poll") {
    if (!text) return { field: "text", error: "empty" };
    if (text.length > POLL_TEXT_MAX) return { field: "text", error: "too_long" };
    if (pollDraftValid(text, pollOptions(fields))) return null;
    const missing = fields.options.slice(0, 2).findIndex((option) => !option.trim());
    return { field: `option${Math.max(0, missing)}`, error: "options" };
  }
  const checked = checkKindPost(kindInput(format as KindInput["kind"], fields));
  if (!checked.ok) {
    const { error } = checked;
    const second = error === "metric" ? fields.metric1.trim() !== "" : error === "metric_pair" && fields.metric2.trim() !== "";
    return { field: second ? (error === "metric" ? "value1" : "value2") : FIELD_OF[error], error };
  }
  if (format === "opportunity" && fields.visual === "custom" && !media.picture) return { field: "picture", error: "picture" };
  return null;
}

/** What the window sends (feed-actions.ts). Media of another format stay behind. */
export function composeInput(
  format: ComposeFormat,
  fields: ComposeFields,
  media: { photos: PostImage[]; picture: PostImage[]; videoUrl: string | null; videoName: string | null; videoCoverUrl?: string | null },
  asProfileId: string | null,
): ComposeInput {
  const images = format === "photo" ? media.photos : format === "opportunity" && fields.visual === "custom" ? media.picture.slice(0, 1) : [];
  const base = {
    body: sentText(fields),
    background: format === "background" ? fields.background : null,
    imageUrl: firstPhoto(images)?.url ?? null,
    images,
    videoUrl: format === "video" ? media.videoUrl : null,
    videoName: format === "video" ? media.videoName : null,
    videoCoverUrl: format === "video" ? (media.videoCoverUrl ?? null) : null,
    asProfileId,
    tagIds: (fields.tags ?? []).map((tag) => tag.id),
  };
  if (isTextFormat(format)) return { ...base, mode: format === "background" ? "background" : "normal" };
  if (format === "poll") return { ...base, mode: "poll", pollOptions: pollOptions(fields) };
  return { ...base, mode: "normal", kind: kindInput(format as KindInput["kind"], fields) };
}

/** How the window opens: a new post, a visitor's kept draft, or an existing post (`id`). */
export type ComposeStart = {
  id?: string;
  format: ComposeFormat;
  drafts: ComposeDrafts;
  photos: PostImage[];
  /** An opportunity's own picture. */
  picture: PostImage[];
  /** `coverUrl`: the cover its author chose. */
  video: { url: string | null; name: string | null; coverUrl?: string | null } | null;
  /** The formats offered; one: the picker is not shown. */
  formats: readonly ComposeFormat[];
};

export function newStart(format: ComposeFormat, drafts: ComposeDrafts = {}): ComposeStart {
  return { format, drafts, photos: [], picture: [], video: null, formats: COMPOSE_FORMATS };
}

/** An existing post as the window edits it: it keeps its kind, and a plain post may move between text, photos, a video and a background. */
export function editStart(
  post: { tags?: { id: string; businessName: string }[]; body: string; background?: string | null; images?: PostImage[]; videoUrl?: string | null; videoName?: string | null; videoCoverUrl?: string | null; kind?: PostKind; title?: string | null; linkUrl?: string | null; details?: unknown; opportunity?: OpportunityView | null },
  images: PostImage[],
  poll: { options: string[] } | null,
): Omit<ComposeStart, "id"> {
  const shown = decodeMentions(post.body);
  const fields: ComposeFields = { ...emptyFields(), text: shown.text, mentions: shown.mentions, tags: (post.tags ?? []).map((tag) => ({ id: tag.id, name: tag.businessName })) };
  if (poll) {
    fields.options = [...poll.options, "", "", "", ""].slice(0, Math.max(4, poll.options.length));
    return { ...newStart("poll", { poll: fields }), formats: ["poll"] };
  }
  const kind = post.kind ?? "post";
  if (kind === "post" || kind === "poll") {
    const format: ComposeFormat = isBackgroundKey(post.background) ? "background" : post.videoUrl || post.videoName ? "video" : images.length ? "photo" : "post";
    if (isBackgroundKey(post.background)) fields.background = post.background;
    return { format, drafts: { [format]: fields }, photos: images, picture: [], video: post.videoUrl || post.videoName ? { url: post.videoUrl ?? null, name: post.videoName ?? null, coverUrl: post.videoCoverUrl ?? null } : null, formats: TEXT_FORMATS };
  }
  fields.title = post.title ?? "";
  fields.link = post.linkUrl ?? "";
  if (kind === "intro") fields.openTo = readIntroDetails(post.details).openTo[0] ?? fields.openTo;
  if (kind === "opportunity" && post.opportunity) {
    fields.category = post.opportunity.category;
    fields.location = post.opportunity.location ?? "";
    fields.visual = images.length ? "custom" : "auto";
  }
  if (kind === "growth") {
    const { period, metrics, trend, source } = readGrowthDetails(post.details);
    Object.assign(fields, { period, source, trend: trend.join(", "), metric1: metrics[0]?.name ?? "", value1: metrics[0]?.value ?? "", metric2: metrics[1]?.name ?? "", value2: metrics[1]?.value ?? "" });
  }
  return { format: kind, drafts: { [kind]: fields }, photos: [], picture: kind === "opportunity" ? images.slice(0, 1) : [], video: null, formats: [kind] };
}

/** A visitor's draft as it waits in their browser while they join (text only; never media). */
export function packDraft(format: ComposeFormat, fields: ComposeFields): string {
  return JSON.stringify({ format, fields });
}

/** Reads one back, also one kept by the window before 16 Dec 2026 ({ mode, text, background, pollOptions }); null when it is not a draft. */
export function unpackDraft(raw: string | null): { format: ComposeFormat; fields: ComposeFields } | null {
  if (!raw) return null;
  let value: { format?: unknown; fields?: unknown; mode?: unknown; text?: unknown; background?: unknown; pollOptions?: unknown } | null;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const old = value.fields === undefined;
  const given = (old ? { text: value.text, background: value.background, options: value.pollOptions } : value.fields) as Record<string, unknown> | null;
  const format: ComposeFormat = old ? (value.mode === "poll" ? "poll" : value.mode === "background" && isBackgroundKey(value.background) ? "background" : "post") : isComposeFormat(value.format) ? value.format : "post";
  const fields = emptyFields();
  const limit = composeTextLimit(format);
  for (const key of Object.keys(fields) as (keyof ComposeFields)[]) {
    const item = given?.[key];
    if (key === "options") {
      if (Array.isArray(item)) fields.options = [...item.slice(0, 6).map((option) => String(option).slice(0, 100)), "", "", "", ""].slice(0, Math.max(4, Math.min(6, item.length)));
    } else if (key === "mentions" || key === "tags") {
      if (Array.isArray(item)) {
        fields[key] = item
          .filter((ref): ref is MentionRef => Boolean(ref) && typeof ref.id === "string" && /^[0-9a-f-]{36}$/i.test(ref.id) && typeof ref.name === "string")
          .slice(0, MENTIONS_MAX)
          .map((ref) => ({ id: ref.id.toLowerCase(), name: cleanMentionName(ref.name) }));
      }
    } else if (key === "background") {
      if (isBackgroundKey(item)) fields.background = item;
    } else if (key === "category") {
      if ((OPPORTUNITY_CATEGORIES as readonly unknown[]).includes(item)) fields.category = item as OpportunityCategory;
    } else if (key === "visual") {
      // Its picture is not kept, so the drawn card.
      fields.visual = "auto";
    } else if (typeof item === "string") {
      fields[key] = item.slice(0, key === "text" ? limit : 500);
    }
  }
  return { format, fields };
}
