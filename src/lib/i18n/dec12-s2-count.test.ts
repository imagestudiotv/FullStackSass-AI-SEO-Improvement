import { describe, expect, it } from "vitest";

import { countForm, DEC12_S2_COPY } from "./dec12-s2";

describe("countForm: '{count} additional topics' in the number's form", () => {
  it("uses the singular for one topic", () => {
    expect(countForm("en", 1, DEC12_S2_COPY.en.dialog)).toBe("{count} additional article topic");
    expect(countForm("de", 1, DEC12_S2_COPY.de.page)).toBe("{count} weiteres Thema");
  });

  it("uses the plural for other numbers", () => {
    expect(countForm("en", 27, DEC12_S2_COPY.en.page)).toBe("{count} additional topics");
    expect(countForm("es", 2, DEC12_S2_COPY.es.page)).toBe("{count} temas más");
  });

  it("follows French, where 0 and 1 are singular", () => {
    expect(countForm("fr", 0, DEC12_S2_COPY.fr.page)).toBe("{count} sujet supplémentaire");
  });

  it("adds Romanian's 'de' from 20 up", () => {
    expect(countForm("ro", 5, DEC12_S2_COPY.ro.page)).toBe("încă {count} subiecte");
    expect(countForm("ro", 27, DEC12_S2_COPY.ro.page)).toBe("încă {count} de subiecte");
    expect(countForm("ro", 1, DEC12_S2_COPY.ro.dialog)).toBe("încă {count} subiect de articol");
  });

  it("has the new forms in every language", () => {
    for (const copy of Object.values(DEC12_S2_COPY)) {
      expect(copy.page.additionalOne).toContain("{count}");
      expect(copy.dialog.additionalOne).toContain("{count}");
      expect(copy.page.subTeam.length).toBeGreaterThan(20);
    }
  });
});
