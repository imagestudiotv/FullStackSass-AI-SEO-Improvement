// The integrated browser check of the rehearsal site, after deploy/setup-site.mjs.
//
//   node preview/e2e/e2e.mjs <base url> <credentials.json> <out dir> <rehearsal dir>
//
// <rehearsal dir> is the folder mounted at /rehearsal (mail, debug.log).
// Writes <out dir>/results.json and screenshots; exits 1 if a check fails.
import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { launch, newPage, sleep } from "./cdp.mjs";

const [base, credFile, out, rehearsal] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const cred = JSON.parse(readFileSync(credFile, "utf8"));
const auth = "Basic " + Buffer.from(`${cred.user}:${cred.password}`).toString("base64");
const jar = cred.cookie ? { Cookie: cred.cookie } : {};
const get = (url, opts = {}) => fetch(url, { ...opts, headers: { ...jar, ...(opts.headers || {}) } });
const results = [];
const check = (area, name, ok, detail = "") => { results.push({ area, name, ok: !!ok, detail: String(detail).slice(0, 400) }); console.log(ok ? "PASS" : "FAIL", area, "-", name, detail ? `(${String(detail).slice(0, 160)})` : ""); };
async function rest(method, route, body) {
  const r = await fetch(`${base}/wp-json${route}`, { method, headers: { Authorization: auth, "Content-Type": "application/json", ...jar }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${route} ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  return j;
}
const DESKTOP = { width: 1366, height: 900 }, MOBILE = { width: 390, height: 844, mobile: true };
const head = (page) => page.eval(`(() => {
  const q = (s, a) => [...document.querySelectorAll(s)].map((e) => e.getAttribute(a));
  return {
    lang: document.documentElement.lang, title: document.title,
    description: q('meta[name="description"]', "content"), canonical: q('link[rel="canonical"]', "href"),
    hreflang: Object.fromEntries([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => [l.hreflang, l.href])),
    ogImage: q('meta[property="og:image"]', "content"), ogLocale: q('meta[property="og:locale"]', "content"),
    robots: q('meta[name="robots"]', "content"), icons: q('link[rel~="icon"]', "href"),
    ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { return JSON.parse(s.textContent)["@type"]; } catch { return "bad"; } }),
    text: document.body.innerText,
  };
})()`);

const browser = await launch();
// The checks below read the set-up state; the set-up script leaves the endpoints off.
await rest("POST", "/wp/v2/settings", { dumitru_setup_api: true });
// A clean start even after an interrupted run: not "production", not indexable.
await rest("POST", "/rehearsal/v1/production", { on: false });
await rest("POST", "/dumitru/v1/options", { blog_public: 0 });
try {
  // ---------------------------------------------------------------- home (en)
  const anon = await newPage(browser, { cookie: cred.cookie, url: base });
  await anon.viewport(DESKTOP);
  await anon.goto(`${base}/`, { wait: 1500 });
  const h = await head(anon);
  check("home", "html lang is en-US", h.lang === "en-US", h.lang);
  check("home", "title from the Intro widget's SEO title", h.title.startsWith("Dumitru Culiuc: Image Studio founder"), h.title);
  check("home", "one meta description, from the widget", h.description.length === 1 && h.description[0].includes("RepGet"), h.description);
  check("home", "one canonical", h.canonical.length === 1, h.canonical);
  check("home", "hreflang en/it/ro", ["en", "it", "ro"].every((k) => h.hreflang[k]), JSON.stringify(h.hreflang));
  check("home", "Italian and Romanian home at /it/ and /ro/", h.hreflang.it === `${base}/it/` && h.hreflang.ro === `${base}/ro/`, JSON.stringify(h.hreflang));
  console.log("info: x-default", h.hreflang["x-default"] || "(not printed by Polylang free in this mode)");
  check("home", "share image", h.ogImage.length === 1, h.ogImage);
  check("home", "Person structured data", h.ld.includes("Person"), h.ld);
  check("home", "favicon links", h.icons.some((u) => /favicon/.test(u)), h.icons);
  check("home", "no DRAFT text", !/DRAFT/.test(h.text));
  check("home", "Daniel's intro", h.text.includes("I love building things.") && h.text.includes("This is where I share"));
  const home = await anon.eval(`(() => {
    const a = (s) => [...document.querySelectorAll(s)];
    const cards = a(".catalogue .product");
    return {
      cards: cards.length, names: cards.map((c) => c.querySelector(".product__name")?.textContent.trim()),
      placeholders: a(".tag-placeholder").length, photo: a(".product--photo").length,
      shelf: a(".shelf__item").map((e) => e.textContent.trim()),
      more: a("a").filter((e) => /\\+30/.test(e.textContent)).map((e) => e.href),
      about: document.querySelector(".about__picture img")?.getAttribute("src") || "",
      aboutCaption: document.querySelector(".about__picture figcaption")?.textContent || "",
      posts: a(".key--dark").map((e) => [e.textContent.trim(), e.href]),
      form: !!document.querySelector(".band__form form input[name=ne]"), consentBox: !!document.querySelector(".band__form input[name=ny][required]"),
      email: a(".site-footer a[href^='mailto:']").map((e) => e.getAttribute("href")),
      langs: a(".langs a").map((e) => [e.textContent.trim(), e.getAttribute("href"), e.getAttribute("aria-current")]),
      consent: !!document.querySelector("[data-dc-consent]"),
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  })()`);
  check("home", "3 big project cards", home.cards === 3, home.names);
  check("home", "the dummy card is labelled Placeholder", home.placeholders >= 1 && home.names.some((n) => /Your next project/.test(n)));
  check("home", "a card with an uploaded picture", home.photo >= 1);
  check("home", "smaller projects under the cards (GrowEco + placeholders)", home.shelf.some((t) => /GrowEco/.test(t)) && home.shelf.filter((t) => /Placeholder project/.test(t)).length >= 4, home.shelf);
  check("home", "+30 other projects goes to /projects/", home.more.length === 1 && home.more[0] === `${base}/projects/`, home.more);
  check("home", "About picture (placeholder until Daniel's)", /placeholder-about/.test(home.about) && /replace/i.test(home.aboutCaption), home.about);
  check("home", "See all my posts goes to /blog/", home.posts.some(([t, u]) => /See all my posts/.test(t) && u === `${base}/blog/`), JSON.stringify(home.posts));
  check("home", "newsletter form with a required consent box", home.form && home.consentBox);
  check("home", "footer email info@dumitruculiuc.com", home.email.includes("mailto:info@dumitruculiuc.com"), home.email);
  check("home", "language switcher en/it/ro", home.langs.length === 3, JSON.stringify(home.langs));
  check("home", "no consent bar off production", !home.consent);
  check("home", "no sideways scroll (desktop)", !home.overflow);
  const lines = await anon.eval(`(() => { const h = document.querySelector(".hero .display-1"); return Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)); })()`);
  check("home", "title in two lines (desktop)", lines === 2, `${lines} lines`);
  await anon.shot(path.join(out, "home-desktop-light.png"), true);

  // ---------------------------------------------------------------- portrait
  const live = await anon.waitFor(`!!document.querySelector(".dc-portrait.is-live")`, 20000);
  check("portrait", "portrait engine running", live);
  await anon.eval(`scrollTo(0, 0)`);
  await sleep(300);
  const box = await anon.eval(`(() => { const r = document.querySelector(".dc-portrait__stage").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.42 }; })()`);
  await anon.mouse("mouseMoved", box.x - 30, box.y - 20); await sleep(80);
  await anon.mouse("mouseMoved", box.x, box.y); await sleep(300);
  check("portrait", "hover over the face", await anon.eval(`document.querySelector(".dc-portrait__stage").classList.contains("is-over")`));
  await anon.mouse("mousePressed", box.x, box.y, 1); await sleep(100);
  for (let i = 1; i <= 8; i++) { await anon.mouse("mouseMoved", box.x + i * 10, box.y + i * 4, 1); await sleep(30); }
  check("portrait", "drag grabs the face", await anon.eval(`document.querySelector(".dc-portrait").classList.contains("is-grabbed")`));
  await anon.mouse("mouseReleased", box.x + 80, box.y + 32); await sleep(900);
  check("portrait", "lets go after release", await anon.eval(`(() => { const c = document.querySelector(".dc-portrait").classList; return c.contains("was-grabbed") && !c.contains("is-grabbed"); })()`));

  await anon.viewport({ ...DESKTOP, dark: true });
  await sleep(400);
  await anon.shot(path.join(out, "home-desktop-dark.png"));

  // Mobile: a vertical swipe over the portrait scrolls the page; a sideways one grabs.
  const phone = await newPage(browser, { cookie: cred.cookie, url: base });
  await phone.viewport(MOBILE);
  await phone.goto(`${base}/`, { wait: 1500 });
  await phone.waitFor(`!!document.querySelector(".dc-portrait.is-live")`, 20000);
  const pbox = await phone.eval(`(() => { const r = document.querySelector(".dc-portrait__stage").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.45 }; })()`);
  // A finger swiping up: real touch events, so the browser decides (touch-action: pan-y).
  // A finger held still for 320 ms grabs the face (long press), so a swipe only
  // counts when its first move came quickly; slow test runs are retried.
  const swipe = async (x, y) => {
    for (let attempt = 1; attempt <= 4; attempt++) {
      await phone.eval(`scrollTo(0, 0)`); await sleep(1200);
      const t0 = Date.now();
      await phone.touch("touchStart", [{ x, y, id: 1 }]);
      await phone.touch("touchMove", [{ x, y: y - 25, id: 1 }]);
      const lag = Date.now() - t0;
      for (let i = 2; i <= 12; i++) { await phone.touch("touchMove", [{ x, y: y - i * 25, id: 1 }]); await sleep(16); }
      await phone.touch("touchEnd", []); await sleep(900);
      if (lag < 250) return phone.eval(`scrollY`);
      console.log(`info: swipe attempt ${attempt} too slow (${lag} ms to the first move), again`);
    }
    return -1;
  };
  const tbox = await phone.eval(`(() => { const r = document.querySelector(".hero__intro").getBoundingClientRect(); return { x: r.left + 40, y: Math.min(r.top + 60, innerHeight - 40) }; })()`);
  const control = await swipe(tbox.x, tbox.y);
  const scrolled = await swipe(pbox.x, pbox.y);
  console.log(`info: swipe on text scrolled ${control}px, on the portrait ${scrolled}px`);
  check("portrait", "touch: vertical swipe over the portrait scrolls the page", scrolled > 100, `portrait ${scrolled}px, text ${control}px`);
  await phone.eval(`scrollTo(0, 0)`); await sleep(400);
  const qbox = await phone.eval(`(() => { const r = document.querySelector(".dc-portrait__stage").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.45 }; })()`);
  await phone.touch("touchStart", [{ x: qbox.x, y: qbox.y, id: 1 }]); await sleep(60);
  let grabbedTouch = false;
  for (let i = 1; i <= 6; i++) { await phone.touch("touchMove", [{ x: qbox.x + i * 12, y: qbox.y, id: 1 }]); await sleep(40); grabbedTouch ||= await phone.eval(`document.querySelector(".dc-portrait").classList.contains("is-grabbed")`); }
  await phone.touch("touchEnd", []);
  check("portrait", "touch: sideways drag grabs the face", grabbedTouch);
  const mob = await phone.eval(`({ overflow: document.documentElement.scrollWidth > innerWidth, w: document.documentElement.scrollWidth })`);
  check("home", "no sideways scroll (phone)", !mob.overflow, mob.w);
  const plines = await phone.eval(`(() => { const h = document.querySelector(".hero .display-1"); return Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)); })()`);
  check("home", "title in two lines (phone)", plines === 2, `${plines} lines`);
  check("home", "one newsletter form on the page", (await phone.eval(`document.querySelectorAll("input[name=ne]").length`)) === 1);
  await phone.shot(path.join(out, "home-mobile-light.png"), true);
  await phone.viewport({ ...MOBILE, dark: true });
  await sleep(400);
  await phone.shot(path.join(out, "home-mobile-dark.png"), true);

  // ---------------------------------------------------------------- projects
  await anon.viewport(DESKTOP);
  await anon.goto(`${base}/projects/`);
  const pj = await anon.eval(`({ page: !!document.querySelector(".projects-page"), cards: document.querySelectorAll(".catalogue .product").length, tiles: document.querySelectorAll(".project-tile").length, back: document.querySelector(".article__back")?.href, title: document.title })`);
  check("projects", "/projects/ is the Projects page", pj.page, pj.title);
  check("projects", "cards and the smaller projects", pj.cards === 3 && pj.tiles >= 5, `${pj.cards} cards, ${pj.tiles} tiles`);
  check("projects", "link back home", pj.back === `${base}/`, pj.back);
  await anon.shot(path.join(out, "projects-desktop.png"), true);
  await phone.viewport(MOBILE);
  await phone.goto(`${base}/projects/`);
  check("projects", "no sideways scroll (phone)", !(await phone.eval(`document.documentElement.scrollWidth > innerWidth`)));
  await phone.shot(path.join(out, "projects-mobile.png"), true);

  // ---------------------------------------------------------------- blog
  await anon.goto(`${base}/blog/`);
  const blog = await anon.eval(`({ rows: document.querySelectorAll(".post-row").length, dates: document.querySelectorAll(".post-row time, .post-row__date").length, excerpts: document.querySelectorAll(".post-row__excerpt").length, next: [...document.querySelectorAll(".pagination a, .nav-links a")].map((a) => a.href), first: document.querySelector("a.post-row, .post-row a")?.href, title: document.title })`);
  check("blog", "/blog/ lists posts", blog.rows === 10, `${blog.rows} rows, ${blog.title}`);
  check("blog", "dates and excerpts", blog.dates >= 10 && blog.excerpts >= 10, `${blog.dates} dates, ${blog.excerpts} excerpts`);
  check("blog", "pagination to page 2", blog.next.includes(`${base}/blog/page/2/`), blog.next);
  await anon.shot(path.join(out, "blog-desktop.png"), true);
  await anon.goto(`${base}/blog/page/2/`);
  check("blog", "page 2 lists the older posts", (await anon.eval(`document.querySelectorAll(".post-row").length`)) >= 1);
  await anon.goto(blog.first);
  const single = await head(anon);
  const back = await anon.eval(`document.querySelector(".article__back")?.href`);
  check("blog", "single post with BlogPosting data", single.ld.includes("BlogPosting"), single.ld);
  check("blog", "back to all posts", back === `${base}/blog/`, back);
  await anon.shot(path.join(out, "post-desktop.png"), true);
  await phone.goto(`${base}/blog/`);
  await phone.shot(path.join(out, "blog-mobile.png"), true);

  // ---------------------------------------------------------------- languages
  const pages = { en: ["/", "/projects/", "/blog/"], it: ["/it/", "/it/progetti/", "/it/articoli/"], ro: ["/ro/", "/ro/proiecte/", "/ro/articole/"] };
  const seen = {};
  for (const [lang, urls] of Object.entries(pages)) {
    for (const u of urls) {
      await anon.goto(`${base}${u}`);
      const x = await head(anon);
      seen[u] = x.hreflang;
      const status = await anon.eval(`document.body.classList.contains("error404")`);
      check("languages", `${u} exists`, !status, x.title);
      check("languages", `${u} html lang`, x.lang === { en: "en-US", it: "it-IT", ro: "ro-RO" }[lang], x.lang);
      check("languages", `${u} one canonical, its own address`, x.canonical.length === 1 && x.canonical[0] === `${base}${u}`, x.canonical);
      if (u === "/it/") {
        check("languages", "Italian home: Italian title and texts", x.title.includes("fondatore") && x.text.includes("Amo creare cose."), x.title);
        check("languages", "Italian theme words (switcher/footer)", /Progetti|Iscriviti|Newsletter/.test(x.text));
        const itLinks = await anon.eval(`({ about: [...document.querySelectorAll(".masthead a")].map((a) => a.href).filter((h) => h.includes("#about")), more: [...document.querySelectorAll("a")].filter((a) => a.textContent.includes("+30")).map((a) => a.href) })`);
        check("languages", "Italian links stay Italian (About tab, +30 projects)", itLinks.about.length > 0 && itLinks.about.every((h) => h === `${base}/it/#about`) && itLinks.more[0] === `${base}/it/progetti/`, JSON.stringify(itLinks));
        await anon.shot(path.join(out, "home-it.png"), true);
      }
      if (u === "/ro/") {
        check("languages", "Romanian home: Romanian title and texts", x.title.includes("fondatorul") && x.text.includes("Îmi place să construiesc lucruri."), x.title);
        await anon.shot(path.join(out, "home-ro.png"), true);
      }
    }
  }
  // Reciprocal: each page's alternates point at the other languages' pages, which point back.
  for (let i = 0; i < 3; i++) {
    const set = { en: pages.en[i], it: pages.it[i], ro: pages.ro[i] };
    const ok = Object.values(set).every((u) => ["en", "it", "ro"].every((l) => seen[u]?.[l] === `${base}${set[l]}`));
    check("languages", `reciprocal hreflang: ${Object.values(set).join(" ↔ ")}`, ok, JSON.stringify(seen[set.en]));
  }
  const itBlog = await (await get(`${base}/it/articoli/`)).text();
  check("languages", "English-only posts are not listed as Italian", !/TEST POST/.test(itBlog));

  // ---------------------------------------------------------------- newsletter
  const mailDir = path.join(rehearsal, "mail");
  const mails = () => (existsSync(mailDir) ? readdirSync(mailDir).sort().map((f) => JSON.parse(readFileSync(path.join(mailDir, f), "utf8"))) : []);
  const before = mails().length;
  const testAddress = `rehearsal.subscriber+${Date.now()}@example.test`;
  const sub = await newPage(browser, { cookie: cred.cookie, url: base });
  await sub.viewport(DESKTOP);
  await sub.goto(`${base}/`);
  const v = await sub.eval(`(() => {
    const f = document.querySelector(".band__form form"), e = f.querySelector("input[name=ne]"), c = f.querySelector("input[name=ny]");
    e.value = "not-an-email"; c.checked = true; const bad = f.checkValidity();
    e.value = ${JSON.stringify(testAddress)}; c.checked = false; const noConsent = f.checkValidity();
    c.checked = true; const good = f.checkValidity();
    return { bad, noConsent, good };
  })()`);
  check("newsletter", "rejects an invalid address", v.bad === false);
  check("newsletter", "requires consent", v.noConsent === false);
  check("newsletter", "accepts a valid address with consent", v.good === true);
  await sub.eval(`document.querySelector(".band__form form").submit()`);
  // The plugin's anti-bot step passes by itself in a browser, then it redirects to its message page.
  const landed = await sub.waitFor(`/[?&]nm=/.test(location.search) && document.readyState === "complete"`, 240000);
  const after = landed ? await sub.eval(`location.pathname + location.search + " :: " + document.body.innerText`) : await sub.eval(`location.href`);
  check("newsletter", "after sign-up: the Newsletter page asks to confirm by email (no instant success)", landed && after.startsWith("/newsletter/") &&/confirmation email is on the way/i.test(after) && !/Log In/.test(after), after.slice(0, 220));
  await sub.shot(path.join(out, "newsletter-confirm-needed.png"));
  await sleep(1000);
  const sent = mails().slice(before);
  const confirmMail = sent.find((m) => String(m.to).includes(testAddress));
  check("newsletter", "confirmation email sent to the subscriber", !!confirmMail, confirmMail?.subject);
  const confirmUrl = confirmMail && (String(confirmMail.message).match(/https?:[^"'\s<>]+na=c[^"'\s<>]*/) || [])[0];
  check("newsletter", "confirmation link in the email", !!confirmUrl, confirmUrl);
  if (confirmUrl) {
    await sub.goto(confirmUrl.replace(/&amp;/g, "&"));
    await sub.waitFor(`/[?&]nm=/.test(location.search) && document.readyState === "complete"`, 120000);
    const ctext = await sub.eval(`location.pathname + " :: " + document.body.innerText`);
    check("newsletter", "confirmation page", /subscription has been confirmed/i.test(ctext), ctext.slice(0, 200));
    await sleep(1000);
    const all = mails().slice(before);
    let unsub = all.map((m) => (String(m.message).match(/https?:[^"'\s<>]+na=u[^"'\s<>]*/) || [])[0]).find(Boolean);
    // The welcome email links to the subscriber's profile page, which has the unsubscribe link.
    const profile = all.map((m) => (String(m.message).match(/https?:[^"'\s<>]+na=p[^"'\s<>]*/) || [])[0]).find(Boolean);
    if (!unsub && profile) {
      // No newsletter is sent in the rehearsal (the welcome email links the profile
      // page): ask the plugin for the {unsubscription_url} every newsletter carries.
      unsub = (await rest("GET", `/rehearsal/v1/unsubscribe-url?email=${encodeURIComponent(testAddress)}`)).url;
    }
    check("newsletter", "unsubscribe link (the {unsubscription_url} every newsletter carries)", !!unsub, unsub || all.map((m) => m.subject).join(" | "));
    if (unsub) {
      await sub.goto(unsub.replace(/&amp;/g, "&"));
      // An anti-bot page posts itself after half a second, then the plugin asks to confirm.
      await sub.waitFor(`/[?&]nm=/.test(location.search) && document.readyState === "complete"`, 180000);
      const btn = /nm=(uc|unsubscribed)/.test(await sub.eval(`location.search`)) ? false : await sub.eval(`(() => { const b = [...document.querySelectorAll("form button, form input[type=submit], button")].find((e) => /unsubscribe|cancel/i.test(e.textContent || e.value)); if (b) { b.click(); return true; } return false; })()`);
      await sub.waitFor(`/nm=(uc|unsubscribed)/.test(location.search) && document.readyState === "complete"`, 120000);
      await sub.shot(path.join(out, "newsletter-unsubscribed.png"));
      const utext = await sub.eval(`document.body.innerText`);
      check("newsletter", "unsubscribe works", /subscription has been deleted/i.test(utext), (btn ? "clicked; " : "no button; ") + utext.slice(0, 200));
    }
  }
  // Without the plugin: no form, and nothing that looks like a working sign-up.
  const plug = (await rest("GET", "/wp/v2/plugins")).find((p) => p.plugin.startsWith("newsletter/"));
  await rest("POST", `/wp/v2/plugins/${plug.plugin}`, { status: "inactive" });
  await sub.goto(`${base}/`);
  const off = await sub.eval(`({ form: !!document.querySelector(".band form"), band: document.querySelector(".band")?.innerText || "" })`);
  check("newsletter", "plugin off: no fake form", !off.form, off.band.slice(0, 120));
  await rest("POST", `/wp/v2/plugins/${plug.plugin}`, { status: "active" });

  // ---------------------------------------------------------------- favicon, sitemap
  const ico = await get(`${base}/favicon.ico`);
  check("seo", "/favicon.ico answers with an icon", ico.ok && /image/.test(ico.headers.get("content-type") || ""), `${ico.status} ${ico.headers.get("content-type")}`);
  check("seo", "staging is noindex", (h.robots.join(",") || "").includes("noindex"), h.robots);

  // ---------------------------------------------------------------- analytics (rehearsal treated as production)
  await rest("POST", "/wp/v2/settings", { dumitru_ga4_id: "G-REHEARSAL1" });
  await rest("POST", "/rehearsal/v1/production", { on: true });
  await rest("POST", "/dumitru/v1/options", { blog_public: 1 });
  const ga = await newPage(browser, { cookie: cred.cookie, url: base });
  await ga.viewport(DESKTOP);
  await ga.goto(`${base}/`, { wait: 1200 });
  const gtag = () => ga.blocked.filter((u) => /googletagmanager\.com\/gtag\/js/.test(u));
  const g0 = await ga.eval(`({ bar: !document.querySelector("[data-dc-consent]")?.hidden, robots: [...document.querySelectorAll('meta[name="robots"]')].map((m) => m.content).join(",") })`);
  check("analytics", "consent bar shown to a new visitor", g0.bar);
  check("analytics", "nothing loads before consent", gtag().length === 0, ga.blocked);
  check("seo", "production + indexing on: no noindex", !/noindex/.test(g0.robots), g0.robots);
  await ga.eval(`document.querySelector('[data-dc-consent-choice="granted"]').click()`);
  await sleep(1500);
  check("analytics", "Accept loads GA4 once, with the site's ID", gtag().length === 1 && gtag()[0].includes("id=G-REHEARSAL1"), gtag());
  await ga.goto(`${base}/projects/`, { wait: 1500 });
  const g1 = await ga.eval(`({ bar: !document.querySelector("[data-dc-consent]")?.hidden, configs: (window.dataLayer || []).filter((a) => a[0] === "config").length })`);
  check("analytics", "remembered: no bar, GA on the next page", !g1.bar && gtag().length === 2, gtag().length);
  check("analytics", "one config call per page (no double tracking)", g1.configs === 1, g1.configs);
  const no = await newPage(browser, { cookie: cred.cookie, url: base });
  await no.viewport(DESKTOP);
  await no.goto(`${base}/`, { wait: 1000 });
  await no.eval(`document.querySelector('[data-dc-consent-choice="denied"]').click()`);
  await no.goto(`${base}/blog/`, { wait: 1500 });
  check("analytics", "No thanks: nothing loads", no.blocked.length === 0, no.blocked);
  const sm = await get(`${base}/wp-sitemap.xml`);
  const smText = sm.ok ? await sm.text() : "";
  check("seo", "sitemap answers once indexing is on", sm.ok && /sitemap/.test(smText), sm.status);
  // Polylang gives each language its own page sitemap.
  const pageMaps = [...smText.matchAll(/<loc>([^<]+posts-page[^<]*)<\/loc>/g)].map((m) => m[1]);
  const pm = (await Promise.all(pageMaps.map(async (u) => (await get(u)).text()))).join("\n");
  check("seo", "sitemaps list the Projects page in all three languages", /\/projects\//.test(pm) && /\/it\/progetti\//.test(pm) && /\/ro\/proiecte\//.test(pm), pageMaps.join(" "));
  check("seo", "sitemaps leave out the newsletter message pages", !/newsletter/.test(pm));
  check("seo", "no user sitemap (no login names published)", !/sitemap-users/.test(smText));

  // ---------------------------------------------------------------- Elementor: edit, save, public result
  const ed = await newPage(browser, { cookie: cred.cookie, url: base });
  await ed.viewport({ width: 1440, height: 900 });
  await ed.goto(`${base}/wp-login.php`);
  await ed.eval(`(() => { document.querySelector("#user_login").value = "admin"; document.querySelector("#user_pass").value = "password"; document.querySelector("#loginform").submit(); })()`);
  await sleep(4000);
  const state = await rest("GET", "/dumitru/v1/state");
  await ed.goto(`${base}/wp-admin/post.php?post=${state.page_on_front}&action=elementor`, { wait: 3000 });
  const ready = await ed.waitFor(`!!(window.elementor && window.$e && elementor.getPreviewContainer && elementor.getPreviewContainer())`, 420000);
  check("elementor", "editor opens on the Home page", ready);
  if (ready) {
    const stamp = "Hello! My name is (edited " + Date.now() % 100000 + ")";
    const res = await ed.eval(`(async () => {
      const find = (c) => { if (c.model?.get("widgetType") === "dumitru-intro") return c; for (const k of c.children || []) { const r = find(k); if (r) return r; } return null; };
      const w = find(elementor.getPreviewContainer());
      if (!w) return "no intro widget";
      $e.run("document/elements/settings", { container: w, settings: { greeting: ${JSON.stringify(stamp)} } });
      await $e.run("document/save/update");
      return "saved";
    })()`).catch((e) => e.message);
    check("elementor", "change a field and click Update", res === "saved", res);
    await sleep(8000); // let Elementor finish regenerating its CSS files after the save
    await anon.goto(`${base}/`);
    const pub = await anon.eval(`document.body.innerText`);
    check("elementor", "the change is on the public page", pub.includes(stamp));
    await ed.shot(path.join(out, "elementor-editor.png"));
    const r2 = await ed.eval(`(async () => {
      const find = (c) => { if (c.model?.get("widgetType") === "dumitru-intro") return c; for (const k of c.children || []) { const r = find(k); if (r) return r; } return null; };
      $e.run("document/elements/settings", { container: find(elementor.getPreviewContainer()), settings: { greeting: "Hello! My name is" } });
      await $e.run("document/save/update"); return "ok";
    })()`).catch((e) => e.message);
    check("elementor", "change put back", r2 === "ok", r2);
    // Logged-in visitors are never tracked, even with the GA ID set.
    ed.blocked.length = 0;
    await ed.goto(`${base}/`, { wait: 1500 });
    check("analytics", "logged-in admin is not tracked", ed.blocked.length === 0, ed.blocked);
  }
  await rest("POST", "/rehearsal/v1/production", { on: false });
  await rest("POST", "/dumitru/v1/options", { blog_public: 0 });

  // ---------------------------------------------------------------- browser errors, PHP notices
  const consoleErrors = [anon, phone, sub, ga, no].flatMap((p) => p.console).filter((l) => !/googletagmanager|BlockedByClient|ERR_BLOCKED/.test(l));
  check("browser", "no JavaScript errors on public pages", consoleErrors.length === 0, consoleErrors.join(" | "));
  const logFile = path.join(rehearsal, "debug.log");
  const log = existsSync(logFile) ? readFileSync(logFile, "utf8") : "";
  const php = log.split("\n").filter((l) => /PHP (Notice|Warning|Deprecated|Fatal|Parse)/.test(l));
  const theme = php.filter((l) => /themes[\\/]dumitru/.test(l));
  check("php", "no PHP notices from the theme", theme.length === 0, theme.slice(0, 5).join(" | "));
  writeFileSync(path.join(out, "php-notices-other.txt"), php.filter((l) => !/themes[\\/]dumitru/.test(l)).join("\n"));
} catch (e) {
  check("run", "the test ran to the end", false, e.stack);
} finally {
  await browser.close();
  await rest("POST", "/wp/v2/settings", { dumitru_setup_api: false }).catch((e) => console.log("could not switch the setup endpoints off:", e.message));
  writeFileSync(path.join(out, "results.json"), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}
