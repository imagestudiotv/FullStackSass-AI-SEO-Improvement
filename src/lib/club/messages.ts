import "server-only";

import { and, asc, desc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubMessageDays, clubMessages, clubProfiles, clubReports } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { MESSAGE_MAX, MESSAGES_PER_DAY } from "./config";
import { paidWebsiteIds } from "./dofollow";
import { canActAs } from "./ownership";
import { isProProfile } from "./pro";
import { utcDay } from "./upvotes";

/**
 * Private messages between profiles (docs/network.md). The daily limit
 * (Daniel: Free 10, paid 30) is per sending profile and UTC day, kept in
 * club_message_days: a send claims a slot with one conditional upsert, so
 * two sends at once can never both take the last one.
 */

export type Quota = { limit: number; used: number; remaining: number; paid: boolean };

/** The sending profile's plan: a paid website, or one of RepGet's own profiles, gets the paid limit. */
async function isPaidProfile(profileId: string, executor: Executor): Promise<boolean> {
  const [row] = await executor
    .select({ websiteId: clubProfiles.websiteId, blogProfileId: clubProfiles.blogProfileId })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  if (!row) return false;
  if (row.blogProfileId) return true;
  if (row.websiteId && (await paidWebsiteIds([row.websiteId], executor)).has(row.websiteId)) return true;
  // Network Pro (lib/club/pro.ts) sends as many as a paid plan (Daniel: "Pro also 30").
  return isProProfile(profileId, executor);
}

/** Messages a day for this profile: a paid plan or Network Pro gets MESSAGES_PER_DAY.paid. */
export function messageLimitFor(paid: boolean, pro = false): number {
  return paid || pro ? MESSAGES_PER_DAY.paid : MESSAGES_PER_DAY.free;
}

export async function messageQuota(profileId: string, now: Date = new Date(), executor: Executor = db): Promise<Quota> {
  const paid = await isPaidProfile(profileId, executor);
  const limit = messageLimitFor(paid);
  const [row] = await executor
    .select({ sent: clubMessageDays.sent })
    .from(clubMessageDays)
    .where(and(eq(clubMessageDays.profileId, profileId), eq(clubMessageDays.day, utcDay(now))))
    .limit(1);
  const used = Number(row?.sent ?? 0);
  return { limit, used, remaining: Math.max(0, limit - used), paid };
}

export type SendError = "no_profile" | "recipient" | "self" | "empty" | "too_long" | "limit";

/** Sends a message from a profile the member may act as to a visible profile. */
export async function sendMessage(
  input: { userId: string; fromProfileId: string; toProfileId: string; body: string; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; id: string; quota: Quota } | { ok: false; error: SendError; quota?: Quota }> {
  if (!(await canActAs(input.userId, input.fromProfileId, executor))) return { ok: false, error: "no_profile" };
  if (input.fromProfileId === input.toProfileId) return { ok: false, error: "self" };
  const [recipient] = await executor
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.id, input.toProfileId), eq(clubProfiles.visibility, "visible")))
    .limit(1);
  if (!recipient) return { ok: false, error: "recipient" };
  const body = String(input.body ?? "").replace(/\r\n/g, "\n").trim();
  if (!body) return { ok: false, error: "empty" };
  if (body.length > MESSAGE_MAX) return { ok: false, error: "too_long" };
  const now = input.now ?? new Date();
  const day = utcDay(now);
  const paid = await isPaidProfile(input.fromProfileId, executor);
  const limit = messageLimitFor(paid);
  const result = await executor.transaction(async (tx) => {
    const claimed = await tx
      .insert(clubMessageDays)
      .values({ profileId: input.fromProfileId, day, sent: 1 })
      .onConflictDoUpdate({
        target: [clubMessageDays.profileId, clubMessageDays.day],
        set: { sent: sql`${clubMessageDays.sent} + 1` },
        setWhere: sql`${clubMessageDays.sent} < ${limit}`,
      })
      .returning({ sent: clubMessageDays.sent });
    if (claimed.length === 0) return null;
    const [message] = await tx
      .insert(clubMessages)
      .values({ senderProfileId: input.fromProfileId, recipientProfileId: input.toProfileId, senderUserId: input.userId, body, createdAt: now })
      .returning({ id: clubMessages.id });
    return { id: message.id, used: Number(claimed[0].sent) };
  });
  if (!result) return { ok: false, error: "limit", quota: { limit, used: limit, remaining: 0, paid } };
  return { ok: true, id: result.id, quota: { limit, used: result.used, remaining: Math.max(0, limit - result.used), paid } };
}

export type Thread = {
  profileId: string;
  handle: string;
  businessName: string;
  logoUrl: string | null;
  lastBody: string;
  lastAt: Date;
  unread: number;
};

/** The profile's conversations, newest first: one per other profile. */
export async function listThreads(profileId: string, executor: Executor = db): Promise<Thread[]> {
  const rows = await executor
    .select({
      senderProfileId: clubMessages.senderProfileId,
      recipientProfileId: clubMessages.recipientProfileId,
      body: clubMessages.body,
      createdAt: clubMessages.createdAt,
      readAt: clubMessages.readAt,
    })
    .from(clubMessages)
    .where(or(eq(clubMessages.senderProfileId, profileId), eq(clubMessages.recipientProfileId, profileId)))
    .orderBy(desc(clubMessages.createdAt))
    .limit(1000);
  const byOther = new Map<string, { lastBody: string; lastAt: Date; unread: number }>();
  for (const row of rows) {
    const other = row.senderProfileId === profileId ? row.recipientProfileId : row.senderProfileId;
    const entry = byOther.get(other) ?? { lastBody: row.body, lastAt: row.createdAt, unread: 0 };
    if (row.recipientProfileId === profileId && row.readAt === null) entry.unread += 1;
    byOther.set(other, entry);
  }
  if (byOther.size === 0) return [];
  const others = await executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl })
    .from(clubProfiles)
    .where(sql`${clubProfiles.id} in (${sql.join(
      [...byOther.keys()].map((id) => sql`${id}`),
      sql`, `,
    )})`);
  return others
    .map((other) => ({ profileId: other.id, handle: other.handle, businessName: other.businessName, logoUrl: other.logoUrl, ...byOther.get(other.id)! }))
    .sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());
}

export type ConversationMessage = { id: string; body: string; createdAt: Date; mine: boolean; reported: boolean };

/** The messages between two profiles, oldest first (the last 200). */
export async function listConversation(profileId: string, otherProfileId: string, executor: Executor = db): Promise<ConversationMessage[]> {
  const rows = await executor
    .select({ id: clubMessages.id, body: clubMessages.body, createdAt: clubMessages.createdAt, sender: clubMessages.senderProfileId, reportedAt: clubMessages.reportedAt })
    .from(clubMessages)
    .where(
      or(
        and(eq(clubMessages.senderProfileId, profileId), eq(clubMessages.recipientProfileId, otherProfileId)),
        and(eq(clubMessages.senderProfileId, otherProfileId), eq(clubMessages.recipientProfileId, profileId)),
      ),
    )
    .orderBy(desc(clubMessages.createdAt))
    .limit(200);
  return rows.reverse().map((row) => ({ id: row.id, body: row.body, createdAt: row.createdAt, mine: row.sender === profileId, reported: row.reportedAt !== null }));
}

/** Marks what `otherProfileId` sent to `profileId` as read. */
export async function markConversationRead(profileId: string, otherProfileId: string, executor: Executor = db): Promise<void> {
  await executor
    .update(clubMessages)
    .set({ readAt: new Date() })
    .where(and(eq(clubMessages.recipientProfileId, profileId), eq(clubMessages.senderProfileId, otherProfileId), isNull(clubMessages.readAt)));
}

/** Unread messages across the given profiles (the menu's count). */
export async function unreadCount(profileIds: string[], executor: Executor = db): Promise<number> {
  if (profileIds.length === 0) return 0;
  const [row] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubMessages)
    .where(and(isNull(clubMessages.readAt), sql`${clubMessages.recipientProfileId} in (${sql.join(
      profileIds.map((id) => sql`${id}`),
      sql`, `,
    )})`));
  return Number(row?.n ?? 0);
}

/** The recipient reports a message it received; listed in Admin -> Growth Club. */
export async function reportMessage(userId: string, messageId: string, executor: Executor = db): Promise<"reported" | "already" | "not_found"> {
  const [message] = await executor
    .select({ id: clubMessages.id, recipient: clubMessages.recipientProfileId })
    .from(clubMessages)
    .where(eq(clubMessages.id, messageId))
    .limit(1);
  if (!message || !(await canActAs(userId, message.recipient, executor))) return "not_found";
  const inserted = await executor
    .insert(clubReports)
    .values({ targetType: "message", targetId: messageId, reporterUserId: userId })
    .onConflictDoNothing()
    .returning({ id: clubReports.id });
  if (inserted.length === 0) return "already";
  await executor.update(clubMessages).set({ reportedAt: new Date(), reportedBy: userId }).where(eq(clubMessages.id, messageId));
  return "reported";
}

/** Reported messages (Admin -> Growth Club). */
export async function listReportedMessages(limit = 100, executor: Executor = db) {
  const sender = clubProfiles;
  return executor
    .select({
      id: clubMessages.id,
      body: clubMessages.body,
      createdAt: clubMessages.createdAt,
      reportedAt: clubMessages.reportedAt,
      senderHandle: sender.handle,
      senderName: sender.businessName,
      recipientProfileId: clubMessages.recipientProfileId,
    })
    .from(clubMessages)
    .innerJoin(sender, eq(sender.id, clubMessages.senderProfileId))
    .where(isNotNull(clubMessages.reportedAt))
    .orderBy(desc(clubMessages.reportedAt), asc(clubMessages.id))
    .limit(limit);
}
