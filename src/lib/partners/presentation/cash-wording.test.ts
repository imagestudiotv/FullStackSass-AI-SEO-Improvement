import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { PartnersContent } from "@/app/(marketing)/partners-content";
import { CreditHistory } from "@/components/partners/credit-history";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { PARTNER_CASH_COPY } from "@/lib/i18n/dec16-partner-cash";
import { DEFAULT_PROGRAM_POLICY } from "@/lib/partners/domain/policies/program";
import { settingsFromEnv } from "@/lib/partners/infrastructure/settings";
import { createTestDb, type TestDb } from "@/test/db";
import { partnerTestDeps, setControl } from "@/test/partners";

import { cashChecklist } from "./cash-readiness";
import { partnerCopy } from "./copy";
import { PARTNER_CREDITS_COPY } from "./credits-copy";
import { countryHint, partnersMetaDescription, payoutWording, publicPayoutTerms, type PublicPayoutTerms } from "./payout-terms";
import { programReadiness } from "../application/use-cases/manage-program";

/**
 * What the public pages and the administrator's checklist say about being
 * paid in money: cash only while cash can be paid, PayPal only where it can
 * run, and no word about credits once partners are paid in money.
 */

const state = vi.hoisted(() => ({ db: null as unknown, sent: [] as { to: string; subject: string; html: string; text: string }[] }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
vi.mock("@/lib/email/send", () => ({
  sendEmail: async (input: { to: string; subject: string; html: string; text: string }) => {
    state.sent.push(input);
    return { ok: true };
  },
}));

import { partnerMailer } from "../infrastructure/notifications";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

const LIVE = { STRIPE_SECRET_KEY: "sk_live_x", PARTNER_PAYOUT_FORM: "cash", PARTNER_LIVE_PAYOUTS: "enabled" };
const PAYPAL = { PARTNER_PAYPAL_PAYOUTS: "manual", PARTNER_PAYPAL_FEE_BEARER: "repget", PARTNER_PAYPAL_PAYOUT_COUNTRIES: "IN" };
const depsFor = (env: Record<string, string>) =>
  partnerTestDeps(test.db, { settings: settingsFromEnv({ NEXT_PUBLIC_APP_URL: "https://repget.test", ...env } as unknown as NodeJS.ProcessEnv) }).deps;

const page = (locale: Locale, payout: PublicPayoutTerms) =>
  renderToStaticMarkup(createElement(PartnersContent, { copy: partnerCopy(locale).page, policy: DEFAULT_PROGRAM_POLICY, open: true, locale, href: (path: string) => path, payout }))
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"');
const payoutAnswer = (locale: Locale, html: string) => {
  const question = partnerCopy(locale).page.faq.find((item) => item.payout)!.question;
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]) as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
  return schema.mainEntity.find((entry) => entry.name === question)!.acceptedAnswer.text;
};
// Not "Guthaben": in German that is the balance.
const CREDITS = /credit|crédit/i;
const strings = (value: unknown): string[] => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : []);

describe("which wording applies", () => {
  it("promises cash only with the form, live money and the switch together, and follows the switch at once", async () => {
    await setControl(test.db, "partner_payouts", true);
    expect(payoutWording(await publicPayoutTerms(depsFor({ STRIPE_SECRET_KEY: "sk_live_x" })))).toBe("credits");
    expect(payoutWording(await publicPayoutTerms(depsFor({ ...LIVE, PARTNER_LIVE_PAYOUTS: "" })))).toBe("pending");
    expect(payoutWording(await publicPayoutTerms(depsFor({ PARTNER_PAYOUT_FORM: "cash", PARTNER_LIVE_PAYOUTS: "enabled" })))).toBe("pending");
    const live = depsFor(LIVE);
    expect(payoutWording(await publicPayoutTerms(live))).toBe("bank");
    await setControl(test.db, "partner_payouts", false);
    expect(payoutWording(await publicPayoutTerms(live))).toBe("pending");
    expect(await partnersMetaDescription(live, "en")).toBe(PARTNER_CASH_COPY.en.page.pending.metaDescription);
    await setControl(test.db, "partner_payouts", true);
    expect(await partnersMetaDescription(live, "en")).toBe(partnerCopy("en").page.metaDescription);
  });

  it("names PayPal only where PayPal payouts can run", async () => {
    const manual = await publicPayoutTerms(depsFor({ ...LIVE, ...PAYPAL }));
    expect(payoutWording(manual)).toBe("bank_and_paypal");
    expect(manual.countries).toContain("IN");
    // Automated without PayPal's credentials, or with no country: PayPal pays nobody here.
    for (const env of [{ ...PAYPAL, PARTNER_PAYPAL_PAYOUTS: "automated" }, { ...PAYPAL, PARTNER_PAYPAL_PAYOUT_COUNTRIES: "" }, { ...PAYPAL, PARTNER_PAYPAL_FEE_BEARER: "" }]) {
      const terms = await publicPayoutTerms(depsFor({ ...LIVE, ...env }));
      expect(payoutWording(terms)).toBe("bank");
      expect(terms.countries).not.toContain("IN");
    }
  });
});

describe.each([...LOCALES])("/partners in %s", (locale) => {
  const cash = (running: boolean, paypal: boolean): PublicPayoutTerms => ({ form: "cash", running, paypal, countries: ["IT"] });

  it("with cash on: no credits in the payout answer or the hint, PayPal only when it runs", () => {
    const full = payoutAnswer(locale, page(locale, cash(true, true)));
    expect(full).toContain("PayPal");
    const bank = payoutAnswer(locale, page(locale, cash(true, false)));
    expect(bank).toContain("Stripe Connect");
    expect(bank).not.toContain("PayPal");
    for (const text of [full, bank, countryHint(cash(true, true), locale), countryHint(cash(true, false), locale)]) {
      expect(text).not.toMatch(CREDITS);
      expect(text).not.toMatch(/\{\w+\}/);
    }
  });

  it("on the whole page, only the separate customer programme and the commission rule name credits, and no other answer changes", () => {
    const t = partnerCopy(locale).page;
    const answers = (payout: PublicPayoutTerms) => {
      const html = page(locale, payout);
      const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]) as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
      return { html, faq: schema.mainEntity.map((entry) => entry.acceptedAnswer.text) };
    };
    const payoutIndex = t.faq.findIndex((item) => item.payout);
    const others = (faq: string[]) => faq.filter((_, index) => index !== payoutIndex);
    const credits = answers({ form: "credits", pack: { priceCents: 7900, credits: 100, currency: "eur" }, countries: ["IT"] });
    for (const payout of [cash(true, true), cash(true, false), cash(false, false)]) {
      const now = answers(payout);
      expect(others(now.faq)).toEqual(others(credits.faq));
      // The starting rate is a percentage, never the credit pack's rate.
      expect(others(now.faq).join(" ")).toMatch(/25\s?%/);
      expect(now.faq.filter((answer) => CREDITS.test(answer)).length).toBeLessThanOrEqual(1);
      const body = now.html.replace(/<script.*?<\/script>/g, "");
      const named = body.replace(/<[^>]+>/g, "|").split("|").filter((piece) => CREDITS.test(piece));
      const allowed = [t.creditBody, t.creditLink, PARTNER_CASH_COPY[locale].page.pending.creditBody, ...others(now.faq)];
      expect(named.filter((piece) => !allowed.includes(piece))).toEqual([]);
    }
  });

  it("while payouts cannot run: no money, method or credits promised", () => {
    const html = page(locale, cash(false, true));
    const answer = payoutAnswer(locale, html);
    expect(answer).toContain("30");
    for (const text of [answer, countryHint(cash(false, true), locale), PARTNER_CASH_COPY[locale].page.pending.metaDescription]) {
      expect(text).not.toMatch(CREDITS);
      expect(text).not.toMatch(/PayPal|Stripe|\{\w+\}/);
    }
    expect(html).toContain(PARTNER_CASH_COPY[locale].page.pending.creditBody);
    expect(html).not.toContain(partnerCopy(locale).page.creditBody);
  });

  it("is plain: no dashes, and a description search engines show whole", () => {
    for (const text of strings(PARTNER_CASH_COPY[locale])) expect(text).not.toMatch(/[—–]/);
    expect(PARTNER_CASH_COPY[locale].page.pending.metaDescription.length).toBeLessThanOrEqual(158);
    expect(strings(PARTNER_CASH_COPY[locale])).toHaveLength(strings(PARTNER_CASH_COPY.en).length);
  });

  it("the email is in this language, names only the methods that can pay, and leads to the form", async () => {
    for (const setup of ["ready", "stripe", "paypal", "stripe_or_paypal", "unavailable"] as const) {
      await partnerMailer.sendCashNotice({ to: "p@example.test", name: "Ann <b>", locale, setup, settingsUrl: "https://repget.test/partner/settings#payout-setup", idempotencyKey: "k" });
      const sent = state.sent.at(-1)!;
      expect(sent.subject).toBe(PARTNER_CASH_COPY[locale].email.subject);
      expect(sent.text).toContain(PARTNER_CASH_COPY[locale].email.setup[setup]);
      expect(sent.text).toContain("https://repget.test/partner/settings#payout-setup");
      expect(sent.html).toContain(`lang="${locale}"`);
      expect(sent.html).not.toContain("<b>");
      expect(sent.text + sent.html).not.toMatch(/\{name\}|undefined/);
      if (setup !== "paypal" && setup !== "stripe_or_paypal") expect(sent.text).not.toContain("PayPal");
    }
  });
});

it("an unknown or missing language gets the email in English", async () => {
  await partnerMailer.sendCashNotice({ to: "p@example.test", name: "Ann", locale: null, setup: "ready", settingsUrl: "https://repget.test/x", idempotencyKey: "k" });
  expect(state.sent.at(-1)!.subject).toBe(PARTNER_CASH_COPY.en.email.subject);
});

it("the credits received list shows the date, amount, workspace and credits", () => {
  const html = renderToStaticMarkup(
    createElement(CreditHistory, {
      copy: PARTNER_CASH_COPY.en.portal.history,
      columns: PARTNER_CREDITS_COPY.en,
      rows: [{ id: "1", date: "1 Oct 2026", commission: "€24.75", credits: 31, workspace: "Brightframe Studio" }],
    }),
  );
  for (const text of ["1 Oct 2026", "€24.75", "31", "Brightframe Studio", "Workspace"]) expect(html).toContain(text);
});

describe("the administrator's checklist", () => {
  const set = { connectWebhookSecret: true, countriesConfigured: false };
  const check = async (env: Record<string, string>, deployment = set) => cashChecklist(await programReadiness(depsFor(env)), deployment);

  it("says what is missing before the switch, then that everything is in place", async () => {
    await setControl(test.db, "partner_payouts", false);
    await setControl(test.db, "partner_commissions", true);
    const before = await check({ STRIPE_SECRET_KEY: "sk_live_secretvalue" }, { ...set, connectWebhookSecret: false });
    expect(before.mode).toBe("credits");
    expect(before.items.filter((item) => item.state === "missing").map((item) => item.key)).toEqual(["webhook", "live_money", "payouts"]);
    expect(before.items.find((item) => item.key === "paypal")?.state).toBe("optional");
    expect(JSON.stringify(before)).not.toContain("secretvalue");
    await setControl(test.db, "partner_payouts", true);
    const ready = await check({ ...LIVE, PARTNER_PAYOUT_FORM: "credits" });
    expect(ready).toMatchObject({ mode: "credits", missing: [] });
    expect(ready.headline).toContain("Everything");
  });

  it("tells chosen from running, and a test key from real money", async () => {
    expect((await check({ ...LIVE, PARTNER_LIVE_PAYOUTS: "" })).mode).toBe("cash_pending");
    expect(await check(LIVE)).toMatchObject({ mode: "cash", headline: "Partners are paid in money." });
    expect((await check({ ...LIVE, STRIPE_SECRET_KEY: "sk_test_x" })).headline).toContain("TEST");
  });

  it("calls PayPal missing when it is chosen but cannot run", async () => {
    const paypal = async (env: Record<string, string>) => (await check({ ...LIVE, ...env })).items.find((item) => item.key === "paypal")!;
    expect(await paypal(PAYPAL)).toMatchObject({ state: "ok", value: "Manual, two administrators: IN" });
    expect((await paypal({ ...PAYPAL, PARTNER_PAYPAL_PAYOUTS: "automated" })).value).toContain("credentials are missing");
    expect((await paypal({ ...PAYPAL, PARTNER_PAYPAL_FEE_BEARER: "" })).state).toBe("missing");
    expect((await paypal({ ...PAYPAL, PARTNER_PAYPAL_PAYOUT_COUNTRIES: "" })).state).toBe("missing");
  });
});
