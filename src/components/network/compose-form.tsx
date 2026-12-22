"use client";

import { useRef, type ChangeEvent, type ReactNode } from "react";

import { composeTextLimit, FIRST_BACKGROUNDS, type ComposeField, type ComposeFields, type ComposeFormat } from "@/lib/club/compose-fields";
import { GROWTH_PERIOD_MAX, GROWTH_SOURCE_MAX, KIND_TITLE_MAX, LOCATION_MAX, METRIC_NAME_MAX, METRIC_VALUE_MAX, OPEN_TO_KEYS, OPPORTUNITY_CATEGORIES, type OpportunityCategory } from "@/lib/club/post-kinds";
import { BACKGROUND_SWATCHES, backgroundCss, NETWORK_POST_MAX_VIDEOS, POST_VIDEO_TYPES, type BackgroundKey } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { DEC17_FEED_COPY, LINK_EXAMPLE } from "@/lib/i18n/dec17-network-feed";
import { DEC19_NETWORK_COPY } from "@/lib/i18n/dec19-network";
import { DEC22_NETWORK_COPY } from "@/lib/i18n/dec22-network";
import { DEC17_OPPORTUNITIES_COPY } from "@/lib/i18n/dec17-network-opportunities";
import { format as fill, plural } from "@/lib/i18n/format";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { PhotoTray, type usePhotoDraft } from "./compose-photos";
import { ComposerIcon } from "./composer-icon";
import { MentionBox } from "./mention-box";
import { VideoCover, type Cover } from "./video-cover";

/**
 * The fields of the post window's nine formats (16 Dec 2026 design
 * formFields), each with its limit, and the problem said under the field it
 * belongs to. What a format needs is in lib/club/compose-fields.ts.
 */

type Problem = { field: ComposeField; text: string } | null;

const PALETTE: readonly BackgroundKey[] = [...FIRST_BACKGROUNDS, ...BACKGROUND_SWATCHES.filter((key): key is BackgroundKey => key !== "" && !FIRST_BACKGROUNDS.includes(key))];
const MAX_OPTIONS = 6;

/** The options shown as needed; the others say "(optional)". */
const NEEDED_OPTIONS = 2;

export function ComposeForm({
  id,
  locale,
  format,
  fields,
  set,
  problem,
  photos,
  picture,
  maxPhotos,
  addLimit,
  onPhotos,
  onPicture,
  video,
  onVideo,
  onRemoveVideo,
  cover,
  onCoverMoment,
  onCoverPicture,
  onCoverReset,
}: {
  /** The fields' ids start with it, so the window can focus the one with a problem. */
  id: string;
  locale: Locale;
  format: ComposeFormat;
  fields: ComposeFields;
  set: (change: Partial<ComposeFields>) => void;
  problem: Problem;
  photos: ReturnType<typeof usePhotoDraft>;
  picture: ReturnType<typeof usePhotoDraft>;
  maxPhotos: number;
  addLimit: number;
  onPhotos: (files: File[]) => void;
  onPicture: (files: File[]) => void;
  video: { name: string | null; preview: string | null } | null;
  onVideo: (file: File) => void;
  onRemoveVideo: () => void;
  /** The cover chosen for the video; null: the automatic one. */
  cover: Cover | null;
  onCoverMoment: (picture: Blob) => void;
  onCoverPicture: (file: File, shape: number | null) => void;
  onCoverReset: () => void;
}) {
  const copy = DEC17_FEED_COPY[locale].fields;
  const feed = FEED_COPY[locale].composer;
  const photoCopy = DEC12_NETWORK_COPY[locale].photos;
  const several = DEC19_NETWORK_COPY[locale].photos;
  const text = composeTextLimit(format);

  const error = (field: ComposeField) =>
    problem?.field === field ? (
      <p className="rgn-error" id={`${id}-${field}-error`} role="alert">
        {problem.text}
      </p>
    ) : null;
  const marks = (field: ComposeField) => (problem?.field === field ? { "aria-invalid": true as const, "aria-describedby": `${id}-${field}-error` } : {});

  type TextKey = "text" | "title" | "link" | "location" | "period" | "metric1" | "value1" | "metric2" | "value2" | "trend" | "source";
  const change = (name: TextKey) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ [name]: event.target.value });
  const input = (name: TextKey, label: string, placeholder: string, max: number, options: { type?: "text" | "url"; required?: boolean } = {}) => (
    <div className="n17-field">
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <input
        id={`${id}-${name}`}
        type={options.type ?? "text"}
        inputMode={options.type === "url" ? "url" : undefined}
        value={fields[name]}
        placeholder={placeholder}
        maxLength={max}
        autoComplete="off"
        aria-required={options.required || undefined}
        onChange={change(name)}
        {...marks(name)}
      />
      {error(name)}
    </div>
  );
  const area = (label: string, placeholder: string, required = true) => (
    <div className="n17-field">
      <label htmlFor={`${id}-text`}>{label}</label>
      {/* @mentions (22 Dec 2026): "@" and a name suggests businesses. */}
      <MentionBox
        id={`${id}-text`}
        value={fields.text}
        onValue={(value) => set({ text: value })}
        mentions={fields.mentions}
        onMentions={(mentions) => set({ mentions })}
        locale={locale}
        placeholder={placeholder}
        maxLength={text}
        aria-required={required || undefined}
        {...marks("text")}
      />
      <div className="n17-field-count n22-field-foot">
        <span>{DEC22_NETWORK_COPY[locale].mention.hint}</span>
        <span>
          {fields.text.length}/{text}
        </span>
      </div>
      {error("text")}
    </div>
  );
  const choice = <Value extends string | number>(name: keyof ComposeFields, label: string, value: Value, options: { value: Value; label: string }[], onValue: (value: Value) => void, disabled = false) => (
    <div className="n17-field">
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <select id={`${id}-${name}`} value={String(value)} disabled={disabled} onChange={(event) => onValue(options.find((option) => String(option.value) === event.target.value)?.value ?? value)} {...marks(name)}>
        {options.map((option) => (
          <option key={String(option.value)} value={String(option.value)}>
            {option.label}
          </option>
        ))}
      </select>
      {error(name)}
    </div>
  );

  switch (format) {
    case "photo":
      return (
        <>
          {area(copy.caption, copy.captionHint, false)}
          <FilePicker
            id={`${id}-media`}
            label={addLimit > 1 ? DEC22_NETWORK_COPY[locale].media.label : copy.photos}
            button={addLimit > 1 ? DEC22_NETWORK_COPY[locale].media.button : plural(copy.photosButton, addLimit)}
            hint={
              <>
                {addLimit > 1 ? (
                  <span className="rgn-several">
                    <b>{several.several}</b> <span className="rgn-several-keys">{several.severalKeys}</span>
                  </span>
                ) : null}
                {addLimit > 1 ? fill(DEC22_NETWORK_COPY[locale].media.hint, { max: addLimit, videos: NETWORK_POST_MAX_VIDEOS }) : plural(copy.photosHint, addLimit, { max: addLimit })}
              </>
            }
            icon="photo"
            accept={addLimit > 1 ? `image/*,${POST_VIDEO_TYPES.join(",")}` : "image/*"}
            multiple={addLimit > 1}
            onFiles={onPhotos}
            marks={marks("media")}
          />
          {error("media")}
          <PhotoTray draft={photos} max={maxPhotos} copy={photoCopy} videoCopy={addLimit > 1 || photos.tiles.some((tile) => tile.video) ? DEC22_NETWORK_COPY[locale].media : undefined} />
        </>
      );
    case "video":
      return (
        <>
          {area(copy.caption, copy.captionHint, false)}
          <FilePicker id={`${id}-media`} label={copy.video} button={copy.videoButton} hint={copy.videoHint} icon="video" accept="video/*" onFiles={(files) => onVideo(files[0])} marks={marks("media")} />
          {error("media")}
          {video ? (
            <div className="n17-chosen">
              <ComposerIcon name="video" />
              <span>{video.name ?? feed.video}</span>
              <button type="button" aria-label={feed.removeVideo} title={feed.removeVideo} onClick={onRemoveVideo}>
                <ComposerIcon name="close" />
              </button>
            </div>
          ) : null}
          {video?.preview ? (
            <VideoCover key={video.preview} id={id} locale={locale} src={video.preview} cover={cover} onMoment={onCoverMoment} onPicture={onCoverPicture} onReset={onCoverReset} />
          ) : null}
        </>
      );
    case "background":
      return (
        <>
          {area(copy.statement, copy.statementHint)}
          <div className="n17-field">
            <span className="n17-field-label" id={`${id}-palette`}>
              {copy.background}
            </span>
            <div className="social-swatches" role="group" aria-labelledby={`${id}-palette`}>
              {PALETTE.map((key, index) => {
                const chosen = fields.background === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`social-swatch${chosen ? " chosen" : ""}`}
                    style={{ background: backgroundCss(key) ?? undefined }}
                    aria-label={fill(feed.backgroundN, { n: index + 1 })}
                    aria-pressed={chosen}
                    onClick={() => set({ background: key })}
                  >
                    {chosen ? <ComposerIcon name="check" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      );
    case "intro":
      return (
        <>
          {input("title", copy.introTitle, copy.introTitleHint, KIND_TITLE_MAX, { required: true })}
          {area(copy.introBody, copy.introBodyHint)}
          {choice("openTo", copy.openTo, fields.openTo, OPEN_TO_KEYS.map((key) => ({ value: key as string, label: DEC17_FEED_COPY[locale].openTo[key] })), (openTo) => set({ openTo }))}
        </>
      );
    case "opportunity":
      return (
        <>
          {choice<OpportunityCategory>("category", copy.category, fields.category, OPPORTUNITY_CATEGORIES.map((key) => ({ value: key, label: DEC17_OPPORTUNITIES_COPY[locale].categories[key] })), (category) => set({ category }))}
          {fields.category === "backlink_exchange" ? <p className="n17-hint">{copy.linkNote}</p> : null}
          {input("title", copy.opportunityTitle, copy.opportunityTitleHint, KIND_TITLE_MAX, { required: true })}
          {area(copy.opportunityBody, copy.opportunityBodyHint)}
          {input("location", copy.location, copy.locationHint, LOCATION_MAX, { required: true })}
          <div className="n17-field">
            <span className="n17-field-label" id={`${id}-visual`}>
              {copy.visual} <small>{copy.optional}</small>
            </span>
            <div className="n17-visual-options" role="radiogroup" aria-labelledby={`${id}-visual`}>
              {(["auto", "custom"] as const).map((value) => (
                <label key={value}>
                  <input type="radio" name={`${id}-visual`} value={value} checked={fields.visual === value} onChange={() => set({ visual: value })} />
                  {value === "auto" ? copy.visualAuto : copy.visualCustom}
                </label>
              ))}
            </div>
            {fields.visual === "custom" ? (
              <>
                <FilePicker id={`${id}-picture`} label={copy.picture} button={plural(copy.photosButton, 1)} hint={copy.pictureHint} icon="photo" accept="image/jpeg,image/png,image/webp" onFiles={onPicture} marks={marks("picture")} />
                {error("picture")}
                <PhotoTray draft={picture} max={1} copy={photoCopy} />
              </>
            ) : null}
          </div>
        </>
      );
    case "launch":
      return (
        <>
          {input("title", copy.launchTitle, copy.launchTitleHint, KIND_TITLE_MAX, { required: true })}
          {area(copy.launchBody, copy.launchBodyHint)}
          {input("link", copy.launchLink, LINK_EXAMPLE, 500, { type: "url", required: true })}
        </>
      );
    case "growth":
      return (
        <>
          {input("title", copy.growthTitle, copy.growthTitleHint, KIND_TITLE_MAX, { required: true })}
          {area(copy.growthBody, copy.growthBodyHint)}
          {input("period", copy.period, copy.periodHint, GROWTH_PERIOD_MAX, { required: true })}
          <div className="n17-field-pair">
            {input("metric1", copy.metric1, copy.metric1Hint, METRIC_NAME_MAX, { required: true })}
            {input("value1", copy.value1, "+134%", METRIC_VALUE_MAX, { required: true })}
            {input("metric2", copy.metric2, copy.metric2Hint, METRIC_NAME_MAX)}
            {input("value2", copy.value2, "+216%", METRIC_VALUE_MAX)}
          </div>
          {input("trend", copy.trend, "12, 15, 14, 21, 28, 32", 500)}
          <p className="n17-hint">{copy.trendHint}</p>
          {input("source", copy.source, "Google Search Console", GROWTH_SOURCE_MAX, { required: true })}
          {input("link", copy.growthLink, LINK_EXAMPLE, 500, { type: "url" })}
        </>
      );
    case "poll": {
      const setOption = (index: number, value: string) => set({ options: fields.options.map((option, i) => (i === index ? value : option)) });
      return (
        <>
          <div className="n17-field">
            <label htmlFor={`${id}-text`}>{copy.question}</label>
            <input id={`${id}-text`} type="text" value={fields.text} placeholder={copy.questionHint} maxLength={text} autoComplete="off" aria-required onChange={change("text")} {...marks("text")} />
            {error("text")}
          </div>
          {fields.options.map((option, index) => (
            <div className="n17-field" key={index}>
              <label htmlFor={`${id}-option${index}`}>{fill(index < NEEDED_OPTIONS ? copy.option : copy.optionOptional, { n: index + 1 })}</label>
              <div className="n17-option-row">
                <input
                  id={`${id}-option${index}`}
                  type="text"
                  value={option}
                  placeholder={copy.optionHints[index] ?? ""}
                  maxLength={100}
                  autoComplete="off"
                  aria-required={index < NEEDED_OPTIONS || undefined}
                  onChange={(event) => setOption(index, event.target.value)}
                  {...marks(`option${index}`)}
                />
                {index >= 4 ? (
                  <button type="button" className="poll-remove" aria-label={fill(feed.pollRemove, { n: index + 1 })} onClick={() => set({ options: fields.options.filter((_, i) => i !== index) })}>
                    <ComposerIcon name="close" />
                  </button>
                ) : null}
              </div>
              {error(`option${index}`)}
            </div>
          ))}
          {fields.options.length < MAX_OPTIONS ? (
            <button type="button" className="poll-add" onClick={() => set({ options: [...fields.options, ""] })}>
              <ComposerIcon name="more" /> {feed.pollAdd}
            </button>
          ) : null}
          <p className="n17-hint">{feed.pollNote}</p>
        </>
      );
    }
    default:
      return area(copy.post, copy.postHint);
  }
}

function FilePicker({
  id,
  label,
  button,
  hint,
  icon,
  accept,
  multiple = false,
  onFiles,
  marks,
}: {
  id: string;
  label: string;
  button: string;
  hint: ReactNode;
  icon: "photo" | "video";
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  marks: { "aria-invalid"?: true; "aria-describedby"?: string };
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="n17-field">
      <span className="n17-field-label" id={`${id}-label`}>
        {label}
      </span>
      <button type="button" id={id} className="btn" aria-labelledby={`${id}-label ${id}`} aria-describedby={marks["aria-describedby"] ?? `${id}-hint`} data-invalid={marks["aria-invalid"]} onClick={() => input.current?.click()}>
        <ComposerIcon name={icon} /> {button}
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      <p className="n17-hint" id={`${id}-hint`}>
        {hint}
      </p>
    </div>
  );
}
