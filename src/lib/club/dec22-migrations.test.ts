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

describe("migration 0137 (post tags)", () => {
  it("adds club_post_tags with RLS, one tag per post and business, gone with the post", async () => {
    const { client } = await createTestDb({ through: "0136_network_polls_open" });
    const run = (text: string) => client.exec(text);
    await applyMigration(client, "0137_network_post_tags");
    await run(`insert into "user" (id, name, email) values ('ann', 'Ann', 'ann@example.test')`);
    await run(`insert into club_profiles (id, handle, business_name, visibility) values ('${uuid(1)}', 'biz-1', 'Biz 1', 'visible'), ('${uuid(2)}', 'biz-2', 'Biz 2', 'visible')`);
    await run(`insert into club_posts (id, profile_id, user_id, body) values ('${uuid(10)}', '${uuid(1)}', 'ann', 'Hello')`);
    await run(`insert into club_post_tags (post_id, profile_id, tagged_by_profile_id) values ('${uuid(10)}', '${uuid(2)}', '${uuid(1)}')`);
    await expect(run(`insert into club_post_tags (post_id, profile_id) values ('${uuid(10)}', '${uuid(2)}')`)).rejects.toThrow();
    expect((await client.query<{ rls: boolean }>(`select relrowsecurity as rls from pg_class where relname = 'club_post_tags'`)).rows).toEqual([{ rls: true }]);
    await run(`delete from club_posts where id = '${uuid(10)}'`);
    expect((await client.query(`select count(*)::int as n from club_post_tags`)).rows).toEqual([{ n: 0 }]);
  });
});

describe("migration 0138 (photos and videos in the same post)", () => {
  it("keeps every stored item a photo and takes only photo or video", async () => {
    const { client } = await createTestDb({ through: "0137_network_post_tags" });
    const run = (text: string) => client.exec(text);
    await run(`insert into "user" (id, name, email) values ('ann', 'Ann', 'ann@example.test')`);
    await run(`insert into club_profiles (id, handle, business_name, visibility) values ('${uuid(1)}', 'biz-1', 'Biz 1', 'visible')`);
    await run(`insert into club_posts (id, profile_id, user_id, body) values ('${uuid(10)}', '${uuid(1)}', 'ann', 'Hello')`);
    await run(`insert into club_post_images (post_id, position, url) values ('${uuid(10)}', 0, 'https://cdn.example.test/a.webp')`);
    await applyMigration(client, "0138_network_mixed_media");
    expect((await client.query(`select kind from club_post_images`)).rows).toEqual([{ kind: "photo" }]);
    await run(`insert into club_post_images (post_id, position, url, kind) values ('${uuid(10)}', 1, 'https://cdn.example.test/b.mp4', 'video')`);
    await expect(run(`insert into club_post_images (post_id, position, url, kind) values ('${uuid(10)}', 2, 'https://cdn.example.test/c.gif', 'gif')`)).rejects.toThrow();
  });
});

describe("migration 0139 (the team profiles' automatic comments)", () => {
  it("adds club_team_comments with RLS, one row per post and slot and per post and team profile, gone with the post", async () => {
    const { client } = await createTestDb({ through: "0138_network_mixed_media" });
    const run = (text: string) => client.exec(text);
    await applyMigration(client, "0139_network_team_comments");
    await run(`insert into "user" (id, name, email) values ('ann', 'Ann', 'ann@example.test')`);
    await run(`insert into club_profiles (id, handle, business_name, visibility) values ('${uuid(1)}', 'biz-1', 'Biz 1', 'visible'), ('${uuid(2)}', 'team-1', 'Team 1', 'visible'), ('${uuid(3)}', 'team-2', 'Team 2', 'visible')`);
    await run(`insert into club_posts (id, profile_id, user_id, body) values ('${uuid(10)}', '${uuid(1)}', 'ann', 'Hello')`);
    await run(`insert into club_team_comments (post_id, slot, team_profile_id, due_at) values ('${uuid(10)}', 1, '${uuid(2)}', now())`);
    await expect(run(`insert into club_team_comments (post_id, slot, team_profile_id, due_at) values ('${uuid(10)}', 1, '${uuid(3)}', now())`)).rejects.toThrow();
    await expect(run(`insert into club_team_comments (post_id, slot, team_profile_id, due_at) values ('${uuid(10)}', 2, '${uuid(2)}', now())`)).rejects.toThrow();
    await expect(run(`insert into club_team_comments (post_id, slot, team_profile_id, due_at) values ('${uuid(10)}', 4, '${uuid(3)}', now())`)).rejects.toThrow();
    expect((await client.query<{ rls: boolean }>(`select relrowsecurity as rls from pg_class where relname = 'club_team_comments'`)).rows).toEqual([{ rls: true }]);
    await run(`delete from club_posts where id = '${uuid(10)}'`);
    expect((await client.query(`select count(*)::int as n from club_team_comments`)).rows).toEqual([{ n: 0 }]);
  });
});
