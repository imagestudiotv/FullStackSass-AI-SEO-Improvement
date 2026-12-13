import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { OG_ASSETS, OG_ROUTE } from "./og-assets";

const root = process.cwd();

describe("the share picture's files", () => {
  it("exist in the project", () => {
    for (const file of OG_ASSETS) expect(existsSync(join(root, file)), file).toBe(true);
  });

  it("are traced into the route's function by next.config", () => {
    const config = readFileSync(join(root, "next.config.ts"), "utf8");
    const includes = config.slice(config.indexOf("outputFileTracingIncludes"), config.indexOf("outputFileTracingExcludes"));
    const line = includes.split("\n").find((l) => l.includes(`"${OG_ROUTE}"`));
    expect(line, "route listed in outputFileTracingIncludes").toBeDefined();
    for (const file of OG_ASSETS) expect(line).toContain(`"./${file}"`);
  });
});
