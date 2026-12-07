import { AsyncLocalStorage } from "node:async_hooks";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createPostgresTestDb, testPostgresUrl } from "@/test/postgres";

/**
 * The recovery after delivery (docs/specs/article-delivery/issues/
 * 01-saved-article-not-marked-failed.md), on REAL Postgres with each party on
 * its own connection: PGlite has one, so it can only run them in turn.
 *
 * "Delivered" here is the article's sense: written, saved, its allowance used
 * - not the publishing sense, delivered to the CMS.
 *
 * Overlap is made deterministic, not hoped for: a test trigger makes the
 * first party wait on an advisory lock the test holds, and the test releases
 * it only once Postgres shows the second party waiting too. Notices are the
 * real notifications table, written by the real helpers; a notice that cannot
 * be written is a real failed insert.
 */

const route = vi.hoisted(() => ({ store: null as unknown as AsyncLocalStorage<unknown>, fallback: null as unknown }));
vi.mock("@/lib/db", async () => {
  const { AsyncLocalStorage: Als } = await import("node:async_hooks");
  route.store = new Als();
  return { db: new Proxy({}, { get: (_t, p) => Reflect.get((route.store.getStore() ?? route.fallback) as object, p) }) };
});
const queue = vi.hoisted(() => ({
  send: vi.fn(async () => ({ ids: [] })),
  createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })),
}));
vi.mock("@/inngest/client", () => ({ inngest: queue }));

import { generateArticle } from "@/inngest/functions/generate-article";
import { reviewHashSql } from "@/lib/articles/review";
import { articles, articleVersions, calendarItems } from "@/lib/db/schema";
import type { TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

const job = generateArticle as unknown as { config: { onFailure: (ctx: unknown) => Promise<void> } };
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const available = Boolean(testPostgresUrl());

const PUBLISH = "Publishing could not be requested: the queue is down";
const READY = "The article-ready notice could not be sent: the notification could not be written";
const TOLD = `${PUBLISH} (customer told)`;
const SENT_AGAIN = `Sent again after: ${READY}`;
const GATE = 424242;

describe.skipIf(!available)("recovery after delivery, on real Postgres", () => {
  type Db = typeof import("@/lib/db").db;
  let dbs: Db[];
  let raw: ReturnType<typeof import("@/vendor/postgres").default>;
  let dispose: () => Promise<void>;
  const on = <T>(i: number, fn: () => Promise<T>) => (route.store as AsyncLocalStorage<unknown>).run(dbs[i], fn);

  beforeAll(async () => {
    const created = await createPostgresTestDb(3);
    dbs = created.dbs as unknown as Db[];
    raw = created.sql as never;
    dispose = created.dispose;
    route.fallback = dbs[0];
    // Every change to an article's stored error, in order: a completed mark must never go back to pending.
    await raw.unsafe(`create table test_error_changes (article_id uuid, old_error text, new_error text, seq bigserial)`);
    await raw.unsafe(`create function test_error_change() returns trigger language plpgsql as $$
      begin insert into test_error_changes (article_id, old_error, new_error) values (new.id, old.error, new.error); return new; end $$`);
    await raw.unsafe(`create trigger test_error_change after update on articles for each row
      when (old.error is distinct from new.error) execute function test_error_change()`);
    // The gate: a statement that reaches it waits until the test lets go of GATE.
    await raw.unsafe(`create function test_gate() returns trigger language plpgsql as $$
      begin perform pg_advisory_xact_lock(${GATE}); return new; end $$`);
  }, 180_000);
  afterAll(async () => {
    await dispose?.();
  }, 180_000);

  /** The revision the article holds now, as a dispatch records the revision it sends. */
  const currentRevision = (articleId: string) => sql`(select ${reviewHashSql} from ${articles} where ${articles.id} = ${articleId})`;

  /**
   * A saved draft (save-article's state: its version written, no error) and the event of the run that saved it.
   * As save-article writes it: its version marked with the run (its job id) and the revision it saved. 
   * `marked: false`: saved by an earlier build, which did not mark it. `rewrite`: admitted as requeueArticle admits
   * the rewrite of a delivered article, with its rewrite allowance only (used at its first paid call, long before
   * the save); the monthly slot was used by the run that first delivered the article.
   */
  async function savedDraft({ marked = true, rewrite = false }: { marked?: boolean; rewrite?: boolean } = {}) {
    const seeded = (await seedWebsite({ db: dbs[0] } as unknown as TestDb, { articleLimit: 4 })) as { orgId: string; websiteId: string };
    const [item] = await dbs[0].insert(calendarItems).values({ websiteId: seeded.websiteId, title: "Topic", status: "planned" }).returning({ id: calendarItems.id });
    const [article] = await dbs[0]
      .insert(articles)
      .values({ websiteId: seeded.websiteId, calendarItemId: item.id, title: "Saved one", status: "draft", bodyHtml: "<p>Saved.</p>" })
      .returning({ id: articles.id });
    // The run: its event at T, its save at T+30s, where save-article writes the version and consumes the article slot.
    const requestedAt = Date.now() - 600_000;
    const savedAt = new Date(requestedAt + 30_000);
    const at = (seconds: number) => new Date(requestedAt + seconds * 1_000);
    await dbs[0].insert(articleVersions).values({ articleId: article.id, bodyHtml: "<p>Saved.</p>", createdAt: savedAt });
    const firstDelivered = rewrite ? new Date(requestedAt - 86_400_000) : savedAt;
    const [slot] = await raw<{ id: string }[]>`
      insert into spend_reservations (key, operation, organization_id, website_id, state, limit_value, spend_outcome, consumed_at, subject_id)
      values (${`articles:${seeded.websiteId}`}, 'article', ${seeded.orgId}, ${seeded.websiteId}, 'consumed', 4, 'delivered',
              ${firstDelivered.toISOString()}::timestamp, ${article.id})
      returning id`;
    const reservation = rewrite ? await rewriteAllowance(seeded.orgId, seeded.websiteId, at(5)) : { id: slot.id, key: `articles:${seeded.websiteId}` };
    const event = {
      id: `evt-${article.id}`,
      ts: requestedAt,
      data: { articleId: article.id, organizationId: seeded.orgId, websiteId: seeded.websiteId, reservations: [reservation] },
    };
    if (marked) await markSave(0, article.id, `article-generate:${reservation.id}`);
    return { ...seeded, articleId: article.id, event, savedAt, at };
  }

  /** A rewrite's own allowance (article-rewrite:<websiteId>), used up at its first paid call. */
  async function rewriteAllowance(orgId: string, websiteId: string, usedAt: Date) {
    const key = `article-rewrite:${websiteId}`;
    const [row] = await raw<{ id: string }[]>`
      insert into spend_reservations (key, operation, organization_id, website_id, state, limit_value, spend_outcome, consumed_at)
      values (${key}, 'article.rewrite', ${orgId}, ${websiteId}, 'consumed', 10, 'paid', ${usedAt.toISOString()}::timestamp)
      returning id`;
    return { id: row.id, key };
  }

  /** save-article's mark on the latest version: the run that saved it, and the revision it saved. */
  const markSave = (i: number, articleId: string, run: string) =>
    dbs[i].execute(sql`update article_versions set generation_run = ${run}, revision_hash = ${currentRevision(articleId)}
      where id = (select id from article_versions where article_id = ${articleId} order by created_at desc limit 1)`);

  /**
   * A newer run (a rewrite) saves the article, as save-article does: new text, a draft, no error, its version
   * marked. Inside `within` when given, before it commits. Returns that run's event.
   */
  async function newerRunSaves(i: number, saved: { articleId: string; orgId: string; websiteId: string }, within?: () => Promise<void>) {
    const reservation = await rewriteAllowance(saved.orgId, saved.websiteId, new Date());
    await dbs[i].transaction(async (tx) => {
      await tx.execute(sql`update articles set body_html = '<p>Rewritten.</p>', status = 'draft', error = null where id = ${saved.articleId}`);
      await tx.execute(sql`insert into article_versions (article_id, body_html, generation_run, revision_hash)
        values (${saved.articleId}, '<p>Rewritten.</p>', ${`article-generate:${reservation.id}`}, ${currentRevision(saved.articleId)})`);
      await within?.();
    });
    return {
      id: `evt-b-${saved.articleId}`,
      ts: Date.now(),
      data: { articleId: saved.articleId, organizationId: saved.orgId, websiteId: saved.websiteId, reservations: [reservation] },
    };
  }

  /** Inngest's failure handler for that run, as one attempt of it. */
  const recover = (event: object, message: string) =>
    job.config.onFailure({ event: { data: { event } }, error: new Error(message), logger });

  /**
   * A publication, in the publish job's order (publish-article.ts): the dispatch settled as sent with its
   * history entry (settleDispatch), then, separately, the article: published (or, sent as a WordPress
   * draft, still a draft with its address), its error cleared.
   */
  async function dispatchSent(i: number, articleId: string, websiteId: string, claimedAt: Date, remoteStatus = "publish", revision?: string) {
    await dbs[i].transaction(async (tx) => {
      const [{ id }] = (await tx.execute(sql`
        insert into publication_dispatches (article_id, website_id, channel, trigger, revision_hash, requested_status, status, remote_status, claimed_at, completed_at)
        values (${articleId}, ${websiteId}, 'direct', 'manual', ${revision ?? currentRevision(articleId)}, ${remoteStatus}, 'sent', ${remoteStatus},
                ${claimedAt.toISOString()}::timestamp, ${claimedAt.toISOString()}::timestamp)
        returning id`)) as unknown as [{ id: string }];
      await tx.execute(sql`insert into publish_logs (article_id, status, remote_status, dispatch_id) values (${articleId}, 'published', ${remoteStatus}, ${id})`);
    });
  }
  const articlePublished = (i: number, articleId: string, live = true) =>
    dbs[i].execute(sql`update articles set status = ${live ? "published" : "draft"}, published_url = 'https://example.test/a', error = null where id = ${articleId}`);
  async function publish(i: number, articleId: string, websiteId: string, claimedAt: Date, revision?: string) {
    await dispatchSent(i, articleId, websiteId, claimedAt, "publish", revision);
    await articlePublished(i, articleId);
  }

  const stateOf = async (articleId: string) =>
    (await raw<{ status: string; error: string | null }[]>`select status, error from articles where id = ${articleId}`)[0];
  const historyOf = async (articleId: string) =>
    (await raw<{ status: string }[]>`select status from publish_logs where article_id = ${articleId} order by status`).map((r) => r.status);
  const noticesOf = async (orgId: string) =>
    (await raw<{ title: string }[]>`select title from notifications where organization_id = ${orgId} order by created_at`).map((r) => r.title);
  const markRegressions = async (articleId: string) =>
    (await raw<{ n: number }[]>`select count(*)::int as n from test_error_changes
      where article_id = ${articleId} and (old_error like '% (customer told)' or old_error like 'Sent again after: %')
        and new_error is not null and new_error not like '% (customer told)' and new_error not like 'Sent again after: %'`)[0].n;

  /** Exactly what the ticket gives as the query for an exhausted recovery. */
  const exhausted = async () =>
    (await raw<{ id: string }[]>`select id from articles
      where (error like 'Publishing could not be requested: %' and error not like '% (customer told)')
         or error like 'The article-ready notice could not be sent: %'`).map((r) => r.id);

  async function waitUntil(what: string, done: () => Promise<boolean>) {
    for (let i = 0; i < 400; i += 1) {
      if (await done()) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error(`timed out waiting until ${what}`);
  }
  const waitingOnLocks = async () =>
    (await raw<{ n: number }[]>`select count(*)::int as n from pg_stat_activity
      where datname = current_database() and wait_event_type = 'Lock'`)[0].n;

  /** Runs `body` with a gate on `trigger` (a CREATE TRIGGER tail): held at the start, released by `open`. */
  async function gated<T>(trigger: string, body: (open: () => Promise<void>) => Promise<T>) {
    await raw`select pg_advisory_lock(${GATE})`;
    await raw.unsafe(`create trigger test_gate ${trigger} execute function test_gate()`);
    let opened = false;
    const open = async () => {
      if (opened) return;
      opened = true;
      await raw`select pg_advisory_unlock(${GATE})`;
    };
    try {
      return await body(open);
    } finally {
      await open();
      await raw.unsafe(`drop trigger test_gate on ${trigger.match(/ on (\w+)/)![1]}`);
    }
  }

  it("two publishing recoveries at once: one history entry, one notice, recorded once", async () => {
    const { articleId, orgId, event } = await savedDraft();
    await gated("before insert on publish_logs for each row", async (open) => {
      const first = on(0, () => recover(event, PUBLISH));
      await waitUntil("the first recovery waits at its history entry", async () => (await waitingOnLocks()) >= 1);
      const second = on(1, () => recover(event, PUBLISH));
      await waitUntil("the second recovery waits too", async () => (await waitingOnLocks()) >= 2);
      await open();
      await Promise.all([first, second]);
    });

    expect(await historyOf(articleId)).toEqual(["failed"]);
    expect(await noticesOf(orgId)).toEqual(["An article could not be published"]);
    expect(await stateOf(articleId)).toEqual({ status: "draft", error: TOLD });
    expect(await markRegressions(articleId)).toBe(0);
  }, 60_000);

  it("a second ready-notice recovery reaching the article while the first records it: one notice; the completed mark is never set back to pending", async () => {
    const { articleId, orgId, event } = await savedDraft();
    // The first recovery stops as it records the failure (null -> pending); the second arrives meanwhile.
    await gated("before update on articles for each row when (old.error is null and new.error is not null)", async (open) => {
      const first = on(0, () => recover(event, READY));
      await waitUntil("the first recovery waits as it records", async () => (await waitingOnLocks()) >= 1);
      const second = on(1, () => recover(event, READY));
      await waitUntil("the second recovery waits too", async () => (await waitingOnLocks()) >= 2);
      await open();
      await Promise.all([first, second]);
    });

    expect(await noticesOf(orgId)).toEqual(['"Saved one" is ready to review']);
    expect(await stateOf(articleId)).toEqual({ status: "draft", error: SENT_AGAIN });
    expect(await markRegressions(articleId)).toBe(0);
  }, 60_000);

  it("published while the recovery is being processed: the article ends published, nothing says it is not, and a later recovery adds nothing", async () => {
    const { articleId, orgId, websiteId, event, savedAt } = await savedDraft();
    await gated("before insert on notifications for each row", async (open) => {
      const recovery = on(0, () => recover(event, PUBLISH));
      await waitUntil("the recovery waits at its notice", async () => (await waitingOnLocks()) >= 1);
      // The dispatch settles as sent: rows that only reference the article are not held up by the recovery.
      let settled = false;
      const settling = on(2, () => dispatchSent(2, articleId, websiteId, new Date(savedAt.getTime() + 1_000))).then(() => {
        settled = true;
      });
      await waitUntil("the dispatch settles or waits", async () => settled || (await waitingOnLocks()) >= 2);
      expect(settled).toBe(true);
      await settling;
      // Then the publish job writes the article: that waits until the recovery is done with it.
      let written = false;
      const publication = on(2, () => articlePublished(2, articleId)).then(() => {
        written = true;
      });
      await waitUntil("the article write waits or is done", async () => written || (await waitingOnLocks()) >= 2);
      expect(written).toBe(false);
      await open();
      await Promise.all([recovery, publication]);
    });
    expect(await stateOf(articleId)).toEqual({ status: "published", error: null });

    // Inngest's retry, or a person re-running it: the publication is this run's article, so there is nothing to say.
    await on(0, () => recover(event, PUBLISH));
    expect(await stateOf(articleId)).toEqual({ status: "published", error: null });
    expect(await historyOf(articleId)).toEqual(["failed", "published"]);
    expect(await noticesOf(orgId)).toEqual(["An article could not be published"]);
  }, 60_000);

  it("published before the recovery ran: it records nothing and tells no one", async () => {
    const { articleId, orgId, websiteId, event, savedAt } = await savedDraft();
    await publish(0, articleId, websiteId, new Date(savedAt.getTime() + 1_000));

    await on(0, () => recover(event, PUBLISH));
    await on(1, () => recover(event, PUBLISH));

    expect(await stateOf(articleId)).toEqual({ status: "published", error: null });
    expect(await historyOf(articleId)).toEqual(["published"]);
    expect(await noticesOf(orgId)).toEqual([]);
  }, 60_000);

  it("only an EARLIER version was published (before this run saved): the failure is still recorded and told", async () => {
    const { articleId, orgId, websiteId, event, savedAt } = await savedDraft();
    // Published before the rewrite; the rewrite saved its draft after (as a rewrite sets the article back to draft).
    await publish(0, articleId, websiteId, new Date(savedAt.getTime() - 20_000), "the earlier text");
    await raw`update articles set status = 'draft', error = null where id = ${articleId}`;

    await on(0, () => recover(event, PUBLISH));

    expect(await stateOf(articleId)).toEqual({ status: "draft", error: TOLD });
    expect(await historyOf(articleId)).toEqual(["failed", "published"]);
    expect(await noticesOf(orgId)).toEqual(["An article could not be published"]);
  }, 60_000);

  it("an unrelated error written after the save is kept, and nothing is added over it", async () => {
    const { articleId, orgId, event } = await savedDraft();
    const later = "The plugin refused the post: the site is in maintenance mode";
    await raw`update articles set error = ${later} where id = ${articleId}`;

    await on(0, () => recover(event, PUBLISH));

    expect(await stateOf(articleId)).toEqual({ status: "draft", error: later });
    expect(await historyOf(articleId)).toEqual([]);
    expect(await noticesOf(orgId)).toEqual([]);
  }, 60_000);

  describe("which publication is this run's: it went out after this run saved its article", () => {
    it("a rewrite (its rewrite allowance only): a snapshot kept while it was being written, and the earlier text sent after it, before the save: not this run's; still told", async () => {
      const { articleId, orgId, websiteId, event, at } = await savedDraft({ rewrite: true });
      // The publish job's link repair (lib/articles/internal-links.ts) keeps a snapshot of the body it changes: here, during the rewrite.
      await dbs[0].insert(articleVersions).values({ articleId, bodyHtml: "<p>Before the rewrite.</p>", createdAt: at(10) });
      await dispatchSent(0, articleId, websiteId, at(20), "publish", "the earlier text"); // sent before the save at 30s

      await on(0, () => recover(event, PUBLISH));

      expect(await stateOf(articleId)).toEqual({ status: "draft", error: TOLD });
      expect(await noticesOf(orgId)).toEqual(["An article could not be published"]);
    }, 60_000);

    it("sent to WordPress as a draft after the save, then edited: this run's article went out; nothing said, the record cleared", async () => {
      const { articleId, orgId, websiteId, event, at } = await savedDraft();
      await dispatchSent(0, articleId, websiteId, at(40), "draft");
      await articlePublished(0, articleId, false); // a WordPress draft: still a draft here, with its address
      // An edit: the text it replaces kept as a version, the article changed.
      await dbs[0].insert(articleVersions).values({ articleId, bodyHtml: "<p>Saved.</p>", createdAt: at(50) });
      await raw`update articles set body_html = '<p>Edited.</p>' where id = ${articleId}`;
      await raw`update articles set error = ${PUBLISH} where id = ${articleId}`; // a record left pending by an earlier attempt

      await on(0, () => recover(event, PUBLISH));

      expect(await stateOf(articleId)).toEqual({ status: "draft", error: null });
      expect(await noticesOf(orgId)).toEqual([]);
    }, 60_000);

    it("edited after the save, and the EDIT sent: a later revision of this run's article went out; nothing said", async () => {
      const { articleId, orgId, websiteId, event, at } = await savedDraft({ rewrite: true });
      await dbs[0].insert(articleVersions).values({ articleId, bodyHtml: "<p>Saved.</p>", createdAt: at(50) });
      await raw`update articles set body_html = '<p>Edited.</p>' where id = ${articleId}`;
      await dispatchSent(0, articleId, websiteId, at(60), "draft");

      await on(0, () => recover(event, PUBLISH));

      expect(await stateOf(articleId)).toEqual({ status: "draft", error: null });
      expect(await noticesOf(orgId)).toEqual([]);
    }, 60_000);

    it("an event without reservations (an older build's), its save unmarked: the first version after the event is the save", async () => {
      const { articleId, orgId, websiteId, event, at } = await savedDraft({ marked: false });
      const older = { ...event, data: { ...event.data, reservations: undefined } };
      await dispatchSent(0, articleId, websiteId, at(40), "draft");
      await dbs[0].insert(articleVersions).values({ articleId, bodyHtml: "<p>Edited.</p>", createdAt: at(50) });

      await on(0, () => recover(older, PUBLISH));

      expect(await stateOf(articleId)).toEqual({ status: "draft", error: null });
      expect(await noticesOf(orgId)).toEqual([]);
    }, 60_000);

    it("a run in flight at the deploy, saved by the earlier build (unmarked): its slot's use is the save, as before", async () => {
      const { articleId, orgId, websiteId, event, at } = await savedDraft({ marked: false });
      await dispatchSent(0, articleId, websiteId, at(20), "publish", "the earlier text"); // before its save at 30s
      await on(0, () => recover(event, PUBLISH));
      expect(await stateOf(articleId)).toEqual({ status: "draft", error: TOLD });

      await dispatchSent(0, articleId, websiteId, at(40), "draft"); // after it
      await raw`update articles set error = ${PUBLISH} where id = ${articleId}`;
      await on(0, () => recover(event, PUBLISH));
      expect(await stateOf(articleId)).toEqual({ status: "draft", error: null });
      expect(await noticesOf(orgId)).toEqual(["An article could not be published"]);
    }, 60_000);
  });

  describe("each run's recovery is its own", () => {
    it("an earlier run's recovery, run late after a newer run saved: it leaves the newer run's article, record and history alone", async () => {
      const saved = await savedDraft();
      await newerRunSaves(1, saved);
      await raw`update articles set error = ${READY} where id = ${saved.articleId}`; // the newer run's own pending record

      await on(0, () => recover(saved.event, PUBLISH));
      await on(0, () => recover(saved.event, READY));

      expect(await stateOf(saved.articleId)).toEqual({ status: "draft", error: READY });
      expect(await historyOf(saved.articleId)).toEqual([]);
      expect(await noticesOf(saved.orgId)).toEqual([]);
    }, 60_000);

    it("an earlier run's recovery reaching the article while a newer run is saving it: it waits for the save, then leaves it alone", async () => {
      const saved = await savedDraft();
      let release!: () => void;
      const held = new Promise<void>((resolve) => (release = resolve));
      let recovery: Promise<void> | undefined;
      const saving = newerRunSaves(1, saved, async () => {
        recovery = on(0, () => recover(saved.event, PUBLISH));
        await waitUntil("the recovery waits for the saving run's row lock", async () => (await waitingOnLocks()) >= 1);
        release();
      });
      await held;
      await saving;
      await recovery;

      expect(await stateOf(saved.articleId)).toEqual({ status: "draft", error: null });
      expect(await historyOf(saved.articleId)).toEqual([]);
      expect(await noticesOf(saved.orgId)).toEqual([]);
    }, 60_000);

    it("a save by the earlier build, then a newer run's marked save: the earlier run's recovery leaves it alone", async () => {
      const saved = await savedDraft({ marked: false });
      await newerRunSaves(1, saved);

      await on(0, () => recover(saved.event, PUBLISH));

      expect(await stateOf(saved.articleId)).toEqual({ status: "draft", error: null });
      expect(await historyOf(saved.articleId)).toEqual([]);
      expect(await noticesOf(saved.orgId)).toEqual([]);
    }, 60_000);

    it("two runs failing with exactly the same words: each has its own history entry and notice; neither is told twice", async () => {
      const saved = await savedDraft();
      await on(0, () => recover(saved.event, PUBLISH));
      const newer = await newerRunSaves(1, saved);

      await on(0, () => recover(newer, PUBLISH));
      await on(1, () => recover(newer, PUBLISH));
      await on(0, () => recover(saved.event, PUBLISH));

      expect(await stateOf(saved.articleId)).toEqual({ status: "draft", error: TOLD });
      expect(await historyOf(saved.articleId)).toEqual(["failed", "failed"]);
      expect(await noticesOf(saved.orgId)).toEqual(["An article could not be published", "An article could not be published"]);
    }, 60_000);
  });

  describe("a finished recovery whose record someone cleared since", () => {
    it("publication: told, then a person confirmed an uncertain send was not on the site (error cleared): a re-run tells no one again", async () => {
      const { articleId, orgId, websiteId, event, at } = await savedDraft();
      await on(0, () => recover(event, PUBLISH));
      expect(await stateOf(articleId)).toEqual({ status: "draft", error: TOLD });
      // lib/publishing/actions.ts: the uncertain send settled as failed, the article's error cleared.
      await raw`insert into publication_dispatches (article_id, website_id, channel, trigger, revision_hash, requested_status, status, claimed_at, completed_at, error)
        values (${articleId}, ${websiteId}, 'direct', 'manual', 'hash', 'publish', 'failed', ${at(60).toISOString()}::timestamp, ${at(60).toISOString()}::timestamp, 'Confirmed not on the site by a person')`;
      await raw`update articles set error = null where id = ${articleId}`;

      await on(0, () => recover(event, PUBLISH));

      expect(await stateOf(articleId)).toEqual({ status: "draft", error: null });
      expect(await historyOf(articleId)).toEqual(["failed"]);
      expect(await noticesOf(orgId)).toEqual(["An article could not be published"]);
    }, 60_000);

    it("ready notice: sent again, then the article was published (error cleared): a re-run sends nothing more", async () => {
      const { articleId, orgId, websiteId, event, at } = await savedDraft();
      await on(0, () => recover(event, READY));
      expect(await stateOf(articleId)).toEqual({ status: "draft", error: SENT_AGAIN });
      await publish(0, articleId, websiteId, at(60));

      await on(0, () => recover(event, READY));

      expect(await stateOf(articleId)).toEqual({ status: "published", error: null });
      expect(await noticesOf(orgId)).toEqual(['"Saved one" is ready to review']);
    }, 60_000);

    it("ready notice: publishing was attempted since the save (it failed, and said so): no \"ready to review\" now", async () => {
      const { articleId, orgId, websiteId, event, at } = await savedDraft();
      await dbs[0].execute(sql`insert into publication_dispatches (article_id, website_id, channel, trigger, revision_hash, requested_status, status, claimed_at, completed_at, error)
        values (${articleId}, ${websiteId}, 'direct', 'automatic', ${currentRevision(articleId)}, 'publish', 'failed', ${at(40).toISOString()}::timestamp, ${at(41).toISOString()}::timestamp, 'The site refused it')`);

      await on(0, () => recover(event, READY));

      expect(await stateOf(articleId)).toEqual({ status: "draft", error: null });
      expect(await noticesOf(orgId)).toEqual([]);
    }, 60_000);
  });

  describe("notifications down through both of Inngest's attempts (onFailure: retries { attempts: 1 })", () => {
    const down = (orgId: string) =>
      raw.unsafe(`alter table notifications add constraint test_down check (organization_id <> '${orgId}') not valid`);
    const up = () => raw.unsafe(`alter table notifications drop constraint test_down`);

    it("exhausted: recorded and in the history, no notice, found by the ticket's query; a later re-run tells once, and again adds nothing", async () => {
      const { articleId, orgId, event } = await savedDraft();
      await down(orgId);
      try {
        await expect(on(0, () => recover(event, PUBLISH))).rejects.toThrow(/could not be/);
        await expect(on(0, () => recover(event, PUBLISH))).rejects.toThrow(/could not be/);
      } finally {
        await up();
      }
      expect(await stateOf(articleId)).toEqual({ status: "draft", error: PUBLISH });
      expect(await historyOf(articleId)).toEqual(["failed"]);
      expect(await noticesOf(orgId)).toEqual([]);
      expect(await exhausted()).toContain(articleId);

      await on(0, () => recover(event, PUBLISH));
      await on(1, () => recover(event, PUBLISH));
      expect(await stateOf(articleId)).toEqual({ status: "draft", error: TOLD });
      expect(await historyOf(articleId)).toEqual(["failed"]);
      expect(await noticesOf(orgId)).toEqual(["An article could not be published"]);
      expect(await exhausted()).not.toContain(articleId);
    }, 60_000);

    it("exhausted, then the customer published: a later re-run leaves the published article alone", async () => {
      const { articleId, orgId, websiteId, event, savedAt } = await savedDraft();
      await down(orgId);
      try {
        await expect(on(0, () => recover(event, PUBLISH))).rejects.toThrow();
        await expect(on(0, () => recover(event, PUBLISH))).rejects.toThrow();
      } finally {
        await up();
      }
      await publish(0, articleId, websiteId, new Date(savedAt.getTime() + 120_000));

      await on(0, () => recover(event, PUBLISH));

      expect(await stateOf(articleId)).toEqual({ status: "published", error: null });
      expect(await historyOf(articleId)).toEqual(["failed", "published"]);
      expect(await noticesOf(orgId)).toEqual([]);
      expect(await exhausted()).not.toContain(articleId);
    }, 60_000);
  });
});
