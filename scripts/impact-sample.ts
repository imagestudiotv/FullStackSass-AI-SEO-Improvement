/**
 * Puts the design's HORA report into a LOCAL test database, marked as sample
 * data (docs/impact.md "Sample project"), to look at the Impact pages:
 *
 *   node --experimental-strip-types scripts/impact-sample.ts [workspace id]
 *
 * Without a workspace id: the oldest workspace. Run it again and the sample
 * is written anew. It refuses every database that is not on this computer:
 * its social figures are made up.
 *
 * IMPACT_SAMPLE_DATABASE_URL: the local database (default: the port and name
 * below). DATABASE_URL is not read, so it cannot point somewhere else by
 * accident.
 */
import postgres from "postgres";

import { HORA_HISTORY, HORA_ROWS, HORA_SAMPLE } from "../src/lib/impact/hora-sample.ts";

const address = new URL(process.env.IMPACT_SAMPLE_DATABASE_URL ?? "postgres://postgres:local@127.0.0.1:55439/repget_local");
if (!["127.0.0.1", "localhost", "[::1]"].includes(address.hostname)) {
  console.error(`Refused: ${address.hostname} is not this computer. The sample is for local test databases only.`);
  process.exit(1);
}

const sql = postgres(address.href, { max: 1, onnotice: () => {} });
try {
  const [workspace] = process.argv[2] ? await sql`select id from organization where id = ${process.argv[2]}` : await sql`select id from organization order by created_at limit 1`;
  if (!workspace) throw new Error("No such workspace in the local database");
  await sql.begin(async (tx) => {
    await tx`delete from impact_projects where slug = ${HORA_SAMPLE.slug} and is_sample`;
    const [project] = await tx`
      insert into impact_projects (organization_id, name, subtitle, prepared_by, slug, cover_url, network_topic, period_start, period_end, report_reference, visibility, published_at, is_sample)
      values (${workspace.id}, ${HORA_SAMPLE.name}, ${HORA_SAMPLE.subtitle}, ${HORA_SAMPLE.preparedBy}, ${HORA_SAMPLE.slug}, ${HORA_SAMPLE.cover}, ${HORA_SAMPLE.topic}, ${HORA_SAMPLE.periodStart}, ${HORA_SAMPLE.periodEnd}, ${HORA_SAMPLE.reference}, 'public', now(), true)
      returning id`;
    const ids = new Map<string, string>();
    for (const [index, row] of HORA_ROWS.entries()) {
      const [views, likes, comments, shares, saves] = row.counts;
      const original = row.original ? (ids.get(row.original) ?? null) : null;
      // One second apart: a report lists its publications in the order they were added.
      const [added] = await tx`
        insert into impact_publications (project_id, channel, relationship, publisher, title, url, original_id, views, likes, comments, shares, saves, recorded_on, in_public_report, direct_credit, summary, language, created_at)
        values (${project.id}, ${row.channel}, ${row.relationship}, ${row.publisher}, ${row.title}, ${row.url ?? null}, ${original}, ${views}, ${likes}, ${comments}, ${shares}, ${saves}, ${HORA_SAMPLE.recordedOn}, true, ${row.credit ?? false}, ${row.summary ?? null}, ${row.language ?? null}, now() - interval '1 hour' + ${index} * interval '1 second')
        returning id`;
      ids.set(row.title, added.id);
    }
    const social = HORA_ROWS.filter((row) => row.channel !== "article");
    const sum = (metric: number) => social.reduce((total, row) => total + (metric === 3 && row.relationship === "repost" ? 0 : (row.counts[metric] ?? 0)), 0);
    for (const [day, views] of HORA_HISTORY) {
      const last = day === HORA_HISTORY[HORA_HISTORY.length - 1][0];
      // Only the last day has every total; the curve before it is the design's.
      await tx`
        insert into impact_snapshots (project_id, day, views, likes, comments, shares, saves, posts, articles)
        values (${project.id}, ${day}, ${views}, ${last ? sum(1) : null}, ${last ? sum(2) : null}, ${last ? sum(3) : null}, ${last ? sum(4) : null}, ${social.length}, ${HORA_ROWS.length - social.length})`;
    }
  });
  console.log(`Sample project written: /impact/${HORA_SAMPLE.slug} (${HORA_ROWS.length} publications, ${HORA_HISTORY.length} days)`);
} finally {
  await sql.end();
}
