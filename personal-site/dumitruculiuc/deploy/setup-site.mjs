// Sets dumitruculiuc.com up for theme 1.4.0 over the WordPress REST API,
// with an Application Password. Safe to run again: it fills in what is
// missing and updates the texts it owns (deploy/content.json).
//
//   node deploy/setup-site.mjs <credentials.json> [--dry-run] [--index] [--keep-api]
//
// credentials.json (keep it outside Git): { "url": "https://dumitruculiuc.com",
//   "user": "<WordPress user>", "password": "<application password>" }
// (A "cookie" field is only for the local rehearsal: Playground's auto-login.)
//
// Steps: theme setup endpoints on; plugins Polylang and Newsletter installed
// and active; languages en/it/ro; placeholder images uploaded; the home
// page's Elementor widgets filled in (intro, projects incl. clearly labelled
// placeholders, About with a placeholder photo, posts button, newsletter
// band, contact email); Blog set as the posts page; a Projects page; Italian
// and Romanian copies of the three pages, linked as translations; tagline
// translations; setup endpoints off again. --index lets search engines in
// (Settings → Reading). Prints what it does. --dry-run changes nothing except
// switching the setup endpoints on to read, and off again.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const [credFile, ...flags] = process.argv.slice(2);
if (!credFile) {
  console.error("usage: node deploy/setup-site.mjs <credentials.json> [--dry-run] [--index] [--keep-api]");
  process.exit(1);
}
const DRY = flags.includes("--dry-run"), INDEX = flags.includes("--index"), KEEP = flags.includes("--keep-api");
const cred = JSON.parse(readFileSync(credFile, "utf8"));
const content = JSON.parse(readFileSync(path.join(here, "content.json"), "utf8"));
const base = cred.url.replace(/\/$/, "");
// Hosts that drop the Authorization header (some LiteSpeed set-ups) can use a
// browser session instead: deploy/browser-login.mjs writes { url, cookie, nonce }.
const auth = cred.password ? { Authorization: "Basic " + Buffer.from(`${cred.user}:${cred.password}`).toString("base64") } : {};
const log = (...a) => console.log(DRY ? "[dry-run]" : "", ...a);

// Retries when the host is slow to accept the connection (nothing was sent,
// so it is safe for writes too); reads also retry on any network error.
async function send(url, init) {
  for (let attempt = 1; ; attempt++) {
    try { return await fetch(url, init); } catch (err) {
      const code = err.cause?.code || "";
      const safe = init.method === "GET" || ["UND_ERR_CONNECT_TIMEOUT", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(code);
      if (!safe || attempt >= 5) throw err;
      console.log(`  (network: ${code || err.message}; retry ${attempt})`);
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
}

async function api(method, route, body, { raw = false, headers = {} } = {}) {
  const res = await send(`${base}/wp-json${route}`, {
    method,
    headers: { ...auth, ...(cred.cookie ? { Cookie: cred.cookie } : {}), ...(cred.nonce ? { "X-WP-Nonce": cred.nonce } : {}), ...(body && !raw ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body ? (raw ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  if (!res.ok) throw new Error(`${method} ${route} → ${res.status}: ${typeof json === "string" ? json.slice(0, 300) : JSON.stringify(json).slice(0, 300)}`);
  return json;
}
const write = (method, route, body, opts) => (DRY ? Promise.resolve({ dry: true }) : api(method, route, body, opts));
const eid = () => randomBytes(4).toString("hex").slice(0, 7);

// --- 1. Who am I, and the setup endpoints ---
const me = await api("GET", "/wp/v2/users/me?context=edit");
if (!me.capabilities?.manage_options) throw new Error("This user is not an administrator.");
log("signed in as", me.slug);
await api("POST", "/wp/v2/settings", { dumitru_setup_api: true });
try {

// --- 2. Plugins ---
const plugins = await api("GET", "/wp/v2/plugins");
for (const slug of ["polylang", "newsletter"]) {
  const found = plugins.find((p) => p.plugin.split("/")[0] === slug);
  if (!found) { log("install + activate", slug); await write("POST", "/wp/v2/plugins", { slug, status: "active" }); }
  else if (found.status !== "active") { log("activate", found.plugin); await write("POST", `/wp/v2/plugins/${found.plugin}`, { status: "active" }); }
  else log("plugin ok:", slug, found.version);
}

// --- 3. Newsletter rules, then languages ---
log("newsletter: double opt-in, consent checkbox, sender", content.email);
if (!DRY) log(" →", JSON.stringify(await api("POST", "/dumitru/v1/newsletter", { sender_email: content.email, sender_name: "Dumitru Culiuc" })));

log("languages", content.languages.map((l) => l.slug).join(", "));
if (!DRY) log(" →", JSON.stringify(await api("POST", "/dumitru/v1/languages", { languages: content.languages })));
const state = await api("GET", "/dumitru/v1/state");
log("state", JSON.stringify(state));
const homeId = state.page_on_front;
if (!homeId) throw new Error("No static home page (Settings → Reading).");

// --- 4. Placeholder images (uploaded once) ---
async function media(file, title) {
  const found = await api("GET", `/wp/v2/media?search=${encodeURIComponent(title)}&per_page=5`);
  const hit = found.find((m) => m.title?.rendered === title);
  if (hit) return { id: hit.id, url: hit.source_url };
  log("upload", file);
  if (DRY) return { id: 0, url: "" };
  const m = await api("POST", "/wp/v2/media", readFileSync(path.join(here, file)), {
    raw: true, headers: { "Content-Type": "image/jpeg", "Content-Disposition": `attachment; filename="${path.basename(file)}"` },
  });
  await api("POST", `/wp/v2/media/${m.id}`, { title, alt_text: title });
  return { id: m.id, url: m.source_url };
}
const aboutPhoto = await media("placeholder-about.jpg", "Placeholder: About photo");
const cardPhoto = await media("placeholder-project.jpg", "Placeholder: project picture");

// --- 5. The home page's widgets, per language ---
function walk(elements, fn) { for (const el of elements || []) { fn(el); walk(el.elements, fn); } }
function findWidget(data, type) { let hit = null; walk(data, (el) => { if (el.widgetType === type && !hit) hit = el; }); return hit; }
const knownDescriptions = {
  "AI SEO platform: content, backlinks and rankings": { it: "Piattaforma SEO con IA: contenuti, backlink e posizionamento", ro: "Platformă SEO cu AI: conținut, backlinkuri și poziționare" },
  "Film, video and photography production": { it: "Produzione di film, video e fotografia", ro: "Producție de film, video și fotografie" },
};

function homeData(src, lang) {
  const t = content.text[lang];
  const data = JSON.parse(JSON.stringify(src));
  const intro = findWidget(data, "dumitru-intro");
  if (intro) Object.assign(intro.settings, { greeting: t.greeting, greeting_name: t.greeting_name, intro: t.intro, seo_title: t.seo_title, seo_description: t.seo_description });
  // The portrait's speech bubble: English stays as Daniel has it; the others get theirs.
  if (intro && t.pitch) Object.assign(intro.settings, { pitch_kicker: t.pitch.kicker, pitch_hurt: t.pitch.hurt, pitch_line: t.pitch.line });

  const work = findWidget(data, "dumitru-projects");
  if (work) {
    const s = work.settings;
    // Elementor leaves out values equal to the control's default ("Big card"
    // is on by default), so a missing value means "yes".
    let rows = (s.projects || []).map((r) => ({ ...r, big: r.big === undefined ? "yes" : r.big }));
    let n = 0;
    for (const r of rows) {
      const known = knownDescriptions[String(r.description || "").trim()];
      if (lang !== "en" && known) r.description = known[lang];
      if (r.placeholder === "yes") {
        if (r.big === "yes") Object.assign(r, { name: t.dummy_card.name, description: t.dummy_card.description });
        else r.name = `${t.dummy_small} ${++n}`;
      }
    }
    if (!rows.some((r) => /groweco/i.test(r.name || ""))) rows.push({ _id: eid(), name: "GrowEco", big: "", description: "" });
    // Three big cards: drop surplus big placeholders (never a real project).
    let big = rows.filter((r) => r.big === "yes").length;
    for (let i = rows.length - 1; i >= 0 && big > 3; i--) {
      if (rows[i].big === "yes" && rows[i].placeholder === "yes") { rows.splice(i, 1); big--; }
    }
    for (let k = big; k < 3; k++) rows.push({ _id: eid(), name: t.dummy_card.name, description: t.dummy_card.description, big: "yes", placeholder: "yes", fill: "yes", logo: { id: cardPhoto.id, url: cardPhoto.url }, year: "" });
    const small = rows.filter((r) => r.big !== "yes" && r.placeholder === "yes").length;
    for (let k = small; k < 4; k++) rows.push({ _id: eid(), name: `${t.dummy_small} ${k + 1}`, big: "", placeholder: "yes" });
    // Big cards first, real before placeholders.
    rows.sort((a, b) => (b.big === "yes") - (a.big === "yes") || (a.placeholder === "yes") - (b.placeholder === "yes"));
    Object.assign(s, { projects: rows, title: t.work_title, more_label: t.more_label, more_url: { url: "" } });
  }

  const about = findWidget(data, "dumitru-about");
  if (about) {
    const s = about.settings;
    const keepPhoto = s.photo?.id && s.photo.id !== aboutPhoto.id;
    Object.assign(s, {
      title: t.about_title, body: t.about_body,
      highlights: t.about_points.map((text) => ({ _id: eid(), text })),
      photo: keepPhoto ? s.photo : { id: aboutPhoto.id, url: aboutPhoto.url },
      caption: keepPhoto ? s.caption || "" : t.about_caption,
    });
  }

  const posts = findWidget(data, "dumitru-posts");
  if (posts) Object.assign(posts.settings, { title: t.posts_title, more_label: t.posts_more });

  const contact = findWidget(data, "dumitru-contact");
  if (contact) contact.settings.email = content.email;

  let news = findWidget(data, "dumitru-newsletter");
  if (!news) {
    // Next to the Contact widget (or at the end of the first container).
    news = { id: eid(), elType: "widget", widgetType: "dumitru-newsletter", settings: {}, elements: [] };
    let placed = false;
    walk(data, (el) => { if (!placed && el.elements?.some((c) => c.widgetType === "dumitru-contact")) { el.elements.splice(el.elements.findIndex((c) => c.widgetType === "dumitru-contact"), 0, news); placed = true; } });
    if (!placed) data[0].elements.push(news);
  }
  Object.assign(news.settings, { enabled: "yes", kicker: t.news_kicker, title: t.news_title, text: t.news_text, shortcode: content.newsletter_shortcode, note: t.news_note });
  return data;
}

const home = await api("GET", `/dumitru/v1/elementor/${homeId}`);
if (!home.data?.length) throw new Error("The home page has no Elementor content to update.");
for (const type of ["dumitru-intro", "dumitru-projects", "dumitru-about", "dumitru-posts", "dumitru-contact"]) {
  log(type, findWidget(home.data, type) ? "found" : "MISSING");
}
// The page as it was, next to the credentials file (outside Git): restore it
// with POST /dumitru/v1/elementor/{id} {"data": …} if ever needed.
const saved = path.join(path.dirname(path.resolve(credFile)), `elementor-home-${homeId}-before-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(saved, JSON.stringify(home, null, 1));
log("saved the current home page content to", saved);
const homeEn = homeData(home.data, "en");
log("home (en): update widgets");
await write("POST", `/dumitru/v1/elementor/${homeId}`, { data: homeEn });

// --- 6. Blog (posts page) and Projects page, English ---
async function pageBySlug(slug) {
  const r = await api("GET", `/wp/v2/pages?slug=${encodeURIComponent(slug)}&status=publish,draft&context=edit&lang=`);
  return r[0] || null;
}
const blog = await pageBySlug(content.text.en.blog_slug);
if (!blog) throw new Error("No /blog page.");
log("blog page", blog.id, "→ posts page");
await write("POST", "/dumitru/v1/options", { page_for_posts: blog.id, blogdescription: content.text.en.tagline });

let projects = await pageBySlug(content.text.en.projects_slug);
if (!projects) {
  log("create Projects page");
  projects = await write("POST", "/wp/v2/pages", { title: content.text.en.projects_title, slug: content.text.en.projects_slug, status: "publish", template: "templates/projects.php", content: content.text.en.projects_intro });
} else {
  log("Projects page exists", projects.id);
  await write("POST", `/wp/v2/pages/${projects.id}`, { template: "templates/projects.php" });
}

// --- 7. Italian and Romanian ---
for (const lang of ["it", "ro"]) {
  const t = content.text[lang];
  log(`home (${lang})`);
  const tr = await write("POST", "/dumitru/v1/translation", { source: homeId, lang, title: `Home (${lang.toUpperCase()})`, slug: `home-${lang}`, data: homeData(home.data, lang) });
  log(" →", JSON.stringify(tr));
  log(`blog (${lang})`);
  await write("POST", "/dumitru/v1/translation", { source: blog.id, lang, title: t.blog_title, slug: t.blog_slug });
  log(`projects (${lang})`);
  const pr = await write("POST", "/dumitru/v1/translation", { source: projects.id, lang, title: t.projects_title, slug: t.projects_slug });
  if (pr.id) await write("POST", `/wp/v2/pages/${pr.id}`, { content: t.projects_intro });
  log(`tagline (${lang})`);
  await write("POST", "/dumitru/v1/strings", { lang, strings: { [content.text.en.tagline]: t.tagline } });
}

// --- 8. Newsletter message pages ("check your email", "confirmed", …) per language ---
const np = content.text.en.news_page;
let newsPage = await pageBySlug(np.slug);
if (!newsPage) {
  log("create the Newsletter page");
  newsPage = await write("POST", "/wp/v2/pages", { title: np.title, slug: np.slug, status: "publish", content: "[newsletter]" });
}
const newsPages = { en: newsPage.id };
for (const lang of ["it", "ro"]) {
  const tr = await write("POST", "/dumitru/v1/translation", { source: newsPage.id, lang, title: content.text[lang].news_page.title, slug: content.text[lang].news_page.slug });
  newsPages[lang] = tr.id;
}
log("newsletter message pages", JSON.stringify(newsPages));
await write("POST", "/dumitru/v1/newsletter", { sender_email: content.email, sender_name: "Dumitru Culiuc", pages: newsPages });

// Address rules for the new languages (e.g. /it/ sitemaps) and Elementor's files.
log("rebuild address rules and Elementor files");
await write("POST", "/dumitru/v1/flush", {});

// --- 9. Search engines, and the setup endpoints off ---
if (INDEX) { log("search engines: allowed"); await write("POST", "/dumitru/v1/options", { blog_public: 1 }); }
log("done");
} finally {
  if (!KEEP) await api("POST", "/wp/v2/settings", { dumitru_setup_api: false }).then(() => log("setup endpoints off"), (e) => console.error("Could not switch the setup endpoints off:", e.message));
}
