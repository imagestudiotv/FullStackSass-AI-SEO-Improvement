import { Coins } from "lucide-react";

import type { PartnerCashCopy } from "@/lib/i18n/dec16-partner-cash";
import type { PartnerCreditsCopy } from "@/lib/partners/presentation/credits-copy";

/**
 * What a partner received as RepGet credits before partners were paid in
 * money: kept in Settings after the switch, and shown only to partners who
 * received some. Layout only; everything arrives formatted.
 */
export function CreditHistory({
  copy,
  columns,
  rows,
}: {
  copy: PartnerCashCopy["portal"]["history"];
  columns: Pick<PartnerCreditsCopy, "date" | "commission" | "credits">;
  rows: { id: string; date: string; commission: string; credits: number; workspace: string }[];
}) {
  return (
    <section className="rounded-xl border bg-card p-6" aria-labelledby="credit-history-title">
      <div className="flex items-start gap-3">
        <Coins className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0">
          <h2 id="credit-history-title" className="font-semibold">{copy.title}</h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">{copy.intro}</p>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-1 pr-4 font-normal">{columns.date}</th>
              <th className="py-1 pr-4 font-normal">{columns.commission}</th>
              <th className="py-1 pr-4 font-normal">{copy.workspace}</th>
              <th className="py-1 text-right font-normal">{columns.credits}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t">
                <td className="py-1.5 pr-4 whitespace-nowrap">{row.date}</td>
                <td className="py-1.5 pr-4 tabular-nums">{row.commission}</td>
                <td className="max-w-[220px] py-1.5 pr-4 break-words">{row.workspace}</td>
                <td className="py-1.5 text-right tabular-nums">{row.credits}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
