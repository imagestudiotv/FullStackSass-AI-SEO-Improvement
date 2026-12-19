import "server-only";

import { and, count, countDistinct, eq, gte, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm";

import { sameAccount } from "@/lib/club/ownership";
import { db } from "@/lib/db";
import { member, session, user } from "@/lib/db/auth-tables";
import { blogProfiles, clubComments, clubPosts, clubProfiles, clubReferrals, pointGestures, pointLedger, pointLinkOpens, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { visitorIdentity } from "@/lib/visitor-key";

import { CONTRIBUTE_POINTS, INVITE_POINTS, INVITE_WINDOW_DAYS, SHARE_POINTS, SUPPORT_POINTS, SUPPORT_TARGET, VISIT_POINTS } from "./config";
import { addPoints, emailConfirmed, lastVisit, lockPoints, settleTask } from "./ledger";
import { dayOf, endOfDay, isContribution, mailboxOf, plainText, startOfDay, visitPosition } from "./rules";
import { readPointsSwitch } from "./switch";

/**
 * How points are earned (docs/points.md, "The ways to cheat and what stops
 * each"). Every function decides from the database under the account's lock,
 * so a double click, two tabs or a repeated job earn once; every one does
 * nothing while the switch is off or the address is not confirmed.
 *
 * The callers (the Network's actions, the invitation link, the jobs) never
 * let a failure here stop the follow, the post or the visit itself:
 * lib/points/hooks.ts.
 */

type Options = { now?: Date };

async function mayEarn(userId: string, executor: Executor): Promise<boolean> {
  return (await readPointsSwitch(executor)) && (await emailConfirmed(userId, executor));
}

/* -- The daily visit ------------------------------------------------------- */

/**
 * Today's visit, once per UTC day. `visitorKey` (lib/visitor-key.ts, null when
 * the address is not known) marks this connection as the member's own, so
 * opening the own invitation link from it earns nothing - also when that
 * happened earlier the same day.
 */
export async function recordVisit(userId: string, visitorKey: string | null, options: Options = {}, executor: Executor = db): Promise<{ earned: number; position: number } | null> {
  const now = options.now ?? new Date();
  if (!(await mayEarn(userId, executor))) return null;
  const today = dayOf(now);
  return executor.transaction(async (tx) => {
    await lockPoints(tx, userId);
    if (visitorKey) {
      await tx
        .insert(pointLinkOpens)
        .values({ userId, visitorKey, day: today, own: true, createdAt: now })
        .onConflictDoUpdate({ target: [pointLinkOpens.userId, pointLinkOpens.visitorKey], set: { own: true } });
      await settleShare(tx, userId, today, now);
    }
    const last = await lastVisit(userId, today, tx);
    if (last?.day === today) return { earned: 0, position: last.position };
    const position = visitPosition(last, today);
    const points = VISIT_POINTS[position - 1];
    const written = await addPoints(tx, { userId, points, kind: "visit", eventKey: `visit:${userId}:${today}`, day: today, metadata: { position }, now });
    return { earned: written ? points : 0, position };
  });
}

/* -- Upvotes and follows --------------------------------------------------- */

export type GestureKind = "follow" | "profile" | "post";

/** A day before points existed: a gesture first seen when it is taken back was given back then, so giving it again is not new. */
const BEFORE_POINTS = "2000-01-01";

/** Different businesses upvoted or followed on this day and not taken back. */
export async function supportCount(userId: string, day: string, executor: Pick<Executor, "select"> = db): Promise<number> {
  const [row] = await executor
    .select({ n: countDistinct(pointGestures.targetProfileId) })
    .from(pointGestures)
    .where(and(eq(pointGestures.userId, userId), eq(pointGestures.day, day), isNull(pointGestures.withdrawnAt)));
  return Number(row?.n ?? 0);
}

/**
 * A member upvoted a profile or a post, or followed a business, or took it
 * back. Each target counts on the first day it was ever given and never
 * again; a business of the same account never counts. Automatic gestures of
 * RepGet's team never come here.
 */
export async function recordGesture(
  input: { userId: string; actingProfileId?: string | null; kind: GestureKind; objectId: string; targetProfileId: string; on: boolean },
  options: Options = {},
  executor: Executor = db,
): Promise<number> {
  const now = options.now ?? new Date();
  if (!(await mayEarn(input.userId, executor))) return 0;
  if (await sameAccount({ userId: input.userId, profileId: input.actingProfileId }, input.targetProfileId, executor)) return 0;
  const today = dayOf(now);
  const objectKey = `${input.kind}:${input.objectId}`;
  return executor.transaction(async (tx) => {
    await lockPoints(tx, input.userId);
    await tx
      .insert(pointGestures)
      .values({ userId: input.userId, objectKey, targetProfileId: input.targetProfileId, day: input.on ? today : BEFORE_POINTS, withdrawnAt: input.on ? null : now, createdAt: now })
      .onConflictDoUpdate({ target: [pointGestures.userId, pointGestures.objectKey], set: { withdrawnAt: input.on ? null : now } });
    const enough = (await supportCount(input.userId, today, tx)) >= SUPPORT_TARGET;
    return settleTask(tx, { userId: input.userId, kind: "support", day: today, points: enough ? SUPPORT_POINTS : 0, now });
  });
}

/* -- A post or a comment --------------------------------------------------- */

/** A post's headline, when its kind has one, and its text. */
const postText = sql<string>`concat_ws(' ', ${clubPosts.title}, ${clubPosts.body})`;

/**
 * Whether the account has a real, live post or comment from this day. One
 * deleted the same day never was; one an administrator removed never was
 * either; one its author deletes on a later day was. A text already written
 * before is not a new one.
 */
export async function contributedOn(userId: string, day: string, executor: Pick<Executor, "select"> = db): Promise<boolean> {
  const [from, to] = [startOfDay(day), endOfDay(day)];
  const [posts, comments] = await Promise.all([
    executor
      .select({ body: postText })
      .from(clubPosts)
      .where(and(eq(clubPosts.userId, userId), gte(clubPosts.createdAt, from), lt(clubPosts.createdAt, to), isNull(clubPosts.removedAt), or(isNull(clubPosts.deletedAt), gte(clubPosts.deletedAt, to)))),
    executor
      .select({ body: clubComments.body })
      .from(clubComments)
      .where(and(eq(clubComments.userId, userId), gte(clubComments.createdAt, from), lt(clubComments.createdAt, to), isNull(clubComments.removedAt), or(isNull(clubComments.deletedAt), gte(clubComments.deletedAt, to)))),
  ]);
  const real = [...posts, ...comments].filter((item) => isContribution(item.body));
  if (real.length === 0) return false;
  const [olderPosts, olderComments] = await Promise.all([
    executor.select({ body: postText }).from(clubPosts).where(and(eq(clubPosts.userId, userId), lt(clubPosts.createdAt, from))),
    executor.select({ body: clubComments.body }).from(clubComments).where(and(eq(clubComments.userId, userId), lt(clubComments.createdAt, from))),
  ]);
  const before = new Set([...olderPosts, ...olderComments].map((item) => plainText(item.body)));
  return real.some((item) => !before.has(plainText(item.body)));
}

/** After a post or comment was published, deleted, removed or restored: the points of the day it was written on. */
export async function settleContribution(userId: string, day: string, options: Options = {}, executor: Executor = db): Promise<number> {
  const now = options.now ?? new Date();
  if (!(await mayEarn(userId, executor))) return 0;
  return executor.transaction(async (tx) => {
    await lockPoints(tx, userId);
    return settleTask(tx, { userId, kind: "contribute", day, points: (await contributedOn(userId, day, tx)) ? CONTRIBUTE_POINTS : 0, now });
  });
}

/* -- The shared link ------------------------------------------------------- */

/** Whose account a profile's invitation link and invitations belong to: its workspace's first owner, or its blog profile's owner. */
export async function profileAccount(profileId: string, executor: Pick<Executor, "select"> = db): Promise<string | null> {
  const [owner] = await executor
    .select({ userId: member.userId })
    .from(clubProfiles)
    .innerJoin(member, eq(member.organizationId, clubProfiles.organizationId))
    .where(eq(clubProfiles.id, profileId))
    .orderBy(sql`case when ${member.role} = 'owner' then 0 else 1 end`, member.createdAt)
    .limit(1);
  if (owner) return owner.userId;
  const [blog] = await executor.select({ userId: blogProfiles.ownerUserId }).from(clubProfiles).innerJoin(blogProfiles, eq(blogProfiles.id, clubProfiles.blogProfileId)).where(eq(clubProfiles.id, profileId)).limit(1);
  return blog?.userId ?? null;
}

async function settleShare(tx: Executor, userId: string, day: string, now: Date): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(pointLinkOpens)
    .where(and(eq(pointLinkOpens.userId, userId), eq(pointLinkOpens.day, day), eq(pointLinkOpens.own, false)));
  return settleTask(tx, { userId, kind: "share", day, points: Number(row?.n ?? 0) > 0 ? SHARE_POINTS : 0, now });
}

/**
 * Somebody opened a profile's invitation link. Counts for a visitor never
 * seen on this account's links before, whose address is known, who is not a
 * member of the business. The route leaves out bots and prefetches.
 */
export async function recordLinkOpen(input: { profileId: string; visitorKey: string | null; viewerUserId?: string | null }, options: Options = {}, executor: Executor = db): Promise<number> {
  if (!input.visitorKey) return 0;
  const now = options.now ?? new Date();
  const userId = await profileAccount(input.profileId, executor);
  if (!userId || !(await mayEarn(userId, executor))) return 0;
  const own = Boolean(input.viewerUserId) && (input.viewerUserId === userId || (await sameAccount({ userId: input.viewerUserId! }, input.profileId, executor)));
  const today = dayOf(now);
  return executor.transaction(async (tx) => {
    await lockPoints(tx, userId);
    const insert = tx.insert(pointLinkOpens).values({ userId, visitorKey: input.visitorKey!, day: today, own, createdAt: now });
    await (own ? insert.onConflictDoUpdate({ target: [pointLinkOpens.userId, pointLinkOpens.visitorKey], set: { own: true } }) : insert.onConflictDoNothing());
    return settleShare(tx, userId, today, now);
  });
}

/* -- Invitations ----------------------------------------------------------- */

/**
 * Pays +30 for each invited business that really joined: the referral is
 * validated (lib/club/referrals.ts: confirmed address, a website, not the
 * referrer's own workspace) and its website was read by RepGet and has its
 * visible Network profile. Not when it is the same person (the same mailbox,
 * or signed in from the same connection), nor for a website that was already
 * in RepGet: one business is worth one invitation, whoever sends it.
 *
 * Run by the Network's jobs, so it is asked again until the website is read;
 * INVITE_WINDOW_DAYS after the account was made it is no longer looked at.
 */
export async function settleInvites(options: Options & { limit?: number } = {}, executor: Executor = db): Promise<number> {
  const now = options.now ?? new Date();
  if (!(await readPointsSwitch(executor))) return 0;
  const since = new Date(now.getTime() - INVITE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const rows = await executor
    .select({ profileId: clubReferrals.referrerProfileId, referredUserId: clubReferrals.referredUserId, email: user.email })
    .from(clubReferrals)
    .innerJoin(user, eq(user.id, clubReferrals.referredUserId))
    .where(
      and(
        isNotNull(clubReferrals.validatedAt),
        isNull(clubReferrals.rejectedReason),
        gte(clubReferrals.createdAt, since),
        sql`not exists (select 1 from ${pointLedger} l where l.kind = 'invite' and l.metadata ->> 'referred' = ${clubReferrals.referredUserId})`,
      ),
    )
    .orderBy(clubReferrals.validatedAt)
    .limit(options.limit ?? 300);
  let paid = 0;
  for (const row of rows) {
    const userId = await profileAccount(row.profileId, executor);
    if (!userId || userId === row.referredUserId || !(await emailConfirmed(userId, executor))) continue;
    if (await samePerson(userId, row.referredUserId, row.email, executor)) continue;
    const domain = await joinedDomain(row.referredUserId, executor);
    if (!domain) continue;
    const written = await executor.transaction(async (tx) => {
      await lockPoints(tx, userId);
      return addPoints(tx, { userId, points: INVITE_POINTS, kind: "invite", eventKey: `invite:${domain}`, day: dayOf(now), metadata: { referred: row.referredUserId }, now });
    });
    if (written) paid += 1;
  }
  return paid;
}

/** The same mailbox, a shared workspace, or a session from the same address: one person with two accounts. */
async function samePerson(userId: string, otherId: string, otherEmail: string, executor: Pick<Executor, "select">): Promise<boolean> {
  const [me] = await executor.select({ email: user.email }).from(user).where(eq(user.id, userId)).limit(1);
  if (me && mailboxOf(me.email) === mailboxOf(otherEmail)) return true;
  const addresses = await executor.select({ userId: session.userId, ip: session.ipAddress }).from(session).where(inArray(session.userId, [userId, otherId]));
  // As lib/visitor-key.ts counts a visitor: the address, or the IPv6 block of one connection.
  const connections = (id: string) => new Set(addresses.filter((row) => row.userId === id && row.ip).map((row) => visitorIdentity(row.ip)));
  const mine = connections(userId);
  if ([...connections(otherId)].some((address) => mine.has(address))) return true;
  const [together] = await executor
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.userId, otherId), sql`exists (select 1 from ${member} mine where mine.user_id = ${userId} and mine.organization_id = ${member.organizationId})`))
    .limit(1);
  return Boolean(together);
}

/** The invited account's own business: a website RepGet has read, with a visible Network profile, that was in no other workspace before. */
async function joinedDomain(userId: string, executor: Pick<Executor, "select">): Promise<string | null> {
  const bare = (column: typeof websites.domain) => sql<string>`regexp_replace(lower(${column}), '^www\\.', '')`;
  const rows = await executor
    .select({ id: websites.id, organizationId: websites.organizationId, domain: bare(websites.domain), createdAt: websites.createdAt })
    .from(websites)
    .innerJoin(member, eq(member.organizationId, websites.organizationId))
    .innerJoin(clubProfiles, eq(clubProfiles.websiteId, websites.id))
    .where(and(eq(member.userId, userId), sql`${websites.status} in ('ready', 'researching')`, eq(clubProfiles.visibility, "visible")))
    .orderBy(websites.createdAt)
    .limit(5);
  for (const row of rows) {
    const [earlier] = await executor
      .select({ id: websites.id })
      .from(websites)
      .where(and(ne(websites.organizationId, row.organizationId), sql`${bare(websites.domain)} = ${row.domain}`, lt(websites.createdAt, row.createdAt)))
      .limit(1);
    if (!earlier) return row.domain;
  }
  return null;
}
