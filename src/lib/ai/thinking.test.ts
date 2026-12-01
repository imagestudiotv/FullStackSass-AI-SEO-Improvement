import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { MODELS } from "./client";

/*
  Every Claude call is on Opus 5.5 (owner decision 2026-12-01). Opus 5.5
  answers a request that turns thinking off, sets a thinking budget, or forces
  a tool call with a 400 - so no request in the app may send one.
*/
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("requests Opus 5.5 accepts", () => {
  it("puts every model role on Opus 5.5", () => {
    expect(new Set(Object.values(MODELS))).toEqual(new Set(["claude-opus-5-5"]));
  });

  it("never turns thinking off, sets a thinking budget, or forces a tool call", () => {
    const offending = sourceFiles(join(process.cwd(), "src")).flatMap((file) => {
      const text = readFileSync(file, "utf8");
      return [
        /thinking:\s*\{\s*type:\s*"(disabled|enabled)"/.test(text) ? `${file}: thinking off or a budget` : null,
        /budget_tokens/.test(text) ? `${file}: budget_tokens` : null,
        /tool_choice:\s*\{\s*type:\s*"(tool|any)"/.test(text) ? `${file}: forced tool_choice` : null,
      ].filter((line): line is string => line !== null);
    });
    expect(offending).toEqual([]);
  });
});
