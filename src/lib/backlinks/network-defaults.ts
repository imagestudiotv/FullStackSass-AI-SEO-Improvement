/**
 * Partner Network defaults shared by every path that creates membership.
 *
 * Kept outside the "use server" action modules, which may only export
 * async functions.
 */

/**
 * The monthly hosting cap written on each website's network row.
 *
 * Since 2026-09-28 it limits NOTHING in the managed Partner Network: links
 * are placed by administrators, and no per-host cap applies
 * (lib/backlinks/managed.ts). Only the old automatic exchange - switched off
 * by MANAGED_NETWORK - would still read it, and for that it stays low.
 */
export const DEFAULT_MONTHLY_CAP = 3;

/**
 * The most AUTOMATIC exchange links a Free plan website hosts in a calendar
 * month, whatever its stored monthly_cap says (client, 2026-12-04: Free takes
 * part in the Backlink Exchange, giving and receiving, under the paid plans'
 * rules). The smallest cap a paid website can have by default - the same 3 -
 * and never the 20 a stored cap may reach (lib/backlinks/actions.ts
 * joinNetwork): a Free site has few articles, and a site carrying many
 * outbound links a month looks like a link farm.
 *
 * Receiving has no separate cap, for Free as for paid: each link costs the
 * receiving workspace credits (10 or more), which Free earns slowly (its
 * daily check-in, lib/credits/daily.ts) or by hosting.
 */
export const FREE_EXCHANGE_MONTHLY_CAP = DEFAULT_MONTHLY_CAP;
