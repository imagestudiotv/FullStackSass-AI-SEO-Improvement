import "server-only";

import Link from "next/link";
import type { ReactNode } from "react";

import { connectionMarks, listConnections, type ConnectedBusiness } from "@/lib/club/business-connections";
import { NOT_CONNECTED, type ConnectionMark } from "@/lib/club/connection-rules";
import { getCollection, listOwnCollections, listPublicCollections, listSavedCollections, type CollectionCard } from "@/lib/club/collections";
import { discoveryPath, EDIT_PROFILE_PATH, explorePath, profilePath } from "@/lib/club/links";
import { businessMatches, type MatchResult } from "@/lib/club/matching";
import type { MatchReason } from "@/lib/club/matching-rules";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { loadViewer, type ClubViewer } from "@/lib/club/viewer";
import { currentWeeklyPick } from "@/lib/club/weekly-picks";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";
import { DISCOVERY_COPY, type DiscoveryCopy, type DiscoveryTab } from "@/lib/i18n/dec17-network-discovery";
import { NETWORK_SEARCH_COPY } from "@/lib/i18n/dec17-network-search";
import { format, formatNumber, intlTag } from "@/lib/i18n/format";
import { FEED_COPY } from "@/lib/i18n/network-feed";
import { MESSAGE_MODAL_COPY } from "@/lib/i18n/network-message";
import { SHELL_COPY } from "@/lib/i18n/network-shell";

import { Avatar } from "./avatar";
import { CreateCollectionButton, OwnerControls, RemoveBusinessButton, ReportCollectionButton, SaveCollectionButton, type CollectionWords } from "./collection-controls";
import { ConnectButton } from "./connect-button";
import { Icon } from "./icon";
import { MatchSelect } from "./match-select";
import { ScreenFrame } from "./screen-page";
import { SIGN_UP_HREF, signInHref } from "./shell";

import "./network-discovery.css";

/**
 * /network/discovery - Business Discovery (16 Dec 2026 design, #discovery):
 * Business of the week (chosen in Admin, lib/club/weekly-picks.ts), Business
 * Match with the reasons it is based on (lib/club/matching-rules.ts),
 * Collections (lib/club/collections.ts) and Connections
 * (lib/club/business-connections.ts). ?tab=match, collections or
 * connections; "For you" shows the first three together; ?collection=<id>
 * opens one collection; ?match=<n> the next suggestion.
 */
export type DiscoverySearch = { tab?: string; collection?: string; match?: string; limit?: string };

const TABS: DiscoveryTab[] = ["for-you", "match", "collections", "connections"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Collections on "For you", then per page of the tab. */
const PREVIEW = 4;
const PAGE = 12;
const PAGE_MAX = 60;
/** Businesses drawn on a collection's card; the rest are counted. */
const CARD_PEOPLE = 3;

type Page = { locale: Locale; copy: DiscoveryCopy; viewer: ClubViewer; signIn: string | null };

/** Before the migration a list is empty; any other error is the page's. */
async function read<T>(work: () => Promise<T>, empty: T): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return empty;
  }
}

const tabHref = (locale: Locale, tab: DiscoveryTab, query: Record<string, string | number | undefined> = {}) => discoveryPath(locale, { tab: tab === "for-you" ? undefined : tab, ...query });

function Person({ locale, business }: { locale: Locale; business: { handle: string; businessName: string; logoUrl: string | null; category: string | null } }) {
  return (
    <div className="gh-person">
      <Avatar name={business.businessName} handle={business.handle} logoUrl={business.logoUrl} />
      <div className="gh-person-text">
        <Link href={profilePath(locale, business.handle)}>
          <strong>{business.businessName}</strong>
        </Link>
        <small>{business.category || `@${business.handle}`}</small>
      </div>
    </div>
  );
}

function ProfileLink({ page, handle }: { page: Page; handle: string }) {
  return (
    <Link className="btn gh-btn" href={profilePath(page.locale, handle)}>
      {page.copy.viewProfile}
    </Link>
  );
}

/** What a visitor sees where a member's own business is needed. */
function JoinPrompt({ page, text }: { page: Page; text: string }) {
  return (
    <>
      <p className="gh-text">{text}</p>
      <div className="gh-links">
        <a className="btn gh-btn n17-dark" href={SIGN_UP_HREF}>
          {DEC17_NETWORK_COPY[page.locale].menu.guestJoin}
        </a>
        <a className="btn gh-btn" href={page.signIn ?? "/sign-in"}>
          {SHELL_COPY[page.locale].join.signIn}
        </a>
      </div>
    </>
  );
}

/** A member without a website has no profile yet. */
function AddWebsite({ page, text }: { page: Page; text: string }) {
  return (
    <>
      <p className="gh-text">{text}</p>
      <Link className="btn gh-btn n17-dark" href="/websites/new">
        <Icon name="plus" className="sm" /> {MESSAGE_MODAL_COPY[page.locale].addWebsite}
      </Link>
    </>
  );
}

async function WeekFeature({ page }: { page: Page }) {
  const { locale, copy } = page;
  const pick = await currentWeeklyPick();
  const about = pick ? pick.note || pick.business.description : null;
  return (
    <section className="gh-feature" aria-labelledby="gh-week">
      <div className="gh-kicker">{copy.week.kicker}</div>
      <h2 id="gh-week">{copy.week.title}</h2>
      {pick ? (
        <>
          <Person locale={locale} business={pick.business} />
          {about ? <p>{about}</p> : null}
          <ProfileLink page={page} handle={pick.business.handle} />
        </>
      ) : (
        <>
          <p>{copy.week.none}</p>
          <Link className="btn gh-btn" href={explorePath(locale)}>
            {copy.week.explore}
          </Link>
        </>
      )}
    </section>
  );
}

function reasonText(locale: Locale, copy: DiscoveryCopy, reason: MatchReason): string {
  const words = copy.match.reasons;
  if (reason.kind === "fields") return format(words.fields, { mine: reason.mine, theirs: reason.theirs });
  if (reason.kind === "open") {
    const intents = NETWORK_SEARCH_COPY[locale].intents;
    return format(words.open, { list: new Intl.ListFormat(intlTag(locale), { type: "conjunction" }).format(reason.keys.map((key) => intents[key])) });
  }
  if (reason.kind === "country") return format(words.country, { country: reason.country });
  return format(words.language, { language: new Intl.DisplayNames([intlTag(locale)], { type: "language" }).of(reason.language) ?? reason.language });
}

async function matchBody(page: Page, tab: DiscoveryTab, at: number): Promise<ReactNode> {
  const { locale, copy, viewer, signIn } = page;
  const words = copy.match;
  const acting = viewer.acting;
  if (!viewer.signedIn) return <JoinPrompt page={page} text={words.visitor} />;
  if (!acting) return <AddWebsite page={page} text={words.noProfile} />;
  const edit = (text: string) => (
    <>
      <p className="gh-text">{text}</p>
      <Link className="btn gh-btn n17-dark" href={`${EDIT_PROFILE_PATH}?id=${acting.id}`}>
        {words.edit}
      </Link>
    </>
  );
  if (acting.visibility !== "visible") return edit(words.hidden);
  const { facts, matches } = await read<MatchResult>(() => businessMatches({ profileId: acting.id, ownIds: viewer.profiles.map((profile) => profile.id) }), { facts: true, matches: [] });
  if (!facts) return edit(words.noFacts);
  if (matches.length === 0) return <p className="gh-text">{words.none}</p>;
  const index = at % matches.length;
  const match = matches[index];
  const marks = await read(() => connectionMarks(acting.id, [match.id]), new Map<string, ConnectionMark>());
  return (
    <>
      <Person locale={locale} business={match} />
      {match.description ? <p className="gh-about">{match.description}</p> : null}
      <div className="gh-match-reason">
        <strong>{words.why}</strong>
        <ul>
          {match.reasons.map((reason) => (
            <li key={reason.kind}>{reasonText(locale, copy, reason)}</li>
          ))}
        </ul>
      </div>
      <div className="gh-links">
        <ProfileLink page={page} handle={match.handle} />
        <ConnectButton
          key={match.id}
          profileId={match.id}
          name={match.businessName}
          initial={marks.get(match.id) ?? NOT_CONNECTED}
          copy={DEC17_NETWORK_COPY[locale].connect}
          signInHref={signIn}
          className="btn gh-btn"
        />
        {matches.length > 1 ? (
          <Link className="btn gh-btn" href={tabHref(locale, tab, { match: (index + 1) % matches.length || undefined })} scroll={false}>
            {words.another}
          </Link>
        ) : null}
      </div>
      <p className="gh-note">{words.how}</p>
    </>
  );
}

async function MatchPanel({ page, tab, at }: { page: Page; tab: DiscoveryTab; at: number }) {
  const { locale, copy, viewer } = page;
  const words = copy.match;
  const acting = viewer.acting;
  return (
    <section className="panel gh-panel" aria-labelledby="gh-match">
      <div className="gh-row">
        <h2 id="gh-match">{words.title}</h2>
        {acting && viewer.profiles.length > 1 ? (
          <MatchSelect
            key={acting.id}
            value={acting.id}
            options={viewer.profiles.map((profile) => ({ id: profile.id, name: profile.businessName }))}
            label={words.as}
            failed={words.switchFailed}
            href={tabHref(locale, tab)}
          />
        ) : null}
      </div>
      <p className="gh-muted">{words.lead}</p>
      {await matchBody(page, tab, at)}
    </section>
  );
}

const wordsOf = (copy: DiscoveryCopy): CollectionWords => ({ form: copy.form, errors: copy.errors, toasts: copy.toasts });

function SaveCollection({ page, collection, on }: { page: Page; collection: CollectionCard; on: boolean }) {
  const words = page.copy.collections;
  return (
    <SaveCollectionButton
      words={wordsOf(page.copy)}
      labels={{ save: words.save, saved: words.savedOn, aria: format(words.saveOf, { name: collection.name }) }}
      collectionId={collection.id}
      initialOn={on}
      signInHref={page.signIn}
    />
  );
}

function CollectionGrid({ page, collections, saved }: { page: Page; collections: CollectionCard[]; saved: ReadonlySet<string> }) {
  const { locale, copy, viewer } = page;
  const words = copy.collections;
  const own = new Set(viewer.profiles.map((profile) => profile.id));
  return (
    <div className="gh-grid">
      {collections.map((collection) => {
        const rest = collection.businesses.length - CARD_PEOPLE;
        return (
          <article key={collection.id} className="gh-collection">
            <h3 className="gh-art">{collection.name}</h3>
            <div className="gh-inner">
              {collection.description ? <p>{collection.description}</p> : null}
              <div className="gh-by">
                <Link href={profilePath(locale, collection.owner.handle)}>{format(words.by, { name: collection.owner.businessName })}</Link>
                {collection.visibility === "private" ? (
                  <span className="chip neutral">
                    <Icon name="lock" className="sm" /> {words.privateChip}
                  </span>
                ) : null}
              </div>
              {collection.businesses.slice(0, CARD_PEOPLE).map((business) => (
                <Person key={business.id} locale={locale} business={business} />
              ))}
              {rest > 0 ? <span className="gh-rest">+{formatNumber(rest, locale)}</span> : null}
              <div className="gh-links">
                <Link className="btn gh-btn" href={discoveryPath(locale, { collection: collection.id })} aria-label={format(words.exploreOf, { name: collection.name })}>
                  {words.explore}
                </Link>
                {own.has(collection.owner.id) ? null : <SaveCollection page={page} collection={collection} on={saved.has(collection.id)} />}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

const NO_COLLECTIONS: CollectionCard[] = [];
const savedCollections = (viewer: ClubViewer, limit?: number) => (viewer.userId ? read(() => listSavedCollections(viewer.userId!, limit), NO_COLLECTIONS) : Promise.resolve(NO_COLLECTIONS));

/** On "For you" (`full` false) the newest public ones; on its tab the member's own and saved ones first. */
async function CollectionsPanel({ page, full, limit }: { page: Page; full: boolean; limit: number }) {
  const { locale, copy, viewer, signIn } = page;
  const words = copy.collections;
  const acting = viewer.acting;
  const [open, mine, kept] = await Promise.all([
    read(() => listPublicCollections({ limit, withoutProfileIds: full && acting ? [acting.id] : [] }), { total: 0, entries: NO_COLLECTIONS }),
    full && acting ? read(() => listOwnCollections(acting.id), NO_COLLECTIONS) : Promise.resolve(NO_COLLECTIONS),
    savedCollections(viewer),
  ]);
  const saved = new Set(kept.map((collection) => collection.id));
  const groups = [
    { title: words.mine, list: mine },
    { title: words.saved, list: full ? kept : NO_COLLECTIONS },
    { title: words.all, list: open.entries },
  ].filter((group) => group.list.length > 0);
  // The public list alone needs no heading of its own, as drawn.
  const titled = groups.some((group) => group.title !== words.all);
  return (
    <section className="panel gh-panel" aria-labelledby="gh-collections">
      <div className="gh-row">
        <h2 id="gh-collections">{words.title}</h2>
        <CreateCollectionButton words={wordsOf(copy)} label={words.create} canCreate={acting?.visibility === "visible"} signInHref={signIn} doneHref={tabHref(locale, "collections")} />
      </div>
      <p className="gh-muted">{words.lead}</p>
      {groups.length === 0 ? <p className="gh-blank">{words.empty}</p> : null}
      {groups.map((group) => (
        <div key={group.title}>
          {titled ? <h3 className="gh-list">{group.title}</h3> : null}
          <CollectionGrid page={page} collections={group.list} saved={saved} />
        </div>
      ))}
      {open.total > open.entries.length && (!full || limit < PAGE_MAX) ? (
        <div className="gh-more">
          <Link className="btn gh-btn" href={tabHref(locale, "collections", { limit: full ? limit + PAGE : undefined })} scroll={!full}>
            {full ? words.showMore : words.viewAll}
          </Link>
        </div>
      ) : null}
    </section>
  );
}

async function CollectionDetail({ page, id }: { page: Page; id: string }) {
  const { locale, copy, viewer, signIn } = page;
  const words = copy.collections;
  const ownIds = viewer.profiles.map((profile) => profile.id);
  const collection = UUID.test(id) ? await read(() => getCollection(id, ownIds), null) : null;
  const listHref = tabHref(locale, "collections");
  const back = (
    <Link className="btn gh-btn gh-back" href={listHref}>
      <Icon name="arrowleft" className="sm" /> {words.back}
    </Link>
  );
  if (!collection) {
    return (
      <section className="panel gh-panel">
        {back}
        <h2>{words.gone}</h2>
        <p className="gh-muted">{words.goneBody}</p>
      </section>
    );
  }
  const own = ownIds.includes(collection.owner.id);
  const saved = !own && (await savedCollections(viewer, 200)).some((entry) => entry.id === collection.id);
  const menu = FEED_COPY[locale].menu;
  return (
    <section className="panel gh-panel" aria-labelledby="gh-collection">
      {back}
      <h2 id="gh-collection">{collection.name}</h2>
      {collection.description ? <p>{collection.description}</p> : null}
      <p className="gh-muted">
        <Link href={profilePath(locale, collection.owner.handle)}>{format(words.by, { name: collection.owner.businessName })}</Link>
        {collection.visibility === "private" ? ` · ${words.privateChip}` : ""}
      </p>
      <div className="gh-links">
        {own ? (
          <OwnerControls
            words={wordsOf(copy)}
            labels={{ edit: words.edit, add: words.add, del: words.del, deleteAsk: format(words.deleteAsk, { name: collection.name }) }}
            collection={{ id: collection.id, name: collection.name, description: collection.description ?? "", visibility: collection.visibility }}
            listHref={listHref}
          />
        ) : (
          <>
            <SaveCollection page={page} collection={collection} on={saved} />
            <ReportCollectionButton
              words={wordsOf(copy)}
              label={words.report}
              report={copy.report}
              menu={{ reason: menu.reason, reasons: menu.reasons, context: menu.context, contextPlaceholder: menu.contextPlaceholder, submitReport: menu.submitReport }}
              collectionId={collection.id}
              signInHref={signIn}
            />
          </>
        )}
      </div>
      {collection.businesses.length === 0 ? (
        <p className="gh-blank">{words.noBusinesses}</p>
      ) : (
        <ul className="gh-people">
          {collection.businesses.map((business) => (
            <li key={business.id}>
              <Person locale={locale} business={business} />
              <div className="gh-links">
                <ProfileLink page={page} handle={business.handle} />
                {own ? (
                  <RemoveBusinessButton words={wordsOf(copy)} label={words.remove} ariaLabel={format(words.removeOf, { name: business.businessName })} collectionId={collection.id} profileId={business.id} />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function connectionsBody(page: Page): Promise<ReactNode> {
  const { locale, copy, viewer, signIn } = page;
  const words = copy.connections;
  const acting = viewer.acting;
  if (!viewer.signedIn) return <JoinPrompt page={page} text={words.visitor} />;
  if (!acting) return <AddWebsite page={page} text={words.noProfile} />;
  const states = ["received", "sent", "connected"] as const;
  const [received, sent, connected] = await Promise.all(states.map((state) => read(() => listConnections(acting.id, state), [] as ConnectedBusiness[])));
  const lists = { received, sent, connected };
  return (
    <>
      {received.length + sent.length === 0 ? <p className="gh-text">{words.none}</p> : null}
      {states.map((state) =>
        lists[state].length === 0 ? null : (
          <div key={state}>
            <h3 className="gh-list">{words[state]}</h3>
            <ul className="gh-people">
              {lists[state].map((row) => (
                <li key={row.connectionId}>
                  <Person locale={locale} business={row} />
                  <div className="gh-links">
                    <ProfileLink page={page} handle={row.handle} />
                    <ConnectButton profileId={row.id} name={row.businessName} initial={{ id: row.connectionId, state }} copy={DEC17_NETWORK_COPY[locale].connect} signInHref={signIn} className="btn gh-btn" />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ),
      )}
      {connected.length === 0 ? <p className="gh-text gh-muted">{words.noneYet}</p> : null}
      <Link className="btn gh-btn n17-dark" href={tabHref(locale, "match")}>
        {words.discover}
      </Link>
    </>
  );
}

async function ConnectionsPanel({ page }: { page: Page }) {
  const words = page.copy.connections;
  return (
    <section className="panel gh-panel" aria-labelledby="gh-connections">
      <h2 id="gh-connections">{words.title}</h2>
      <p className="gh-muted">{words.lead}</p>
      {await connectionsBody(page)}
    </section>
  );
}

export async function DiscoveryPage({ locale, search }: { locale: Locale; search: DiscoverySearch }) {
  const copy = DISCOVERY_COPY[locale];
  const collection = String(search.collection ?? "").trim().slice(0, 60);
  const tab: DiscoveryTab = collection ? "collections" : (TABS.find((one) => one === search.tab) ?? "for-you");
  const at = Math.min(99, Math.max(0, Number.parseInt(String(search.match ?? ""), 10) || 0));
  const limit = Math.min(PAGE_MAX, Math.max(PAGE, Number.parseInt(String(search.limit ?? ""), 10) || PAGE));
  const viewer = await loadViewer();
  const here = collection ? discoveryPath(locale, { collection }) : tabHref(locale, tab);
  const page: Page = { locale, copy, viewer, signIn: viewer.signedIn ? null : signInHref(here) };
  return (
    <ScreenFrame locale={locale} screen="discovery" viewer={viewer} here={here} head={false}>
      <header className="gh-head">
        <div className="gh-kicker">{copy.kicker}</div>
        <h1>{copy.title}</h1>
        <p>{copy.subtitle}</p>
      </header>
      <nav className="gh-tabs" aria-label={copy.tabsLabel}>
        {TABS.map((one) => (
          <Link key={one} href={tabHref(locale, one)} aria-current={one === tab ? "page" : undefined} scroll={false}>
            {copy.tabs[one]}
          </Link>
        ))}
      </nav>
      {collection ? (
        <CollectionDetail page={page} id={collection} />
      ) : tab === "match" ? (
        <MatchPanel page={page} tab={tab} at={at} />
      ) : tab === "collections" ? (
        <CollectionsPanel page={page} full limit={limit} />
      ) : tab === "connections" ? (
        <ConnectionsPanel page={page} />
      ) : (
        <>
          <WeekFeature page={page} />
          <MatchPanel page={page} tab={tab} at={at} />
          <CollectionsPanel page={page} full={false} limit={PREVIEW} />
        </>
      )}
    </ScreenFrame>
  );
}
