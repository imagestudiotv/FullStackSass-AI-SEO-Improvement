import { readConsent } from "@/lib/consent";
import { googleTags, type GoogleTags } from "@/lib/google-analytics";

/**
 * The interactive audit's funnel events, sent the way the site's other
 * browser events are (lib/google-analytics.ts, lib/meta-pixel.ts): only for a
 * visitor who ACCEPTED cookies, only to tags the consent banner has already
 * started, and never with anything but the audited domain and a category.
 * The Lead itself stays where it was: the audit form (trackMetaLead) and the
 * scan's server copy (metaLeadEvent).
 *
 * Events (GA4 names, mirrored to the GTM dataLayer when a container is used):
 *   audit_scan_start, audit_scan_complete, audit_scan_error,
 *   audit_category_open, audit_unlock_click, audit_fix_click,
 *   audit_share_copy, audit_print
 */
export type AuditEventName =
  | "audit_scan_start"
  | "audit_scan_complete"
  | "audit_scan_error"
  | "audit_category_open"
  | "audit_unlock_click"
  | "audit_fix_click"
  | "audit_share_copy"
  | "audit_print";

export function trackAuditEvent(name: AuditEventName, params: Record<string, string | number> = {}, tags: GoogleTags = googleTags()): boolean {
  try {
    if (readConsent() !== "granted") return false;
    let sent = false;
    if (tags.ga && typeof window.gtag === "function") {
      window.gtag("event", name, params);
      sent = true;
    }
    if (tags.gtm && Array.isArray(window.dataLayer)) {
      window.dataLayer.push({ event: name, ...params });
      sent = true;
    }
    return sent;
  } catch {
    return false;
  }
}
