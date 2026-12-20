import { MonitorPlay } from "lucide-react";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AdTries } from "@/lib/earn/rewarded-ads-admin";
import type { RewardedAdsProblem } from "@/lib/earn/rewarded-ads-config";

import { AdminSection } from "../_ui/page";
import { AdminEmpty } from "../_ui/states";

/** Each way a try can end, in words: what happened, and whose side it is on. */
const RESULT: Record<string, { label: string; means: string }> = {
  granted: { label: "Watched to the end", means: "Credits were added." },
  no_fill: { label: "No ad", means: "Google answered that it has no ad for this ad unit." },
  timeout: { label: "No answer", means: "Google did not answer within 30 seconds." },
  blocked: { label: "Blocked", means: "Google's ad script did not load: an ad blocker, a privacy setting or the connection." },
  unsupported: { label: "Not supported", means: "The browser or the screen cannot show this kind of ad." },
  not_shown: { label: "Did not open", means: "An ad was ready, but it did not open." },
  closed_early: { label: "Closed early", means: "The member closed the ad, pressed Not now or left the page." },
  superseded: { label: "Started again", means: "The member started a new try before this one ended." },
  too_early: { label: "Too short", means: "The reward was asked for too soon after the start. No credits." },
  expired: { label: "Took too long", means: "The try was not finished in time. No credits." },
  started: { label: "Not finished", means: "Still open, or the browser was closed." },
};

const PROBLEM: Record<RewardedAdsProblem, string> = {
  off: "Video ads are switched off (REWARDED_ADS_ENABLED).",
  no_ad_unit: "Video ads are off: the ad unit path is missing or wrong (REWARDED_AD_UNIT_PATH).",
  no_reward: "Video ads are off: no reward is set (REWARDED_ADS_CREDITS).",
  no_limit: "Video ads are off: no daily limit is set (REWARDED_ADS_DAILY_LIMIT).",
  test_mode_in_production: "Video ads are off: test mode is on, and it never runs on the live website (REWARDED_ADS_TEST_MODE).",
};

/** Admin -> Earn Credits: whether the video ads work, as counts (client, 19 Dec 2026). */
export function AdTriesSection({ tries }: { tries: AdTries | null }) {
  const when = (at: Date) => `${at.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  return (
    <AdminSection
      id="video-ads"
      title="Video ads"
      description={
        !tries
          ? "How members' tries to watch an ad ended."
          : (tries.problem ? PROBLEM[tries.problem] : `On${tries.testMode ? ", with Google's test ads" : ""}. Ad unit: ${tries.adUnitPath}.`) +
            (tries.lastTryAt ? ` Last try: ${when(tries.lastTryAt)}.` : "")
      }
      bodyClassName="p-0"
    >
      {!tries ? (
        <p className="p-5 text-sm text-muted-foreground">The numbers could not be read. Reload the page to try again.</p>
      ) : tries.totals.all === 0 ? (
        <AdminEmpty filtering={false} icon={MonitorPlay} noun="tries" title="Nobody has tried yet." description="Each press of Watch an ad is counted here with how it ended." />
      ) : (
        <>
          {tries.neverFilled ? (
            <p className="border-b bg-warning-soft px-5 py-3 text-sm text-warning">
              Google has not sent a single ad yet. RepGet&apos;s request arrives, and the answer is &quot;no ad&quot;. This is set in Google Ad Manager: the ad unit needs a line item or other demand it may show. The steps are in docs/rewarded-ads.md.
            </p>
          ) : null}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>How the try ended</TableHead>
                <TableHead data-numeric className="w-24">7 days</TableHead>
                <TableHead data-numeric className="w-24">30 days</TableHead>
                <TableHead data-numeric className="w-24">Ever</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {/* Always said, also at 0: it is the number the card is for. */}
              {(tries.results.some((row) => row.result === "granted") ? tries.results : [{ result: "granted", week: 0, month: 0, all: 0 }, ...tries.results]).map((row) => (
                <TableRow key={row.result}>
                  <TableCell className="whitespace-normal">
                    <span className="font-medium">{RESULT[row.result]?.label ?? row.result}</span>
                    {RESULT[row.result] ? <span className="block text-xs text-muted-foreground">{RESULT[row.result].means}</span> : null}
                  </TableCell>
                  <TableCell data-numeric>{row.week}</TableCell>
                  <TableCell data-numeric>{row.month}</TableCell>
                  <TableCell data-numeric>{row.all}</TableCell>
                </TableRow>
              ))}
              <TableRow className="font-medium">
                <TableCell>All tries</TableCell>
                <TableCell data-numeric>{tries.totals.week}</TableCell>
                <TableCell data-numeric>{tries.totals.month}</TableCell>
                <TableCell data-numeric>{tries.totals.all}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </>
      )}
    </AdminSection>
  );
}
