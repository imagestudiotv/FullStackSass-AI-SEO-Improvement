import type { ServiceSpending } from "@/lib/admin/spending-data";
import { usdText } from "@/lib/spending/usd";
import { SERVICE_LABEL, USE_LABEL, type ServiceId, type WindowState } from "@/lib/spending/services";

import { AdminStatus } from "../_ui/status";
import { LimitForm } from "./limit-form";

/** Where each service's figures come from, so nobody takes an estimate for an invoice. */
const BASIS: Record<ServiceId, string> = {
  anthropic: "From the tokens each answer reports, at list price.",
  openai: "Pictures and answers from the tokens each one reports, at list price; voices are an estimate from their length.",
  google: "From the tokens and searches each answer reports, at list price.",
  dataforseo: "The cost each answer reports.",
  speedyindex: "An estimate: a fixed price for each indexed page.",
  screenshotone: "An estimate: a fixed price for each picture.",
  x: "An estimate: a fixed price for each post.",
  replicate: "An estimate: a fixed price for each picture.",
};

const utc = (value: Date) => `${value.toISOString().slice(0, 16).replace("T", " ")} UTC`;
const NAME = { day: "daily", month: "monthly" } as const;

function Status({ data }: { data: ServiceSpending }) {
  const reached = data.states.find((state) => state.state === "reached");
  const warning = data.states.find((state) => state.state === "warning");
  if (data.refused) return <AdminStatus tone="danger" label="The limit at the provider is reached" />;
  if (reached) return <AdminStatus tone="danger" label={`The ${NAME[reached.window]} limit is reached`} />;
  if (warning) return <AdminStatus tone="warning" label={`Over 80% of the ${NAME[warning.window]} limit`} />;
  return data.states.length ? <AdminStatus tone="success" label="Within its limit" /> : <AdminStatus tone="neutral" label="No limit" />;
}

function Progress({ state }: { state: WindowState }) {
  const share = Math.min(100, Math.round((state.spentUsd / state.limitUsd) * 100));
  return (
    <div>
      <p className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span>{state.window === "day" ? "Today" : "This month"}</span>
        <span className="tabular-nums">
          {usdText(state.spentUsd)} of {usdText(state.limitUsd)} ({share}%)
        </span>
      </p>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className={state.state === "reached" ? "h-full bg-destructive" : state.state === "warning" ? "h-full bg-amber-500" : "h-full bg-primary"} style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

/** One service: its status, what it cost and for what, and its limits. */
export function ServiceCard({ data, canEdit }: { data: ServiceSpending; canEdit: boolean }) {
  const { service, spent, uses, states, refused, unknownCalls, limits } = data;
  const reached = states.find((state) => state.state === "reached");
  const name = SERVICE_LABEL[service];
  return (
    <article aria-labelledby={`service-${service}`} className="min-w-0 space-y-4 rounded-lg border p-4 text-sm" data-service={service}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`service-${service}`} className="font-semibold">
          {name}
        </h3>
        <Status data={data} />
      </header>

      {refused ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2">
          {name} refuses new requests because the limit or credit of RepGet&apos;s account there is used up. Raise it in the provider&apos;s own account. Articles wait and are tried
          again by themselves.
          <span className="mt-1 block text-xs text-muted-foreground [overflow-wrap:anywhere]">
            First seen {utc(refused.since)}, last {utc(refused.lastSeenAt)}.{refused.detail ? ` Its answer: ${refused.detail}` : ""}
          </span>
        </p>
      ) : null}
      {reached ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2">No new paid calls until {utc(reached.resetsAt)}, or until you raise the limit.</p>
      ) : null}

      {uses.length ? (
        <table className="w-full table-fixed text-left">
          <caption className="sr-only">What {name} cost</caption>
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="pb-1.5 font-medium">
                Spent on
              </th>
              <th scope="col" className="w-[21%] pb-1.5 text-right font-medium">
                Today
              </th>
              <th scope="col" className="w-[21%] pb-1.5 text-right font-medium">
                Month
              </th>
              <th scope="col" className="w-[21%] pb-1.5 text-right font-medium">
                30 days
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {uses.map((row) => (
              <tr key={row.use} className="border-t">
                <th scope="row" className="py-1.5 pr-2 font-normal">
                  {USE_LABEL[row.use]}
                </th>
                <td className="py-1.5 text-right">{usdText(row.today)}</td>
                <td className="py-1.5 text-right">{usdText(row.month)}</td>
                <td className="py-1.5 text-right">{usdText(row.last30)}</td>
              </tr>
            ))}
            <tr className="border-t font-semibold">
              <th scope="row" className="py-1.5 pr-2 font-semibold">
                Total
              </th>
              <td className="py-1.5 text-right">{usdText(spent.today)}</td>
              <td className="py-1.5 text-right">{usdText(spent.month)}</td>
              <td className="py-1.5 text-right">{usdText(spent.last30)}</td>
            </tr>
          </tbody>
        </table>
      ) : (
        <p className="text-muted-foreground">No paid call is recorded in the last 30 days.</p>
      )}
      <p className="text-xs text-muted-foreground">
        {BASIS[service]}
        {unknownCalls > 0 ? ` ${unknownCalls} ${unknownCalls === 1 ? "call" : "calls"} in the last 30 days gave no cost and ${unknownCalls === 1 ? "is" : "are"} not counted.` : ""}
      </p>

      <div className="space-y-3 border-t pt-4">
        {states.map((state) => (
          <Progress key={state.window} state={state} />
        ))}
        {/* A new key after each save: the fields start again from what is stored. */}
        <LimitForm key={limits.updatedAt?.getTime() ?? 0} service={service} name={name} daily={limits.dailyUsd} monthly={limits.monthlyUsd} disabled={!canEdit} />
        {limits.updatedAt ? (
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
            Last changed {utc(limits.updatedAt)}
            {limits.updatedBy ? ` by ${limits.updatedBy}` : ""}
          </p>
        ) : null}
      </div>
    </article>
  );
}
