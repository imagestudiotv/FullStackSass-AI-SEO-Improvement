import { editorialFit, editorialLayout, editorialScene, editorialStyleOf, editorialTextFits } from "@/remotion/editorial";
import { productionParts, type ProductionPart } from "@/remotion/production";

import { pictureKey } from "./editorial-images";
import type { EditorialImage, ProductionChoices, VideoFormat, VideoScript } from "./formats";

/**
 * The look check an editorial idea passes before it is shown (client,
 * 2026-12-02: "previews are very bad ... I skip all of them"). Pure and
 * rule-based (no AI, nothing paid): it lays every slide or scene out the way
 * the video will (src/remotion/editorial.ts) and fixes what would look bad -
 *
 * - a picture shown whole beside the words that would crowd them is moved
 *   to a slide where it has room, the crowded slide showing its words big
 *   over a picture blurred;
 * - the same picture twice is left out;
 * - a point's supporting line that cannot fit even at the smallest size is
 *   left out (the big statement stays).
 *
 * What it changed is returned as `issues`, for the logs.
 */

export type PreviewIssue = {
  /** The part (spokenParts index) it concerns, 0 the opening; -1 for the pictures as a whole. */
  part: number;
  code: "picture_too_small" | "picture_repeated" | "detail_dropped";
};

export type PreviewCheck = { images: EditorialImage[]; script: VideoScript; issues: PreviewIssue[] };


/** The parts an editorial video shows (a carousel always opens on its hook), as editorial-images.ts editorialParts. */
function shownParts(script: VideoScript, production: ProductionChoices, format: VideoFormat): ProductionPart[] {
  return productionParts(script, format === "carousel" ? { ...production, showHook: true } : production, null);
}

/**
 * Whether `image` is shown sharp on `part`: a picture shown whole needs room
 * beside the words and leaves them big (editorial.ts SHOWCASE_MIN); else the
 * video shows the words over it blurred.
 */
export function pictureFits(part: Pick<ProductionPart, "role" | "title" | "detail">, image: EditorialImage, production: ProductionChoices, format: VideoFormat): boolean {
  return !editorialFit(part.title, part.detail, editorialStyleOf(production, format, null), format, part.role, image).crowded;
}

export function checkEditorialPreview(input: { script: VideoScript; production: ProductionChoices; format: VideoFormat; images: readonly EditorialImage[] }): PreviewCheck {
  const { production, format } = input;
  const issues: PreviewIssue[] = [];
  const script: VideoScript = { ...input.script, points: input.script.points.map((point) => ({ ...point })) };

  // The supporting lines that cannot fit, even small.
  for (const part of shownParts(script, production, format)) {
    if (part.role !== "point" || !part.detail) continue;
    const layout = editorialLayout(part.role, null);
    const scene = editorialScene(part.title, part.detail, editorialStyleOf(production, format, null), format, layout);
    if (editorialTextFits(scene, layout)) continue;
    script.points[part.part - 1] = { ...script.points[part.part - 1], detail: "" };
    issues.push({ part: part.part, code: "detail_dropped" });
  }

  // Each picture once.
  const seen = new Set<string>();
  const remaining: EditorialImage[] = [];
  input.images.forEach((image) => {
    const key = pictureKey(image.url);
    if (seen.has(key)) issues.push({ part: -1, code: "picture_repeated" });
    else {
      seen.add(key);
      remaining.push(image);
    }
  });

  // Slide by slide, the first picture left that fits it; the closing card reuses the cover and takes none.
  const parts = shownParts(script, production, format).filter((part) => part.role !== "cta");
  const images: EditorialImage[] = [];
  for (const part of parts) {
    if (remaining.length === 0) break;
    const at = remaining.findIndex((image) => pictureFits(part, image, production, format));
    if (at < 0) {
      // None is shown sharp here: the next one goes under the words, blurred, and the others keep for the slides with room.
      issues.push({ part: part.part, code: "picture_too_small" });
      images.push(remaining.shift()!);
      continue;
    }
    images.push(remaining.splice(at, 1)[0]);
  }
  return { images, script, issues };
}
