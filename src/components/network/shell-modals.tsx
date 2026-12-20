"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { networkSearchPath, profilePath } from "@/lib/club/links";
import { screenReady } from "@/lib/club/network-screens";
import { openBenefits } from "@/components/points/open-benefits";
import type { ClubProductId } from "@/lib/club/pay-config";
import type { PayMethods } from "@/lib/club/pay-prices";
import { postPath } from "@/lib/club/post-rules";
import { INVITE_CHANNELS, inviteShareUrl, modalFromParams, withoutModalParams, type NetworkModal } from "@/lib/club/shell-rules";
import type { SearchResults } from "@/lib/club/search";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import type { NetworkPayCopy } from "@/lib/i18n/network-pay";
import type { ShellCopy } from "@/lib/i18n/network-shell";

import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { Modal } from "./modal";
import { BuyButtons } from "./pay/buy-buttons";
import { focusSearch, isSearchShortcut, wantSearchFocus } from "./search-focus";
import { OPEN_MODAL_EVENT } from "./shell-events";
import { ShareSymbol, ShellIcon, type ShellIconName } from "./shell-icon";
import { copyText } from "./shell-widgets";

/**
 * The shell's modals, mounted once per Network page (the feed's frame and
 * the dashboard's Network layout): the join prompt (design showJoinPrompt),
 * Network Pro's offer (networkProModal), the invitation (networkInviteModal),
 * "Search Network" (searchModal) and the community policy (helpModal
 * "policy"). Opened by openNetworkModal() from any button, or on arrival by
 * ?offer=pro, ?invite=1, ?join=1 (the cross-stream contract), which are
 * then taken off the address. A visitor asking for a member's modal gets
 * the join prompt.
 */

export type OverlayInvite = { link: string; reward: string; shareText: string };
export type OverlayPro = {
  /** The member's acting profile (null: no website yet, the offer says to add one). */
  profileId: string | null;
  methods: { month: PayMethods; year: PayMethods };
  pay: NetworkPayCopy["common"];
  /** Already Pro: the offer is not shown, the Pro page is (design: paid -> go('/network/pro')). */
  active: boolean;
  proHref: string;
  /** Points are on: "What Pro gives" opens instead of the offer (components/points/pro-benefits.tsx). */
  benefits: boolean;
  prices: { month: string; year: string; yearPerMonth: string; savePercent: number; save: string; showcase: string };
  monthlyCredits: number;
};

export type OverlayProps = {
  locale: Locale;
  copy: ShellCopy;
  closeLabel: string;
  signedIn: boolean;
  signUpHref: string;
  signInHref: string;
  invite: OverlayInvite | null;
  pro: OverlayPro | null;
};

const MEMBER_ONLY: NetworkModal[] = ["pro", "invite"];

export function NetworkOverlays(props: OverlayProps) {
  const [open, setOpen] = useState<NetworkModal | null>(null);
  const params = useSearchParams();
  const router = useRouter();
  const searchHref = networkSearchPath(props.locale);
  // The "/" shortcut (16 Dec 2026 design).
  useEffect(() => {
    if (!screenReady("search")) return;
    const onKey = (event: KeyboardEvent) => {
      if (!isSearchShortcut(event)) return;
      event.preventDefault();
      if (focusSearch()) return;
      wantSearchFocus();
      router.push(searchHref);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, searchHref]);
  const show = useCallback(
    (modal: NetworkModal) => {
      if (!props.signedIn && MEMBER_ONLY.includes(modal)) return setOpen("join");
      if (modal === "pro" && props.pro?.active) {
        window.location.assign(props.pro.proHref);
        return;
      }
      if (modal === "pro" && props.pro?.benefits && openBenefits()) return;
      setOpen(modal);
    },
    [props.signedIn, props.pro],
  );
  useEffect(() => {
    const onOpen = (event: Event) => {
      // Taken: the caller (shell-events.ts) does not fall back to a navigation.
      event.preventDefault();
      show((event as CustomEvent<NetworkModal>).detail);
    };
    window.addEventListener(OPEN_MODAL_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_MODAL_EVENT, onOpen);
  }, [show]);
  // Each address is read once (the parameters are taken off it below; a re-render must not reopen a closed modal).
  const handled = useRef<string | null>(null);
  useEffect(() => {
    const key = params?.toString() ?? "";
    if (handled.current === key) return;
    const wanted = params ? modalFromParams(params) : null;
    if (!wanted) {
      handled.current = key;
      return;
    }
    // Opened from a callback once the address is read (the address is the external system here).
    const timer = window.setTimeout(() => {
      handled.current = key;
      show(wanted);
      // Taken off the address so a reload or a shared link does not reopen it.
      const rest = withoutModalParams(window.location.search);
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest}${window.location.hash}`);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [params, show]);
  const close = useCallback(() => setOpen(null), []);
  if (!open) return null;
  if (open === "join") return <JoinModal {...props} onClose={close} />;
  if (open === "search") return <SearchModal {...props} onClose={close} />;
  if (open === "policy") return <PolicyModal {...props} onClose={close} />;
  if (open === "invite" && props.invite) return <InviteModal {...props} invite={props.invite} onClose={close} />;
  if (open === "pro" && props.pro) return <ProModal {...props} pro={props.pro} onClose={close} />;
  return null;
}

type Closable = OverlayProps & { onClose: () => void };

/** Design showJoinPrompt (its "preview the member experience" demo is left out). */
function JoinModal({ copy, closeLabel, signUpHref, signInHref, onClose }: Closable) {
  return (
    <Modal title={copy.join.title} closeLabel={closeLabel} onClose={onClose}>
      <p className="sub">{copy.join.body}</p>
      <div className="stack" style={{ marginTop: 20 }}>
        <a className="btn primary full" href={signUpHref}>
          {copy.join.create} <Icon name="arrow" className="sm" />
        </a>
        <a className="btn full" href={signInHref}>
          {copy.join.signIn}
        </a>
      </div>
    </Modal>
  );
}

/** Design helpModal("policy"): "Community & link policy". */
function PolicyModal({ copy, closeLabel, onClose }: Closable) {
  return (
    <Modal title={copy.policy.title} size="wide" closeLabel={closeLabel} onClose={onClose}>
      <h3>{copy.policy.heading}</h3>
      <div className="stack" style={{ marginTop: 13 }}>
        {copy.policy.paragraphs.map((text) => (
          <p className="sub" key={text}>
            {text}
          </p>
        ))}
      </div>
    </Modal>
  );
}

/** Design searchModal / searchResults: live results as the member types; Enter, or the last line, opens Search Network with the same words. */
function SearchModal({ locale, copy, closeLabel, onClose }: Closable) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ q: string; data: SearchResults } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  useEffect(() => {
    const timer = setTimeout(() => input.current?.focus(), 30);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/network/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (response.ok) setResults({ q, data: (await response.json()) as SearchResults });
      } catch {
        // Aborted by the next keystroke, or offline: the previous results stay.
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  const q = query.trim();
  const shown = q && results ? results.data : null;
  const all = q && screenReady("search") ? networkSearchPath(locale, { q }) : null;
  return (
    <Modal title={copy.menu.search} size="wide" closeLabel={closeLabel} onClose={onClose}>
      <form
        className="searchfield live-search-field"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (!all) return;
          onClose();
          router.push(all);
        }}
      >
        <Icon name="search" />
        <input ref={input} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={copy.menu.searchPlaceholder} aria-label={copy.menu.search} autoComplete="off" />
      </form>
      <div className="live-search-results" aria-live="polite">
        {shown && shown.profiles.length ? (
          <>
            <div className="live-search-label">{copy.menu.people}</div>
            {shown.profiles.map((profile) => (
              <Link key={profile.handle} className="search-result" href={profilePath(locale, profile.handle)} onClick={onClose}>
                <Avatar name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} size="small" />
                <div className="grow">
                  <b>{profile.businessName}</b>
                  <small>
                    @{profile.handle}
                    {profile.category ? ` · ${profile.category}` : ""}
                  </small>
                </div>
                <Icon name="arrow" className="sm" />
              </Link>
            ))}
          </>
        ) : null}
        {shown && shown.posts.length ? (
          <>
            <div className="live-search-label">{copy.menu.posts}</div>
            {shown.posts.map((post) => (
              <Link key={post.id} className="search-result" href={postPath(locale, post.id)} onClick={onClose}>
                <Avatar name={post.author.businessName} handle={post.author.handle} logoUrl={post.author.logoUrl} size="small" />
                <div className="grow">
                  <b>{post.title}</b>
                  <small>{post.author.businessName}</small>
                </div>
                <Icon name="arrow" className="sm" />
              </Link>
            ))}
          </>
        ) : null}
        {shown && !shown.profiles.length && !shown.posts.length && results?.q === q ? <p className="muted search-no-results">{copy.menu.noResults}</p> : null}
        {all && shown ? (
          <Link className="search-result" href={all} onClick={onClose}>
            <div className="grow">
              <b>{copy.menu.search}</b>
              <small>{q}</small>
            </div>
            <Icon name="arrow" className="sm" />
          </Link>
        ) : null}
      </div>
    </Modal>
  );
}

const CHANNEL_LABELS: Record<(typeof INVITE_CHANNELS)[number], string> = { gmail: "Gmail", facebook: "Facebook", x: "X", linkedin: "LinkedIn", whatsapp: "WhatsApp" };

/** Design networkInviteModal (its demo notice and "simulate" button are left out). */
function InviteModal({ copy, closeLabel, invite, onClose }: Closable & { invite: OverlayInvite }) {
  const c = copy.invite;
  return (
    <Modal title={c.modalTitle} size="wide" closeLabel={closeLabel} onClose={onClose}>
      <div className="invite-modal-hero">
        <span>
          <ShellIcon name="gift" className="xl" />
        </span>
        <div>
          <h3>{c.heroTitle}</h3>
          <p>{c.heroBody}</p>
        </div>
      </div>
      <div className="invite-reward" style={{ margin: "16px 0" }}>
        <span className="invite-reward-icon">
          <ShellIcon name="gift" />
        </span>
        <div>
          <b>{invite.reward}</b>
          <small>{c.rewardSub}</small>
        </div>
      </div>
      <div className="share-url-box">
        <input readOnly aria-label={c.modalTitle} value={invite.link} onClick={(event) => event.currentTarget.select()} />
        <button type="button" className="btn sm" onClick={() => copyText(invite.link, c.copied, c.modalTitle)}>
          <Icon name="copy" /> {c.copyLink}
        </button>
      </div>
      <div className="share-more-grid selected-share-grid">
        {INVITE_CHANNELS.map((channel) => (
          <a key={channel} href={inviteShareUrl(channel, invite.link, invite.shareText, c.subject)} target="_blank" rel="noopener noreferrer">
            <ShareSymbol name={channel} />
            <span>{CHANNEL_LABELS[channel]}</span>
          </a>
        ))}
      </div>
      <div className="form-footer">
        <button type="button" className="btn primary" onClick={onClose}>
          {c.done}
        </button>
      </div>
    </Modal>
  );
}

const PRO_BENEFIT_ICONS: ShellIconName[] = ["message", "chart", "download", "gift", "shield", "globe"];

/** Design networkProModal: the story on the left, the plan choice and the real checkout on the right. */
function ProModal({ copy, closeLabel, pro, onClose }: Closable & { pro: OverlayPro }) {
  const [annual, setAnnual] = useState(false);
  const m = copy.proModal;
  const product: ClubProductId = annual ? "pro_year" : "pro_month";
  return (
      <Modal title={m.title} size="pro-split-modal" closeLabel={closeLabel} onClose={onClose}>
        <div className="pro-split">
          <section className="pro-story">
            <div className="pro-story-badge">
              <ShellIcon name="crown" className="sm" /> {m.badge}
            </div>
            <h2>
              {m.line1}
              <br />
              {m.line2}
            </h2>
            <p>{m.intro}</p>
            <div className="pro-benefit-list">
              {m.benefits.map((benefit, index) => (
                <div className="pro-benefit" key={benefit.title}>
                  <span>
                    <ShellIcon name={PRO_BENEFIT_ICONS[index] ?? "check"} />
                  </span>
                  <div>
                    <b>{benefit.title}</b>
                    <small>{format(benefit.desc, { credits: pro.monthlyCredits })}</small>
                  </div>
                </div>
              ))}
            </div>
            <small className="pro-extra-note">{format(m.note, { price: pro.prices.showcase })}</small>
          </section>
          <section className="pro-checkout">
            <button type="button" className="pro-close iconbtn" aria-label={closeLabel} onClick={onClose}>
              <Icon name="close" />
            </button>
            <div className="pro-choose-kicker">{m.chooseKicker}</div>
            <h3>{m.chooseTitle}</h3>
            <p className="muted small">{m.eur}</p>
            <div className="pro-options" role="group" aria-label={m.choose}>
              <button type="button" className={`pro-option ${!annual ? "selected" : ""}`} aria-pressed={!annual} onClick={() => setAnnual(false)}>
                <span className="pro-radio">{!annual ? <Icon name="check" className="sm" /> : null}</span>
                <div className="grow">
                  <b>{m.monthly}</b>
                  <small>{format(m.monthlySub, { price: pro.prices.month })}</small>
                </div>
                <strong>
                  {pro.prices.month}
                  <small>{m.perMonth}</small>
                </strong>
              </button>
              <button type="button" className={`pro-option ${annual ? "selected" : ""}`} aria-pressed={annual} onClick={() => setAnnual(true)}>
                <span className="pro-radio">{annual ? <Icon name="check" className="sm" /> : null}</span>
                <div className="grow">
                  <div className="row" style={{ gap: 5 }}>
                    <b>{m.yearly}</b>
                    <span className="pro-saving">{format(m.save, { percent: pro.prices.savePercent })}</span>
                  </div>
                  <small>{format(m.yearlySub, { price: pro.prices.year })}</small>
                  <span className="pro-year-save">{format(m.yearSave, { amount: pro.prices.save })}</span>
                </div>
                <strong>
                  {pro.prices.yearPerMonth}
                  <small>{m.perMonth}</small>
                </strong>
              </button>
            </div>
            <p className="pro-billing-note">{format(annual ? m.billingAnnual : m.billingMonthly, { price: annual ? pro.prices.year : pro.prices.month })}</p>
            {pro.profileId ? (
              <div className="pro-pay-buttons">
                <BuyButtons
                  key={product}
                  product={product}
                  profileId={pro.profileId}
                  methods={annual ? pro.methods.year : pro.methods.month}
                  copy={pro.pay}
                  cardLabel={format(annual ? m.payAnnual : m.payMonthly, { price: annual ? pro.prices.year : pro.prices.month })}
                  cardIcon="crown"
                />
              </div>
            ) : (
              <div className="notice">
                <Icon name="shield" />
                <span>{m.noProfile}</span>
              </div>
            )}
            <button type="button" className="btn ghost full" style={{ marginTop: 8 }} onClick={onClose}>
              {m.later}
            </button>
          </section>
        </div>
      </Modal>
  );
}
