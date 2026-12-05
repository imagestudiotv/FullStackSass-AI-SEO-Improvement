"use client";

import { useState } from "react";

import { Modal } from "../modal";
import { PayIcon } from "./pay-icon";

/**
 * The analytics page's "Export CSV" (design export-analytics): a Network
 * Pro member downloads repget-network-analytics.csv from the export route
 * (/api/network/analytics/export, Pro-gated again on the server); anyone
 * else gets the "Unlock analytics export" dialog with "Explore Pro", which
 * opens the Pro offer (?offer=pro, handled by the Network shell).
 */
export function AnalyticsExportButton({
  pro,
  href,
  offerHref,
  copy,
}: {
  pro: boolean;
  /** The export route for this profile and range. */
  href: string;
  /** This page with ?offer=pro. */
  offerHref: string;
  copy: { exportCsv: string; exportTitle: string; exportBody: string; explorePro: string; close: string };
}) {
  const [open, setOpen] = useState(false);
  if (pro) {
    return (
      <a className="btn" href={href} download="repget-network-analytics.csv">
        <PayIcon name="download" /> {copy.exportCsv}
      </a>
    );
  }
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        <PayIcon name="download" /> {copy.exportCsv}
      </button>
      {open ? (
        <Modal title={copy.exportTitle} closeLabel={copy.close} onClose={() => setOpen(false)}>
          <p className="sub">{copy.exportBody}</p>
          <div style={{ marginTop: 15 }}>
            <a className="btn primary full" href={offerHref}>
              <PayIcon name="sparkle" /> {copy.explorePro}
            </a>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
