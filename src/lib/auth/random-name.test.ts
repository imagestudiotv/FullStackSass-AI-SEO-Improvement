import { describe, expect, it } from "vitest";

import { looksLikeRandomName } from "./random-name";

describe("a random sign-up name", () => {
  it("catches names that are random strings of letters", () => {
    for (const name of ["KdLWpqRTzvXYbnMs", "HtYUiopLKjhgFDsa", "mnBVcxZASdfgHJkl", "PoIUytREwqASdfGHjk", "xCVbnMLKjhgfDSaq", " KdLWpqRTzvXYbnMs "]) {
      expect(looksLikeRandomName(name), name).toBe(true);
    }
  });

  it("leaves real names alone, also unusual ones", () => {
    for (const name of ["Maria Lopez", "Test User", "Ana B", "wei zhang", "سارة أحمد", "A.B. Khan", "DeShawnMcKenzie", "OConnorSmith", "JOHNSMITH", "JOHN SMITH", "Maximilianstrasse", "McDonaldsonville", "Jean-Pierre Dupont", "Zoë Ångström", "", null, undefined]) {
      expect(looksLikeRandomName(name), String(name)).toBe(false);
    }
  });
});
