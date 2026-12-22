import { describe, expect, it } from "vitest";

import { applyMigration, createTestDb } from "@/test/db";

/**
 * The Network migrations of Daniel's 22 Dec 2026 ticket on rows written
 * before them. Plain SQL: the schema in the code is already the later one.
 */

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("migration 0136 (polls never close)", () => {
  it("clears every poll's end, and changes nothing when run again", async () => {
    const { client } = await createTestDb({ through: "0135_impact_import_once" });
    const run = (text: string) => client.exec(text);
    await run(`insert into "user" (id, name, email) values ('ann', 'Ann', 'ann@example.test')`);
    await run(`insert into club_profiles (id, handle, business_name, visibility) values ('${uuid(1)}', 'biz-1', 'Biz 1', 'visible')`);
    for (const n of [10, 11, 12]) await run(`insert into club_posts (id, profile_id, user_id, body, kind) values ('${uuid(n)}', '${uuid(1)}', 'ann', 'Which?', 'poll')`);
    await run(`insert into club_polls (post_id, options, ends_at) values ('${uuid(10)}', '["A","B"]', '2026-12-17 10:00'), ('${uuid(11)}', '["A","B"]', '2027-01-01 10:00'), ('${uuid(12)}', '["A","B"]', null)`);
    await run(`insert into club_poll_votes (post_id, profile_id, user_id, option_index) values ('${uuid(10)}', '${uuid(1)}', 'ann', 1)`);

    const ends = async () => (await client.query<{ post_id: string; ends_at: Date | null }>(`select post_id, ends_at from club_polls order by post_id`)).rows.map((row) => row.ends_at);
    await applyMigration(client, "0136_network_polls_open");
    expect(await ends()).toEqual([null, null, null]);
    await applyMigration(client, "0136_network_polls_open");
    expect(await ends()).toEqual([null, null, null]);
    // The votes and options stay.
    expect((await client.query(`select count(*)::int as n from club_poll_votes`)).rows).toEqual([{ n: 1 }]);
  });
});
