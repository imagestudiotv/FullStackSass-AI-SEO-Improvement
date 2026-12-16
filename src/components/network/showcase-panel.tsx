"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { OFFER_REL } from "@/lib/club/links";
import { removeShowcaseItemAction, startClubCheckoutAction } from "@/lib/club/pay-actions";
import { SHOWCASE_ITEMS, SHOWCASE_TEXT_MAX, SHOWCASE_TITLE_MAX, type ShowcaseIcon } from "@/lib/club/pay-config";
import type { PayMethods } from "@/lib/club/pay-prices";
import { saveShowcaseCardAction } from "@/lib/club/profile-actions";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import type { ProfileCopy } from "@/lib/i18n/network-profile";
import { smallest } from "@/lib/images/small-copy";

import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { MessageButton } from "./message-modal";
import { Modal } from "./modal";
import { cropToWebp } from "./profile-image";
import { ProfileIcon } from "./profile-icon";
import { showToast } from "./profile-toast";
import { RankButton, type RankCopy } from "./rank-button";

/**
 * The product & service showcase on the profile (the design's
 * showcasePanel, serviceCards, serviceArtwork, showcaseCheckout,
 * productModal, delete-product and service-details): EUR 4.99 once for any
 * plan. Visitors see the active cards; the owner sees the locked panel
 * (with a private preview of drafted cards) or the active one with edit and
 * remove on each card and the empty placements to fill.
 */

export type ShowcaseCard = { position: number; title: string; description: string | null; url: string | null; imageUrl: string | null; icon: ShowcaseIcon };
export type ShowcaseCopy = ProfileCopy["showcase"] & { close: string; generic: string; imageErrors: ProfileCopy["image"]["errors"]; bad: string };

type Member = { id: string; name: string; handle: string; logoUrl: string | null; rp: number; href: string; /** The rel of its offers' links; OFFER_REL unless the page says otherwise (a RepGet team profile). */ offerRel?: string };

/** `large`: in the details window, where the card's smaller copy would be soft. */
function Artwork({ item, index, member, copy, large = false }: { item: ShowcaseCard; index: number; member: Member; copy: ShowcaseCopy; large?: boolean }) {
  if (item.imageUrl) {
    return (
      <div className="service-art service-art-photo">
        {/* eslint-disable-next-line @next/next/no-img-element -- the member's uploaded picture in our image bucket. */}
        <img src={large ? item.imageUrl : smallest(item.imageUrl)} alt={item.title} loading="lazy" decoding="async" />
      </div>
    );
  }
  const theme = index % 3 === 0 ? "ink" : index % 3 === 1 ? "blue" : "sage";
  return (
    <div className={`service-art designed-service ${theme}`}>
      <div className="service-art-label">{member.name}</div>
      <div className="service-art-main">
        <strong>{item.title || copy.yourService}</strong>
        <span className="service-art-graphic">
          <ProfileIcon name={item.icon} className="xl" />
        </span>
      </div>
      <div className="service-art-foot">
        <span>{copy.discover}</span>
        <Icon name="arrow" />
      </div>
    </div>
  );
}

function Cards({
  items,
  member,
  owner,
  preview,
  copy,
  onAdd,
  onEdit,
  onRemove,
  onDetails,
}: {
  items: ShowcaseCard[];
  member: Member;
  owner: boolean;
  preview: boolean;
  copy: ShowcaseCopy;
  onAdd: () => void;
  onEdit: (item: ShowcaseCard) => void;
  onRemove: (item: ShowcaseCard) => void;
  onDetails: (item: ShowcaseCard) => void;
}) {
  if (!items.length && !owner) return <div className="profile-empty-note">{copy.none}</div>;
  const empty = owner && !preview ? Array.from({ length: Math.max(0, SHOWCASE_ITEMS - items.length) }, (_, index) => items.length + index + 1) : [];
  return (
    <div className="featured-service-grid rich-service-grid">
      {items.slice(0, SHOWCASE_ITEMS).map((item, index) => (
        <article key={item.position} className={`featured-service rich-service ${preview ? "" : "service-clickable"}`.trim()}>
          <Artwork item={item} index={index} member={member} copy={copy} />
          <div className="rich-service-body">
            <div className="row between service-card-kicker">
              <span>{member.name}</span>
              {owner && !preview ? (
                <div className="row service-edit-controls" style={{ gap: 3 }}>
                  <button type="button" className="iconbtn" title={copy.editAria} aria-label={copy.editAria} onClick={() => onEdit(item)}>
                    <Icon name="edit" />
                  </button>
                  <button type="button" className="iconbtn" title={copy.removeAria} aria-label={copy.removeAria} onClick={() => onRemove(item)}>
                    <Icon name="close" />
                  </button>
                </div>
              ) : null}
            </div>
            <h3>{item.title}</h3>
            {item.description ? <p>{item.description}</p> : null}
            <div className="service-bottom">
              {preview ? (
                <span className="muted small">{copy.previewCard}</span>
              ) : item.url ? (
                <a className="service-link service-stretched-link" href={item.url} target="_blank" rel={member.offerRel ?? OFFER_REL}>
                  {copy.viewOffer} <Icon name="external" className="sm" />
                </a>
              ) : (
                <button type="button" className="service-link service-stretched-link" onClick={() => onDetails(item)}>
                  <Icon name="arrow" className="sm" /> {copy.viewOffer}
                </button>
              )}
            </div>
          </div>
        </article>
      ))}
      {empty.map((placement) => (
        <button key={placement} type="button" className="empty-service-slot" onClick={onAdd}>
          <span>
            <Icon name="plus" className="xl" />
          </span>
          <b>{copy.slotTitle}</b>
          <small>{format(copy.slot, { number: placement })}</small>
        </button>
      ))}
    </div>
  );
}

type Open = { kind: "checkout" } | { kind: "product"; item: ShowcaseCard | null } | { kind: "remove"; item: ShowcaseCard } | { kind: "details"; item: ShowcaseCard } | null;

export function ShowcasePanel({
  member,
  owner,
  active,
  featured,
  items,
  price,
  methods,
  servicesHref,
  locale,
  copy,
  rankCopy,
}: {
  member: Member;
  owner: boolean;
  active: boolean;
  /** The Overview's panel ("Featured services" + "See all"); else the Products & services tab. */
  featured: boolean;
  items: ShowcaseCard[];
  /** "€4.99" in the page's language. */
  price: string;
  methods: PayMethods;
  servicesHref: string;
  locale: Locale;
  copy: ShowcaseCopy;
  rankCopy: RankCopy;
}) {
  const [open, setOpen] = useState<Open>(null);
  if (!active && !owner) return null;
  const title = featured ? copy.featured : copy.all;
  const handlers = {
    onAdd: () => setOpen(items.length >= SHOWCASE_ITEMS ? null : { kind: "product", item: null }),
    onEdit: (item: ShowcaseCard) => setOpen({ kind: "product", item }),
    onRemove: (item: ShowcaseCard) => setOpen({ kind: "remove", item }),
    onDetails: (item: ShowcaseCard) => setOpen({ kind: "details", item }),
  };
  const close = () => setOpen(null);
  return (
    <>
      {!active ? (
        <div className="panel pad showcase-lock-panel">
          <div className="section-head">
            <h3>{title}</h3>
            <span className="showcase-premium-tag">
              <Icon name="lock" className="sm" /> {copy.premium}
            </span>
          </div>
          <div className="showcase-unlock">
            <div className="grow">
              <div className="showcase-unlock-title">{copy.lockTitle}</div>
              <p>{copy.lockBody}</p>
              <div className="showcase-price">
                <b>{price}</b>
                <span>{copy.oneTime}</span>
              </div>
            </div>
            <button type="button" className="btn primary" onClick={() => setOpen({ kind: "checkout" })}>
              {copy.unlock} <Icon name="arrow" />
            </button>
          </div>
          {items.length ? (
            <>
              <div className="showcase-preview-caption">{copy.preview}</div>
              <Cards items={items} member={member} owner={owner} preview copy={copy} {...handlers} />
            </>
          ) : null}
        </div>
      ) : (
        <div className="panel pad showcase-panel">
          <div className="section-head">
            <h3>{title}</h3>
            <div className="row" style={{ gap: 8 }}>
              {owner ? (
                <>
                  <span className="showcase-active-label">
                    <Icon name="checkcircle" className="sm" /> {format(copy.active, { count: items.length })}
                  </span>
                  {items.length < SHOWCASE_ITEMS ? (
                    <button type="button" className="textlink" onClick={handlers.onAdd}>
                      <Icon name="plus" className="sm" /> {copy.add}
                    </button>
                  ) : null}
                </>
              ) : null}
              {featured ? (
                <Link className="textlink" href={servicesHref}>
                  <Icon name="arrow" className="sm" /> {copy.seeAll}
                </Link>
              ) : null}
            </div>
          </div>
          <Cards items={items} member={member} owner={owner} preview={false} copy={copy} {...handlers} />
        </div>
      )}
      {open?.kind === "checkout" ? <CheckoutModal member={member} items={items} price={price} methods={methods} copy={copy} onClose={close} /> : null}
      {open?.kind === "product" ? <ProductModal member={member} item={open.item} copy={copy} onClose={close} /> : null}
      {open?.kind === "remove" ? <RemoveModal member={member} item={open.item} copy={copy} onClose={close} /> : null}
      {open?.kind === "details" ? (
        <DetailsModal member={member} item={open.item} index={items.indexOf(open.item)} owner={owner} locale={locale} copy={copy} rankCopy={rankCopy} onClose={close} onEdit={() => setOpen({ kind: "product", item: open.item })} />
      ) : null}
    </>
  );
}

function CheckoutModal({ member, items, price, methods, copy, onClose }: { member: Member; items: ShowcaseCard[]; price: string; methods: PayMethods; copy: ShowcaseCopy; onClose: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const pay = (method: "card" | "paypal") =>
    start(async () => {
      setError(null);
      const result = await startClubCheckoutAction({ product: "showcase", profileId: member.id, method }).catch(() => null);
      if (result?.ok) window.location.assign(result.url);
      else setError(copy.generic);
    });
  const none = () => undefined;
  return (
    <Modal title={copy.checkout.title} size="wide" closeLabel={copy.close} onClose={onClose}>
      <div className="showcase-purchase-hero">
        <div className="eyebrow">{copy.checkout.eyebrow}</div>
        <h2>{copy.checkout.heading}</h2>
        <p>{copy.checkout.body}</p>
        <div className="showcase-price">
          <b>{price}</b>
          <span>{copy.checkout.payOnce}</span>
        </div>
      </div>
      {items.length ? <Cards items={items} member={member} owner preview copy={copy} onAdd={none} onEdit={none} onRemove={none} onDetails={none} /> : null}
      <div className="showcase-purchase-features">
        {copy.checkout.features.map((text) => (
          <div key={text}>
            <Icon name="checkcircle" /> {text}
          </div>
        ))}
      </div>
      <div className="notice">
        <Icon name="shield" />
        <span>{copy.checkout.note}</span>
      </div>
      {error ? (
        <p className="rgn-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="form-footer">
        <button type="button" className="btn" onClick={onClose}>
          {copy.checkout.cancel}
        </button>
        {methods.paypal ? (
          <button type="button" className="btn" disabled={pending} onClick={() => pay("paypal")} data-pay="paypal">
            {copy.checkout.paypal}
          </button>
        ) : null}
        {methods.card ? (
          <button type="button" className="btn primary" disabled={pending} onClick={() => pay("card")} data-pay="card">
            <Icon name="check" /> {format(copy.checkout.activate, { price })}
          </button>
        ) : null}
        {!methods.card && !methods.paypal ? <span className="muted small" data-testid="pay-soon">{copy.checkout.soon}</span> : null}
      </div>
    </Modal>
  );
}

function ProductModal({ member, item, copy, onClose }: { member: Member; item: ShowcaseCard | null; copy: ShowcaseCopy; onClose: () => void }) {
  const router = useRouter();
  const [values, setValues] = useState({ title: item?.title ?? "", description: item?.description ?? "", url: item?.url ?? "", icon: item?.icon ?? "box", removeImage: false });
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // The picture from the file field, a click anywhere on the preview box or a drop on it (Daniel, 2026-12-08: "make this space clickable").
  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 10 * 1024 * 1024) {
      setError(copy.bad);
      return;
    }
    try {
      const blob = await cropToWebp(file, 1200, 900, true);
      setImage({ blob, url: URL.createObjectURL(blob) });
      setError(null);
    } catch {
      setError(copy.imageErrors.read);
    }
  };
  const draft: ShowcaseCard = { position: item?.position ?? 0, title: values.title, description: values.description, url: values.url, icon: values.icon as ShowcaseIcon, imageUrl: values.removeImage ? null : (item?.imageUrl ?? null) };
  return (
    <Modal title={item ? copy.modal.editTitle : copy.modal.addTitle} sub={copy.modal.sub} size="wide" closeLabel={copy.close} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          start(async () => {
            const form = new FormData();
            form.set("profileId", member.id);
            if (item) form.set("position", String(item.position));
            form.set("title", values.title);
            form.set("description", values.description);
            form.set("url", values.url);
            form.set("icon", values.icon);
            if (image) form.set("image", new File([image.blob], "showcase.webp", { type: "image/webp" }));
            else if (values.removeImage) form.set("removeImage", "yes");
            const result = await saveShowcaseCardAction(form).catch(() => null);
            if (result?.ok) {
              showToast(item ? copy.modal.saved : copy.modal.added);
              onClose();
              router.refresh();
              return;
            }
            const code = result && !result.ok ? result.error : "generic";
            setError((copy.errors as Record<string, string>)[code] ?? (copy.imageErrors as Record<string, string>)[code] ?? copy.generic);
          });
        }}
      >
        <div
          className={`service-edit-preview service-dropzone ${dragging ? "dragging" : ""}`.trim()}
          role="button"
          tabIndex={0}
          aria-label={copy.modal.imageLabel}
          aria-controls="serviceImageFile"
          onClick={() => fileInput.current?.click()}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            fileInput.current?.click();
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void pick(event.dataTransfer.files?.[0]);
          }}
        >
          {image ? (
            <div className="service-art service-art-photo">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob: URL) of the picture being chosen. */}
              <img src={image.url} alt={values.title} />
            </div>
          ) : item || values.title ? (
            <Artwork item={draft} index={Math.max(0, (item?.position ?? 1) - 1)} member={member} copy={copy} />
          ) : (
            <div className="service-upload-placeholder">
              <ProfileIcon name="image" className="xl" />
              <b>{copy.modal.placeholderTitle}</b>
              <span>{copy.modal.recommended}</span>
            </div>
          )}
        </div>
        <div className="field">
          <label htmlFor="serviceImageFile">{copy.modal.imageLabel}</label>
          <input ref={fileInput} id="serviceImageFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => void pick(event.target.files?.[0])} />
          <span className="hint">{copy.modal.imageHint}</span>
          {item?.imageUrl ? (
            <label className="checkrow">
              <input type="checkbox" checked={values.removeImage} onChange={(event) => setValues({ ...values, removeImage: event.target.checked })} /> {copy.modal.useDefault}
            </label>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="service-title">{copy.modal.name} *</label>
          <input id="service-title" required maxLength={SHOWCASE_TITLE_MAX} value={values.title} placeholder={copy.modal.namePh} onChange={(event) => setValues({ ...values, title: event.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="service-desc">{copy.modal.desc} *</label>
          <textarea id="service-desc" required maxLength={SHOWCASE_TEXT_MAX} value={values.description} placeholder={copy.modal.descPh} onChange={(event) => setValues({ ...values, description: event.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="service-url">{copy.modal.url}</label>
          <input id="service-url" maxLength={500} value={values.url} placeholder={copy.modal.urlPh} onChange={(event) => setValues({ ...values, url: event.target.value })} />
        </div>
        {/* 12 Dec 2026 (Daniel): no "Artwork style" choice; a card keeps its artwork (new ones the default) and the column stays. */}
        <div className="notice">
          <Icon name="shield" />
          <span>{copy.modal.notice}</span>
        </div>
        {error ? (
          <p className="rgn-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="form-footer">
          <button type="submit" className="btn primary" disabled={pending}>
            <Icon name={item ? "check" : "plus"} /> {item ? copy.modal.save : copy.modal.add}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RemoveModal({ member, item, copy, onClose }: { member: Member; item: ShowcaseCard; copy: ShowcaseCopy; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Modal title={copy.remove.title} size="narrow" closeLabel={copy.close} onClose={onClose}>
      <p className="sub">{copy.remove.body}</p>
      <div className="form-footer">
        <button type="button" className="btn" onClick={onClose}>
          {copy.checkout.cancel}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await removeShowcaseItemAction(member.id, item.position).catch(() => null);
              if (result?.ok) {
                showToast(copy.remove.done);
                onClose();
                router.refresh();
              } else showToast(copy.generic, "error");
            })
          }
        >
          <Icon name="close" /> {copy.remove.confirm}
        </button>
      </div>
    </Modal>
  );
}

function DetailsModal({
  member,
  item,
  index,
  owner,
  locale,
  copy,
  rankCopy,
  onClose,
  onEdit,
}: {
  member: Member;
  item: ShowcaseCard;
  index: number;
  owner: boolean;
  locale: Locale;
  copy: ShowcaseCopy;
  rankCopy: RankCopy;
  onClose: () => void;
  onEdit: () => void;
}) {
  return (
    <Modal title={item.title} size="wide" closeLabel={copy.close} onClose={onClose}>
      <div className="service-edit-preview">
        <Artwork item={item} index={Math.max(0, index)} member={member} copy={copy} large />
      </div>
      <div className="row" style={{ margin: "14px 0" }}>
        <Avatar name={member.name} handle={member.handle} logoUrl={member.logoUrl} />
        <div className="row flexwrap grow" style={{ gap: 5 }}>
          <b>{member.name}</b>
          <RankButton name={member.name} handle={member.handle} logoUrl={member.logoUrl} total={member.rp} locale={locale} copy={rankCopy} />
        </div>
      </div>
      {item.description ? <p className="sub" style={{ whiteSpace: "pre-line" }}>{item.description}</p> : null}
      <div className="notice" style={{ marginTop: 12 }}>
        <Icon name="help" />
        <span>{copy.details.noLink}</span>
      </div>
      <div className="form-footer">
        {owner ? (
          <button type="button" className="btn primary" onClick={onEdit}>
            <Icon name="edit" /> {copy.details.edit}
          </button>
        ) : (
          <>
            <Link className="btn" href={member.href} onClick={onClose}>
              <Icon name="user" /> {copy.details.viewProfile}
            </Link>
            <MessageButton handle={member.handle} name={member.name} logoUrl={member.logoUrl} locale={locale} className="btn primary" label={format(copy.details.contact, { name: member.name })} />
          </>
        )}
      </div>
    </Modal>
  );
}
