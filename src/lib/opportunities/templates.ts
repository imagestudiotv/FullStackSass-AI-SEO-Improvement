import { z } from "zod";

import { SEAL_SCRIPT } from "@/lib/site-intel/seal-script";

import { DEFAULT_BRAND, luminance, normalizeHex, readableOn, type Brand } from "./detect/brand";
import { TEMPLATE_IDS, type TemplateId } from "./shared";

/**
 * The "after" previews (12 Dec ticket: "a visual preview of the
 * improvement"): one small, self-contained section per kind of improvement,
 * drawn in the website's own colours, fonts and logo (detect/brand.ts), with
 * the words the AI wrote for it (ai.ts) - or, for a blog, the titles of the
 * articles RepGet already wrote for this website.
 *
 * Three ways to show one:
 *  - injected into the real homepage at the right spot by the screenshot
 *    provider (injectionScript), the "after" picture;
 *  - the same spot marked with a highlight box, the "before" picture
 *    (markerScript);
 *  - on its own page (standalonePage), the fallback picture and the in-app
 *    preview when there is no picture.
 *
 * EVERYTHING IS ESCAPED. The words come from a model that read a stranger's
 * website; colours pass normalizeHex and fonts cleanFontName before they
 * reach CSS. A "Preview" ribbon marks every section as a suggestion, never as
 * the customer's real content; example reviews say so in so many words.
 */

/** The words RepGet adds around a preview, in the customer's language. */
export type PreviewLabels = {
  /** "Preview", on every section. */
  ribbon: string;
  /** Above example reviews: nobody wrote them, so they are never shown without it. */
  exampleReviews: string;
};

export const PLACEMENTS = ["after_hero", "before_footer", "hero", "overlay"] as const;
export type Placement = (typeof PLACEMENTS)[number];

const shortText = (max: number) => z.string().trim().min(1).max(max);

export const previewSpecSchema = z.object({
  template: z.enum(TEMPLATE_IDS),
  title: shortText(90),
  subtitle: z.string().trim().max(180).optional().default(""),
  items: z
    .array(z.object({ title: shortText(90), text: z.string().trim().max(220).optional().default("") }))
    .max(6)
    .default([]),
  button: z.string().trim().max(40).optional().default(""),
  placement: z.enum(PLACEMENTS).optional(),
  colors: z
    .object({ primary: z.string().optional(), accent: z.string().optional() })
    .optional()
    .default({}),
});
export type PreviewSpec = z.infer<typeof previewSpecSchema>;

export const DEFAULT_PLACEMENT: Record<TemplateId, Placement> = {
  blog_section: "before_footer",
  contact_form: "before_footer",
  booking_block: "after_hero",
  testimonials_strip: "after_hero",
  faq: "before_footer",
  language_switcher: "hero",
  mobile_menu: "overlay",
  speed_card: "overlay",
  fix_card: "overlay",
  service_pages: "after_hero",
  lead_capture: "before_footer",
  hero_cta: "hero",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

const DARK_TEXT = "#111827";
/** At least 3:1 on white (WCAG, large text). */
const readsOnWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05) >= 3;

/** The colours the section uses: the spec's (if valid), else the website's. */
function palette(spec: PreviewSpec, brand: Brand) {
  const primary = normalizeHex(spec.colors?.primary) ?? normalizeHex(brand.primary) ?? DEFAULT_BRAND.primary;
  const chosen = normalizeHex(spec.colors?.accent) ?? normalizeHex(brand.accent) ?? DEFAULT_BRAND.accent;
  // The accent is also the heading's colour, on white: a pale one cannot be read.
  const accent = readsOnWhite(chosen) ? chosen : DARK_TEXT;
  return { primary, accent, onPrimary: readableOn(primary), onAccent: readableOn(accent) };
}

/** A font stack safe in CSS: brand.ts already cleaned the family name. */
function fontStack(value: string): string {
  return /^[a-z0-9 ,'-]+$/i.test(value) ? value : DEFAULT_BRAND.font;
}

/** The section's CSS, scoped under .rgp so it cannot touch the page around it. */
export function sectionCss(spec: PreviewSpec, brand: Brand): string {
  const own = palette(spec, brand);
  // Variables, so a live page can put its real look in their place (LIVE_LOOK); elsewhere the values read from its HTML apply.
  const c = { primary: `var(--rgp-p,${own.primary})`, accent: `var(--rgp-a,${own.accent})`, onPrimary: `var(--rgp-on-p,${own.onPrimary})`, onAccent: `var(--rgp-on-a,${own.onAccent})` };
  const body = `var(--rgp-font,${fontStack(brand.font)})`;
  const heading = `var(--rgp-head,${fontStack(brand.headingFont)})`;
  return `
.rgp{all:initial;display:block;box-sizing:border-box;position:relative;width:100%;max-width:100%;overflow-wrap:break-word;word-break:normal;font-family:${body};color:#1f2937;background:#fff;padding:56px 24px;border-top:4px solid ${c.primary};}
.rgp *{box-sizing:border-box;font-family:inherit;margin:0;padding:0;}
.rgp .rgp-in{max-width:1120px;margin:0 auto;}
.rgp .rgp-ribbon{position:absolute;top:12px;right:12px;background:${c.primary};color:${c.onPrimary};font:600 11px/1 ${body};letter-spacing:.08em;text-transform:uppercase;padding:6px 10px;border-radius:999px;}
.rgp h2{font-family:${heading};font-size:32px;line-height:1.2;font-weight:700;color:${c.accent};margin-bottom:10px;}
.rgp .rgp-sub{font-size:17px;line-height:1.55;color:#4b5563;max-width:680px;margin-bottom:28px;}
.rgp .rgp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:18px;}
.rgp .rgp-card{border:1px solid #e5e7eb;border-radius:14px;padding:20px;background:#fff;box-shadow:0 6px 20px rgba(15,23,42,.06);}
.rgp .rgp-card h3{font-family:${heading};font-size:18px;line-height:1.3;color:#111827;margin-bottom:8px;font-weight:700;}
.rgp .rgp-card p{font-size:15px;line-height:1.55;color:#4b5563;}
.rgp .rgp-thumb{height:120px;border-radius:10px;margin:-4px -4px 16px;background:linear-gradient(135deg,${c.primary},${c.accent});opacity:.9;}
.rgp .rgp-btn{display:inline-block;margin-top:24px;background:${c.primary};color:${c.onPrimary};font-weight:700;font-size:16px;padding:14px 26px;border-radius:10px;text-decoration:none;}
.rgp .rgp-quote{font-size:16px;line-height:1.6;color:#374151;margin-bottom:12px;}
.rgp .rgp-note{display:inline-block;background:#fef3c7;color:#78350f;border:1px solid #fcd34d;border-radius:8px;font-size:14px;line-height:1.4;font-weight:600;padding:8px 12px;margin-bottom:18px;}
.rgp .rgp-stars{color:#f59e0b;font-size:18px;letter-spacing:2px;margin-bottom:10px;}
.rgp .rgp-field{display:block;width:100%;border:1px solid #d1d5db;border-radius:10px;padding:13px 14px;font-size:15px;color:#9ca3af;background:#f9fafb;margin-bottom:12px;}
.rgp .rgp-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:32px;align-items:start;}
.rgp .rgp-faq{border-bottom:1px solid #e5e7eb;padding:16px 0;}
.rgp .rgp-faq h3{font-size:17px;color:#111827;margin-bottom:6px;font-family:${heading};}
.rgp .rgp-faq p{font-size:15px;color:#4b5563;line-height:1.55;}
.rgp .rgp-slots{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:8px;}
.rgp .rgp-slot{border:1px solid ${c.primary};color:${c.primary};border-radius:8px;text-align:center;padding:10px 4px;font-weight:600;font-size:14px;}
.rgp .rgp-slot.on{background:${c.primary};color:${c.onPrimary};}
.rgp .rgp-langs{display:flex;gap:8px;flex-wrap:wrap;}
.rgp .rgp-lang{border:1px solid #d1d5db;border-radius:999px;padding:8px 16px;font-weight:600;font-size:14px;color:#111827;}
.rgp .rgp-lang.on{background:${c.primary};border-color:${c.primary};color:${c.onPrimary};}
.rgp .rgp-big{font-family:${heading};font-size:56px;font-weight:800;color:${c.primary};line-height:1;}
.rgp .rgp-hero{background:linear-gradient(120deg,${c.accent},${c.primary});color:${c.onAccent};border-radius:18px;padding:48px 40px;}
.rgp .rgp-hero h2{color:inherit;font-size:40px;}
.rgp .rgp-hero .rgp-sub{color:inherit;opacity:.92;}
.rgp .rgp-hero .rgp-btn{background:#fff;color:${c.accent};}
.rgp .rgp-menu{max-width:390px;margin:0 auto;border-radius:22px;overflow:hidden;border:1px solid #e5e7eb;box-shadow:0 20px 50px rgba(15,23,42,.18);}
.rgp .rgp-menu-top{display:flex;align-items:center;justify-content:space-between;padding:16px 18px;background:${c.accent};color:${c.onAccent};font-weight:700;}
.rgp .rgp-menu a{display:block;padding:16px 20px;border-bottom:1px solid #f1f5f9;color:#111827;font-size:17px;text-decoration:none;font-weight:600;}
.rgp .rgp-menu .rgp-btn{display:block;margin:16px 18px 20px;text-align:center;}
.rgp .rgp-logo{height:34px;max-width:180px;object-fit:contain;}
/* A phone (390px, 15 Dec): one column, cards stacked, nothing wider than the screen. */
@media (max-width:640px){.rgp{padding:40px 18px;}.rgp h2{font-size:26px;}.rgp .rgp-sub{font-size:16px;margin-bottom:20px;}.rgp .rgp-grid{grid-template-columns:1fr;gap:14px;}.rgp .rgp-card{padding:16px;}.rgp .rgp-thumb{height:96px;}.rgp .rgp-split{grid-template-columns:1fr;gap:20px;}.rgp .rgp-slots{grid-template-columns:repeat(2,1fr);}.rgp .rgp-big{font-size:44px;}.rgp .rgp-btn{display:block;text-align:center;}.rgp .rgp-ribbon{top:10px;right:10px;font-size:10px;}.rgp .rgp-hero{padding:32px 22px;}.rgp .rgp-hero h2{font-size:30px;}}
`.trim();
}

function items(spec: PreviewSpec, fallback: { title: string; text?: string }[]): { title: string; text: string }[] {
  const list = spec.items.length > 0 ? spec.items : fallback.map((item) => ({ title: item.title, text: item.text ?? "" }));
  return list.map((item) => ({ title: escapeHtml(item.title), text: escapeHtml(item.text ?? "") }));
}

/** The section's markup. */
export function sectionHtml(spec: PreviewSpec, brand: Brand, labels: PreviewLabels): string {
  const title = escapeHtml(spec.title);
  const sub = spec.subtitle ? `<p class="rgp-sub">${escapeHtml(spec.subtitle)}</p>` : "";
  const button = spec.button ? `<span class="rgp-btn">${escapeHtml(spec.button)}</span>` : "";
  const head = `<h2>${title}</h2>${sub}`;
  const tag = `<span class="rgp-ribbon">${escapeHtml(labels.ribbon)}</span>`;
  const cards = (list: { title: string; text: string }[], thumb = false) =>
    `<div class="rgp-grid">${list.map((item) => `<div class="rgp-card">${thumb ? '<div class="rgp-thumb"></div>' : ""}<h3>${item.title}</h3>${item.text ? `<p>${item.text}</p>` : ""}</div>`).join("")}</div>`;

  let inner: string;
  switch (spec.template) {
    case "blog_section":
      inner = `${head}${cards(items(spec, []).slice(0, 3), true)}${button}`;
      break;
    case "testimonials_strip":
      inner = `${head}<p class="rgp-note">${escapeHtml(labels.exampleReviews)}</p><div class="rgp-grid">${items(spec, [])
        .slice(0, 3)
        .map((item) => `<div class="rgp-card"><div class="rgp-stars">&#9733;&#9733;&#9733;&#9733;&#9733;</div><p class="rgp-quote">${item.text || item.title}</p><h3>${item.text ? item.title : ""}</h3></div>`)
        .join("")}</div>`;
      break;
    case "booking_block": {
      const slots = ["09:00", "10:30", "12:00", "14:30", "15:00", "16:30", "17:00", "18:30"];
      inner = `<div class="rgp-split"><div>${head}${cards(items(spec, []).slice(0, 2))}</div><div class="rgp-card"><h3>${escapeHtml(spec.items[2]?.title ?? spec.title)}</h3><div class="rgp-slots">${slots.map((slot, index) => `<span class="rgp-slot${index === 2 ? " on" : ""}">${slot}</span>`).join("")}</div>${button || ""}</div></div>`;
      break;
    }
    case "contact_form":
    case "lead_capture": {
      const fields = items(spec, []).slice(0, 4);
      inner = `<div class="rgp-split"><div>${head}</div><div class="rgp-card">${fields.map((field) => `<span class="rgp-field">${field.title}</span>`).join("")}${button}</div></div>`;
      break;
    }
    case "faq":
      inner = `${head}${items(spec, [])
        .slice(0, 5)
        .map((item) => `<div class="rgp-faq"><h3>${item.title}</h3>${item.text ? `<p>${item.text}</p>` : ""}</div>`)
        .join("")}`;
      break;
    case "language_switcher":
      inner = `${head}<div class="rgp-langs">${items(spec, [])
        .slice(0, 6)
        .map((item, index) => `<span class="rgp-lang${index === 0 ? " on" : ""}">${item.title}</span>`)
        .join("")}</div>`;
      break;
    case "mobile_menu": {
      const logo = brand.logoUrl ? `<img class="rgp-logo" src="${escapeHtml(brand.logoUrl)}" alt="">` : escapeHtml(brand.name ?? "");
      inner = `<div class="rgp-menu"><div class="rgp-menu-top"><span>${logo}</span><span aria-hidden="true">&#10005;</span></div>${items(spec, [])
        .slice(0, 5)
        .map((item) => `<a>${item.title}</a>`)
        .join("")}${button}</div>`;
      break;
    }
    case "speed_card": {
      const [after, before] = items(spec, []);
      inner = `${head}<div class="rgp-grid"><div class="rgp-card"><p>${before?.text ?? ""}</p><div class="rgp-big" style="color:#9ca3af">${before?.title ?? ""}</div></div><div class="rgp-card"><p>${after?.text ?? ""}</p><div class="rgp-big">${after?.title ?? ""}</div></div></div>`;
      break;
    }
    case "hero_cta":
      inner = `<div class="rgp-hero">${head}${button}</div>`;
      break;
    case "fix_card":
    case "service_pages":
    default:
      inner = `${head}${cards(items(spec, []).slice(0, 6))}${button}`;
      break;
  }
  return `<section class="rgp" data-repget-preview>${tag}<div class="rgp-in">${inner}</div></section>`;
}

/** A whole page around the section: the site's bar (logo or name), the section, a footer stub. */
export function standalonePage(spec: PreviewSpec, brand: Brand, labels: PreviewLabels, lang = "en"): string {
  const c = palette(spec, brand);
  const logo = brand.logoUrl ? `<img src="${escapeHtml(brand.logoUrl)}" alt="" style="height:34px;max-width:200px;object-fit:contain">` : "";
  const name = brand.name ? `<strong style="font:700 18px ${fontStack(brand.headingFont)};color:${c.accent}">${escapeHtml(brand.name)}</strong>` : "";
  return `<!DOCTYPE html><html lang="${escapeHtml(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(spec.title)}</title><style>body{margin:0;background:#f8fafc;font-family:${fontStack(brand.font)}}${sectionCss(spec, brand)}</style></head><body><header style="display:flex;align-items:center;gap:12px;padding:18px 28px;background:#fff;border-bottom:1px solid #e5e7eb">${logo}${name}</header><main style="padding:28px 0">${sectionHtml(spec, brand, labels)}</main><footer style="height:80px;background:${c.accent};opacity:.95"></footer></body></html>`;
}

/**
 * Two ways a page loses our section a moment after it was put there. It
 * reloads itself on a first visit, once its service worker is installed
 * (a live test, 15 Dec 2026): it is not let go. Or it draws itself again: the section is put back, for as long as a capture can take.
 */
const KEEP_MS = 100;
const KEEP_TICKS = 600;

/**
 * Where on the live page a section goes, as a browser script (no customer data inside).
 *
 * The section and the "missing here" box must take the full width of the
 * content (a website whose main area is a CSS grid put them in one narrow
 * column, 16 Dec 2026). The spot is kept where the layout allows a full row,
 * else the section moves out one container at a time:
 *  - a grid: it spans every column (grid-column 1 / -1), in place;
 *  - a multi-column box: it spans the columns (column-span: all), in place;
 *  - a flex row that wraps: it takes a line of its own (flex 0 0 100%), in place;
 *  - a flex row that does not wrap, or a table: no full row is possible
 *    without squeezing the page's own boxes, so it moves out;
 *  - floats beside it are cleared.
 * Then it is measured: narrower than its container (a grid without columns
 * of its own, a browser without column-span) or than 60% of the screen, it
 * moves out too. Measuring, not trusting the CSS alone, is what makes it
 * hold on layouts nobody listed. A plain page (block layout) passes at the
 * first spot, as before. A page that lays itself out again later is measured
 * again while the picture is waited for (rgpKeep). Exported for the tests.
 */
export const FIND_SPOT = `
function rgpSpot(placement){
  var header=document.querySelector('header,[role=banner],.site-header,#masthead');
  var footer=document.querySelector('footer,[role=contentinfo],.site-footer,#colophon');
  var main=document.querySelector('main,[role=main],#main,#content,.site-content')||document.body;
  if(placement==='before_footer'){return footer&&footer.parentNode?{parent:footer.parentNode,before:footer}:{parent:main,before:null};}
  if(placement==='hero'){var first=header&&header.nextElementSibling;return first?{parent:first.parentNode,before:first}:{parent:main,before:main.firstElementChild};}
  var blocks=main.querySelectorAll(':scope>section,:scope>div,:scope>article,.elementor-section,.wp-block-cover,.wp-block-group');
  var hero=blocks.length?blocks[0]:null;
  if(hero&&hero.parentNode){return {parent:hero.parentNode,before:hero.nextSibling};}
  return {parent:main,before:main.firstElementChild?main.firstElementChild.nextSibling:null};
}
function rgpBox(n){while(n&&n.parentElement&&getComputedStyle(n).display==='contents'){n=n.parentElement;}return n||document.body;}
function rgpFit(el,parent){
  el.style.removeProperty('flex');
  var look=getComputedStyle(rgpBox(parent));var d=look.display;
  if(d.indexOf('flex')>=0&&look.flexDirection.indexOf('row')===0){if(look.flexWrap==='nowrap'){return false;}el.style.setProperty('flex','0 0 100%');}
  return !(d.indexOf('table')>=0&&d!=='table-cell');
}
function rgpFills(el){
  if(!el.parentNode){return false;}
  var box=rgpBox(el.parentNode);var look=getComputedStyle(box);var st=getComputedStyle(el);var r=el.getBoundingClientRect();
  var vw=document.documentElement.clientWidth||window.innerWidth;
  var room=box.clientWidth-(parseFloat(look.paddingLeft)||0)-(parseFloat(look.paddingRight)||0)-(parseFloat(st.marginLeft)||0)-(parseFloat(st.marginRight)||0);
  if(/px$/.test(st.maxWidth)){room=Math.min(room,parseFloat(st.maxWidth));}
  return r.width>=room*0.92-2&&r.width>=vw*0.6&&r.left>=-4&&r.right<=vw+4;
}
function rgpPut(el,placement){
  if(el.parentNode){el.parentNode.removeChild(el);}
  var spot=rgpSpot(placement);var parent=spot.parent;var before=spot.before;
  var s=function(name,value){el.style.setProperty(name,value);};
  s('grid-column','1 / -1');s('grid-row','auto');s('column-span','all');s('float','none');s('clear','both');s('box-sizing','border-box');
  for(var i=0;i<12;i++){
    if(before&&before.parentNode!==parent){before=null;}
    parent.insertBefore(el,before);
    var fits=rgpFit(el,parent);
    if(parent===document.body||!parent.parentNode||parent.parentNode===document.documentElement){break;}
    if(fits&&rgpFills(el)){break;}
    before=parent.nextSibling;parent=parent.parentNode;
  }
  el.rgpWide=rgpFills(el);
}
function rgpShow(el){
  var vh=window.innerHeight||800;var r=el.getBoundingClientRect();var tall=r.height>=vh*0.75;
  var top=Math.max(0,Math.round((window.pageYOffset||0)+r.top-(tall?vh*0.1:(vh-r.height)/2)));
  try{document.documentElement.style.scrollBehavior='auto';}catch(e){}
  window.scrollTo({top:top,left:0,behavior:'instant'});
  if(Math.abs((window.pageYOffset||0)-top)>40){el.scrollIntoView({block:tall?'start':'center',behavior:'instant'});}
}
${SEAL_SCRIPT}
function rgpKeep(el,put){
  try{window.navigation.addEventListener('navigate',function(event){if(event.cancelable){event.preventDefault();}});}catch(e){}
  rgpSeal(el);put();var n=0;var moved=0;
  var timer=setInterval(function(){try{n+=1;if(!el.isConnected||(el.rgpWide&&moved<5&&!rgpFills(el)&&(moved+=1))){put();}else{var r=el.getBoundingClientRect();if(r.bottom<40||r.top>(window.innerHeight||800)-40){rgpShow(el);}}if(n>=${KEEP_TICKS}){clearInterval(timer);}}catch(e){}},${KEEP_MS});
}`;

/**
 * The website's real look, read from the page in front of the camera: the
 * colour of its buttons, of its headings on a light background, and its
 * fonts. The HTML alone often does not hold them (they are in a separate
 * style file), so a teal website got a black section and another a framework's
 * default blue (a test on real websites, 16 Dec 2026). Only what is plainly
 * there is used: otherwise the values the scan read stay.
 */
export const LIVE_LOOK = `
function rgpLook(){
  var out={primary:null,heading:null,font:null,headFont:null};
  function rgb(v){var m=/^rgba?[(]([0-9.]+)[, ]+([0-9.]+)[, ]+([0-9.]+)(?:[, /]+([0-9.]+))?[)]$/.exec(v||'');return m&&(m[4]===undefined||+m[4]>0.85)?[+m[1],+m[2],+m[3]]:null;}
  function lum(c){var p=c.map(function(x){x=x/255;return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4);});return 0.2126*p[0]+0.7152*p[1]+0.0722*p[2];}
  function grey(c){var hi=Math.max(c[0],c[1],c[2]),lo=Math.min(c[0],c[1],c[2]);return hi-lo<24||hi<30||lo>235;}
  function hex(c){return '#'+c.map(function(x){return ('0'+Math.round(x).toString(16)).slice(-2);}).join('');}
  function foreign(el){return !!el.closest('[class*=cookie i],[id*=cookie i],[class*=consent i],[id*=consent i],[class*=cky-],[id*=onetrust i],[class*=gdpr i],[class*=whatsapp i],[href*="wa.me"],[class*=chat i],[id*=chat i],[class*=recaptcha i],[data-repget-preview]');}
  function seen(el){var r=el.getBoundingClientRect();var st=getComputedStyle(el);return r.width>0&&r.height>0&&st.visibility!=='hidden'&&+st.opacity>0.5?r:null;}
  function under(el){for(var n=el;n;n=n.parentElement){var st=getComputedStyle(n);if(st.backgroundImage!=='none'){return null;}var c=rgb(st.backgroundColor);if(c){return c;}}return [255,255,255];}
  function best(votes){var top=null;for(var k in votes){if(!top||votes[k]>votes[top]){top=k;}}return top;}
  try{
    var votes={};var i,el,r,c,list=document.querySelectorAll('a,button,input[type=submit],[role=button]');
    for(i=0;i<list.length&&i<600;i++){el=list[i];c=rgb(getComputedStyle(el).backgroundColor);if(!c||grey(c)||foreign(el)){continue;}
      r=seen(el);if(!r||r.width<70||r.width>460||r.height<28||r.height>96||!(el.value||el.textContent||'').trim()){continue;}
      votes[hex(c)]=(votes[hex(c)]||0)+(el.closest('header')?3:1);}
    out.primary=best(votes);
    var tints={},heads={};list=document.querySelectorAll('h1,h2,h3');
    for(i=0;i<list.length&&i<200;i++){el=list[i];if(foreign(el)||!(el.textContent||'').trim()||!seen(el)){continue;}
      var st=getComputedStyle(el);var w=el.tagName==='H3'?1:3;heads[st.fontFamily]=(heads[st.fontFamily]||0)+w;
      c=rgb(st.color);var bg=under(el);if(c&&bg&&lum(bg)>0.6&&1.05/(lum(c)+0.05)>=4){tints[hex(c)]=(tints[hex(c)]||0)+w;}}
    out.heading=best(tints);out.headFont=best(heads);
    var texts={};list=document.querySelectorAll('p');
    for(i=0;i<list.length&&i<200;i++){el=list[i];if(foreign(el)||!seen(el)){continue;}var f=getComputedStyle(el).fontFamily;texts[f]=(texts[f]||0)+(el.textContent||'').trim().length;}
    out.font=best(texts)||getComputedStyle(document.body).fontFamily||null;
  }catch(e){}
  out.on=function(h){return lum([1,3,5].map(function(n){return parseInt(h.substr(n,2),16);}))>0.45?'#111827':'#ffffff';};
  out.ink=function(h){var c=[1,3,5].map(function(n){return parseInt(h.substr(n,2),16);});for(var k=0;k<40&&1.05/(lum(c)+0.05)<4.5;k++){c=c.map(function(x){return Math.floor(x*0.9);});}return hex(c);};
  return out;
}
function rgpDress(el){
  var look=rgpLook();var set=function(name,value){if(value){el.style.setProperty(name,value);}};
  if(look.primary){set('--rgp-p',look.primary);set('--rgp-on-p',look.on(look.primary));}
  if(look.heading){set('--rgp-a',look.heading);set('--rgp-on-a',look.on(look.heading));}
  set('--rgp-font',look.font);set('--rgp-head',look.headFont);
}`;

/**
 * Inserts the section into the live page and scrolls to it: the "after"
 * picture. An overlay (a phone menu, a speed card) is shown fixed over the
 * page instead. The markup and its CSS are passed as JSON strings, never
 * concatenated.
 */
export function injectionScript(spec: PreviewSpec, brand: Brand, labels: PreviewLabels): string {
  const placement = spec.placement ?? DEFAULT_PLACEMENT[spec.template];
  const html = JSON.stringify(sectionHtml(spec, brand, labels));
  // The section's own CSS (scoped under .rgp) goes in with it: without it the live page shows bare text.
  const css = JSON.stringify(sectionCss(spec, brand));
  return `(function(){try{${FIND_SPOT}${LIVE_LOOK}
var css=document.createElement('style');css.setAttribute('data-repget-preview','');css.textContent=${css};(document.head||document.documentElement).appendChild(css);
var wrap=document.createElement('div');wrap.innerHTML=${html};var el=wrap.firstElementChild;rgpDress(el);
if(${JSON.stringify(placement)}==='overlay'){var veil=document.createElement('div');veil.setAttribute('style','position:fixed;inset:0;z-index:2147483646;background:rgba(15,23,42,.55);display:flex;padding:min(24px,4vw);overflow:auto');el.style.maxWidth='980px';el.style.width='100%';el.style.margin='auto';el.style.borderRadius='18px';veil.appendChild(el);rgpKeep(el,function(){document.body.appendChild(veil);});return;}
rgpKeep(el,function(){if(!css.isConnected){(document.head||document.documentElement).appendChild(css);}rgpPut(el,${JSON.stringify(placement)});rgpShow(el);});}catch(e){}})();`;
}

/**
 * The "before" picture's highlight: a dashed box with a label where the new
 * section would go, scrolled to the same spot as the "after".
 */
export function markerScript(spec: PreviewSpec, label: string, colour: string): string {
  const placement = spec.placement ?? DEFAULT_PLACEMENT[spec.template];
  const hex = normalizeHex(colour) ?? DEFAULT_BRAND.primary;
  const text = JSON.stringify(label);
  return `(function(){try{${FIND_SPOT}${LIVE_LOOK}
var p=${JSON.stringify(placement)};var box=document.createElement('div');
box.setAttribute('style','all:initial;display:flex;align-items:center;justify-content:center;box-sizing:border-box;margin:16px auto;width:calc(100% - 24px);max-width:1120px;min-height:${placement === "hero" ? 120 : 220}px;border:4px dashed ${hex};border-radius:16px;background:#fff;font:700 clamp(17px,4.6vw,22px) system-ui,sans-serif;color:${hex};text-align:center;padding:20px;position:relative');
box.textContent=${text};
var look=rgpLook();var edge=look.primary||${JSON.stringify(hex)};box.style.borderColor=edge;box.style.color=look.ink(edge);
if(p==='overlay'){box.style.position='fixed';box.style.width='auto';box.style.margin='0';box.style.left='24px';box.style.right='24px';box.style.top='30%';box.style.zIndex='2147483646';rgpKeep(box,function(){document.body.appendChild(box);});return;}
rgpKeep(box,function(){rgpPut(box,p);rgpShow(box);});}catch(e){}})();`;
}
