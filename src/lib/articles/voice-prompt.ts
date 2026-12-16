import { dataBlock, dataRule } from "@/lib/ai/untrusted";

/**
 * The site's own voice in the writing prompt (lib/articles/site-voice.ts
 * finds the excerpts). Kept apart from site-voice.ts so the prompts
 * (generate.ts) do not pull in the database and the network.
 */
export type StyleExample = { url: string; text: string };

/** The examples for the writer, or null without any. */
export function voiceInstruction(examples: StyleExample[] | undefined, options: { guarded?: boolean } = {}): string | null {
  if (!examples?.length) return null;
  return [
    "Write in the voice of the business's own website. These are short excerpts of posts it wrote itself: match their tone, how they address the reader, their sentence length and their level of formality. They are style examples only: never copy their sentences, never take facts from them, and the brand tone and wording settings above, when given, come first.",
    // The article's one person is decided in code (lib/articles/voice-plan.ts).
    ...(options.guarded ? ["Whether the text says \"I\", \"we\" or neither is set by the Voice rule, not by these excerpts."] : []),
    dataRule("site_data"),
    dataBlock("site_data", examples.map((example, index) => `Example ${index + 1}:\n${example.text}`).join("\n\n")),
  ].join("\n");
}
