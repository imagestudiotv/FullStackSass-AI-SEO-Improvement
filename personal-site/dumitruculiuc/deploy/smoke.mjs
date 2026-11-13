// Read-only check of the live site after a release (changes nothing on it).
//
//   node deploy/smoke.mjs [https://dumitruculiuc.com] [out dir] [--ga G-XXXXXXX]
//
// Pages in all three languages, titles, canonical, hreflang, favicon, footer,
// projects, blog and one post, the newsletter form (not submitted), visible PHP
// notices, and, with --ga, the consent flow: nothing before Accept, then one
// GA4 tag with that ID and a real page_view sent to Google (see it in GA4 →
// Reports → Realtime). Exits 1 if anything fails.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { launch, newPage, sleep } from "../preview/e2e/cdp.mjs";

const argv = process.argv.slice(2);
const gaAt = argv.indexOf("--ga");
const ga = gaAt >= 0 ? argv.splice(gaAt, 2)[1] : "";
const base = (argv[0] || "https://dumitruculiuc.com").replace(/\/$/, "");
const out = argv[1] || "smoke-out";
mkdirSync(out, { recursive: true });
const results = [];
const check = (area, name, ok, detail = "") => { results.push({ area, name, ok: !!ok, detail: String(detail).slice(0, 300) }); console.log(ok ? "PASS" : "FAIL", area, "-", name, detail ? `(${String(detail).slice(0, 140)})` : ""); };
const pages = { en: ["/", "/projects/", "/blog/"], it: ["/it/", "/it/progetti/", "/it/articoli/"], ro: ["/ro/", "/ro/proiecte/", "/ro/articole/"] };
const LANG = { en: "en-US", it: "it-IT", ro: "ro-RO" };

const browser = await launch({ port: 9334 });
try {
  const p = await newPage(browser, { blockAnalytics: !ga });
  await p.viewport({ width: 1366, height: 900 });
  const seen = {};
  for (const [lang, urls] of Object.entries(pages)) {
    for (const u of urls) {
      await p.goto(`${base}${u}?nocache=${Date.now()}`, { wait: 800 });
      const x = await p.eval(`({
        lang: document.documentElement.lang, title: document.title, is404: document.body.classList.contains("error404"),
        canonical: [...document.querySelectorAll('link[rel="canonical"]')].map((l) => l.href),
        alt: Object.fromEntries([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => [l.hreflang, l.href])),
        php: /(Warning|Notice|Deprecated|Fatal error)<\\/b>:|(Warning|Notice|Deprecated): .* in \\/.*on line/.test(document.documentElement.outerHTML),
        draft: /DRAFT/.test(document.body.innerText), robots: document.querySelector('meta[name="robots"]')?.content || "",
      })`);
      seen[u] = x.alt;
      check(lang, `${u} answers`, !x.is404, x.title);
      check(lang, `${u} html lang ${LANG[lang]}`, x.lang === LANG[lang], x.lang);
      check(lang, `${u} canonical is itself`, x.canonical.length === 1 && x.canonical[0] === `${base}${u}`, x.canonical);
      check(lang, `${u} indexable`, !/noindex/.test(x.robots), x.robots);
      check(lang, `${u} no PHP notices or DRAFT text`, !x.php && !x.draft);
      if (u === urls[0]) await p.shot(path.join(out, `home-${lang}.png`), true);
    }
  }
  for (let i = 0; i < 3; i++) {
    const set = { en: pages.en[i], it: pages.it[i], ro: pages.ro[i] };
    check("seo", `reciprocal hreflang ${set.en}`, Object.values(set).every((u) => ["en", "it", "ro"].every((l) => seen[u]?.[l] === `${base}${set[l]}`)));
  }
  await p.goto(`${base}/`, { wait: 800 });
  const home = await p.eval(`({
    cards: document.querySelectorAll(".catalogue .product").length,
    email: [...document.querySelectorAll(".site-footer a[href^='mailto:']")].map((a) => a.getAttribute("href")),
    icon: [...document.querySelectorAll('link[rel~="icon"]')].length,
    form: !!document.querySelector(".band__form form input[name=ne]") && !!document.querySelector(".band__form input[name=ny][required]"),
    portrait: !!document.querySelector("[data-dc-portrait]"),
    consent: !!document.querySelector("[data-dc-consent]"),
  })`);
  check("home", "3 project cards", home.cards === 3, home.cards);
  check("home", "footer email", home.email.includes("mailto:info@dumitruculiuc.com"), home.email);
  check("home", "favicon", home.icon > 0);
  check("home", "portrait", home.portrait);
  check("newsletter", "form with required consent (not submitted)", home.form);
  const ico = await fetch(`${base}/favicon.ico`);
  check("seo", "/favicon.ico", ico.ok, ico.status);
  const sm = await fetch(`${base}/wp-sitemap.xml`);
  check("seo", "sitemap", sm.ok, sm.status);
  const smIt = await fetch(`${base}/it/wp-sitemap-posts-page-1.xml`);
  check("seo", "Italian page sitemap (rewrite rules rebuilt)", smIt.ok && (await smIt.text()).includes("/it/progetti/"), smIt.status);
  await p.goto(`${base}/blog/`, { wait: 800 });
  const first = await p.eval(`document.querySelector("a.post-row, .post-row a")?.href || ""`);
  check("blog", "lists posts", !!first, first);
  if (first) {
    await p.goto(first, { wait: 800 });
    check("blog", "a post opens, with the way back", (await p.eval(`document.querySelector(".article__back")?.href`)) === `${base}/blog/`);
  }
  if (ga) {
    const v = await newPage(browser, { blockAnalytics: false });
    await v.viewport({ width: 1366, height: 900 });
    await v.goto(`${base}/?smoke=${Date.now()}`, { wait: 1500 });
    const tag = () => v.responses.filter(([u]) => /googletagmanager\.com\/gtag\/js/.test(u));
    const hits = () => v.responses.filter(([u]) => /google-analytics\.com\/(g\/)?collect|analytics\.google\.com\/g\/collect/.test(u));
    check("analytics", "consent bar for a new visitor", await v.eval(`!document.querySelector("[data-dc-consent]")?.hidden`));
    check("analytics", "nothing sent before consent", tag().length === 0 && hits().length === 0);
    await v.eval(`document.querySelector('[data-dc-consent-choice="granted"]').click()`);
    await sleep(5000);
    check("analytics", `GA4 tag ${ga} loaded once`, tag().length === 1 && tag()[0][0].includes(ga), tag().map((t) => t[0]).join(" "));
    check("analytics", "page_view reached Google", hits().some(([, s]) => s >= 200 && s < 300), hits().map((h) => h[1]).join(","));
    check("analytics", "one config call", (await v.eval(`(window.dataLayer || []).filter((a) => a[0] === "config").length`)) === 1);
  }
  const errors = p.console.filter((l) => !/favicon|google/.test(l));
  check("browser", "no JavaScript errors", errors.length === 0, errors.join(" | "));
} catch (e) {
  check("run", "smoke ran to the end", false, e.stack);
} finally {
  await browser.close();
  writeFileSync(path.join(out, "smoke.json"), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
}
