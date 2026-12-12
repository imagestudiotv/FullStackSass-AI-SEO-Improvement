import { AbsoluteFill, Audio, Img, Sequence, useCurrentFrame, useVideoConfig } from "remotion";

import { musicVolume, slideOpacity, slidesShortTimeline, type SlidesShortProps } from "./slides-short";

/**
 * A carousel as a slideshow Short for YouTube (Daniel, 2026-12-12; YouTube
 * takes no picture posts through bundle.social): 1080x1920, each 4:5 slide
 * whole on black, 3 seconds each with a half-second cross-fade into the next,
 * the post's music faded in and out (lib/video/slideshow.ts).
 */
export function SlidesShort({ slides, music }: SlidesShortProps) {
  const { fps, durationInFrames } = useVideoConfig();
  const { spans } = slidesShortTimeline(slides.length, fps);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {slides.map((url, index) => (
        <Sequence key={`${index}-${url}`} from={spans[index].from} durationInFrames={spans[index].frames} name={`Slide ${index + 1}`}>
          <SlideFrame url={url} index={index} />
        </Sequence>
      ))}
      {music ? <Audio src={music.url} volume={(frame) => musicVolume(music.volume, frame, durationInFrames)} /> : null}
    </AbsoluteFill>
  );
}

function SlideFrame({ url, index }: { url: string; index: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ opacity: slideOpacity(index, frame, fps) }}>
      <Img src={url} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
    </AbsoluteFill>
  );
}
