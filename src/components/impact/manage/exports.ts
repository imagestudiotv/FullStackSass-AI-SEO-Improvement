import { amount, channelName, counted, percent } from "@/components/impact/parts";
import { absoluteShareUrl } from "@/lib/club/post-rules";
import { format } from "@/lib/i18n/format";
import { METRICS, summary } from "@/lib/impact/calc";
import { csvText } from "@/lib/impact/csv";
import { publicRowsOf, type ManageBrief, type ManageRow } from "@/lib/impact/manage-types";

import type { Desk, Words } from "./shared";

/**
 * The files the dashboard makes in the browser: the CSV, the press handout
 * and the public report as one HTML page. The pages have no scripts of ours
 * and call nobody; every text is escaped, since names and titles are typed in.
 */

const escaped = (value: string | number | null | undefined) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const anchor = (url: string | null, label: string) => (url ? `<a href="${escaped(absoluteShareUrl(url))}" target="_blank" rel="nofollow noopener noreferrer">${escaped(label)} ↗</a>` : escaped(label));

function download(name: string, text: string, type: string) {
  const href = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}

type Project = Pick<Desk["project"], "name" | "subtitle" | "preparedBy" | "slug" | "reference" | "sample" | "topic" | "today">;
type Sheet = Words & { project: Project };

/** The rows as a table for a spreadsheet; a number that is not known stays empty. */
export function csvTable({ copy, own, project }: Sheet, rows: readonly ManageRow[]): (string | number | null)[][] {
  const head = copy.csv;
  return [
    [
      ...[head.topic, head.source, head.url, head.channel, head.title, head.publisher, head.profile, own.files.coverage, head.relationship, own.files.original],
      ...METRICS.map((metric) => copy.metrics[metric]),
      ...[own.list.recorded, own.files.workspaceClicks, own.files.reportClicks],
    ],
    ...rows.map((row) => {
      const article = row.channel === "article";
      return [
        project.name,
        copy.sources.source[project.sample ? "sample" : row.source],
        row.url ? absoluteShareUrl(row.url) : null,
        channelName(copy, row.channel),
        row.title,
        row.publisher,
        row.handle,
        article ? copy.articles.types[row.relationship] : null,
        copy.relationships[row.relationship],
        row.original,
        ...row.counts,
        row.recordedOn,
        article ? row.workspaceClicks : null,
        article ? row.reportClicks : null,
      ];
    }),
  ];
}

export const saveCsv = (desk: Sheet, rows: readonly ManageRow[]) => download(`${desk.project.slug}-${desk.project.today}.csv`, csvText(csvTable(desk, rows)), "text/csv;charset=utf-8");

const STYLE = `body{margin:8vh auto;padding:0 6%;max-width:780px;font:17px/1.6 system-ui,sans-serif;color:#17212a}section{border-top:1px solid #ddd;padding:30px 0;break-inside:avoid}h1{font-size:clamp(34px,6vw,58px);letter-spacing:-.05em;line-height:1.04;margin:14px 0}h2{font-size:24px;margin:6px 0}a{color:inherit;text-underline-offset:5px;text-decoration-color:#ff641d;overflow-wrap:anywhere}b{color:#c2400a}small{color:#56616d}button{float:right;padding:10px;background:white;border:1px solid #ddd;border-radius:8px;font:inherit;font-size:14px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:10px 8px;border-bottom:1px solid #e3e5ea;text-align:right}th:first-child,td:first-child{text-align:left}td small{display:block}.numbers{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:26px 0}.numbers div{border:1px solid #e3e5ea;border-radius:12px;padding:14px;font-size:14px}.numbers strong{display:block;font-size:26px;color:#17212a}.wide{max-width:1040px}.scroll{overflow:auto}@media print{button{display:none}body{margin:0;max-width:none}tr{break-inside:avoid}}`;

const page = (locale: string, title: string, body: string, wide = false) =>
  `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escaped(title)}</title><style>${STYLE}</style></head><body${wide ? ' class="wide"' : ""}>${body}</body></html>`;

const printButton = (words: Words) => `<button onclick="print()">${escaped(words.own.files.print)}</button>`;

/** "Export featured": the chosen articles as one page to send to a client. */
export function handoutHtml(sheet: Sheet, rows: readonly ManageRow[]): string {
  const { own, project, locale } = sheet;
  const articles = rows.map((row) => `<section><b>${escaped(row.publisher)}</b>${row.url ? ` · ${escaped(new URL(row.url).hostname.replace(/^www\./, ""))}` : ""}<h2>${anchor(row.url, row.title)}</h2>${escaped(row.summary)}</section>`);
  return page(
    locale,
    `${project.name} | ${own.files.press}`,
    `${printButton(sheet)}<b>${escaped(own.files.press)}</b><h1>${escaped(project.name)}</h1><p>${escaped(project.preparedBy)}</p><p><small>${escaped(counted(sheet, own.files.pressCount, rows.length))}</small></p>${articles.join("")}<small>${escaped(own.files.prepared)}</small>`,
  );
}

export const saveHandout = (desk: Sheet, rows: readonly ManageRow[]) => download(`${desk.project.slug}-press.html`, handoutHtml(desk, rows), "text/html;charset=utf-8");

/** "Download public HTML": what the public report shows today, as one page that does not change any more. */
export function publicHtml(sheet: Sheet, all: readonly ManageRow[], address: string): string {
  const { copy, own, project, locale } = sheet;
  const rows = publicRowsOf(all);
  const numbers = summary(rows);
  const heads: [string, string][] = [
    [copy.strip.publications, amount(sheet, numbers.publications)],
    [copy.cards.views, amount(sheet, numbers.views)],
    [copy.cards.interactions, amount(sheet, numbers.interactions)],
    [copy.cards.rate, numbers.rate ? percent(sheet, numbers.rate.percent, 2) : copy.na],
    [copy.cards.articles, amount(sheet, numbers.articles)],
  ];
  const body = rows.map((row) => {
    const under = [copy.relationships[row.relationship], channelName(copy, row.channel), row.publisher, row.handle].filter(Boolean).join(" · ");
    const source = `${copy.sources.source[project.sample ? "sample" : row.source]} · ${row.recordedOn}`;
    return `<tr><td>${anchor(row.url, row.title)}<small>${escaped(under)}</small><small>${escaped(source)}</small>${row.evidenceUrl ? `<small>${anchor(row.evidenceUrl, copy.sources.evidence)}</small>` : ""}${row.summary ? `<small>${escaped(row.summary)}</small>` : ""}</td>${row.counts.map((value) => `<td>${escaped(amount(sheet, value))}</td>`).join("")}</tr>`;
  });
  return page(
    locale,
    `${project.name} | RepGet Impact`,
    `${printButton(sheet)}<b>RepGet Impact</b>${project.sample ? ` · <b>${escaped(own.home.sample)}</b>` : ""}<h1>${escaped(project.name)}</h1><p>${escaped([project.subtitle, project.preparedBy].filter(Boolean).join(" · "))}</p><p><small>${escaped(format(own.files.snapshot, { date: project.today, url: address }))}</small></p><div class="numbers">${heads.map(([label, value]) => `<div><strong>${escaped(value)}</strong>${escaped(label)}</div>`).join("")}</div><div class="scroll"><table><thead><tr><th>${escaped(copy.table.publication)}</th>${METRICS.map((metric) => `<th>${escaped(copy.metrics[metric])}</th>`).join("")}</tr></thead><tbody>${body.join("")}</tbody></table></div><p><small>${escaped(copy.legend.rest)}</small></p><small>${escaped(project.reference)} · ${escaped(own.files.prepared)}</small>`,
    true,
  );
}

export const savePublicHtml = (desk: Sheet, all: readonly ManageRow[], address: string) => download(`${desk.project.slug}-${desk.project.today}.html`, publicHtml(desk, all, address), "text/html;charset=utf-8");

/** A brief as plain text for an email. */
export function briefText({ own }: Pick<Words, "own">, brief: ManageBrief, rows: readonly ManageRow[]): string {
  const sources = brief.sources.flatMap((id) => rows.filter((row) => row.recordId === id)).map((row) => `- ${row.publisher}: ${row.title}${row.url ? `\n  ${row.url}` : ""}`);
  return [brief.title, "", brief.body, "", `${own.dialog.target}: ${brief.targetUrl}`, ...(sources.length ? ["", `${own.files.briefSources}:`, ...sources] : [])].join("\n");
}
