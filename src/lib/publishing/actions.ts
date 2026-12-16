"use server";

import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { queueJob, queueJobOutcome } from "@/inngest/send";
import { encryptSecret, maskSecret } from "@/lib/crypto";
import { db } from "@/lib/db";
import {
  articles,
  integrationKeys,
  integrations,
  publicationDispatches,
  publishLogs,
} from "@/lib/db/schema";
import { pluginUpdates, siteInfoPluginVersion } from "@/lib/plugin/protocol";
import { checkReleasable, deliveredSql, HELD_MESSAGE, liveOnSiteSql, ownerPublishedSql, PLUGIN_DRAFT_MESSAGE, PLUGIN_UPDATE_NEEDED, PREPARING_MESSAGE, sendableRevision, sendToTeam, twoStepArticles } from "@/lib/articles/review";
import {
  ProviderError,
  type Credentials,
} from "@/lib/publishing/provider";
import { getProvider, listProviders, providerInfo } from "@/lib/publishing/registry";
import {
  readStoredCredentials,
  type StoredCredentials,
} from "@/lib/publishing/credentials";
import {
  FIRST_ARTICLE_STATUS,
  pendingFirstArticle,
} from "@/lib/publishing/policy";
import type { IntegrationView, ProviderInfo } from "@/lib/publishing/shared";
import { triggerPluginSync } from "@/lib/plugin/sync";
import { carriesWithdrawnLink, HOLD_MESSAGES, IN_FLIGHT_TIMEOUT_MS, latestUncertain, reconcileUncertain } from "@/lib/publishing/dispatch";
import { isPublishingConnection } from "@/lib/publishing/kinds";
import { requireWebsite } from "@/lib/tenant";
import { requireEditor } from "@/lib/websites/require-editor";
import { normalizeWebsiteUrl, InvalidUrlError } from "@/lib/websites/url";
import { httpsRequiredError } from "@/lib/publishing/https";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Publishing integrations.
 *
 * Credentials are WRITE access to the customer's live site, so they are
 * encrypted before storage and NEVER returned to the client — not even to the
 * owner. The UI shows a masked hint and the site name, which is enough to
 * confirm which account is connected.
 *
 * Everything here is provider-agnostic: which fields exist, which are secret,
 * and how a connection is verified all come from the provider itself. Adding a
 * CMS means writing an adapter and registering it, not editing this file.
 */

/** The press could not even be written down (queueJobOutcome). Nothing changed, so pressing again is safe. */
const PUBLISH_NOT_STARTED = "Publishing could not be started. The article is saved. Try again in a moment.";

/**
 * Stored credential values, keyed by the provider's field names. Secret fields
 * hold ciphertext; a parallel `_hints` map holds their masked forms so the UI
 * can show which value is connected without ever seeing it.
 */


/** Every provider the product supports, for the connect UI. */
export async function listAvailableProviders(): Promise<ProviderInfo[]> {
  return listProviders().map(providerInfo);
}

/**
 * Every integration on a website.
 *
 * A website can publish to more than one place — a WordPress blog and a
 * webhook into something else — so this returns a list rather than the single
 * integration the WordPress-only version assumed.
 */
export async function listIntegrations(
  websiteId: string,
): Promise<IntegrationView[]> {
  const { site } = await requireWebsite(websiteId);

  const rows = await db
    .select()
    .from(integrations)
    .where(eq(integrations.websiteId, site.id))
    .orderBy(desc(integrations.createdAt));

  /**
   * The integrations table also holds non-CMS connections — Google Analytics
   * and Search Console live here too. Filtered by the registry rather than by
   * an exclusion list, so a future non-publishing integration cannot appear in
   * the publishing panel by default.
   */
  return rows.flatMap((row) => {
    const provider = getProvider(row.kind);
    if (!provider) return [];

    const stored = (row.credentials as StoredCredentials | null) ?? null;
    const meta = (row.meta as { siteName?: string; accountLabel?: string } | null) ?? null;

    return [{
      id: row.id,
      kind: row.kind,
      providerName: provider.name,
      status: row.status,
      verifiedAt: row.verifiedAt,
      siteName: meta?.siteName ?? null,
      accountLabel: meta?.accountLabel ?? null,
      /** "••••abcd" — enough to recognise, useless to an attacker. */
      secretHints: stored?._hints ?? {},
    }];
  });
}

/**
 * Connects, or reconnects, a CMS.
 *
 * The connection is TESTED before anything is stored. Storing first would
 * leave a customer with an integration that looks connected and fails on every
 * publish, discovered days later when an article silently does not appear.
 */
export async function connectProvider(
  websiteId: string,
  providerId: string,
  values: Record<string, string>,
): Promise<ActionResult<{ siteName: string }>> {
  /*
    Stores credentials for a publishing destination - a write, and a
    security-relevant one. "connect" was not in the verb list.
  */
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const { site } = guard.context;

  const provider = getProvider(providerId);
  if (!provider) {
    return { ok: false, error: "That integration is not available" };
  }

  /**
   * Only the fields the provider declares are read. A crafted request cannot
   * smuggle extra keys into stored credentials this way.
   */
  const credentials: Credentials = {};
  for (const field of provider.fields) {
    const raw = (values[field.key] ?? "").trim();

    if (field.url) {
      // Normalised and SSRF-checked here as well as at call time, so a bad
      // address is rejected while the customer is looking at the form.
      if (!raw) {
        return { ok: false, error: `${field.label} is required` };
      }
      try {
        credentials[field.key] = normalizeWebsiteUrl(raw).url;
      } catch (error) {
        if (error instanceof InvalidUrlError) {
          return { ok: false, error: `${field.label}: ${error.message}` };
        }
        throw error;
      }
      /*
        Every URL field is where the credentials go (WordPress, Ghost,
        webhook): https only. A bare "example.com" was already made https by
        normalizeWebsiteUrl; an explicit http:// is refused, not rewritten -
        the site may not serve https at all. Requests also refuse http on
        their own (safeFetch `credentialed`), for connections stored earlier.
      */
      const insecure = httpsRequiredError(field.label, credentials[field.key]);
      if (insecure) return { ok: false, error: insecure };
      continue;
    }

    /**
     * Optional fields are allowed through empty — Shopify's blog id is one,
     * and demanding it would force a customer to look up a value the provider
     * can work out itself.
     */
    if (!raw && field.secret) {
      return { ok: false, error: `${field.label} is required` };
    }
    credentials[field.key] = raw;
  }

  let info;
  try {
    info = await provider.testConnection(credentials);
  } catch (error) {
    if (error instanceof ProviderError) return { ok: false, error: error.message };
    throw error;
  }

  // Secrets are encrypted; their masked hints are stored alongside so the UI
  // can show which value is in use without ever holding the value.
  const stored: StoredCredentials = { _hints: {} };
  for (const field of provider.fields) {
    const value = credentials[field.key] ?? "";
    if (field.secret && value) {
      stored[field.key] = encryptSecret(value);
      stored._hints![field.key] = maskSecret(value);
    } else {
      stored[field.key] = value;
    }
  }

  const row = {
    credentials: stored,
    status: "connected",
    verifiedAt: new Date(),
    meta: { siteName: info.siteName, accountLabel: info.accountLabel },
    updatedAt: new Date(),
  };

  const [existing] = await db
    .select({ id: integrations.id })
    .from(integrations)
    .where(
      and(
        eq(integrations.websiteId, site.id),
        eq(integrations.kind, provider.id),
      ),
    )
    .limit(1);

  if (existing) {
    await db.update(integrations).set(row).where(eq(integrations.id, existing.id));
  } else {
    await db
      .insert(integrations)
      .values({ websiteId: site.id, kind: provider.id, ...row });
  }

  /*
    A first article written before the website was connected goes out now,
    rather than waiting for the next daily release - the client wants the
    first article on the site immediately. See lib/publishing/policy.ts.
  */
  const first = await pendingFirstArticle(site.id);
  if (first) {
    await queueJob({
      name: "article/publish.requested",
      data: {
        articleId: first.id,
        websiteId: site.id,
        organizationId: site.organizationId,
        status: FIRST_ARTICLE_STATUS,
        trigger: "connection",
      },
    });
  }

  revalidatePath(`/websites/${site.id}/integrations`);
  return { ok: true, data: { siteName: info.siteName } };
}

export async function disconnectProvider(
  websiteId: string,
  providerId: string,
): Promise<ActionResult<null>> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const { site } = guard.context;

  // Scoped by website as well as kind, so an id from another tenant deletes
  // nothing rather than disconnecting someone else's site.
  await db
    .delete(integrations)
    .where(
      and(
        eq(integrations.websiteId, site.id),
        eq(integrations.kind, providerId),
      ),
    );

  revalidatePath(`/websites/${site.id}/integrations`);
  return { ok: true, data: null };
}



export type PublishLogRow = {
  id: string;
  status: string;
  remoteUrl: string | null;
  error: string | null;
  createdAt: Date;
};

export async function listPublishLogs(
  websiteId: string,
  articleId: string,
): Promise<PublishLogRow[]> {
  const { site } = await requireWebsite(websiteId);

  // Joined through articles so a log from another tenant's article cannot be
  // read by passing its id.
  return db
    .select({
      id: publishLogs.id,
      status: publishLogs.status,
      remoteUrl: publishLogs.remoteUrl,
      error: publishLogs.error,
      createdAt: publishLogs.createdAt,
    })
    .from(publishLogs)
    .innerJoin(articles, eq(publishLogs.articleId, articles.id))
    .where(and(eq(articles.id, articleId), eq(articles.websiteId, site.id)))
    .orderBy(desc(publishLogs.createdAt))
    .limit(10);
}

/** What a Publish press led to, so the page can say it plainly. */
export type PublishResult = {
  /** The post on the customer's site, when it already exists. */
  publishedUrl: string | null;
  /**
   * True when the WordPress plugin could not be reached and the article is
   * waiting for its next hourly check instead.
   */
  queued: boolean;
};

/**
 * The customer checked their site after a send that got no answer
 * (lib/publishing/dispatch.ts, "uncertain") and the post is NOT there.
 *
 * Recorded on the dispatch - who decided, when, and why (reconciled_by /
 * reconciled_at / reconcile_note) - and the article's error is cleared, so
 * the next Publish press creates it. Nothing is sent from here. On
 * WordPress the post is looked for automatically by the dispatch's own
 * marker (lib/publishing/reconcile.ts) and adopted when found; a lookup
 * that finds nothing is never taken as proof, so this decision stays a
 * person's.
 */
export async function confirmNotPublished(
  websiteId: string,
  articleId: string,
): Promise<ActionResult<null>> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const { site } = guard.context;
  const [article] = await db
    .select({ id: articles.id })
    .from(articles)
    .where(and(eq(articles.id, articleId), eq(articles.websiteId, site.id)))
    .limit(1);
  if (!article) return { ok: false, error: "Article not found" };
  const unknown = await latestUncertain(article.id);
  if (!unknown) return { ok: false, error: "There is no unconfirmed publication to resolve" };
  const by = `user:${guard.context.userId ?? "editor"}`;
  await reconcileUncertain(
    unknown.id,
    { status: "failed", error: "Confirmed not on the site by a person" },
    { by, note: "Checked the website and confirmed the post is not there" },
  );
  await db.update(articles).set({ error: null, updatedAt: new Date() }).where(eq(articles.id, article.id));
  revalidatePath(`/websites/${site.id}/articles/${articleId}`);
  return { ok: true, data: null };
}

/**
 * Publishes an article.
 *
 * A direct CMS connection is queued as a job, so the UI is not held open
 * while the CMS answers. The WordPress plugin is told to collect it NOW -
 * see lib/plugin/sync.ts - and this waits for that, so the press publishes.
 */
export async function publishArticle(
  websiteId: string,
  articleId: string,
  requested: "publish" | "draft" = "publish",
): Promise<ActionResult<PublishResult>> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  /* ownerOrgId: the job belongs to the workspace that pays for the site. */
  const { site, ownerOrgId } = guard.context;

  const [article] = await db
    .select()
    .from(articles)
    .where(and(eq(articles.id, articleId), eq(articles.websiteId, site.id)))
    .limit(1);
  if (!article) return { ok: false, error: "Article not found" };
  /*
    The two-step flow: one Publish action, so a press is always "publish". A
    website's automatic "draft" mode is its own setting, and is untouched.
  */
  const twoStep = await twoStepArticles();
  const status = twoStep ? "publish" : requested;
  if (!article.bodyHtml) {
    return { ok: false, error: "This article has not been written yet" };
  }
  /*
    The review gate applies to a Publish press too: the press decides WHEN,
    never whether an unapproved (or since-changed) revision may go out.
    Enforced here and again by the publish job itself.
  */
  const gate = await checkReleasable(article.id);
  if (!gate.ok) {
    if (!twoStep) return { ok: false, error: HELD_MESSAGE };
    // Older, and never approved: it is the team's now.
    if (article.reviewStatus === null) await sendToTeam(article.id);
    return { ok: false, error: PREPARING_MESSAGE };
  }
  /*
    Under the two-step flow a press sends the revision the customer is reading:
    the approved one, even while the team works on a newer copy (the claim
    enforces it). What it would send is checked here for what they are told:
    a stored revision carrying a link the team withdrew waits for the team; the
    same version pressed twice says so, rather than looking like a second
    delivery. The claim refuses a duplicate either way.
  */
  const sendable = twoStep ? sendableRevision(article) : null;
  if (sendable?.ok) {
    if (sendable.from === "stored" && (await carriesWithdrawnLink(db, article.id, sendable.revision.bodyHtml))) {
      return { ok: false, error: PREPARING_MESSAGE };
    }
    const [latest] = await db
      .select({
        status: publicationDispatches.status,
        revisionHash: publicationDispatches.revisionHash,
        requestedStatus: publicationDispatches.requestedStatus,
        remoteStatus: publicationDispatches.remoteStatus,
        channel: publicationDispatches.channel,
        claimedAt: publicationDispatches.claimedAt,
      })
      .from(publicationDispatches)
      .where(and(eq(publicationDispatches.articleId, article.id), inArray(publicationDispatches.status, ["in_flight", "sent"]), eq(publicationDispatches.late, false)))
      .orderBy(desc(publicationDispatches.claimedAt))
      .limit(1);
    if (latest?.status === "in_flight" && latest.claimedAt.getTime() > Date.now() - IN_FLIGHT_TIMEOUT_MS) {
      return { ok: false, error: HOLD_MESSAGES.in_flight };
    }
    // A plugin's post the site stored as a draft is not "already there": the press publishes it.
    if (latest?.status === "sent" && latest.revisionHash === sendable.hash && latest.requestedStatus === "publish" && !(latest.channel === "plugin" && latest.remoteStatus !== "publish")) {
      return { ok: false, error: HOLD_MESSAGES.already_sent };
    }
  }

  /*
    Copied onto the website by its owner and never delivered: RepGet has no
    post to update, and sending it would make a second one. The claim refuses
    it too; said here, the press is answered instead of silently held. Not
    while an earlier send got no answer: that page may be RepGet's own.
  */
  const [own] = await db
    .select({ ownerPublished: ownerPublishedSql, delivered: deliveredSql })
    .from(articles)
    .where(eq(articles.id, article.id));
  if (own?.ownerPublished && !own.delivered && !(await latestUncertain(article.id))) {
    return { ok: false, error: HOLD_MESSAGES.owner_published };
  }

  // A CMS connection, not merely any connection: the Google one lives in the
  // same table and cannot publish. See lib/publishing/kinds.ts.
  const [connected] = await db
    .select({ id: integrations.id })
    .from(integrations)
    .where(and(eq(integrations.websiteId, site.id), isPublishingConnection()))
    .limit(1);

  // A translation goes only through the plugin, which links it in WPML (claimDispatch holds it elsewhere).
  if (!connected || article.translationOf) {
    /*
      Connected through the WordPress plugin instead? It pulls, so the press
      is recorded and the plugin collects it on its next check - which the
      customer can trigger with "Check for articles now". A key that has
      never been used is not a connection yet.
    */
    const [plugin] = await db
      .select({ id: integrationKeys.id })
      .from(integrationKeys)
      .where(
        and(
          eq(integrationKeys.websiteId, site.id),
          isNull(integrationKeys.revokedAt),
          isNotNull(integrationKeys.lastUsedAt),
        ),
      )
      .orderBy(desc(integrationKeys.lastUsedAt))
      .limit(1);

    if (!plugin) {
      return { ok: false, error: article.translationOf ? HOLD_MESSAGES.translation_needs_plugin : "Connect somewhere to publish to first" };
    }

    /*
      A post already on the site, live or held as a draft, needs a plugin that
      can act on the press (lib/plugin/protocol.ts). An older one would wait for
      ever, so say so now.
    */
    if (twoStep && article.publishedUrl) {
      const [key] = await db
        .select({ siteInfo: integrationKeys.siteInfo })
        .from(integrationKeys)
        .where(eq(integrationKeys.id, plugin.id))
        .limit(1);
      if (!pluginUpdates(siteInfoPluginVersion(key?.siteInfo))) {
        const [{ live }] = await db.select({ live: liveOnSiteSql }).from(articles).where(eq(articles.id, article.id));
        return { ok: false, error: live ? PLUGIN_UPDATE_NEEDED : PLUGIN_DRAFT_MESSAGE };
      }
    }

    await db
      .update(articles)
      .set({ publishRequested: status, updatedAt: new Date() })
      .where(and(eq(articles.id, articleId), eq(articles.websiteId, site.id)));

    /*
      The client's rule: pressing Publish publishes. The plugin collects the
      article on its own site right now, and reports back before this
      returns. When the site cannot be reached - an older plugin, or a host
      that blocks the call - it stays queued for the plugin's hourly check,
      and the page says so rather than claiming it is live.
    */
    await triggerPluginSync(site.id);

    const [after] = await db
      .select({ publishedUrl: articles.publishedUrl, publishRequested: articles.publishRequested, live: liveOnSiteSql })
      .from(articles)
      .where(eq(articles.id, articleId))
      .limit(1);
    // The press is answered when the plugin has reported. An older address alone says nothing about this update.
    const answered = after?.publishRequested === null && (twoStep || Boolean(after.publishedUrl));

    revalidatePath(`/websites/${site.id}/articles/${articleId}`);
    return {
      ok: true,
      data: {
        // An address is "it is on your site" to the page. Under the flow only a live post is that: a refusal is on the panel.
        publishedUrl: answered && (!twoStep || after?.live) ? (after?.publishedUrl ?? null) : null,
        queued: !answered,
      },
    };
  }

  const queued = await queueJobOutcome({
    name: "article/publish.requested",
    data: { articleId, websiteId: site.id, organizationId: ownerOrgId, status, trigger: "manual" },
  });
  // Not written down, so nothing will come of this press: say so, rather than let the page wait for a result.
  if (queued === "not_recorded") return { ok: false, error: PUBLISH_NOT_STARTED };

  revalidatePath(`/websites/${site.id}/articles/${articleId}`);
  return { ok: true, data: { publishedUrl: null, queued: false } };
}

/**
 * Publishes a real post to prove a connection works end to end.
 *
 * The brief: "Once we connect, there is an option to publish test article,
 * just to double check all is working fine".
 *
 * testConnection already checks that the account can create posts, but it does
 * that with a dry run — it never writes anything. The failures customers
 * actually hit come later: a plugin that rejects the payload, a category that
 * does not exist, an image upload that times out. Only a real write finds
 * those, and finding them now beats finding them when the first scheduled
 * article silently fails at 6am.
 *
 * Published as a DRAFT. A visible "Test post" on a customer's live blog is a
 * bad way to learn we shipped this: the draft proves every step of the path
 * and stays out of sight.
 */
export async function publishTestArticle(
  websiteId: string,
  integrationId: string,
): Promise<ActionResult<{ remoteUrl: string | null }>> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const { site } = guard.context;

  const [row] = await db
    .select({
      id: integrations.id,
      kind: integrations.kind,
      credentials: integrations.credentials,
      status: integrations.status,
    })
    .from(integrations)
    .where(
      and(
        eq(integrations.id, integrationId),
        // Scoped by website as well as id: the id comes from the caller, so an
        // id belonging to another tenant must resolve to nothing.
        eq(integrations.websiteId, site.id),
      ),
    )
    .limit(1);

  if (!row) return { ok: false, error: "Integration not found" };
  if (row.status !== "connected") {
    return { ok: false, error: "Connect this integration first" };
  }

  const provider = getProvider(row.kind);
  if (!provider) {
    return { ok: false, error: `We no longer support ${row.kind}` };
  }

  let credentials: Credentials | null;
  try {
    credentials = readStoredCredentials(
      provider,
      row.credentials as StoredCredentials | null,
    );
  } catch {
    // decryptSecret throws when the encryption key no longer matches.
    credentials = null;
  }

  if (!credentials) {
    return {
      ok: false,
      error: "Stored credentials could not be read. Reconnect this integration.",
    };
  }

  const brand = site.brandName ?? site.domain;
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");

  try {
    const result = await provider.createPost(credentials, {
      title: `Connection test - ${brand}`,
      // Slugged with a timestamp so repeated tests never collide on the CMS.
      slug: `repget-connection-test-${Date.now()}`,
      contentHtml: `<p>This is a test post published by RepGet at ${stamp} to confirm the connection to ${brand} works.</p><p>It was created as a draft and is safe to delete.</p>`,
      excerpt: "A test post confirming the publishing connection works.",
      // Draft, never live: see the note above.
      status: "draft",
    });


    revalidatePath(`/websites/${site.id}/integrations`);
    return { ok: true, data: { remoteUrl: result.remoteUrl ?? null } };
  } catch (error) {
    const message =
      error instanceof ProviderError
        ? error.message
        : "The test post could not be published. Check the connection details.";


    revalidatePath(`/websites/${site.id}/integrations`);
    return { ok: false, error: message };
  }
}
