"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { bannerContents, bannerHtml, readBannerCustom, type BannerLogo } from "@/lib/articles/blocks/banner-html";
import type { Messages } from "@/lib/i18n/messages";

import type { ArticleSettingsValues } from "./settings-model";

/**
 * The article banners as an article will show them, drawn live from the
 * form's values with the same code the article uses (lib/articles/blocks/
 * banner-html.ts). Texts left empty show the plain fallback here; in an
 * article they are written for its subject. The logo is the one the site
 * analysis found: if it does not load here, the name badge is shown, as an
 * article would.
 */
export function BannerPreview({
  values,
  site,
  t,
}: {
  values: ArticleSettingsValues;
  site: { name: string; homeUrl: string; language: string | null; logo: BannerLogo | null };
  t: Messages["app"]["article"];
}) {
  const [logoFailed, setLogoFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const html = useMemo(() => {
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
      brand: { name: site.name, color: values.brandColor || null, logo: logoFailed ? null : site.logo },
      language: site.language,
      homeUrl: site.homeUrl,
      words: null,
    });
    return {
      header: contents.header ? bannerHtml(contents.header) : null,
      footer: contents.footer ? bannerHtml(contents.footer) : null,
    };
  }, [values, site, logoFailed]);

  // A logo that does not load: the name badge instead. Error events do not bubble, so they are caught on the way down.
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const onError = (event: Event) => {
      if (event.target instanceof HTMLImageElement) setLogoFailed(true);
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
