import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { applyMigration, createTestDb } from "@/test/db";

/**
 * Migration website_project_workspace on projects that existed before it:
 * each keeps its status and gets the stage that status means, a name, a
 * domain, and its history as conversation entries; "We fix the errors for
 * you" stops being sold and Website improvements is offered instead.
 */

const journal = JSON.parse(readFileSync(path.resolve(__dirname, "../../../drizzle/meta/_journal.json"), "utf8")) as { entries: { tag: string }[] };
const tags = journal.entries.map((entry) => entry.tag);
const target = tags.find((tag) => tag.endsWith("_website_project_workspace"))!;
const before = tags[tags.indexOf(target) - 1];

describe("website_project_workspace on existing rows", () => {
  it("backfills stages, names, domains and the conversation, and swaps the add-on", async () => {
    expect(target).toBeTruthy();
    const { client } = await createTestDb({ through: before });
    await client.exec(`
      insert into organization (id, name, slug, created_at) values ('org_old', 'Old Bakery', 'org_old', now());
      insert into addons (slug, name, price_cents, currency, credits_granted, credit_price, kind, sort_order, is_active)
        values ('audit_fix', 'We fix the errors for you', 14900, 'eur', 0, 190, 'quote', 20, true);
      insert into website_projects (id, organization_id, kind, status, request_key, brief, existing_url, requirements, contact_name, contact_email, scope, credit_cost, quoted_at, credits_paid, paid_at, delivery_note, fulfilled_at, decline_reason, declined_at, created_at, updated_at) values
        ('00000000-0000-4000-8000-000000000001', 'org_old', 'new', 'quote_requested', 'k1', 'A bakery site with a menu.', null, 'Two languages', 'Ana', 'ana@example.com', null, null, null, null, null, null, null, null, null, now() - interval '9 days', now() - interval '9 days'),
        ('00000000-0000-4000-8000-000000000002', 'org_old', 'redesign', 'quoted', 'k2', 'Redesign our shop.', 'https://www.shop.example/', null, 'Ana', 'ana@example.com', 'Five pages.', 900, now() - interval '8 days', null, null, null, null, null, null, now() - interval '9 days', now() - interval '8 days'),
        ('00000000-0000-4000-8000-000000000003', 'org_old', 'new', 'paid', 'k3', 'A portfolio site please.', null, null, 'Ana', 'ana@example.com', 'Portfolio.', 500, now() - interval '7 days', 500, now() - interval '6 days', null, null, null, null, now() - interval '9 days', now() - interval '6 days'),
        ('00000000-0000-4000-8000-000000000004', 'org_old', 'new', 'fulfilled', 'k4', 'A landing page for a launch.', null, null, 'Ana', 'ana@example.com', 'One page.', 300, now() - interval '7 days', 300, now() - interval '6 days', 'Live at launch.example', now() - interval '2 days', null, null, now() - interval '9 days', now() - interval '2 days'),
        ('00000000-0000-4000-8000-000000000005', 'org_old', 'redesign', 'declined', 'k5', 'Redesign a casino site.', 'casino.example', null, 'Ana', 'ana@example.com', null, null, null, null, null, null, null, 'Not something we build.', now() - interval '1 day', now() - interval '9 days', now() - interval '1 day');
    `);
    await applyMigration(client, target);

    const projects = await client.query<{ id: string; stage: number; status: string; name: string; domain: string | null; team_read_at: Date | null; last_message_at: Date }>(
      "select id, stage, status, name, domain, team_read_at, last_message_at from website_projects order by id",
    );
    expect(projects.rows.map((row) => [row.status, row.stage])).toEqual([
      ["quote_requested", 0],
      ["quoted", 1],
      ["paid", 2],
      ["fulfilled", 5],
      ["declined", 0],
    ]);
    expect(projects.rows.every((row) => row.name === "Old Bakery")).toBe(true);
    expect(projects.rows[1].domain).toBe("shop.example");
    // Nothing old shows up as unread for the team.
    expect(projects.rows.every((row) => row.team_read_at !== null)).toBe(true);

    const messages = await client.query<{ project_id: string; author: string; kind: string; status: string | null; credits: number | null; body: string | null; details: string | null; stage: number | null }>(
      "select project_id, author, kind, status, credits, body, details, stage from website_project_messages order by project_id, created_at, kind",
    );
    const of = (n: number) => messages.rows.filter((row) => row.project_id.endsWith(String(n)));
    expect(of(1).map((row) => [row.author, row.kind])).toEqual([["client", "text"]]);
    expect(of(1)[0].body).toBe("A bakery site with a menu.\n\nTwo languages");
    expect(of(2).map((row) => [row.kind, row.status, row.credits])).toEqual([
      ["text", null, null],
      ["quote", "open", 900],
    ]);
    expect(of(3).map((row) => [row.kind, row.status])).toEqual([
      ["text", null],
      ["quote", "paid"],
      ["progress", null],
    ]);
    expect(of(4).map((row) => row.kind)).toEqual(["text", "quote", "progress", "handover"]);
    expect(of(4)[3]).toMatchObject({ author: "team", stage: 5, details: "Live at launch.example" });
    expect(of(5).map((row) => [row.author, row.kind, row.body])).toEqual([
      ["client", "text", "Redesign a casino site."],
      ["team", "text", "Not something we build."],
    ]);

    const addons = await client.query<{ slug: string; is_active: boolean; kind: string }>(
      "select slug, is_active, kind from addons where slug in ('audit_fix', 'website_improvements', 'website_new', 'website_redesign') order by slug",
    );
    expect(addons.rows).toEqual([
      { slug: "audit_fix", is_active: false, kind: "quote" },
      { slug: "website_improvements", is_active: true, kind: "quote" },
      { slug: "website_new", is_active: true, kind: "quote" },
      { slug: "website_redesign", is_active: true, kind: "quote" },
    ]);

    // The new rules hold from now on.
    await expect(client.exec("update website_projects set stage = 3 where id = '00000000-0000-4000-8000-000000000002'")).rejects.toThrow();
    await expect(client.exec("update website_projects set stage = 5 where id = '00000000-0000-4000-8000-000000000003'")).rejects.toThrow();
    await expect(client.exec("update website_projects set kind = 'shop' where id = '00000000-0000-4000-8000-000000000003'")).rejects.toThrow();
  });
});
