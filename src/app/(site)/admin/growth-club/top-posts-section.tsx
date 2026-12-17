import { getTopPostsAdmin } from "@/lib/admin/growth-club-top-posts";
import { TOP_POSTS_MAX, TOP_POSTS_ON_FEED } from "@/lib/club/config";
import { isMissingClubSchema } from "@/lib/club/profiles";

import { AdminSection } from "../_ui/page";
import { TopPostsEditor } from "./top-posts-controls";

const TITLE = "Top posts";

/** Admin -> Growth Club, "Top posts": the posts shown first, in their order. Before migration 0128 it says so. */
export async function TopPostsSection() {
  let data: Awaited<ReturnType<typeof getTopPostsAdmin>>;
  try {
    data = await getTopPostsAdmin();
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return (
      <AdminSection title={TITLE} description="The migration of the top posts (club_top_posts) is not applied yet.">
        <p className="text-sm text-muted-foreground">Nothing to show.</p>
      </AdminSection>
    );
  }
  const where = TOP_POSTS_ON_FEED
    ? "They are shown first, in this order, on the Community Feed (For you, recommended order), without a label."
    : "They are not shown anywhere at the moment.";
  return (
    <AdminSection title={TITLE} description={`Choose up to ${TOP_POSTS_MAX} posts and their order. ${where} A deleted, removed or hidden post is skipped. Nothing changes until you press Save.`}>
      {/* After a save the server's order is the starting point again. */}
      <TopPostsEditor key={data.chosen.map((post) => post.id).join()} chosen={data.chosen} candidates={data.candidates} max={TOP_POSTS_MAX} />
    </AdminSection>
  );
}
