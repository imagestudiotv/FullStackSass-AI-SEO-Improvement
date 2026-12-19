import "server-only";

import { adminFromSession } from "@/lib/admin/guard";
import { getSession } from "@/lib/auth-guard";

import type { Actor } from "./manage";
import { impactAccess } from "./switch";

/** Who asks, for the dashboard's actions and routes; null when signed out or while Impact is closed to them (switch.ts). */
export async function currentActor(): Promise<Actor | null> {
  const session = await getSession();
  if (!session?.user || !(await impactAccess()).open) return null;
  const admin = adminFromSession(session);
  return { userId: session.user.id, admin: admin ? { email: admin.email } : null };
}
