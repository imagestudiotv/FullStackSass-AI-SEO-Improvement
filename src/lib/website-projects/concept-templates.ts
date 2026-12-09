import type { WebsiteCreationCopy } from "@/lib/marketing/website-creation/copy";
import type { WebsiteImprovementsCopy } from "@/lib/marketing/website-improvements/copy";

import type { CreationType, ImprovementFocus } from "./workspace-shared";

/**
 * The FIXED concept previews (client, 2026-12-08: "concept preview = fixed
 * templates per website type, no AI"). One design per website type, ported
 * from the mockup's own concept page (repget-website-creation-v7.html
 * generateConcept), with the visitor's name and idea written into it; and the
 * improvements funnel's review plan (repget-website-improvements-v3.html).
 * Plain HTML strings, shown in a sandboxed iframe (srcdoc) and offered as a
 * download; nothing here runs a script. Everything the visitor typed is escaped.
 *
 * The template id stored on the project (website_projects.concept_template) is
 * conceptTemplateId(type), so the workspace shows the same design later.
 */

export const CONCEPT_TEMPLATE_VERSION = "v1";

export function conceptTemplateId(type: CreationType | ImprovementFocus): string {
  return `${type}-${CONCEPT_TEMPLATE_VERSION}`;
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

const PALETTES: Record<CreationType, { bg: string; ink: string; accent: string; soft: string }> = {
  business: { bg: "#f7f5f1", ink: "#18181d", accent: "#df6d38", soft: "#fde8dd" },
  store: { bg: "#f6f1e9", ink: "#17171c", accent: "#c56a34", soft: "#efe1d3" },
  personal: { bg: "#f7f5f1", ink: "#18181d", accent: "#8f86bb", soft: "#e8e3f6" },
  portfolio: { bg: "#f7f5f1", ink: "#18181d", accent: "#929d88", soft: "#e6eadf" },
  landing: { bg: "#f7f5f1", ink: "#18181d", accent: "#df6d38", soft: "#fde8dd" },
  other: { bg: "#f7f5f1", ink: "#18181d", accent: "#df6d38", soft: "#fde8dd" },
};

/** The concept page for a new website: the mockup's design for the type, with the name and idea in it. */
export function conceptHtml(
  type: CreationType,
  input: { name: string; idea: string; lang: string },
  copy: Pick<WebsiteCreationCopy, "concept" | "types">,
): string {
  const c = copy.concept;
  const t = copy.types[type];
  const palette = PALETTES[type];
  const name = escapeHtml(input.name.trim() || c.fallbackName);
  const brief = escapeHtml(input.idea.trim() || c.subheads[type]);
  const heading = escapeHtml(c.headings[type]);
  const accent = escapeHtml(c.accents[type]);
  const headingHtml = accent && heading.includes(accent) ? heading.replace(accent, `<strong>${accent}</strong>`) : heading;
  const store = type === "store";
  const nav = [c.nav[0], c.nav[1], store ? c.navShop : c.nav[2], c.nav[3]].map((item) => `<span>${escapeHtml(item)}</span>`).join("");
  const metrics = [store ? c.metricStore : c.metrics[0], c.metrics[1], c.metrics[2]].map((item) => `<span>${escapeHtml(item)}</span>`).join("");
  const structure = type === "portfolio" ? c.structurePortfolio : store ? c.structureStore : c.structureDefault;
  return `<!doctype html>
<html lang="${escapeHtml(input.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(c.documentTitle.replace("{name}", input.name.trim() || c.fallbackName))}</title>
<style>
:root{--bg:${palette.bg};--panel:#ffffffd9;--line:#d8d2cb;--ink:${palette.ink};--muted:#6d6c74;--accent:${palette.accent};--accent-soft:${palette.soft}}*{box-sizing:border-box}body{margin:0;background:linear-gradient(180deg,var(--bg),#f0ece7);color:var(--ink);font:14px/1.45 Inter,Arial,sans-serif;-webkit-font-smoothing:antialiased}body:before{content:'';position:fixed;inset:0;background-image:linear-gradient(to right,#00000006 1px,transparent 1px),linear-gradient(to bottom,#00000006 1px,transparent 1px);background-size:32px 32px;opacity:.55;pointer-events:none}header{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:16px 5.5%;backdrop-filter:blur(12px);background:#ffffffb3;border-bottom:1px solid #ffffff99}header b{font-size:15px;letter-spacing:-.04em;overflow-wrap:anywhere;font-weight:800}nav{display:flex;gap:14px;font-size:9px;text-transform:uppercase;letter-spacing:.14em;color:var(--muted);white-space:nowrap}main{padding:20px 5.5% 18px}.hero{display:grid;grid-template-columns:1.08fr .92fr;gap:16px;align-items:stretch}.hero-copy{display:flex;flex-direction:column;justify-content:space-between;min-height:180px;padding:10px 0}.label{display:inline-flex;align-items:center;gap:8px;font-size:8px;letter-spacing:.18em;text-transform:uppercase;font-weight:800;color:#b3592c}.label:before{content:'';width:7px;height:7px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 18%,transparent)}h1{font:700 clamp(24px,6vw,46px)/0.96 Georgia,'Times New Roman',serif;letter-spacing:-.065em;margin:10px 0 10px;max-width:8ch}h1 strong{color:var(--accent)}.sub{font-size:10px;line-height:1.6;color:var(--muted);max-width:29ch;margin-bottom:10px}.brief{padding:10px 12px;border:1px solid var(--line);border-radius:16px;background:var(--panel);font-size:9px;line-height:1.55;color:#4d4d56;box-shadow:0 14px 30px #17191f0a}.cta-row{display:flex;gap:10px;align-items:center;margin-top:12px}.cta{display:inline-flex;align-items:center;gap:8px;padding:8px 12px;border-radius:999px;background:var(--ink);color:#fff;font-size:9px;font-weight:700;text-decoration:none}.stat{font-size:8px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}.visual-card{position:relative;min-height:250px;border-radius:26px;overflow:hidden;background:linear-gradient(145deg,#101218,#242635);box-shadow:0 20px 55px #17191f1c, inset 0 1px 0 #ffffff10}.visual-card:before{content:'';position:absolute;inset:0;background:radial-gradient(circle at 24% 18%,color-mix(in srgb,var(--accent) 24%,transparent),transparent 34%),radial-gradient(circle at 78% 80%,color-mix(in srgb,var(--accent) 20%,transparent),transparent 30%)}.visual-grid{position:absolute;inset:0;background-image:linear-gradient(to right,#ffffff10 1px,transparent 1px),linear-gradient(to bottom,#ffffff10 1px,transparent 1px);background-size:34px 34px;opacity:.45}.visual-window{position:absolute;left:8%;right:8%;top:12%;bottom:10%;border-radius:18px;background:#fbfaf8;color:#1b1c22;overflow:hidden;box-shadow:0 18px 38px #00000022}.visual-bar{height:26px;background:#272b36;color:#d2d6de;display:flex;align-items:center;justify-content:space-between;padding:0 10px;font-size:8px;letter-spacing:.06em}.dots{display:flex;gap:4px}.dots i{width:6px;height:6px;border-radius:50%;background:#ef7b51;display:block}.dots i:nth-child(2){background:#efc451}.dots i:nth-child(3){background:#6bb58d}.window-body{padding:14px 14px 12px;display:grid;grid-template-columns:1.05fr .95fr;gap:12px;align-items:start}.window-copy small{font-size:7px;letter-spacing:.18em;text-transform:uppercase;color:#8f8a82}.window-copy h2{font:700 clamp(22px,4.8vw,40px)/0.96 Georgia,'Times New Roman',serif;letter-spacing:-.06em;margin:8px 0 8px;color:#2d3150}.window-copy p{font-size:9px;line-height:1.55;color:#66656e;margin:0 0 10px}.metric{display:flex;gap:8px;flex-wrap:wrap}.metric span{display:inline-flex;padding:6px 9px;border-radius:999px;background:var(--accent-soft);color:#4d4d58;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:.08em}.art-stack{position:relative;height:152px}.art-main,.art-card,.art-line{position:absolute;border-radius:18px}.art-main{inset:0;background:linear-gradient(145deg,var(--accent),color-mix(in srgb,var(--accent) 42%,white));overflow:hidden}.art-main:before{content:'';position:absolute;inset:18% 27% 12%;border:2px solid #ffffffbc;border-radius:48% 52% 10% 10%;transform:rotate(8deg)}.art-main:after{content:'';position:absolute;inset:48% 13% -16% 42%;background:#ffffff63;transform:rotate(-15deg)}.art-card{left:-8px;bottom:-6px;width:74px;height:82px;background:#ffffffd6;border:1px solid #ece6de;box-shadow:0 16px 30px #17191f14}.art-card:before,.art-card:after{content:'';position:absolute;left:12px;right:12px;height:7px;background:#ece8e1;border-radius:999px}.art-card:before{top:18px}.art-card:after{top:33px}.art-line{right:-4px;top:12px;width:56px;height:108px;border:1px solid #ffffff4d;background:transparent}.bands{display:grid;grid-template-columns:1.2fr .8fr .8fr;gap:9px;margin-top:14px}.band{padding-top:10px;border-top:1px solid #d9d3cc}.band small{display:block;font-size:7px;letter-spacing:.18em;text-transform:uppercase;color:#9b968f;margin-bottom:4px}.band b{font-size:9px;line-height:1.45;display:block}.showcase{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}.showcase .block{padding:12px;border:1px solid var(--line);border-radius:16px;background:#ffffffb8;min-height:76px}.showcase .block small{display:block;font-size:7px;letter-spacing:.18em;text-transform:uppercase;color:#96938c;margin-bottom:8px}.showcase .block b{display:block;font-size:12px;letter-spacing:-.04em;margin-bottom:4px}.showcase .block p{font-size:9px;line-height:1.55;color:var(--muted);margin:0}.footer{display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:14px;margin-top:16px;border-top:1px solid #d8d2cc;font-size:8px;text-transform:uppercase;letter-spacing:.16em;color:#8b877f}.footer strong{color:#21222b}@media(max-width:420px){main{padding:14px 4.5%}.hero{grid-template-columns:1fr;gap:12px}.hero-copy{min-height:0}.visual-card{min-height:235px}.window-body{grid-template-columns:1fr}.bands{grid-template-columns:1fr 1fr}.showcase{grid-template-columns:1fr}}
</style>
</head>
<body>
<header><b>${name}</b><nav>${nav}</nav></header>
<main>
<section class="hero">
<div class="hero-copy">
<div>
<span class="label">${escapeHtml(c.label)}</span>
<h1>${headingHtml}</h1>
<p class="sub">${escapeHtml(c.subheads[type])}</p>
<div class="brief">${brief}</div>
</div>
<div class="cta-row"><a class="cta" href="#details">${escapeHtml(c.cta)}</a><span class="stat">${escapeHtml(c.stat)}</span></div>
</div>
<div class="visual-card" aria-label="${escapeHtml(c.artLabel)}">
<div class="visual-grid"></div>
<div class="visual-window">
<div class="visual-bar"><span class="dots"><i></i><i></i><i></i></span><span>${escapeHtml(c.barTitle)}</span><span>${escapeHtml(store ? c.barStore : c.barVisual)}</span></div>
<div class="window-body">
<div class="window-copy"><small>${escapeHtml(t.title)}</small><h2>${escapeHtml(c.windowTitles[type])}</h2><p>${brief}</p><div class="metric">${metrics}</div></div>
<div class="art-stack"><div class="art-main"></div><div class="art-card"></div><div class="art-line"></div></div>
</div>
</div>
</div>
</section>
<section id="details">
<div class="bands"><div class="band"><small>${escapeHtml(c.bands[0])}</small><b>${escapeHtml(t.pages.slice(0, 4).join(" · "))}</b></div><div class="band"><small>${escapeHtml(c.bands[1])}</small><b>${escapeHtml(type === "personal" ? c.directionEditorial : c.directionClean)}</b></div><div class="band"><small>${escapeHtml(c.bands[2])}</small><b>${escapeHtml(t.goal)}</b></div></div>
<div class="showcase"><div class="block"><small>${escapeHtml(c.structureLabel)}</small><b>${escapeHtml(structure)}</b><p>${escapeHtml(c.structureBody)}</p></div><div class="block"><small>${escapeHtml(c.nextLabel)}</small><b>${escapeHtml(c.nextTitle)}</b><p>${escapeHtml(c.nextBody)}</p></div></div>
</section>
<div class="footer"><span>${escapeHtml(c.footer)}</span><strong>${name}</strong></div>
</main>
</body>
</html>`;
}

/** The review plan for an improvement project: the website, the request, the checks for the focus, and what happens next. */
export function reviewPlanHtml(
  focus: ImprovementFocus,
  input: { domain: string; request: string; lang: string },
  copy: Pick<WebsiteImprovementsCopy, "plan" | "focus" | "build">,
): string {
  const p = copy.plan;
  const f = copy.focus[focus];
  const domain = escapeHtml(input.domain || copy.build.defaultWebsite);
  return `<!doctype html><html lang="${escapeHtml(input.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(p.title.replace("{domain}", input.domain || copy.build.defaultWebsite))}</title><style>*{box-sizing:border-box}body{font:15px/1.6 system-ui,Arial,sans-serif;background:#f8f7f4;color:#17191f;padding:24px;margin:0}main{max-width:760px;margin:auto}h1{font-size:30px;letter-spacing:-.04em;line-height:1.1}h2{font-size:19px}small{color:#a8491d;font-weight:800;letter-spacing:.1em}section{border:1px solid #e1ddd6;background:white;padding:18px;border-radius:12px;margin:12px 0}li{margin:8px 0}p{overflow-wrap:anywhere;white-space:pre-line}</style></head><body><main><small>${escapeHtml(p.kicker)}</small><h1>${escapeHtml(p.title).replace("{domain}", domain)}</h1><p>${escapeHtml(f.title)} · ${escapeHtml(f.goal)}</p><section><h2>${escapeHtml(p.request)}</h2><p>${escapeHtml(input.request.trim() || p.noDetails)}</p></section><section><h2>${escapeHtml(p.checks)}</h2><ul>${f.tasks.map((task) => `<li>${escapeHtml(task)}</li>`).join("")}</ul></section><section><h2>${escapeHtml(p.next)}</h2><p>${escapeHtml(p.nextBody)}</p><p><strong>${escapeHtml(p.pending)}</strong> ${escapeHtml(p.pendingBody)}</p></section></main></body></html>`;
}

/** The review plan as the funnel's decorative "review-plan.json". */
export function reviewPlanJson(focus: ImprovementFocus, domain: string, copy: Pick<WebsiteImprovementsCopy, "focus" | "build">): string {
  const f = copy.focus[focus];
  return JSON.stringify(
    { website: domain, requestedFocus: f.title, reviewChecks: f.tasks, verifiedFindings: null, nextStep: copy.build.nextStep, changes: "approval-required" },
    null,
    2,
  );
}
