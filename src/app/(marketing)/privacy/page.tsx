import { LegalPage } from "../legal-page";
import { CookieSettingsButton } from "@/components/consent-banner";
import { adsenseConfig } from "@/lib/ads/adsense-config";
import { SUPPORT_EMAIL } from "@/lib/config/site";
import { consentNoticeRegionOnly } from "@/lib/consent-region";
import { consentMode } from "@/lib/google-analytics";
import { metaPixelId } from "@/lib/meta-pixel";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

export const metadata = {
  title: "Privacy Policy",
  description:
    "What data RepGet collects, why, how it is stored and protected, who we share it with, how long we keep it and your rights.",
  ...publicPageMetadata("/privacy"),
};

/**
 * The cookie section's sentence for the EU-only cookie notice (owner-approved,
 * 2026-12-10): said only while NEXT_PUBLIC_CONSENT_NOTICE_REGION=eu, the
 * deployment where it is true (lib/consent-region.ts, "option B").
 */
const OUTSIDE_EU_COOKIES = "Outside the EU/EEA, the UK and Switzerland, cookies are on by default; you can turn them off any time in Cookie settings.";

/**
 * Privacy policy.
 *
 * Required before Google will accept OAuth verification, and the analytics
 * scopes make that verification mandatory before real customers can connect
 * Search Console or Analytics.
 *
 * Every claim below describes what the code actually does — the Google scopes
 * really are read-only, credentials really are encrypted with AES-256-GCM, and
 * customer data really is scoped per organization. Nothing here is aspirational,
 * because a privacy policy that overstates the protections is worse than none.
 */
export default function PrivacyPage() {
  // Set per deployment (lib/google-analytics.ts); the policy says which one runs.
  const advanced = consentMode() === "advanced";
  // The Meta Pixel (lib/meta-pixel.ts) is described only while it is configured.
  const meta = metaPixelId() !== null;
  // The blog's AdSense units (components/ads/article-ads.tsx) are described only while AdSense is on.
  const ads = adsenseConfig(process.env).client !== null;
  // The cookie notice only in the EU/EEA, the UK and Switzerland, consent granted by default elsewhere (lib/consent-region.ts).
  const regionOnly = consentNoticeRegionOnly(process.env.NEXT_PUBLIC_CONSENT_NOTICE_REGION);
  return (
    <LegalPage title="Privacy Policy" updated={regionOnly ? "10 December 2026" : ads ? "20 November 2026" : meta ? "18 November 2026" : "19 October 2026"}>
      <p>
        This policy explains what information RepGet (&quot;we&quot;,
        &quot;the service&quot;) collects, why we collect it, and what we do
        with it. It applies to everyone who uses the service.
      </p>

      <h2>Who we are</h2>
      <p>
        RepGet is a service that analyses a customer&apos;s website,
        researches search terms, writes articles, and publishes them to that
        customer&apos;s own website. If you have a question about this policy or
        about your data, contact us at{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>

      <h2>What we collect</h2>
      <p>
        <strong>Account information.</strong> Your name, email address, and (if
        you sign in with Google) your Google profile photo. We use this to
        identify you and to contact you about your account.
      </p>
      <p>
        <strong>Your website content.</strong> When you add a website, we fetch
        its public pages and store the text, headings, links and images we find,
        so we can understand what your business does and check the site for
        problems. We only fetch pages that are publicly available to anyone.
      </p>
      <p>
        <strong>Search and analytics data.</strong> If you connect Google Search
        Console or Google Analytics, we import performance figures - searches,
        clicks, impressions, rankings, sessions and page views - so we can show
        you how your pages perform. See &quot;Google user data&quot; below.
      </p>
      <p>
        <strong>Integration credentials.</strong> If you connect your website -
        WordPress, Ghost, Shopify or your own webhook - or a Google account, we
        store the credentials needed to keep that connection working.
      </p>
      <p>
        <strong>Payment information.</strong> Payments are processed by Stripe.
        We never see or store your full card details; we keep only the
        subscription status and a customer reference from Stripe.
      </p>
      <p>
        <strong>Usage records.</strong> We record which operations ran for your
        account - pages crawled, articles written, external API calls - so we
        can enforce plan limits and understand our own costs.
      </p>
      <p>
        <strong>Visit statistics.</strong> We count visits with Vercel Web
        Analytics, which gives us aggregate figures: which pages are viewed,
        which website sent the visitor, and the visitor&apos;s country,
        browser, operating system and type of device. It uses no cookies, does
        not follow you across other websites, and builds no profile of you.
        Before a page address is sent we strip everything after the path and
        any invitation code or record ID in it; pages in our admin area are
        not counted at all.
      </p>
      <p>
        <strong>Google Analytics and Google Ads, only if you accept.</strong>{" "}
        On our public pages and the sign-in pages - never inside your account -
        we ask whether we may use cookies from Google Analytics and Google Ads.{" "}
        {advanced
          ? "Until you answer, Google's tags load without cookies and send Google only cookieless signals (that a page was viewed, from which kind of browser and device), which Google uses to estimate the visits it cannot count. If you decline, they stop."
          : "Nothing is loaded from Google unless you accept."}{" "}
        If you accept, Google Analytics sets two cookies (<code>_ga</code> and{" "}
        <code>_ga_</code> followed by our property code, kept for 13 months)
        to recognise a returning browser, and records which pages are viewed,
        which website or ad sent you, your approximate location (country and
        city) and your browser and device. Page addresses are cleaned in the
        same way before they are sent, keeping only the campaign tags that say
        which ad or link brought you (such as <code>utm_source</code> or
        Google&apos;s <code>gclid</code>). Google Ads may set its own cookies
        (names starting with <code>_gcl_</code>) to tell us when a visit from
        one of our ads leads to a sign-up, and to show our ads to people who
        have visited.
      </p>
      <p>
        <strong>Sign-ups and payments, if you accepted.</strong> When you
        create an account, start your free trial, or make the first
        payment of a subscription, we tell Google Analytics that this
        happened - for a payment, the plan, the amount and the currency -
        linked to the Google Analytics cookie of the browser in which you
        accepted. We never send your name, your email address, or anything
        about your websites or articles. Google says Google Analytics does not
        log or store IP addresses. Google keeps Google Analytics records for at
        most 14 months, processes them for us under its data processing
        terms, and may do so in the United States under the EU-US Data
        Privacy Framework. If you decline, no Google cookie is set and nothing
        about your account is sent to Google.
      </p>
      {ads ? (
        <p>
          <strong>Google ads on our blog, only if you accept.</strong> Our
          blog articles - and no other page - show ads from Google AdSense.
          The same answer covers them: nothing is loaded from AdSense unless
          you accept, and never inside your account. If you accept, Google may
          use cookies and similar identifiers to choose, measure and limit the
          ads it shows you, as described in Google&apos;s{" "}
          <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener noreferrer">
            advertising policies
          </a>
          . We do not send Google anything about you or your account for
          these ads. If you decline, the blog shows no ads.
        </p>
      ) : null}
      {meta ? (
        <p>
          <strong>Meta (Facebook), only if you accept.</strong> The same
          answer covers the Meta Pixel and Meta&apos;s Conversions API, which
          measure our Facebook and Instagram ads. With JavaScript on, nothing
          is loaded from Meta unless you accept, and never inside your account
          except to report a sign-up, the start of a checkout or the start of
          a free trial. With JavaScript off, the cookie banner cannot be shown,
          and your browser loads one invisible image from Meta for each page
          you open, which tells Meta that the page was viewed and lets Meta
          read or set its own cookies. If you accept, the pixel sets
          a cookie, <code>_fbp</code> (and <code>_fbc</code> when you arrive
          from one of our ads), and tells Meta which public pages you view,
          which ad sent you, and when you ask for a free audit, create an
          account or start your free trial. Our server tells Meta about the
          same steps, about starting a checkout, and about your first
          subscription payment (its amount and plan), with your IP address,
          your browser&apos;s name and version, those cookies, and a
          scrambled (SHA-256 hashed) copy of your email address and account
          number, so Meta can match them to its ads. The pixel never runs on
          a page whose address carries anything beyond the page itself and
          campaign tags, and we never send Meta your name or anything about
          your websites or articles. Meta may process this data in the United
          States under the EU-US Data Privacy Framework. If you decline, the
          pixel stops, its cookies are deleted, and our server sends nothing
          more about you.
        </p>
      ) : null}

      <h2>Google user data</h2>
      <p>
        If you choose to connect Google Search Console or Google Analytics, we
        request these permissions:
      </p>
      <ul>
        <li>
          <strong>Search Console (read only)</strong> - to read which searches
          brought people to your website, and how your pages rank.
        </li>
        <li>
          <strong>Analytics (read only)</strong> - to read visitor and session
          figures for your website.
        </li>
      </ul>
      <p>
        Both permissions are <strong>read only</strong>. We cannot modify,
        delete or publish anything in your Google account, and we never request
        the ability to do so.
      </p>
      <p>
        We use this data solely to show you how your website is performing
        inside your own account. We do not sell it, use it for advertising, use
        it to train machine-learning models, or share it with anyone other than
        the service providers listed below.
      </p>
      <p>
        You can disconnect Google at any time from your website&apos;s settings
        page, which deletes the stored tokens. You can also revoke our access
        directly at{" "}
        <a
          href="https://myaccount.google.com/permissions"
          target="_blank"
          rel="noopener noreferrer"
        >
          your Google account permissions page
        </a>
        .
      </p>
      <p>
        Our use of information received from Google APIs follows the{" "}
        <a
          href="https://developers.google.com/terms/api-services-user-data-policy"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google API Services User Data Policy
        </a>
        , including its Limited Use requirements.
      </p>

      <h2>Artificial intelligence</h2>
      <p>
        We use Anthropic&apos;s Claude models to describe your business, suggest
        search terms, and write articles. To do this we send the relevant
        content - your website text, your business profile, and the article
        brief - to Anthropic for processing. We do not send your Google
        analytics data, your credentials, or your payment information.
      </p>
      <p>
        We use OpenAI to make the pictures for your articles and videos (we send
        a written description of the picture, made from the article&apos;s title,
        your trade and your picture settings),
        for your videos&apos; narration and captions (we send the narration
        script, and the spoken audio made from it), and, in AI Visibility, to
        ask ChatGPT the questions you track (we send each question and the
        country it is asked from).
      </p>
      <p>
        We use Google&apos;s Gemini models to look up your business&apos;s public
        Google listing and nearby competitors when we read your website (we send
        your business&apos;s name, website address, trade and location), and, in
        AI Visibility, to ask Gemini the questions you track (we send each
        question and the country it is asked from).
      </p>
      <p>
        We do not send OpenAI or Google your website&apos;s text, your Google
        analytics data, your credentials or your payment information.
      </p>

      <h2>How we protect your data</h2>
      <p>
        Integration credentials - publishing keys and passwords, and Google
        refresh tokens - are encrypted before they are stored, using AES-256-GCM
        with a key held separately from the database. They are never shown back
        to you or to anyone else, in any form.
      </p>
      <p>
        Every customer&apos;s data is scoped to their own workspace and cannot
        be read by another customer. Requests for records belonging to a
        different workspace are refused.
      </p>
      <p>
        No system is perfectly secure, and we do not claim otherwise. If we
        become aware of a breach affecting your data, we will tell you.
      </p>

      <h2>Who we share data with</h2>
      <p>
        We do not sell your data. We share it only with the providers needed to
        run the service:
      </p>
      <ul>
        <li>
          <strong>Supabase</strong> - database hosting
        </li>
        <li>
          <strong>Vercel</strong> - application hosting and visit statistics
        </li>
        <li>
          <strong>Google</strong> - visit statistics (Google Analytics) and
          advertising measurement (Google Ads){ads ? " and the ads on our blog articles (Google AdSense)" : ""}, only for
          visitors who accept cookies
        </li>
        {meta ? (
          <li>
            <strong>Meta</strong> - advertising measurement (the Meta Pixel
            and its Conversions API), only for visitors who accept cookies
          </li>
        ) : null}
        <li>
          <strong>Stripe</strong> - payment processing
        </li>
        <li>
          <strong>Anthropic</strong> - AI text generation, and the Claude
          answers in AI Visibility
        </li>
        <li>
          <strong>OpenAI</strong> - article and video pictures, video narration
          and captions, and the ChatGPT answers in AI Visibility
        </li>
        <li>
          <strong>Google (Gemini)</strong> - looking up your business&apos;s
          public Google listing, and the Gemini answers in AI Visibility
        </li>
        <li>
          <strong>DataForSEO</strong> - search volume and keyword data
        </li>
        <li>
          <strong>Inngest</strong> - background job processing
        </li>
        <li>
          <strong>Sentry</strong> - error monitoring
        </li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        We keep your data for as long as your account is open. If you delete a
        website, its pages, keywords, articles and analytics are deleted with
        it. If you close your account, we delete your data within 30 days,
        except where we are required to keep billing records for tax purposes.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask us for a copy of your data, ask us to correct it, or ask us
        to delete it. Email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and we will
        respond within 30 days. If you are in the EU or UK, you also have the
        right to complain to your local data protection authority.
      </p>

      <h2>Cookies</h2>
      <p>
        We use a cookie to keep you signed in, and one called{" "}
        <code>repget_consent</code> to remember your answer about Google&apos;s
        cookies for six months. If you accept, Google Analytics also sets the
        two cookies described above, and Google Ads may set its own (names
        starting with <code>_gcl_</code>).
        {ads ? " On our blog articles, Google AdSense may also set cookies of its own to show and measure ads." : null}
        {meta ? (
          <>
            {" "}
            The Meta Pixel sets <code>_fbp</code> (and <code>_fbc</code> after
            an ad click), kept for up to 90 days.
          </>
        ) : null}
      </p>
      <p>
        One called <code>repget_site_language</code> remembers which language
        you were reading the site in for a year, so the sign-in and sign-up
        pages can use it. It holds only the language&apos;s code.
      </p>
      <p>
        Two cookies remember which link brought you here, so the right person
        is credited if you open an account: <code>ref</code> for a customer&apos;s
        referral link (30 days) and <code>repget_partner</code> for a partner&apos;s
        link (90 days). Each holds a code or a random token, nothing about
        you, and is used for nothing else. For partner links we keep when the
        link was opened and a one-way, keyed fingerprint of your network - never
        your address - and delete unused clicks after the link&apos;s window.
      </p>
      {regionOnly ? <p>{OUTSIDE_EU_COOKIES}</p> : null}
      <p>
        You can change your answer at any time with &quot;Cookie
        settings&quot; at the bottom of every public page. Declining after
        accepting stops Google&apos;s tags and deletes their cookies.{" "}
        <CookieSettingsButton label="Change cookie settings" className="font-medium underline underline-offset-4 hover:no-underline" />
      </p>

      <h2>Changes</h2>
      <p>
        If we change this policy we will update the date at the top of this
        page, and tell you by email if the change is significant.
      </p>
    </LegalPage>
  );
}
