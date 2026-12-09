import { getImageStudioStoryAdmin } from "@/lib/admin/image-studio-story";

import { ImageStudioEditor } from "./image-studio-editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Image Studio success story" };

/**
 * Admin -> Success stories -> Image Studio: the pinned case study's figures,
 * dates and monthly updates (client, 2026-12-08). A static segment, so it
 * wins over [id] (the stories written here).
 */
export default async function AdminImageStudioStoryPage() {
  // Guarded (requireAdmin) inside.
  return <ImageStudioEditor data={await getImageStudioStoryAdmin()} />;
}
