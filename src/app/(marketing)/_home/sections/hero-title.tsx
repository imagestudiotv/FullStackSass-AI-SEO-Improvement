import type { ReactNode } from "react";

import type { HeroCopy } from "@/lib/i18n/home/hero";
import { RotatingName } from "../rotating-name";
import styles from "./hero.module.css";

/** Google's wordmark, letter by letter (the design's drawing). */
const GOOGLE_WORDMARK = [
  ["#EA4335", "M115.75 47.18c0 12.77-9.99 22.18-22.25 22.18S71.25 59.95 71.25 47.18C71.25 34.32 81.24 25 93.5 25s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44s-12.51 5.46-12.51 13.44c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z"],
  ["#FBBC05", "M163.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18C119.25 34.33 129.24 25 141.5 25s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44s-12.51 5.46-12.51 13.44c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z"],
  ["#4285F4", "M209.75 26.34v39.82c0 16.38-9.66 23.07-21.08 23.07-10.75 0-17.22-7.19-19.66-13.07l8.48-3.53c1.51 3.61 5.21 7.87 11.17 7.87 7.31 0 11.84-4.51 11.84-13.01V64.3h-.34c-2.18 2.69-6.38 5.04-11.68 5.04-11.09 0-21.25-9.66-21.25-22.09 0-12.52 10.16-22.26 21.25-22.26 5.29 0 9.49 2.35 11.68 4.96h.34v-3.61h9.25zm-8.56 20.91c0-7.81-5.21-13.52-11.84-13.52-6.72 0-12.35 5.71-12.35 13.52 0 7.73 5.63 13.36 12.35 13.36 6.63 0 11.84-5.63 11.84-13.36z"],
  ["#34A853", "M225 3v65h-9.5V3h9.5z"],
  ["#EA4335", "M262.02 54.48l7.56 5.04c-2.44 3.61-8.32 9.83-18.48 9.83-12.6 0-22.01-9.74-22.01-22.18 0-13.19 9.49-22.18 20.92-22.18 11.51 0 17.14 9.16 18.98 14.11l1.01 2.52-29.65 12.28c2.27 4.45 5.8 6.72 10.75 6.72s8.4-2.44 10.92-6.14zm-23.27-7.98l19.82-8.23c-1.09-2.77-4.37-4.7-8.23-4.7-4.95 0-11.84 4.37-11.59 12.93z"],
  ["#4285F4", "M35.29 41.41v-9.4H67c.31 1.64.47 3.58.47 5.68 0 7.05-1.93 15.77-8.14 21.98-6.04 6.29-13.76 9.64-24.03 9.64C16.26 69.31.25 53.8.25 34.76S16.26.21 35.3.21c10.54 0 18.05 4.13 23.69 9.52l-6.68 6.68c-4.04-3.78-9.52-6.71-17.02-6.71-13.9 0-24.77 11.2-24.77 25.06s10.87 25.06 24.77 25.06c9.02 0 14.15-3.62 17.44-6.91 2.67-2.67 4.43-6.48 5.12-11.52l-22.56.02z"],
] as const;

const BLOSSOM =
  "M22.282 9.821a6 6 0 0 0-.516-4.91a6.05 6.05 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a6 6 0 0 0-3.998 2.9a6.05 6.05 0 0 0 .743 7.097a5.98 5.98 0 0 0 .51 4.911a6.05 6.05 0 0 0 6.515 2.9A6 6 0 0 0 13.26 24a6.06 6.06 0 0 0 5.772-4.206a6 6 0 0 0 3.997-2.9a6.06 6.06 0 0 0-.747-7.073M13.26 22.43a4.48 4.48 0 0 1-2.876-1.04l.141-.081l4.779-2.758a.8.8 0 0 0 .392-.681v-6.737l2.02 1.168a.07.07 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494M3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085l4.783 2.759a.77.77 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646M2.34 7.896a4.5 4.5 0 0 1 2.366-1.973V11.6a.77.77 0 0 0 .388.677l5.815 3.354l-2.02 1.168a.08.08 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.08.08 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667m2.01-3.023l-.141-.085l-4.774-2.782a.78.78 0 0 0-.785 0L9.409 9.23V6.897a.07.07 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.8.8 0 0 0-.393.681zm1.097-2.365l2.602-1.5l2.607 1.5v2.999l-2.597 1.5l-2.607-1.5Z";
const PERPLEXITY =
  "M22.3977 7.0896h-2.3106V.0676l-7.5094 6.3542V.1577h-1.1554v6.1966L4.4904 0v7.0896H1.6023v10.3976h2.8882V24l6.932-6.3591v6.2005h1.1554v-6.0469l6.9318 6.1807v-6.4879h2.8882V7.0896zm-3.4657-4.531v4.531h-5.355l5.355-4.531zm-13.2862.0676 4.8691 4.4634H5.6458V2.6262zM2.7576 16.332V8.245h7.8476l-6.1149 6.1147v1.9723H2.7576zm2.8882 5.0404v-3.8852h.0001v-2.6488l5.7763-5.7764v7.0111l-5.7764 5.2993zm12.7086.0248-5.7766-5.1509V9.0618l5.7766 5.7766v6.5588zm2.8882-5.0652h-1.733v-1.9723L13.3948 8.245h7.8478v8.087z";
const CLAUDE =
  "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z";

function Mark({ d, className, fill = "currentColor" }: { d: string; className?: string; fill?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} focusable="false">
      <path d={d} fill={fill} />
    </svg>
  );
}

/**
 * The AI assistants the title's last word goes through, in the design's
 * order. ChatGPT's mark takes the text's colour; Perplexity's is its green,
 * and white at night (hero.module.css). Perplexity writes its name in small
 * letters.
 */
const ASSISTANTS: { name: string; className?: string; mark: ReactNode }[] = [
  { name: "ChatGPT", mark: <Mark d={BLOSSOM} /> },
  { name: "perplexity", className: styles["rgx-name-perplexity"], mark: <Mark d={PERPLEXITY} /> },
  {
    name: "Gemini",
    mark: (
      <svg viewBox="0 0 24 24" focusable="false">
        <defs>
          <linearGradient id="hero-gemini" x1="0" x2="1" y1="1" y2="0">
            <stop offset=".55" stopColor="#4285f4" />
            <stop offset="1" stopColor="#a56cf5" />
          </linearGradient>
        </defs>
        <path d="M12 0C11.3 7 7 11.3 0 12c7 .7 11.3 5 12 12 .7-7 5-11.3 12-12C17 11.3 12.7 7 12 0Z" fill="url(#hero-gemini)" />
      </svg>
    ),
  },
  { name: "Claude", className: styles["rgx-name-claude"], mark: <Mark d={CLAUDE} fill="#d97757" /> },
];

/**
 * The hero's title (client 2026-12-16, homepage-hero.html): "Get discovered
 * on / Google, social media and ChatGPT", where the last name changes to
 * Perplexity, Gemini and Claude (_home/rotating-name.tsx).
 *
 * One heading, and one plain sentence to a screen reader and a search
 * engine: "Get discovered on Google, social media and AI search". Google's
 * wordmark and the changing names are drawings beside those words: hidden
 * from screen readers, with the names written by CSS (`data-name`), so the
 * heading's text never lists all four or changes while it is being read.
 *
 * The names lie on top of each other in one grid cell, as wide as the widest
 * of them in whatever font the visitor has, so nothing moves when they change.
 */
export function HeroTitle({ id, copy }: { id: string; copy: HeroCopy["hero"]["title"] }) {
  return (
    <h1 id={id} className={styles["rgx-title"]}>
      {/* The spaces keep the words apart for a screen reader; the layout does not show them. */}
      <span className={styles["rgx-title-lead"]}>{copy.lead}</span>{" "}
      <span className={styles["rgx-title-channels"]}>
        <span className={styles["rgx-title-group"]}>
          <span className={styles["rgx-title-google"]}>
            <svg viewBox="0 0 272 92" className={styles["rgx-wordmark"]} aria-hidden="true" focusable="false">
              {GOOGLE_WORDMARK.map(([fill, d]) => (
                <path key={d} fill={fill} d={d} />
              ))}
            </svg>
            <span className={styles["rgx-sr-only"]}>Google</span>,
          </span>{" "}
          <span className={styles["rgx-title-social"]}>{copy.social}</span>
        </span>{" "}
        <span className={styles["rgx-title-ai"]}>
          <span>{copy.and}</span> <span className={styles["rgx-sr-only"]}>{copy.ai}</span>
          <RotatingName
            className={styles["rgx-names"]}
            names={ASSISTANTS.map((a) => ({ ...a, className: [styles["rgx-name"], a.className].filter(Boolean).join(" ") }))}
          />
        </span>
      </span>
    </h1>
  );
}
