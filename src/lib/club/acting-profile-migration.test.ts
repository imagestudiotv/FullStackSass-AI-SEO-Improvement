import { describe, expect, it } from "vitest";

import { applyMigration, createTestDb } from "@/test/db";

/**
 * Migration 0128 on votes given before it: no count changes, each goes to
 * its account's first profile, those inside one account lose their weight,
 * and code from before the migration can still vote (its inserts name no
 * profile). Plain SQL: the schema in the code is already the later one.
 */

const TAG = "0128_network_acting_profile";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("migration 0128", () => {
  it("moves the votes to the first profile without changing a count", async () => {
    const { client } = await createTestDb({ through: "0125_network_dec17" });
    const run = (text: string) => client.exec(text);
    const rows = async <T>(text: string) => (await client.query<T>(text)).rows;

    // ann: two profiles (the older one hidden); bob and cid: one workspace, one profile; dee: none; eve: the author.
    for (const id of ["ann", "bob", "cid", "dee", "eve"]) await run(`insert into "user" (id, name, email) values ('${id}', '${id}', '${id}@example.test')`);
    for (const [org, users] of [["o1", ["ann"]], ["o2", ["ann"]], ["o3", ["bob", "cid"]], ["o4", ["eve"]]] as const) {
      await run(`insert into organization (id, name, slug, created_at) values ('${org}', '${org}', '${org}', now())`);
      for (const id of users) await run(`insert into member (id, organization_id, user_id, role, created_at) values ('m-${org}-${id}', '${org}', '${id}', 'owner', now())`);
    }
    const profile = (n: number, org: string, visibility: string, day: number) =>
      run(`insert into club_profiles (id, organization_id, handle, business_name, visibility, created_at) values ('${uuid(n)}', '${org}', 'biz-${n}', 'Biz ${n}', '${visibility}', '2026-11-0${day}')`);
    await profile(1, "o1", "hidden", 1);
    await profile(2, "o2", "visible", 2);
    await profile(3, "o3", "visible", 3);
    await profile(4, "o4", "visible", 4);

    await run(`insert into club_posts (id, profile_id, user_id, body) values ('${uuid(10)}', '${uuid(4)}', 'eve', 'Hello'), ('${uuid(11)}', '${uuid(2)}', 'ann', 'Mine')`);
    let day = 0;
    for (const id of ["ann", "bob", "cid", "dee"]) await run(`insert into club_post_upvotes (post_id, user_id, created_at) values ('${uuid(10)}', '${id}', '2026-12-0${(day += 1)}')`);
    await run(`insert into club_post_upvotes (post_id, user_id) values ('${uuid(11)}', 'ann'), ('${uuid(11)}', 'eve')`);
    for (const id of ["ann", "bob", "cid", "dee"]) await run(`insert into club_profile_upvotes (profile_id, voter_user_id) values ('${uuid(4)}', '${id}')`);
    await run(`insert into club_comments (id, post_id, profile_id, user_id, body) values ('${uuid(20)}', '${uuid(10)}', '${uuid(4)}', 'eve', 'A note')`);
    for (const id of ["ann", "bob", "dee"]) await run(`insert into club_comment_upvotes (comment_id, user_id) values ('${uuid(20)}', '${id}')`);
    await run(`insert into club_profile_feedback (id, profile_id, author_profile_id, user_id, body) values ('${uuid(30)}', '${uuid(4)}', '${uuid(3)}', 'bob', 'Good')`);
    for (const id of ["ann", "dee"]) await run(`insert into club_profile_feedback_votes (feedback_id, user_id) values ('${uuid(30)}', '${id}')`);

    const counts = async () =>
      Promise.all(
        (
          [
            ["club_post_upvotes", "post_id"],
            ["club_profile_upvotes", "profile_id"],
            ["club_comment_upvotes", "comment_id"],
            ["club_profile_feedback_votes", "feedback_id"],
          ] as const
        ).map(([table, target]) => rows(`select ${target} as target, count(*)::int as n from ${table} group by 1 order by 1`)),
      );
    const before = await counts();
    await applyMigration(client, TAG);
    expect(await counts()).toEqual(before);

    const votes = await rows<{ user_id: string; voter: string | null; same_account: boolean }>(`select user_id, voter_profile_id as voter, same_account from club_post_upvotes where post_id = '${uuid(10)}' order by user_id`);
    expect(votes).toEqual([
      // Her visible profile, not the older hidden one.
      { user_id: "ann", voter: uuid(2), same_account: false },
      { user_id: "bob", voter: uuid(3), same_account: false },
      // Bob's workspace voted already: still counted, as the account.
      { user_id: "cid", voter: null, same_account: false },
      { user_id: "dee", voter: null, same_account: false },
    ]);
    expect(await rows(`select user_id, same_account from club_post_upvotes where post_id = '${uuid(11)}' order by user_id`)).toEqual([
      { user_id: "ann", same_account: true },
      { user_id: "eve", same_account: false },
    ]);
    expect(await rows(`select voter_user_id as id, voter_profile_id as voter from club_profile_upvotes where voter_profile_id is not null order by 1`)).toEqual([
      { id: "ann", voter: uuid(2) },
      // Bob and Cid share the one profile: one of their two votes is its.
      expect.objectContaining({ voter: uuid(3) }),
    ]);
    expect(await rows(`select user_id, voter_profile_id as voter from club_comment_upvotes order by 1`)).toEqual([
      { user_id: "ann", voter: uuid(2) },
      { user_id: "bob", voter: uuid(3) },
      { user_id: "dee", voter: null },
    ]);

    // The code from before: one vote as the account still counts once.
    const old = `insert into club_post_upvotes (post_id, user_id) values ('${uuid(11)}', 'dee') on conflict do nothing`;
    await run(old);
    await run(old);
    expect(await rows(`select count(*)::int as n from club_post_upvotes where post_id = '${uuid(11)}' and user_id = 'dee'`)).toEqual([{ n: 1 }]);
  });
});
