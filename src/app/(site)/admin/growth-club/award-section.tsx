import { getEditorialAwardsAdmin } from "@/lib/admin/growth-club-awards";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { formatDate } from "@/lib/i18n/format";

import { AdminSection } from "../_ui/page";
import { EditorialAwardForm } from "./award-controls";

/**
 * Admin -> Growth Club, "Contributor of the week": the form and the latest
 * awards. Before the growth migration (club_editorial_awards) it says so.
 */
export async function AwardSection() {
  let awards: Awaited<ReturnType<typeof getEditorialAwardsAdmin>>;
  try {
    awards = await getEditorialAwardsAdmin();
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return (
      <AdminSection title="Contributor of the week" description="The growth migration (club_editorial_awards) is not applied yet.">
        <p className="text-sm text-muted-foreground">Nothing to show.</p>
      </AdminSection>
    );
  }
  return (
    <AdminSection
      title="Contributor of the week"
      description="Editorial recognition for exceptional contributions: one visible profile per week earns +250 Reputation and the Top Contributor achievement. Once per profile and week (UTC, Monday to Sunday)."
    >
      <EditorialAwardForm />
      {awards.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No awards yet.</p>
      ) : (
        <ul className="mt-3 divide-y">
          {awards.map((award) => (
            <li key={award.id} className="py-2 text-sm">
              <span className="font-medium">Week of {formatDate(`${award.week}T12:00:00Z`, "en", { day: "numeric", month: "short", year: "numeric" })}</span> · {award.businessName}{" "}
              <span className="text-muted-foreground">@{award.handle}</span>
              {award.note ? <span className="text-muted-foreground"> · {award.note}</span> : null}
              <span className="text-muted-foreground"> · by {award.awardedBy ?? "an administrator"}</span>
            </li>
          ))}
        </ul>
      )}
    </AdminSection>
  );
}
