# Video ads on Earn Credits ("Watch an ad to earn credits")

Written 19 December 2026, after the owner reported that no video had loaded
since launch. Production then counted 9 tries: 7 "no ad", 1 blocked by the
visitor's browser, 1 started again, 0 rewarded.

## What is wrong, in short

**Google has no ad to give for our ad unit.** RepGet's request arrives and
Google answers "no ad" (`slotRenderEnded` with `isEmpty`, which Google
documents as "whether an ad was returned for the slot; true if no ad was
returned", [GPT reference][ref]).

It is not the code or the page's security policy. On 19 December 2026 RepGet's
own ad code ran in Chrome under the same security policy as the live page,
with Google's public **test** ad unit in place of ours: the ad came, opened
full screen, and the reward was granted. It also came without cookie consent
(limited ads) and on a phone-sized screen. The only thing that differed from
the live page is the ad unit, and what Google Ad Manager may show in it.

So the fix is in Google Ad Manager, below. RepGet cannot do it from code.

## What to check in Google Ad Manager, in this order

Sign in at admanager.google.com with the account that owns the ad unit. The
ad unit path RepGet uses is written in RepGet's Admin -> Earn Credits -> Video
ads. Its number is the Ad Manager network code.

### 1. The ad unit exists and is active

Inventory -> Ad units. Find the unit whose code is the last part of the path.
For rewarded web ads the size makes no difference, and the reward is 1 unless
changed ([rewarded ads for web][web]). RepGet decides the credits itself, so
leave it at 1.

### 2. The house video: one ad of our own, always ready (do this first)

This is the quickest way to see a video on the card, and the fallback for
every moment when nobody else buys the place. House line items are for your
own products and are served when nothing better is available
([house line items][house]).

1. Have a short video of RepGet ready (15 to 30 seconds, MP4). RepGet refuses
   a reward claimed less than 8 seconds after the start, so not shorter than
   that.
2. Delivery -> Orders -> New order, then **New line item**
   ([add line items][lineitem]).
3. Ad type: **Video or audio**. Expected creative size: **1x1v (Video or
   VAST)**. Google gives exactly these two for reservations on rewarded web
   ([rewarded ads for web][web]).
4. Line item type: **House**. Start now, no end date.
5. Add targeting -> Inventory: only the rewarded ad unit.
6. Save, then open the line item -> Creatives -> Add creative -> New creative,
   and upload the video ([video creatives][creative]). Without it there is
   nothing to show.
7. Approve the order if Ad Manager asks for it.
8. Give Ad Manager some time to start delivering, then press "Watch an ad" on
   www.repget.com/earn-credits.

When this video plays and the credits arrive, the whole chain is proven on the
live website, and only paying advertisers are missing.

### 3. Paying advertisers (Ad Exchange)

The house video earns no money. For paid ads Ad Manager needs a source of
demand. Google names reservations, Preferred Deals, Open Auction, Private
Auctions and Programmatic Guaranteed for rewarded web ([rewarded ads for
web][web]).

1. Look whether the network has Ad Exchange: Admin -> Linked accounts. A small
   Ad Manager account does not always have it. If it is missing, ask Google or
   the Ad Manager contact how to get it. RepGet cannot see this.
2. With Ad Exchange: a line item with ad type **Display (Standard)**, size
   **1x1 (Custom)**, type **Ad Exchange**, targeting the rewarded ad unit. The
   size and type are Google's own for this format ([rewarded ads for
   web][web]).
3. AdSense is on the blog already, and can be linked under Admin -> Linked
   accounts -> AdSense -> New AdSense link, then approved inside AdSense
   ([link AdSense][adsense]). **Do not count on it here:** Google's page on
   rewarded web ads does not say that AdSense ads can fill them.

### 4. Nothing blocks the video

Brand safety -> Protections. The protection **"Block non-instream video ads"**
must not cover this ad unit; Google says to disable it for rewarded web
([rewarded ads for web][web], [what it does][noninstream]). Do not block both
display and video for this unit: nothing would be left.

### 5. The website is approved

Inventory -> Sites. repget.com must be there. "Ready" means approved and
eligible; "Getting ready" can take from a few days to some weeks; "Needs
attention" tells what to repair ([sites][sites]). AdSense's own approval of the
website is a different approval.

### 6. Visitors who did not accept cookies

RepGet then asks for limited, not personalised ads. Admin -> Global settings
-> Network settings: **Programmatic limited ads** must be on (Google's default)
or no paid ad can come for them. The house video comes either way
([limited ads][limited]).

Visitors in the EEA, the United Kingdom and Switzerland get personalised ads
only where the website uses a cookie window certified by Google ([certified
CMP][cmp]). RepGet uses its own. Without a certified one, Google may still show
them not personalised or limited ads, which are fewer.

### 7. If it still says "no ad"

- Open the line item -> **Troubleshoot**: it says why it does not deliver
  ([troubleshooting][trouble]).
- Delivery -> Delivery tools: simulate a request for the ad unit and read why
  each line item was not chosen ([delivery tools][inspect]).
- Send RepGet's developer the text shown there, and the numbers from RepGet's
  Admin -> Earn Credits -> Video ads.

## What a member sees

- The card promises nothing about when an ad comes. Nothing is asked of Google
  before the member presses.
- When Google has no ad, the card turns to **"No ads right now"**, says that
  it is not the member's doing and that no daily ad was used, and offers a new
  try after an hour with a countdown. The server keeps the same hour, so
  reloading does not go around it. `REWARDED_ADS_NO_AD_PAUSE_MINUTES` changes
  it (0 switches it off, useful while testing the ad unit).
- An ad that was blocked, did not open or was closed early has its own
  sentence, and no wait.

## What the team sees

Admin -> Earn Credits -> **Video ads** counts the tries by how they ended: last
7 days, last 30 days, ever. While Google has never sent an ad it says so.
"No ad" is Ad Manager's side. "Blocked" is the visitor's browser. "Did not
open" or "No answer" many times would be a reason to look at the code.

## Rules Google sets for these ads

The reward must not be money or something that can be passed on, the visitor
must be told what they do and get before each ad, must choose it, and nothing
may suggest that Google checks or recommends it ([policies][policy]). The card
follows this (`lib/i18n/earn-rewarded-ads.ts`): keep it so when changing text.

## Not verified

- Nobody looked inside the Ad Manager account: which of the points above is
  missing there is not known. "No ad to give" is certain, the reason is not.
- Whether AdSense ads can fill a rewarded web unit. Google's page does not say.
- Whether the house video needs the website approval of step 5 first.
- How long a new line item needs before its first ad: the pages read do not say.
- The exact clicks to take an ad unit out of a protection.
- Whether a certified cookie window would bring noticeably more ads.
- Google also offers a server-to-server confirmation of the reward. RepGet does
  not use it; the setup steps were not found for the web.

The test with Google's ad unit was made on a local page with the real policy
and the real ad code, not on www.repget.com.

Code: `lib/earn/rewarded-ads.ts` (rules), `rewarded-ads-config.ts` (settings),
`rewarded-ads-admin.ts` (counts), `app/(site)/(app)/earn-credits/rewarded-ad-*`
(card and Google's tag), `lib/security-headers.ts` (policy).

[ref]: https://developers.google.com/publisher-tag/reference
[web]: https://support.google.com/admanager/answer/9116812
[house]: https://support.google.com/admanager/answer/79305
[lineitem]: https://support.google.com/admanager/answer/82236
[creative]: https://support.google.com/admanager/answer/1171783
[trouble]: https://support.google.com/admanager/answer/7066157
[adsense]: https://support.google.com/admanager/answer/188529
[noninstream]: https://support.google.com/admanager/answer/9119742
[sites]: https://support.google.com/admanager/answer/10130765
[limited]: https://support.google.com/admanager/answer/9882911
[cmp]: https://support.google.com/admanager/answer/13554116
[inspect]: https://support.google.com/admanager/answer/7449957
[policy]: https://support.google.com/admanager/answer/7496282
