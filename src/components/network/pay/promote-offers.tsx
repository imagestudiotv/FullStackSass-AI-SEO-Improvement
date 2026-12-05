"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { buyWithCreditsAction, startClubCheckoutAction } from "@/lib/club/pay-actions";
import type { ClubProductId } from "@/lib/club/pay-config";
import type { PayMethods } from "@/lib/club/pay-prices";
import { format } from "@/lib/i18n/format";
import type { NetworkPayCopy } from "@/lib/i18n/network-pay";

import { Modal } from "../modal";
import { PayIcon, type PayIconName } from "./pay-icon";

/**
 * The design's promotePage offers (cards3 growth-offers) and its "Create
 * your campaign" dialog (checkoutOffer): the target, the way to pay (promo
 * credits when the offer takes them, card / PayPal when configured), the
 * request form for the two editorial offers, and the "not a purchase of
 * backlinks" notice. Payment by credits is immediate; card and PayPal go to
 * the provider and come back to this page. Promote a Post with no post yet
 * opens "Create a post first", whose button opens the feed's composer
 * (/network?compose=1).
 */

export type OfferView = {
  id: ClubProductId;
  icon: PayIconName;
  style: string;
  price: string;
  credits: number;
  creditsAllowed: boolean;
  methods: PayMethods;
  suggested: boolean;
  needsPost: boolean;
  request: boolean;
};

type Method = "credits" | "card" | "paypal";

export function PromoteOffers({
  offers,
  profileId,
  profileName,
  balance,
  posts,
  createPostHref,
  createFirst,
  copy,
  common,
  defaultEmail,
  defaultWebsite,
}: {
  offers: OfferView[];
  profileId: string;
  profileName: string;
  balance: number;
  posts: { id: string; excerpt: string }[];
  createPostHref: string;
  createFirst: { createFirstTitle: string; createFirstBody: string };
  copy: NetworkPayCopy["promote"];
  common: NetworkPayCopy["common"];
  defaultEmail: string;
  defaultWebsite: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<OfferView | null>(null);
  const [needPost, setNeedPost] = useState(false);
  const [method, setMethod] = useState<Method>("credits");
  const [postId, setPostId] = useState(posts[0]?.id ?? "");
  const [request, setRequest] = useState({ email: defaultEmail, website: defaultWebsite, message: "" });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [key, setKey] = useState("");
  const [pending, start] = useTransition();
  const titleId = useId();

  const begin = (offer: OfferView) => {
    if (offer.needsPost && posts.length === 0) {
      setNeedPost(true);
      return;
    }
    const usable: Method[] = [
      ...(offer.creditsAllowed && balance >= offer.credits ? (["credits"] as const) : []),
      ...(offer.methods.card ? (["card"] as const) : []),
      ...(offer.methods.paypal ? (["paypal"] as const) : []),
    ];
    setMethod(usable[0] ?? "credits");
    setError(null);
    setDone(false);
    setKey(crypto.randomUUID());
    setOpen(offer);
  };

  const confirm = () =>
    start(async () => {
      if (!open) return;
      setError(null);
      const input = { product: open.id, profileId, postId: open.needsPost ? postId : null, request: open.request ? request : null };
      if (method === "credits") {
        const result = await buyWithCreditsAction({ ...input, key });
        if (result.ok) {
          setDone(true);
          router.refresh();
        } else setError(format(common.errors[result.error] ?? common.errors.generic, { price: result.price ?? open.credits, balance: result.balance ?? balance }));
        return;
      }
      const result = await startClubCheckoutAction({ ...input, method });
      if (result.ok) window.location.assign(result.url);
      else setError(format(common.errors[result.error] ?? common.errors.generic, { price: open.credits, balance }));
    });

  const offerCopy = (id: ClubProductId) => copy.offers[id as keyof typeof copy.offers];
  const canPay = (offer: OfferView) => (offer.creditsAllowed && balance >= offer.credits) || offer.methods.card || offer.methods.paypal;

  return (
    <>
      <div className="cards3 growth-offers">
        {offers.map((offer, index) => {
          const words = offerCopy(offer.id);
          return (
            <article key={offer.id} className={`panel offer-card growth-offer ${offer.style}`}>
              <div className="growth-offer-top">
                <div className="offer-icon">
                  <PayIcon name={offer.icon} />
                </div>
                {offer.suggested ? <span className="growth-recommended">{copy.suggested}</span> : null}
                <span className="growth-offer-index">0{index + 1}</span>
              </div>
              <div className="growth-offer-label">{words.label}</div>
              <h3>{words.title}</h3>
              <p>{words.desc}</p>
              <div className="growth-offer-price">
                <span className="price">{offer.price}</span>
                <span className="muted small">{words.duration}</span>
              </div>
              <div className="muted small">{offer.creditsAllowed ? format(copy.orCredits, { count: offer.credits }) : copy.oneTime}</div>
              {canPay(offer) ? (
                <button type="button" className="btn growth-offer-button full" onClick={() => begin(offer)}>
                  {words.cta} <PayIcon name="arrow" />
                </button>
              ) : (
                <button type="button" className="btn growth-offer-button full" disabled title={common.comingSoonBody}>
                  {common.comingSoon}
                </button>
              )}
            </article>
          );
        })}
      </div>
      {needPost ? (
        <Modal title={createFirst.createFirstTitle} closeLabel={common.close} onClose={() => setNeedPost(false)}>
          <p className="sub">{createFirst.createFirstBody}</p>
          <div style={{ marginTop: 14 }}>
            <a className="btn primary" href={createPostHref}>
              <PayIcon name="plus" /> {copy.createPost}
            </a>
          </div>
        </Modal>
      ) : null}
      {open ? (
        <div className="overlay" role="presentation" onClick={(event) => event.target === event.currentTarget && setOpen(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <div className="modal-head">
              <h2 id={titleId}>{copy.modalTitle}</h2>
              <button type="button" className="iconbtn" onClick={() => setOpen(null)} aria-label={common.close}>
                <PayIcon name="close" />
              </button>
            </div>
            <div className="modal-body">
              {done ? (
                <div className="stack">
                  <div className="notice">
                    <PayIcon name="checkcircle" />
                    <span>{copy.done}</span>
                  </div>
                  <button type="button" className="btn primary" onClick={() => setOpen(null)}>
                    {common.close}
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    confirm();
                  }}
                >
                  <div className="section-banner" style={{ padding: 16, marginBottom: 16 }}>
                    <div className="feature-icon" style={{ width: 45, height: 45 }}>
                      <PayIcon name={open.icon} />
                    </div>
                    <div className="grow">
                      <h3>{offerCopy(open.id).title}</h3>
                      <p>{offerCopy(open.id).desc}</p>
                      <div className="muted small" style={{ marginTop: 5 }}>
                        {offerCopy(open.id).duration}
                      </div>
                    </div>
                    <div className="metric" style={{ fontSize: 23 }}>
                      {open.price}
                    </div>
                  </div>
                  {open.needsPost ? (
                    posts.length === 0 ? (
                      <div className="notice" style={{ marginBottom: 15 }}>
                        <PayIcon name="message" />
                        <span>
                          {copy.noPosts}{" "}
                          <a className="textlink" href={createPostHref}>
                            {copy.createPost}
                          </a>
                        </span>
                      </div>
                    ) : (
                      <div className="field">
                        <label htmlFor={`${titleId}-post`}>{copy.post}</label>
                        <select id={`${titleId}-post`} value={postId} onChange={(event) => setPostId(event.target.value)}>
                          {posts.map((post) => (
                            <option key={post.id} value={post.id}>
                              {post.excerpt}
                            </option>
                          ))}
                        </select>
                      </div>
                    )
                  ) : (
                    <div className="field">
                      <label htmlFor={`${titleId}-target`}>{copy.target}</label>
                      <select id={`${titleId}-target`} disabled value={profileId}>
                        <option value={profileId}>{profileName}</option>
                      </select>
                    </div>
                  )}
                  {open.request ? (
                    <>
                      <div className="field">
                        <label htmlFor={`${titleId}-email`}>{copy.requestEmail}</label>
                        <input id={`${titleId}-email`} type="email" required maxLength={254} value={request.email} onChange={(event) => setRequest({ ...request, email: event.target.value })} />
                      </div>
                      <div className="field">
                        <label htmlFor={`${titleId}-website`}>{copy.requestWebsite}</label>
                        <input id={`${titleId}-website`} required maxLength={500} value={request.website} onChange={(event) => setRequest({ ...request, website: event.target.value })} />
                      </div>
                      <div className="field">
                        <label htmlFor={`${titleId}-message`}>{copy.requestMessage}</label>
                        <textarea id={`${titleId}-message`} required maxLength={1500} value={request.message} onChange={(event) => setRequest({ ...request, message: event.target.value })} />
                        <span className="hint">{copy.requestHint}</span>
                      </div>
                    </>
                  ) : null}
                  <div className="field">
                    <label>{copy.method}</label>
                    {open.creditsAllowed ? (
                      <label className="checkrow" style={{ padding: 11, border: "1px solid var(--line)", borderRadius: 8 }}>
                        <input type="radio" name="payment" value="credits" checked={method === "credits"} disabled={balance < open.credits} onChange={() => setMethod("credits")} />
                        <span className="grow">{format(copy.creditsOption, { count: balance })}</span>
                        <b>{format(copy.creditsCost, { count: open.credits })}</b>
                      </label>
                    ) : null}
                    {open.methods.card ? (
                      <label className="checkrow" style={{ padding: 11, border: "1px solid var(--line)", borderRadius: 8 }}>
                        <input type="radio" name="payment" value="card" checked={method === "card"} onChange={() => setMethod("card")} />
                        <span className="grow">{copy.cardOption}</span>
                        <b>{open.price}</b>
                      </label>
                    ) : null}
                    {open.methods.paypal ? (
                      <label className="checkrow" style={{ padding: 11, border: "1px solid var(--line)", borderRadius: 8 }}>
                        <input type="radio" name="payment" value="paypal" checked={method === "paypal"} onChange={() => setMethod("paypal")} />
                        <span className="grow">{copy.paypalOption}</span>
                        <b>{open.price}</b>
                      </label>
                    ) : null}
                  </div>
                  <div className="notice">
                    <PayIcon name="shield" />
                    <span>{copy.disclaimer}</span>
                  </div>
                  {error ? (
                    <p className="rgn-error" role="alert" style={{ marginTop: 10 }}>
                      {error}
                    </p>
                  ) : null}
                  <div className="form-footer">
                    <button type="button" className="btn" onClick={() => setOpen(null)}>
                      {common.cancel}
                    </button>
                    <button type="submit" className="btn primary" disabled={pending || (open.needsPost && posts.length === 0)}>
                      <PayIcon name="check" /> {pending ? common.working : copy.confirm}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
