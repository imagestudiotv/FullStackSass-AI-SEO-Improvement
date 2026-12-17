import "server-only";

import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { switchRows, switchSettingsFrom, type SwitchKeys, type SwitchMode } from "@/lib/articles/website-switch";
import { isUuid } from "@/lib/blog/engagement";
import { db } from "@/lib/db";
import { organization, platformControls, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import type { ActionResult } from "@/lib/websites/actions";
import { normalizeWebsiteUrl } from "@/lib/websites/url";

/**
 * An administrator's "Off / Chosen websites / All websites" setting
 * (lib/articles/website-switch.ts), behind the server actions of
 * lib/admin/article-guard.ts and lib/admin/lower-cost.ts. Each function asks
 * for an administrator itself. It only writes platform_controls rows; a
 * missing row is OFF. Every change is audited.
 *
 * Each change returns the setting as it now is in the database, so the screen
 * shows what was saved and never what was asked for.
 */

export type SwitchWebsite = { id: string; domain: string; brandName: string | null };
export type SwitchControl = {
  mode: SwitchMode;
  /** Kept while the mode is Off or All, so the same websites can be used again. */
  websites: SwitchWebsite[];
  /** The last change of the mode or of the list. */
  updatedBy: string | null;
  updatedAt: Date | null;
};
/** One of several websites that share an address; the workspace tells them apart. */
export type SwitchMatch = SwitchWebsite & { workspace: string | null };
export type SwitchAdd =
  | { status: "added" | "already"; domain: string; control: SwitchControl }
  | { status: "choose"; matches: SwitchMatch[] };

/** `name` in the activity log: "safer articles". `page`: the admin page that shows the setting. */
export type SwitchSetting = { keys: SwitchKeys; name: string; page: string };

const MODES: readonly SwitchMode[] = ["off", "chosen", "all"];
const MODE_SUMMARY: Record<SwitchMode, (name: string) => string> = {
  off: (name) => `Turned ${name} off`,
  chosen: (name) => `Turned ${name} on for chosen websites`,
  all: (name) => `Turned ${name} on for all websites`,
};
const MAX_MATCHES = 10;

async function readControl(keys: SwitchKeys, executor: Pick<Executor, "select"> = db): Promise<SwitchControl> {
  const rows = await executor
    .select({ key: platformControls.key, enabled: platformControls.enabled, updatedBy: platformControls.updatedBy, updatedAt: platformControls.updatedAt })
    .from(platformControls)
    .where(switchRows(keys));
  const settings = switchSettingsFrom(rows, keys);
  const ids = settings.websiteIds.filter(isUuid);
  // A website deleted since is left out: nothing is written for it any more.
  const chosen = ids.length
    ? await executor
        .select({ id: websites.id, domain: websites.domain, brandName: websites.brandName })
        .from(websites)
        .where(inArray(websites.id, ids))
        .orderBy(asc(websites.domain), asc(websites.id))
    : [];
  const last = rows.reduce<(typeof rows)[number] | null>((latest, row) => (!latest || row.updatedAt > latest.updatedAt ? row : latest), null);
  return { mode: settings.mode, websites: chosen, updatedBy: last?.updatedBy ?? null, updatedAt: last?.updatedAt ?? null };
}

export async function getSwitchControl({ keys }: SwitchSetting): Promise<SwitchControl> {
  await requireAdmin();
  return readControl(keys);
}

export async function setSwitchMode({ keys, name, page }: SwitchSetting, mode: SwitchMode): Promise<ActionResult<SwitchControl>> {
  const admin = await requireAdmin();
  if (!MODES.includes(mode)) return { ok: false, error: "Choose Off, Chosen websites or All websites." };
  const now = new Date();
  const control = await db.transaction(async (tx) => {
    // Both rows in one statement, so two administrators at once still leave exactly one state.
    await tx
      .insert(platformControls)
      .values([
        { key: keys.all, enabled: mode === "all", updatedBy: admin.email, updatedAt: now },
        { key: keys.chosen, enabled: mode === "chosen", updatedBy: admin.email, updatedAt: now },
      ])
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: sql`excluded.enabled`, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: mode === "all" ? keys.all : keys.chosen,
        summary: MODE_SUMMARY[mode](name),
        detail: { key: keys.name, mode },
      },
      tx,
    );
    return readControl(keys, tx);
  });
  revalidatePath(page);
  return { ok: true, data: control };
}

/** The websites meant by an id or an address, read the same way as when a website is added to RepGet. Null: neither. */
async function findWebsites(query: string): Promise<SwitchMatch[] | null> {
  const text = query.trim().toLowerCase();
  let where: SQL;
  if (isUuid(text)) {
    where = eq(websites.id, text);
  } else {
    try {
      const { domain } = normalizeWebsiteUrl(text);
      where = inArray(websites.domain, [domain, `www.${domain}`]);
    } catch {
      return null;
    }
  }
  return db
    .select({ id: websites.id, domain: websites.domain, brandName: websites.brandName, workspace: organization.name })
    .from(websites)
    .leftJoin(organization, eq(organization.id, websites.organizationId))
    .where(where)
    .orderBy(asc(websites.createdAt), asc(websites.id))
    .limit(MAX_MATCHES);
}

/** Adds one website to the list. `query` is a domain, any address on the website, or the website's id. */
export async function addSwitchWebsite({ keys, name, page }: SwitchSetting, query: string): Promise<ActionResult<SwitchAdd>> {
  const admin = await requireAdmin();
  const found = typeof query === "string" && query.length <= 2000 ? await findWebsites(query) : null;
  if (!found) return { ok: false, error: "Enter a website's address, such as shop.example, or its id." };
  const [site, ...others] = found;
  if (!site) return { ok: false, error: "No website in RepGet has this address or id. Check the spelling and try again." };
  if (others.length) return { ok: true, data: { status: "choose", matches: found } };

  const key = `${keys.sitePrefix}${site.id}`;
  const now = new Date();
  const result = await db.transaction(async (tx) => {
    const [row] = await tx.select({ enabled: platformControls.enabled }).from(platformControls).where(eq(platformControls.key, key)).limit(1);
    if (row?.enabled) return { status: "already" as const, control: await readControl(keys, tx) };
    await tx
      .insert(platformControls)
      .values({ key, enabled: true, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: true, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: key,
        summary: `Added ${site.domain} to the websites chosen for ${name}`,
        detail: { key, enabled: true, websiteId: site.id },
      },
      tx,
    );
    return { status: "added" as const, control: await readControl(keys, tx) };
  });
  revalidatePath(page);
  return { ok: true, data: { ...result, domain: site.domain } };
}

/** Takes one website off the list. Already off: nothing changes and nothing is logged. */
export async function removeSwitchWebsite({ keys, name, page }: SwitchSetting, websiteId: string): Promise<ActionResult<SwitchControl>> {
  const admin = await requireAdmin();
  if (typeof websiteId !== "string" || !isUuid(websiteId)) return { ok: false, error: "This website is not on the list." };
  const id = websiteId.toLowerCase();
  const key = `${keys.sitePrefix}${id}`;
  const control = await db.transaction(async (tx) => {
    const removed = await tx
      .update(platformControls)
      .set({ enabled: false, updatedBy: admin.email, updatedAt: new Date() })
      .where(and(eq(platformControls.key, key), eq(platformControls.enabled, true)))
      .returning({ key: platformControls.key });
    if (removed.length) {
      const [site] = await tx.select({ domain: websites.domain }).from(websites).where(eq(websites.id, id)).limit(1);
      await recordAdminAction(
        {
          actorEmail: admin.email,
          action: "platform.control_changed",
          targetType: "platform_control",
          targetId: key,
          summary: `Removed ${site?.domain ?? "a deleted website"} from the websites chosen for ${name}`,
          detail: { key, enabled: false, websiteId: id },
        },
        tx,
      );
    }
    return readControl(keys, tx);
  });
  revalidatePath(page);
  return { ok: true, data: control };
}
