// Renders a reel (MP4) or a carousel's slides (PNGs) on this machine, for
// development (lib/video/render.ts). A process of its own: Remotion's
// renderer cannot load inside Next's server, and a render should not hold
// the dev server's memory.
//
//   node scripts/remotion-render-local.mjs reel|slides|remux|short <props.json> <out-dir> [slide-count | cover-frame]
//
// reel: a cover frame of 0 or more also writes the reel's cover still
// (2026-11-18), without captions, after the MP4; -1 or none = no cover.
//
// remux (2026-11-12): the reel without RepGet's music - the props file is the job
// from lib/video/render.ts remuxJob ({OUT} = out-dir); Remotion's own ffmpeg, -c:v copy.
//
// short (2026-12-12): a carousel's slideshow Short for YouTube, the "SlidesShort"
// composition (src/remotion/SlidesShort.tsx) - props { slides, music }.
//
// Prints the files written, one per line, as JSON at the end.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { bundle } from "@remotion/bundler";
import { RenderInternals, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const [kind, propsFile, outDir, countArg] = process.argv.slice(2);
const props = JSON.parse(readFileSync(propsFile, "utf8"));
const root = process.cwd();
const licenseKey = process.env.REMOTION_LICENSE_KEY?.trim() || null;
// A Chrome already on the machine (REMOTION_BROWSER_EXECUTABLE), instead of Remotion downloading its own.
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE?.trim() || null;
const browser = browserExecutable ? { browserExecutable, chromeMode: "chrome-for-testing" } : {};

/** The templates' public folder: their fonts only (as scripts/remotion-bundle.mjs). */
function fontsOnly() {
  const dir = path.join(root, ".remotion-public");
  rmSync(dir, { recursive: true, force: true });
  cpSync(path.join(root, "public", "video-fonts"), path.join(dir, "video-fonts"), { recursive: true });
  return dir;
}

if (kind === "remux") {
  const job = JSON.parse(JSON.stringify(props).replaceAll("{OUT}", outDir.replaceAll("\\", "/")));
  for (const input of job.inputs) {
    if (input.url) {
      const response = await fetch(input.url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`download failed ${response.status}`);
      writeFileSync(input.path, Buffer.from(await response.arrayBuffer()));
    } else writeFileSync(input.path, Buffer.from(input.base64, "base64"));
  }
  await RenderInternals.callFf({ bin: "ffmpeg", args: job.args, indent: false, logLevel: "warn", binariesDirectory: null, cancelSignal: undefined });
  console.log(JSON.stringify({ files: [job.args[job.args.length - 1]] }));
  process.exit(0);
}

const prebuilt = path.join(root, ".remotion-bundle");
const serveUrl = existsSync(path.join(prebuilt, "index.html"))
  ? prebuilt
  : await bundle({
      entryPoint: path.join(root, "src/remotion/index.ts"),
      publicDir: fontsOnly(),
      webpackOverride: (config) => ({
        ...config,
        resolve: { ...config.resolve, alias: { ...(config.resolve?.alias ?? {}), "@": path.join(root, "src") } },
      }),
    });

const files = [];
if (kind === "reel") {
  const composition = await selectComposition({ serveUrl, id: "Reel", inputProps: props, ...browser });
  const output = path.join(outDir, "reel.mp4");
  await renderMedia({
    serveUrl,
    composition,
    inputProps: props,
    codec: "h264",
    crf: 20,
    audioCodec: "aac",
    enforceAudioTrack: true,
    outputLocation: output,
    licenseKey,
    logLevel: "warn",
    timeoutInMilliseconds: 180_000,
    ...browser,
  });
  files.push(output);
  // The cover still (src/remotion/cover.ts), without captions: a bonus - its failure keeps the reel.
  const coverFrame = Number(countArg);
  if (Number.isInteger(coverFrame) && coverFrame >= 0) {
    try {
      const coverProps = { ...props, hideCaptions: true };
      const still = await selectComposition({ serveUrl, id: "Reel", inputProps: coverProps, ...browser });
      const cover = path.join(outDir, "cover.jpg");
      await renderStill({ serveUrl, composition: still, inputProps: coverProps, frame: Math.min(coverFrame, still.durationInFrames - 1), imageFormat: "jpeg", jpegQuality: 85, output: cover, licenseKey, timeoutInMilliseconds: 180_000, ...browser });
      files.push(cover);
    } catch (error) {
      console.error(`The cover was not made: ${error?.message ?? error}`);
    }
  }
} else if (kind === "short") {
  const composition = await selectComposition({ serveUrl, id: "SlidesShort", inputProps: props, ...browser });
  const output = path.join(outDir, "slideshow.mp4");
  await renderMedia({
    serveUrl,
    composition,
    inputProps: props,
    codec: "h264",
    crf: 20,
    audioCodec: "aac",
    enforceAudioTrack: true,
    outputLocation: output,
    licenseKey,
    logLevel: "warn",
    timeoutInMilliseconds: 180_000,
    ...browser,
  });
  files.push(output);
} else {
  const count = Number(countArg);
  for (let index = 0; index < count; index += 1) {
    const inputProps = { ...props, index };
    const composition = await selectComposition({ serveUrl, id: "Slide", inputProps, ...browser });
    const output = path.join(outDir, `slide-${index + 1}.png`);
    await renderStill({ serveUrl, composition, inputProps, imageFormat: "png", output, licenseKey, timeoutInMilliseconds: 180_000, ...browser });
    files.push(output);
  }
}
console.log(JSON.stringify({ files }));
