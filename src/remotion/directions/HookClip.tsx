import type { CSSProperties } from "react";
import { AbsoluteFill, Freeze, OffthreadVideo, Sequence, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

import { clipAudible } from "../../lib/video/clip-sound";
import type { HookType } from "../../lib/video/formats";
import { hookCaptionLook } from "../caption-looks";
import { cleanClipText } from "../clip-text";
import { ClipText } from "../components/ClipText";
import { LookText } from "../components/LookText";
import { FONT } from "../fonts";
import { hookTiming, type HookSegment, type ProductionPart } from "../production";
import type { SceneMedia } from "../props";
import { ConceptFrame, FilmTexture, LegibilityShade, type DirectionProps } from "./common";

/**
 * A visual hook (client, 2026-11-18; ShotPlan.hookClip) over any production:
 * the hook clip full screen with the bridge line while the hook is said, then
 * small in a corner - still running, its climax not yet shown - while the
 * points play, then full screen again from just before its climax behind the
 * proof line. Timing: production.ts hookTiming. Without a moving clip (none
 * found, a picture) the production shows as it is; the concept preview shows
 * the structure over a placeholder.
 */

const CHIP: Record<HookType, Record<string, string>> = {
  anticipation: { en: "Wait for it…", fr: "Attendez la fin…", de: "Warte ab…", es: "Espera…", it: "Aspetta…", pt: "Espera só…", nl: "Wacht maar…", pl: "Poczekaj…", ro: "Așteaptă…" },
  impossible: { en: "How is this possible?", fr: "Comment est-ce possible ?", de: "Wie geht das?", es: "¿Cómo es posible?", it: "Com'è possibile?", pt: "Como é possível?", nl: "Hoe kan dit?", pl: "Jak to możliwe?", ro: "Cum e posibil?" },
  danger: { en: "One wrong move…", fr: "Un seul faux pas…", de: "Ein falscher Schritt…", es: "Un paso en falso…", it: "Un passo falso…", pt: "Um passo em falso…", nl: "Eén verkeerde beweging…", pl: "Jeden zły ruch…", ro: "O singură mișcare greșită…" },
};

/** Under a danger clip: it shows professionals and is not to be copied (platform safety). */
const DANGER_NOTE: Record<string, string> = {
  en: "Professionals. Don't try this.",
  fr: "Professionnels. Ne pas reproduire.",
  de: "Profis. Nicht nachmachen.",
  es: "Profesionales. No lo intentes.",
  it: "Professionisti. Non imitare.",
  pt: "Profissionais. Não tente isto.",
  nl: "Professionals. Niet nadoen.",
  pl: "Profesjonaliści. Nie próbuj tego.",
  ro: "Profesioniști. Nu încercați.",
};

const said = (table: Record<string, string>, language?: string) => table[(language ?? "en").slice(0, 2).toLowerCase()] ?? table.en;

/** The corner box: right of centre, clear of the platform buttons and the captions. */
const INSET = { width: 270, height: 420, radius: 28 };

/** The clip length the concept preview assumes, to show the structure before a clip is chosen. */
const CONCEPT_CLIP_MS = 8000;

/** What the corner box needs on the right of the text column: the box and a gap. */
const HOOK_ROOM = INSET.width + 40;

/** The hook's type, clip and timing, or null when the production shows as it is. */
function hookShown(props: DirectionProps, fps: number) {
  const type = props.plan?.hookClip?.type;
  const media = props.sceneMedia?.[0] ?? null;
  const clip = media?.kind === "video" ? media : null;
  if (!type || (!clip && !props.concept)) return null;
  const timing = hookTiming(props.timeline, clip ?? { durationMs: CONCEPT_CLIP_MS }, fps);
  return timing ? { type, clip, timing } : null;
}

/**
 * The width a scene's text leaves free on the right for the corner box: the
 * box runs through the points (hook end to proof), so their text keeps clear
 * of it; 0 for every other scene and without a hook.
 */
export function hookRoom(props: DirectionProps, part: ProductionPart, fps: number): number {
  return part.role === "point" && hookShown(props, fps)?.timing.inset ? HOOK_ROOM : 0;
}

/**
 * The frame the hook clip's full-screen opening ends on, or null without one:
 * where a video on its AI clip's own sound starts its music (Reel.tsx).
 */
export function hookOpenEnd(props: DirectionProps, fps: number): number | null {
  const shown = hookShown(props, fps);
  return shown && shown.clip ? shown.timing.open.from + shown.timing.open.frames : null;
}

/** The fade of the clip's own sound at the cut, in frames (about 0.3 s). */
const SOUND_FADE_FRAMES = 9;
/** The clip's own sound under the voice: present, never over it. */
const SOUND_UNDER_VOICE = 0.35;

/**
 * The hook clip's own volume while full screen (1 = as made), or 0: only one
 * of RepGet's AI clips, never Pixabay's, and only on "original" or "both"
 * (lib/video/clip-sound.ts; client, 2026-12-03). The corner box stays silent.
 */
function hookSoundLevel(props: DirectionProps): number {
  if (props.plan?.hookClip?.pick?.provider !== "ai" || !clipAudible(props.clipSound)) return 0;
  return props.timeline.voiced ? SOUND_UNDER_VOICE : 1;
}

export function HookClipLayer(props: DirectionProps) {
  const { fps } = useVideoConfig();
  const shown = hookShown(props, fps);
  if (!shown) return null;
  const { type, clip, timing } = shown;
  const hook = props.timeline.parts[0];
  const proof = props.timeline.parts.find((part) => part.role === "proof");
  const query = props.plan?.scenes?.[0]?.visual.query;
  return (
    <>
      <Sequence from={timing.open.from} durationInFrames={timing.open.frames} layout="none">
        <FullScreen {...props} clip={clip} segment={timing.open} query={query} text={hook.title} chip={said(CHIP[type], props.language)} note={type === "danger" ? said(DANGER_NOTE, props.language) : null} />
      </Sequence>
      {timing.inset ? (
        <Sequence from={timing.inset.from} durationInFrames={timing.inset.frames} layout="none">
          <Inset {...props} clip={clip} segment={timing.inset} query={query} chip={said(CHIP[type], props.language)} />
        </Sequence>
      ) : null}
      {timing.payoff && proof ? (
        <Sequence from={timing.payoff.from} durationInFrames={timing.payoff.frames} layout="none">
          <FullScreen {...props} clip={clip} segment={timing.payoff} query={query} text={proof.title} chip={null} note={null} payoff />
        </Sequence>
      ) : null}
    </>
  );
}

type ClipProps = { clip: SceneMedia | null; segment: HookSegment; query?: string };

/** The clip from segment.clipFrom at segment.rate, held on its last played frame after segment.playFrames; its own sound at `level` (0 = muted), faded out at the cut. */
function ClipVideo({ clip, segment, query, style, pal, seed, level = 0 }: ClipProps & { style?: CSSProperties; pal: DirectionProps["pal"]; seed: number; level?: number }) {
  if (!clip) return <ConceptFrame query={query} seed={seed} pal={pal} />;
  const position = `${Math.round((clip.focalX ?? 0.5) * 100)}% ${Math.round((clip.focalY ?? 0.45) * 100)}%`;
  return (
    <Freeze frame={Math.max(0, segment.playFrames - 1)} active={(f) => f >= segment.playFrames}>
      <OffthreadVideo
        src={clip.url}
        muted={level <= 0}
        volume={(f) => level * interpolate(f, [segment.frames - SOUND_FADE_FRAMES, segment.frames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
        startFrom={segment.clipFrom}
        playbackRate={segment.rate}
        style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: position, ...style }}
      />
    </Freeze>
  );
}

function FullScreen(props: DirectionProps & ClipProps & { text: string; chip: string | null; note: string | null; payoff?: boolean }) {
  const { safe, pal, text, chip, note, payoff } = props;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // The payoff lands with a short punch-in and a white flash.
  const punch = payoff ? interpolate(frame, [0, 8], [1.14, 1.04], { extrapolateRight: "clamp" }) : interpolate(frame, [0, props.segment.frames], [1.02, 1.1], { extrapolateRight: "clamp" });
  const flash = payoff ? interpolate(frame, [0, 6], [0.7, 0], { extrapolateRight: "clamp" }) : 0;
  // The opening words are there from the first frame (client, 2026-12-02: the feed and the profile grid show it); the payoff rises in.
  const enter = payoff ? interpolate(frame, [2, 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  const width = safe.right - safe.left;
  // The video's caption look (client, 2026-11-23), the same for the opening and the payoff.
  const look = hookCaptionLook(props.plan?.hookClip?.pick?.id, props.script.hook);
  // The customer's own style and place (client, 2026-11-24), else that look.
  const own = cleanClipText(props.production?.textStyle);
  const blink = chip ? 0.75 + 0.25 * Math.sin((frame / fps) * Math.PI * 2.4) : 1;
  const badge = chip ? (
      <div
        style={{
          display: "inline-block",
          padding: "10px 22px",
          borderRadius: 999,
          background: pal.accent,
          color: "#fff",
          fontFamily: FONT,
          fontSize: 34,
          fontWeight: 800,
          opacity: blink,
          boxShadow: "0 6px 24px rgba(0,0,0,0.35)",
        }}
      >
        {chip}
      </div>
  ) : null;
  return (
    <AbsoluteFill style={{ background: "#000", zIndex: 30 }}>
      <AbsoluteFill style={{ transform: `scale(${punch})` }}>
        <ClipVideo clip={props.clip} segment={props.segment} query={props.query} pal={pal} seed={payoff ? 2 : 1} level={hookSoundLevel(props)} />
      </AbsoluteFill>
      <LegibilityShade strength={0.85} top={0.55} />
      <FilmTexture strength={0.6} />
      {own ? (
        <ClipText text={text} style={own} above={badge} enter={{ opacity: enter, transform: `translateY(${(1 - enter) * 24}px)` }} />
      ) : (
        <div style={{ position: "absolute", left: safe.left, width, top: safe.top + 150, opacity: enter, transform: `translateY(${(1 - enter) * 24}px)` }}>
          {badge ? <div style={{ marginBottom: 22 }}>{badge}</div> : null}
          <LookText look={look} text={text} width={width - 40} align="left" scale={1.2} />
        </div>
      )}
      {note ? (
        <div style={{ position: "absolute", left: safe.left, top: safe.bottom - 60, fontFamily: FONT, fontSize: 26, fontWeight: 600, color: "rgba(255,255,255,0.8)", textShadow: "0 2px 10px rgba(0,0,0,0.7)" }}>
          {note}
        </div>
      ) : null}
      {flash > 0 ? <AbsoluteFill style={{ background: "#fff", opacity: flash }} /> : null}
    </AbsoluteFill>
  );
}

/** The clip shrinking from the full frame into the corner box, then running there with its chip. */
function Inset(props: DirectionProps & ClipProps & { chip: string }) {
  const { safe, pal, chip } = props;
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ease = 1 - (1 - t) ** 3;
  const box = { left: safe.right - INSET.width, top: Math.round((safe.top + safe.bottom) / 2 - INSET.height / 2), width: INSET.width, height: INSET.height };
  const left = box.left * ease;
  const top = box.top * ease;
  const width = 1080 + (box.width - 1080) * ease;
  const height = 1920 + (box.height - 1920) * ease;
  return (
    <AbsoluteFill style={{ zIndex: 30, pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left,
          top,
          width,
          height,
          borderRadius: INSET.radius * ease,
          overflow: "hidden",
          border: `${Math.round(6 * ease)}px solid #fff`,
          boxShadow: `0 18px 50px rgba(0,0,0,${0.5 * ease})`,
          background: "#000",
        }}
      >
        <ClipVideo clip={props.clip} segment={props.segment} query={props.query} pal={pal} seed={3} />
      </div>
      <div
        style={{
          position: "absolute",
          left: box.left,
          width: box.width,
          top: box.top - 58,
          textAlign: "center",
          opacity: ease,
        }}
      >
        <span style={{ padding: "8px 16px", borderRadius: 999, background: pal.accent, color: "#fff", fontFamily: FONT, fontSize: 26, fontWeight: 800, whiteSpace: "nowrap" }}>{chip}</span>
      </div>
    </AbsoluteFill>
  );
}
