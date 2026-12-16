import "server-only";

import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";

import { recordCredit } from "@/lib/backlinks/credits";
import { smallestCreditPack } from "@/lib/credits/pack-rate";
import { member, organization, partnerCreditGrants, partnerCreditTopups, partnerProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import type { PartnerCreditRepository } from "../../../application/ports/repositories";

export function partnerCreditRepository(db: Executor): PartnerCreditRepository {
  return {
    async creditWorkspaceOf(partnerId) {
      const [row] = await db.select({ id: partnerProfiles.creditOrganizationId }).from(partnerProfiles).where(eq(partnerProfiles.id, partnerId)).limit(1);
      return row?.id ?? null;
    },
    async setCreditWorkspace(partnerId, organizationId, now) {
      await db.update(partnerProfiles).set({ creditOrganizationId: organizationId, updatedAt: now }).where(eq(partnerProfiles.id, partnerId));
    },
    async ownedWorkspaces(userId) {
      return db
        .select({ id: organization.id, name: organization.name })
        .from(member)
        .innerJoin(organization, eq(organization.id, member.organizationId))
        .where(and(eq(member.userId, userId), eq(member.role, "owner")))
        .orderBy(asc(organization.createdAt));
    },
    async smallestPack() {
      // One rule for every "credit at the pack rate" (a quote's top-up uses it too).
      return smallestCreditPack(db);
    },
    async grantedAtRate(partnerId, environment, currency, packCents, packCredits) {
      const [row] = await db
        .select({
          amount: sql<string>`coalesce(sum(${partnerCreditGrants.amount}), 0)::text`,
          credits: sql<number>`coalesce(sum(${partnerCreditGrants.credits}), 0)::int`,
        })
        .from(partnerCreditGrants)
        .where(
          and(
            eq(partnerCreditGrants.partnerId, partnerId),
            eq(partnerCreditGrants.environment, environment),
            eq(partnerCreditGrants.currency, currency),
            eq(partnerCreditGrants.packCents, packCents),
            eq(partnerCreditGrants.packCredits, packCredits),
          ),
        );
      const [rounded] = await db
        .select({ credits: sql<number>`coalesce(sum(${partnerCreditTopups.credits}), 0)::int` })
        .from(partnerCreditTopups)
        .where(
          and(
            eq(partnerCreditTopups.partnerId, partnerId),
            eq(partnerCreditTopups.environment, environment),
            eq(partnerCreditTopups.currency, currency),
            eq(partnerCreditTopups.packCents, packCents),
            eq(partnerCreditTopups.packCredits, packCredits),
          ),
        );
      return { amount: BigInt(row?.amount ?? "0"), credits: Number(row?.credits ?? 0) + Number(rounded?.credits ?? 0) };
    },
    async recordGrant(input) {
      const rows = await db
        .insert(partnerCreditGrants)
        .values({
          settlementId: input.settlementId,
          partnerId: input.partnerId,
          environment: input.environment,
          organizationId: input.organizationId,
          currency: input.currency,
          amount: input.amount,
          credits: input.credits,
          packCents: input.packCents,
          packCredits: input.packCredits,
          ledgerKey: input.ledgerKey,
          createdAt: input.now,
        })
        .onConflictDoNothing()
        .returning({ id: partnerCreditGrants.id });
      return rows.length > 0;
    },
    async grantCredits(input) {
      if (input.credits <= 0) return false;
      return recordCredit(
        input.organizationId,
        { type: "partner_commission", amount: input.credits, referenceId: input.settlementId, idempotencyKey: input.ledgerKey, note: input.note },
        db,
      );
    },
    async grants(partnerId, environment, limit) {
      const rows = await db
        .select()
        .from(partnerCreditGrants)
        .where(and(eq(partnerCreditGrants.partnerId, partnerId), eq(partnerCreditGrants.environment, environment)))
        .orderBy(desc(partnerCreditGrants.createdAt))
        .limit(limit);
      return rows.map((row) => ({
        id: row.id,
        settlementId: row.settlementId,
        organizationId: row.organizationId,
        currency: row.currency,
        amount: row.amount,
        credits: row.credits,
        packCents: row.packCents,
        packCredits: row.packCredits,
        createdAt: row.createdAt,
      }));
    },
    async openFractions(environment) {
      const g = partnerCreditGrants;
      const t = partnerCreditTopups;
      return db
        .select({ partnerId: g.partnerId, currency: g.currency, packCents: g.packCents, packCredits: g.packCredits })
        .from(g)
        .innerJoin(partnerProfiles, eq(partnerProfiles.id, g.partnerId))
        .where(and(eq(g.environment, environment), eq(partnerProfiles.status, "active"), isNull(partnerProfiles.payoutHoldReason)))
        .groupBy(g.partnerId, g.currency, g.packCents, g.packCredits)
        .having(
          // Commission converted at this rate, in pack-cents x credits, against the whole credits given for it.
          sql`sum(${g.amount}) * ${g.packCredits} > ${g.packCents} * (sum(${g.credits}) + coalesce((
            select sum(t.credits) from ${t} t
            where t.partner_id = ${g.partnerId} and t.environment = ${environment} and t.currency = ${g.currency}
              and t.pack_cents = ${g.packCents} and t.pack_credits = ${g.packCredits}
          ), 0))`,
        );
    },
    async recordTopUp(input) {
      const rows = await db
        .insert(partnerCreditTopups)
        .values({
          partnerId: input.partnerId,
          environment: input.environment,
          organizationId: input.organizationId,
          currency: input.currency,
          credits: input.credits,
          packCents: input.packCents,
          packCredits: input.packCredits,
          ledgerKey: input.ledgerKey,
          createdAt: input.now,
        })
        .onConflictDoNothing()
        .returning({ id: partnerCreditTopups.id });
      return rows.length > 0;
    },
    async received(partnerId, environment, limit) {
      const [grants, topups] = await Promise.all([
        db
          .select({ row: partnerCreditGrants, workspace: organization.name })
          .from(partnerCreditGrants)
          .leftJoin(organization, eq(organization.id, partnerCreditGrants.organizationId))
          .where(and(eq(partnerCreditGrants.partnerId, partnerId), eq(partnerCreditGrants.environment, environment)))
          .orderBy(desc(partnerCreditGrants.createdAt))
          .limit(limit),
        db
          .select({ row: partnerCreditTopups, workspace: organization.name })
          .from(partnerCreditTopups)
          .leftJoin(organization, eq(organization.id, partnerCreditTopups.organizationId))
          .where(and(eq(partnerCreditTopups.partnerId, partnerId), eq(partnerCreditTopups.environment, environment)))
          .orderBy(desc(partnerCreditTopups.createdAt))
          .limit(limit),
      ]);
      const receipt = (row: { id: string; createdAt: Date; currency: string; credits: number; organizationId: string }, amount: bigint | null, workspace: string | null) => ({
        id: row.id,
        createdAt: row.createdAt,
        currency: row.currency,
        amount,
        credits: row.credits,
        organizationId: row.organizationId,
        workspace,
      });
      return [...grants.map(({ row, workspace }) => receipt(row, row.amount, workspace)), ...topups.map(({ row, workspace }) => receipt(row, null, workspace))]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit);
    },
  };
}
