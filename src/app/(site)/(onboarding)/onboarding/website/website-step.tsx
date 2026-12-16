"use client";

/*
  eslint-disable @next/next/no-img-element --
  These two images are on the CUSTOMER's domain, which is not knowable ahead
  of time. next/image needs every remote host listed in remotePatterns, so
  optimising them would mean either a wildcard (which turns our optimiser into
  an open image proxy) or a config change per signup. A plain <img> on a
  preview card that is visible for a few seconds is the right trade.
*/

import { ArrowRight, Check, Globe, ImageIcon, Loader2, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { getMessages, type Messages } from "@/lib/i18n/messages";
import { useState } from "react";
import { toast } from "sonner";

import { WIZARD_STEPS, wizardStepIndex } from "@/lib/onboarding/wizard";
import { addWebsite, deleteWebsite } from "@/lib/websites/actions";
import { previewWebsite, type WebsitePreview } from "@/lib/websites/preview";
import { sameHost } from "@/lib/websites/same-host";

import styles from "./website-step.module.css";

/**
 * Step one: the website, and what we can tell about it immediately.
 *
 * The design puts a preview card beside the field — favicon, cover image,
 * platform, region, category — filled in as soon as an address is entered. The
 * full analysis produces richer versions of most of that, but it runs as a
 * background job over tens of seconds, so the card would sit empty at exactly
 * the moment the design shows it populated.
 *
 * So the flow is two steps with one click: a fast look at the homepage to fill
 * the card (one fetch, roughly a second or two), then Continue to actually add
 * the site and start the real analysis. That also means the customer confirms
 * we found the right website before anything is written, which is worth having
 * on its own — a typo in a domain is the most common mistake on this screen and
 * the preview makes it obvious.
 *
 * A failed preview never blocks the form. The site can still be added, because
 * the analysis job will try again on its own schedule where a retry costs the
 * customer nothing.
 */
export function WebsiteStep({
  t = getMessages("en").app.onboarding,
  initialUrl = "",
  plan,
  networkNote = null,
  replaceSiteId = null,
  noSite = null,
}: {
  /** The "no website?" line under the form (page.tsx), or nothing when adding another site. */
  noSite?: React.ReactNode;
  /**
   * Back from the Network funnel's plan step: the website already added.
   * Continuing with the same address goes back to the plans; another address
   * is added and this one removed (only if nothing is billed for it:
   * deleteWebsite refuses otherwise, and it simply stays).
   */
  replaceSiteId?: string | null;
  /**
   * From the Network: where the website goes and why, above the field
   * (client, 2026-12-08: "not clear where to insert the website"). The plan
   * step that follows is then the Network's.
   */
  networkNote?: string | null;
  /** This step's copy, defaulting to English. */
  t?: Messages["app"]["onboarding"];
  /**
   * The address typed into the homepage's "Start free trial" field
   * (?domain=), so the visitor does not type it twice. It only fills the
   * field: nothing is looked up or added until they press the button.
   */
  initialUrl?: string;
  /** The plan whose button was pressed, passed on to the plan step. */
  plan?: string;
} = {}) {
  const router = useRouter();
  const [value, setValue] = useState(initialUrl);
  const [preview, setPreview] = useState<WebsitePreview | null>(null);
  const [looking, setLooking] = useState(false);
  const [pending, setPending] = useState(false);

  /** Looks at the site and fills the card. Never writes anything. */
  async function handleLook(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    // A pasted address routinely carries a trailing space.
    const url = value.trim();
    if (!url) return;

    setLooking(true);
    setPreview(null);
    const result = await previewWebsite(url);
    setLooking(false);

    if (!result.ok) {
      // Adding it would be refused as well: no "you can still continue".
      if (result.refused) {
        toast.error(result.error);
        return;
      }
      /**
       * A warning rather than an error: the address may be perfectly valid
       * and simply blocking our fetch, and the next button still works.
       */
      toast.warning(`${result.error}. You can still continue.`);
      return;
    }
    setPreview(result.data);
  }

  /** Adds the site for real and moves on. */
  async function handleContinue() {
    const url = preview?.url ?? value.trim();
    if (!url) return;
    const network = networkNote ? "&source=network" : "";

    if (replaceSiteId && sameHost(url, initialUrl)) {
      router.replace(`/onboarding/plan?site=${replaceSiteId}${network}`);
      return;
    }

    setPending(true);
    const result = await addWebsite(url);

    if (!result.ok) {
      setPending(false);
      toast.error(result.error);
      return;
    }

    /**
     * Straight to the plan, carrying the site just created.
     *
     * The business profile used to sit between these two. It moved to the
     * dashboard's launch checklist at the client's request, so signup is now
     * website → plan and analysis fills the profile in while they pay.
     *
     * The id matters: without it the next screen falls back to whichever site
     * the switcher last remembered, so a customer adding their second website
     * would be shown the first one's details.
     */
    /*
      replace, not push: the website now exists, so going back to this
      screen would offer to add another one from inside the first one's
      setup. A finished step is not somewhere to return to.
    */
    // The address it replaces, gone (best effort: a billed website is never deleted).
    if (replaceSiteId) await deleteWebsite(replaceSiteId).catch(() => null);
    router.replace(`/onboarding/plan?site=${result.data.id}${plan ? `&plan=${encodeURIComponent(plan)}` : ""}${network}`);
  }

  const hasLooked = preview !== null;
  const domain = preview?.domain ?? typedDomain(value);
  const stepNumber = String(wizardStepIndex("website") + 1).padStart(2, "0");
  const stepCount = String(WIZARD_STEPS.length).padStart(2, "0");

  /*
    Ported 1:1 from the client's funnel design (repget-funnel-business-pro-preview.html,
    website screen): the mockup's classes live in website-step.module.css.
  */
  return (
    <div className={styles.root}>
      <div className={styles.main}>
        <section className={styles.left}>
          <div className={styles.steps}>
            <span className={styles.stepLabel}>STEP {stepNumber}</span>
            <span> / {stepCount}</span>
          </div>
          <h1 className={styles.title}>{t.whatsYourWebsite}</h1>
          <p className={styles.intro}>{t.websiteIntro}</p>

          {networkNote ? (
            <p className={styles.note}>
              <Globe aria-hidden="true" />
              {networkNote}
            </p>
          ) : null}

          <form onSubmit={handleLook} className={styles.websiteForm} noValidate>
            <div className={styles.domainWrap}>
              <span>
                <Globe aria-hidden="true" />
              </span>
              <input
                id="site-url"
                value={value}
                onChange={(event) => {
                  setValue(event.target.value);
                  // The card belongs to the address that produced it.
                  setPreview(null);
                }}
                placeholder={t.websitePlaceholder}
                aria-label={t.websiteAddress}
                aria-describedby="site-url-help"
                autoComplete="url"
                autoCapitalize="none"
                spellCheck={false}
                inputMode="url"
                type="text"
              />
              <button
                type="submit"
                className={styles.checkDomain}
                disabled={looking || !value.trim()}
                aria-label={t.lookUpWebsite}
              >
                {looking ? <Loader2 className={styles.spin} aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
              </button>
            </div>

            {/* The mockup's green line under the field once the address was checked. */}
            {preview ? (
              <div className={styles.status} role="status">
                <Check aria-hidden="true" />
                {preview.platform ? `${t.websiteFound} · ${preview.platform}` : t.websiteFound}
              </div>
            ) : null}

            <button
              type="button"
              onClick={handleContinue}
              disabled={pending || looking || !value.trim()}
              className={styles.continue}
            >
              {pending ? (
                <>
                  <Loader2 className={styles.spin} aria-hidden="true" />
                  {t.addingWebsite}
                </>
              ) : (
                <>
                  {t.continueLabel}
                  <ArrowRight aria-hidden="true" />
                </>
              )}
            </button>
            {/* Shown until the address was checked: the card does the explaining from then on. */}
            {!hasLooked ? (
              <p className={styles.helper} id="site-url-help">
                {t.pressArrow}
              </p>
            ) : null}
          </form>

          {/* No website: the way out (Network: website creation; otherwise website projects). */}
          {noSite ? <p className={styles.helper}>{noSite}</p> : null}
        </section>

        <aside className={styles.right}>
          <div className={styles.browser}>
            <div className={styles.chrome}>
              <div className={styles.lights} aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
              <div className={styles.address}>
                <Globe aria-hidden="true" />
                <span>{domain || "your-website.com"}</span>
              </div>
              <button
                type="button"
                className={styles.refresh}
                aria-label={t.lookUpWebsite}
                disabled={looking || !value.trim()}
                onClick={() => void handleLook()}
              >
                <RotateCw className={looking ? styles.spin : undefined} aria-hidden="true" />
              </button>
            </div>

            {/*
              The cover: the site's og:image, else the mockup's tinted block.
              Never a stock photograph, which would be someone else's business
              above this customer's name.
            */}
            <div className={styles.siteCover}>
              <span className={styles.coverPlaceholder}>
                <ImageIcon aria-hidden="true" />
              </span>
              {preview?.coverUrl ? <img src={preview.coverUrl} alt="" /> : null}
            </div>

            <div className={styles.siteInformation}>
              <div className={styles.siteAvatar}>
                {preview?.faviconUrl ? <img src={preview.faviconUrl} alt="" /> : <Globe aria-hidden="true" />}
              </div>
              <div className={styles.siteCopy}>
                <p className={styles.siteStatus}>
                  {looking ? (
                    <>
                      <Loader2 className={styles.spin} aria-hidden="true" />
                      {t.readingWebsite}
                    </>
                  ) : preview ? (
                    t.websiteFound
                  ) : (
                    t.enterAddressToSee
                  )}
                </p>
                <h2>{preview?.name ?? "Your business"}</h2>
                <p className={styles.siteUrl}>{domain || "your-website.com"}</p>
                {preview && (preview.platform || preview.language) ? (
                  <p className={styles.siteCategory}>
                    {[preview.platform, preview.language?.toUpperCase()].filter(Boolean).join(" · ")}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          {/* The design's caption. Decorative: it says nothing the page has not. */}
          <p className={styles.previewCaption} aria-hidden="true">
            {t.extraordinaryBusinesses}
          </p>
        </aside>
      </div>
    </div>
  );
}

/** The address as typed, reduced to its host, for the card while nothing was checked yet. */
function typedDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
    .replace(/^www\./i, "")
    .split(/[/?#]/)[0]
    .toLowerCase();
}
