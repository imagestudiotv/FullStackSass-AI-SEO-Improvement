"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { format } from "@/lib/i18n/format";

/**
 * Website-project mode in the sidebar (Dec 8 ticket, the client's workspace
 * mockups): the growth tools stay in view with a lock, and each opens this
 * popup instead of its page - "{tool} is locked", with a way back and the
 * growth plans. Words come from lib/i18n/website-workspace-ui.ts, picked by
 * the layout (lib/website-projects/project-mode.ts decides when).
 */
export type LockedTools = {
  /** "{tool} is locked" */
  title: string;
  body: string;
  back: string;
  cta: string;
  pricingHref: string;
  sectionLabel: string;
  projectsLabel: string;
  projectsHref: string;
  noteTitle: string;
  noteBody: string;
};

export function LockedToolDialog({ locked, tool, onClose }: { locked: LockedTools; tool: string | null; onClose: () => void }) {
  return (
    <Dialog open={tool !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent data-locked-dialog>
        <DialogHeader>
          <DialogTitle>{format(locked.title, { tool: tool ?? "" })}</DialogTitle>
          <DialogDescription>{locked.body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {locked.back}
          </Button>
          <Button asChild>
            <Link href={locked.pricingHref} onClick={onClose}>
              {locked.cta} <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
