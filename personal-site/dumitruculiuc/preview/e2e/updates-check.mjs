// Theme 1.4.4 "Updates" check against a disposable local WordPress (LOCAL ONLY).
//
//   node preview/e2e/updates-check.mjs http://127.0.0.1:9414 /connector/repget-connector.php [out dir]
//
// The WordPress runs the dumitru theme, Polylang and preview/e2e/updates-mu.php
// (with this folder mounted at /preview), and the RepGet connector is mounted
// where the second argument says. See updates-check.php for the steps. Exits 1
// if anything fails.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const base = (process.argv[2] || "http://127.0.0.1:9414").replace(/\/$/, "");
const connector = process.argv[3] || "/connector/repget-connector.php";
const out = process.argv[4] || "updates-out";
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: !!ok, detail });
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : JSON.stringify(detail).slice(0, 400));
};
const get = async (u) => {
  const r = await fetch(base + u, { redirect: "follow" });
  return { status: r.status, url: r.url, body: await r.text() };
};
const step = async (name) => {
  const r = await get(`/?dumitru_updates_test=${name}&connector=${encodeURIComponent(connector)}`);
  try {
    return JSON.parse(r.body);
  } catch {
    throw new Error(`${name}: ${r.status} ${r.body.slice(0, 600)}`);
  }
};
const titles = (html) => [...html.matchAll(/class="post-row__title"[^>]*>([^<]+)</g)].map((m) => m[1].trim());
const chips = (html) => [...(html.match(/<nav class="chips"[\s\S]*?<\/nav>/)?.[0] || "").matchAll(/<a[^>]*>([^<]+)<\/a>/g)].map((m) => m[1].trim());
const isUpdate = (t) => /^(Update|Aggiornamento|Noutate)/.test(t);
const updatesLast = (list) => list.findIndex(isUpdate) === -1 || list.slice(list.findIndex(isUpdate)).every(isUpdate);

// Polylang on (the first request), then the steps.
for (let i = 0; i < 5; i++) {
  const r = await get("/?dumitru_updates_test=ping");
  if (!/^polylang on|^error/.test(r.body)) break;
}
const setup = await step("setup");
check("Polylang languages en, it, ro", JSON.stringify(setup.languages) === '["en","it","ro"]', setup);
await step("pages");
const pub = await step("publish");
check("RepGet heard the site's languages, default first", pub.languages === "en,it,ro", pub);
check("RepGet's articles and translations were all published", pub.synced.join() === "2,4" && pub.errors.length === 0, pub);

let state = await step("state");
writeFileSync(path.join(out, "state-1.json"), JSON.stringify(state, null, 2));
const p = state.posts;
check("theme is 1.4.4", state.theme === "1.4.4", state.theme);
check("Updates category in three languages, linked", state.terms.en?.name === "Updates" && state.terms.it?.name === "Aggiornamenti" && state.terms.ro?.name === "Noutăți" && Object.keys(state.terms.en.translations).sort().join() === "en,it,ro", state.terms);
check("RepGet originals are English, in Updates only", p["Update One"]?.lang === "en" && JSON.stringify(p["Update One"].categories) === '["Updates"]' && JSON.stringify(p["Update Two"]?.categories) === '["Updates"]', [p["Update One"], p["Update Two"]]);
check("Italian translation: Italian, Aggiornamenti, linked to its original", p["Aggiornamento 1"]?.lang === "it" && JSON.stringify(p["Aggiornamento 1"].categories) === '["Aggiornamenti"]' && Object.keys(p["Aggiornamento 1"].translations).sort().join() === "en,it,ro", p["Aggiornamento 1"]);
check("Romanian translation: Romanian, Noutăți", p["Noutate 2"]?.lang === "ro" && JSON.stringify(p["Noutate 2"].categories) === '["Noutăți"]', p["Noutate 2"]);
check("Daniel's own posts untouched", JSON.stringify(p["Manual New en"]?.categories) === '["Stories & Projects"]' && p["Manual Old ro"]?.lang === "ro", [p["Manual New en"], p["Manual Old ro"]]);
check("home Blog section: newest first, any category (2 updates, then Daniel's)", state.home_titles.length === 4 && state.home_titles.slice(0, 2).every(isUpdate) && state.home_titles[2] === "Manual New en", state.home_titles);

const pages = {
  en: ["/blog/", "/blog/page/2/"],
  it: ["/it/articoli/", "/it/articoli/page/2/"],
  ro: ["/ro/articole/", "/ro/articole/page/2/"],
};
for (const [lang, [one, two]] of Object.entries(pages)) {
  const a = await get(one);
  const b = await get(two);
  writeFileSync(path.join(out, `blog-${lang}.html`), a.body);
  const list = [...titles(a.body), ...titles(b.body)];
  check(`${lang} blog: Daniel's posts first (newest first), then updates, across pages`, list.length === 4 && list[0] === `Manual New ${lang}` && list[1] === `Manual Old ${lang}` && list.slice(2).every(isUpdate), list);
  const c = chips(a.body);
  check(`${lang} blog: Updates chip last`, c.length === 3 && c[0].length && /Updates|Aggiornamenti|Noutăți/.test(c[2]), c);
}
const upd = await get("/category/updates/");
check("the Updates list shows only updates", titles(upd.body).length === 2 && titles(upd.body).every(isUpdate), titles(upd.body));
const sto = await get("/category/stories-projects/");
check("Stories & Projects shows only Daniel's posts", titles(sto.body).join() === "Manual New en,Manual Old en", titles(sto.body));
const search = await get("/?s=a");
check("search: updates after the rest", titles(search.body).length === 3 && updatesLast(titles(search.body)), titles(search.body));

// Daniel moves one out of Updates; RepGet sends it again: his choice stands.
await step("move");
const resend = await step("resend");
check("RepGet sent the moved article again", resend.synced === 1, resend);
state = await step("state");
writeFileSync(path.join(out, "state-2.json"), JSON.stringify(state, null, 2));
check("...it stays where Daniel put it", JSON.stringify(state.posts["Update Two"]?.categories) === '["Stories & Projects"]', state.posts["Update Two"]);
const again = [...titles((await get("/blog/")).body), ...titles((await get("/blog/page/2/")).body)];
check("...and is listed with his posts, newest first", again.join() === "Update Two,Manual New en,Manual Old en,Update One", again);

const php = (await get("/blog/")).body.match(/(Warning|Notice|Deprecated|Fatal error)<\/b>:.{0,200}/);
check("no PHP notices on the blog", !php, php?.[0]);

writeFileSync(path.join(out, "results.json"), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
