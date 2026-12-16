import { getWeeklyPicksAdmin } from "@/lib/admin/growth-club-weekly";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { formatDate } from "@/lib/i18n/format";

import { AdminSection } from "../_ui/page";
import { WeeklyPickClear, WeeklyPickForm } from "./weekly-controls";

const TITLE = "Business of the week";

/** Admin -> Growth Club, "Business of the week": the form and the latest choices. Before migration 0125 it says so. */
export async function WeeklyPickSection() {
  let picks: Awaited<ReturnType<typeof getWeeklyPicksAdmin>>;
  try {
    picks = await getWeeklyPicksAdmin();
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return (
      <AdminSection title={TITLE} description="The Network redesign's migration (club_weekly_picks) is not applied yet.">
        <p className="text-sm text-muted-foreground">Nothing to show.</p>
      </AdminSection>
    );
  }
  return (
    <AdminSection
      title={TITLE}
      description="The business featured on Business Discovery for one week (UTC, Monday to Sunday). Choose a visible profile by its handle; choosing again for the same week replaces it. It gives no Reputation. A week without a choice shows none."
    >
      <WeeklyPickForm />
      {picks.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No business chosen yet.</p>
      ) : (
        <ul className="mt-3 divide-y">
          {picks.map((pick) => (
            <li key={pick.week} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0">
                <span className="font-medium">Week of {formatDate(`${pick.week}T12:00:00Z`, "en", { day: "numeric", month: "short", year: "numeric" })}</span> · {pick.businessName}{" "}
                <span className="text-muted-foreground">@{pick.handle}</span>
                {pick.visibility === "visible" ? null : <span className="text-destructive"> · {pick.visibility}, so not shown</span>}
                {pick.note ? <span className="text-muted-foreground"> · {pick.note}</span> : null}
                <span className="text-muted-foreground"> · by {pick.chosenBy ?? "an administrator"}</span>
              </span>
              <WeeklyPickClear week={pick.week} name={pick.businessName} />
            </li>
          ))}
        </ul>
      )}
    </AdminSection>
  );
}
