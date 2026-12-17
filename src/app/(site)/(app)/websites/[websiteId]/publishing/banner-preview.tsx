"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { bannerContents, bannerHtml, bannerVariant, readBannerCustom, type BannerLogo } from "@/lib/articles/blocks/banner-html";
import type { SiteLook } from "@/lib/brand/site-look";
import type { Messages } from "@/lib/i18n/messages";

import type { ArticleSettingsValues } from "./settings-model";

/**
 * The article banners as an article will show them, drawn live from the
 * form's values with the same code the article uses (lib/articles/blocks/
 * banner-html.ts). Texts left empty show the plain fallback here; in an
 * article they are written for its subject. The logo is the one the site
 * analysis found: if it does not load here, the name badge is shown, as an
 * article would. The colours, the picture and the telephone number are the
 * ones read from the website (lib/brand/site-look.ts), in the website's own
 * layout; an article looks for a page and a picture closer to its subject.
 */
export function BannerPreview({
  values,
  site,
  websiteId,
  look = null,
  t,
}: {
  values: ArticleSettingsValues;
  websiteId: string;
  look?: SiteLook | null;
  site: { name: string; homeUrl: string; language: string | null; logo: BannerLogo | null };
  t: Messages["app"]["article"];
}) {
  /** The addresses of the pictures that did not load here. */
  const [failed, setFailed] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);

  const html = useMemo(() => {
    // The logo with the size and tone seen when the site was read, when it is the same one.
    const logo = site.logo && site.logo.url !== look?.logo?.url ? site.logo : (look?.logo ?? site.logo);
    const picture = look?.picture && !failed.includes(look.picture.url) ? { ...look.picture, alt: look.picture.alt || site.name, caption: null } : null;
    const contents = bannerContents({
      settings: {
        enabled: values.articleBanners,
        header: values.articleBannerHeader,
        footer: values.articleBannerFooter,
        custom: readBannerCustom({
          buttonText: values.bannerButtonText,
          buttonUrl: values.bannerButtonUrl,
          headerHeadline: values.bannerHeaderHeadline,
          headerLine: values.bannerHeaderLine,
          footerHeadline: values.bannerFooterHeadline,
          footerLine: values.bannerFooterLine,
          color: values.bannerColor,
          buttonColor: values.bannerButtonColor,
        }),
      },
      brand: {
        name: site.name,
        color: values.brandColor || (look?.color ?? null),
        second: values.brandColor || values.bannerColor ? null : (look?.second ?? null),
        background: look?.dark ? look.background : null,
        variant: bannerVariant(websiteId),
        logo: logo && failed.includes(logo.url) ? null : logo,
      },
      language: site.language,
      homeUrl: site.homeUrl,
      words: null,
      extras: { second: look?.page ?? null, picture, phone: look?.phone ?? null },
    });
    return {
      header: contents.header ? bannerHtml(contents.header) : null,
      footer: contents.footer ? bannerHtml(contents.footer) : null,
    };
  }, [values, site, websiteId, look, failed]);

  // A logo that does not load: the name badge instead; a picture: none. Error events do not bubble, so they are caught on the way down.
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const onError = (event: Event) => {
      if (!(event.target instanceof HTMLImageElement)) return;
      const address = event.target.getAttribute("src") ?? "";
      setFailed((current) => (current.includes(address) ? current : [...current, address]));
    };
    element.addEventListener("error", onError, true);
    return () => element.removeEventListener("error", onError, true);
  }, []);

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t.bannerPreview}</p>
      <div ref={box} className="space-y-3 rounded-lg border bg-white p-3 text-[15px] leading-7 text-neutral-900 sm:p-5" onClickCapture={(event) => event.preventDefault()}>
        {html.header || html.footer ? (
          <>
            {html.header ? <div dangerouslySetInnerHTML={{ __html: html.header }} /> : null}
            {html.footer ? <div dangerouslySetInnerHTML={{ __html: html.footer }} /> : null}
          </>
        ) : (
          <p className="text-sm text-neutral-500">{t.bannerPreviewOff}</p>
        )}
      </div>
      <p className="text-xs leading-5 text-muted-foreground">{t.bannerPreviewNote}</p>
    </div>
  );
}
