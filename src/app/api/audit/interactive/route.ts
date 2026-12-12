import { type NextRequest } from "next/server";

import { runInteractiveAudit } from "@/lib/audit/interactive/run";
import { interactiveAuditEnabled } from "@/lib/audit/interactive/switch";
import type { ScanEvent } from "@/lib/audit/interactive/types";
import { afterResponse } from "@/lib/conversions/conversions";
import { sendMetaEvents } from "@/lib/conversions/meta-capi";
import { metaLeadEvent } from "@/lib/conversions/meta-request";
import { isLocale, localePath } from "@/lib/i18n/config";
import { visitorKey } from "@/lib/visitor-key";

/**
 * The interactive audit's live scan (Dec 12 ticket): POST { domain, locale },
 * answered with one JSON event per line (NDJSON) as each step of the scan
 * really happens - lib/audit/interactive/run.ts - ending with the report's id
 * or an error. The scan screen (app/(marketing)/audit/interactive/scan.tsx)
 * draws exactly these events.
 *
 * Only while Admin -> Free tools -> "Interactive audit" is on; off, it
 * answers 404 and /audit is the classic check.
 */
export const dynamic = "force-dynamic";
// A five-page crawl with its politeness gaps, robots.txt and llms.txt, alongside a PageSpeed test
// that can take up to 90 s (capped at 95 s, lib/audit/interactive/speed-source.ts).
export const maxDuration = 180;

export async function POST(request: NextRequest) {
  if (!(await interactiveAuditEnabled())) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  let domain = "";
  let locale = "en";
  try {
    const body = (await request.json()) as { domain?: unknown; locale?: unknown };
    domain = typeof body.domain === "string" ? body.domain.slice(0, 300) : "";
    locale = typeof body.locale === "string" && isLocale(body.locale) ? body.locale : "en";
  } catch {
    // An unreadable body is an empty address: the scan answers invalid_url.
  }

  const visitor = visitorKey(request.headers);
  // Meta's Lead, the server's copy, as the classic audit sends it: read now, sent after the response.
  const lead = await metaLeadEvent(localePath(isLocale(locale) ? locale : "en", "/audit")).catch(() => null);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (event: ScanEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // The visitor left: the scan still finishes and its report is stored.
          open = false;
        }
        if (event.type === "done" && lead) afterResponse(() => sendMetaEvents([lead]));
      };
      try {
        await runInteractiveAudit(domain, visitor, emit, request.signal);
      } catch (error) {
        console.error("[audit] interactive scan crashed", error);
        emit({ type: "error", kind: "failed", message: "failed" });
      } finally {
        if (open) controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      // No proxy buffering: each step must reach the screen as it happens.
      "X-Accel-Buffering": "no",
    },
  });
}
