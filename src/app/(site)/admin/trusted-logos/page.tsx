import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { getTrustedLogosAdmin } from "@/lib/admin/trusted-logos";
import { TRUSTED_LOGOS_MIN } from "@/lib/marketing/trusted-rules";

import { AdminPage, AdminPageHeader } from "../_ui/page";
import { LogoPicker } from "./logo-picker";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Trusted logos" };

/**
 * Admin -> Trusted logos (client, 2026-12-19): the Network businesses shown
 * under the homepage's hero, and their order. Rules: lib/admin/trusted-logos.ts.
 */
export default async function AdminTrustedLogosPage() {
  const { picked, candidates, count } = await getTrustedLogosAdmin();

  return (
    <AdminPage width="default">
      <AdminPageHeader
        title="Trusted logos"
        description={`The "Already trusted by" row under the homepage's hero. Each logo opens the business's Network profile. With fewer than ${TRUSTED_LOGOS_MIN} logos the homepage shows only the number and the link. Choose businesses that agree to be shown.`}
        meta={
          <span>
            Number on the homepage now: <strong>{count.toLocaleString("en")}</strong> visible Network businesses, without RepGet&apos;s own profiles. It updates by itself.
          </span>
        }
        actions={
          <Button variant="outline" asChild>
            <Link href="/#trusted-by" target="_blank">
              See the homepage
            </Link>
          </Button>
        }
      />
      <LogoPicker picked={picked} candidates={candidates} />
    </AdminPage>
  );
}
