import { describe, expect, it } from "vitest";

import { ESSENTIAL, renderLifecycleEmail } from "@/lib/email/lifecycle-copy";
import { LOCALES } from "@/lib/i18n/config";
import { MONTHLY_BANNER_PAGE_COPY } from "@/lib/i18n/monthly-banner";

/** The monthly banner's email and page words (docs/monthly-banner.md). */

const email = { kind: "monthly_banner" as const, websiteId: "w1", brandName: "Casa <Lumen>", month: "2027-01", pictureUrl: "https://app.test/api/monthly-banners/b1?size=wide&token=t" };
const context = { name: "Ada", appUrl: "https://app.test", unsubscribeUrl: "https://app.test/unsubscribe/token" };

describe("the monthly banner email", () => {
  it("is a tips email: it can be turned off", () => {
    expect(ESSENTIAL.monthly_banner).toBe(false);
  });

  it("names the month in the reader's language, shows the picture and leads to the banner page", () => {
    const months = { en: "January 2027", es: "enero de 2027", fr: "janvier 2027", it: "gennaio 2027", de: "Januar 2027", ro: "ianuarie 2027" } as const;
    for (const locale of LOCALES) {
      const rendered = renderLifecycleEmail(email, { ...context, locale });
      expect(rendered.subject, locale).toContain(months[locale]);
      expect(rendered.html).toContain('src="https://app.test/api/monthly-banners/b1?size=wide&amp;token=t"');
      expect(rendered.text).toContain("https://app.test/websites/w1/banners");
      // The business's name is escaped, never markup.
      expect(rendered.html).not.toContain("<Lumen>");
    }
  });

  it("goes without a picture when none can be signed", () => {
    const rendered = renderLifecycleEmail({ ...email, pictureUrl: null }, { ...context, locale: "en" });
    expect(rendered.html).not.toContain("/api/monthly-banners/");
    expect(rendered.text).toContain("https://app.test/websites/w1/banners");
  });

  it("promises nothing: no figure, discount or result in any language", () => {
    for (const locale of LOCALES) {
      const words = JSON.stringify(MONTHLY_BANNER_PAGE_COPY[locale]);
      expect(words, locale).not.toMatch(/%|\$|€|guarant|garant|ranking|traffic|tráfico|trafic|traffico|Besucher|vizitatori/i);
    }
  });
});
