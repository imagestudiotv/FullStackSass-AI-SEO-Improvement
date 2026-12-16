import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { MeetBusiness } from "@/lib/club/meet-rules";
import type { ClubViewer } from "@/lib/club/viewer";
import { LOCALES } from "@/lib/i18n/config";
import { NETWORK_MEET_COPY } from "@/lib/i18n/dec17-network-meet";

/** Meet Businesses as its first paint (16 Dec 2026 design #meet-deck): the card, the six buttons, the filters and the empty deck. */

const data = vi.hoisted(() => ({ viewer: null as unknown, result: { total: 0, businesses: [] as unknown[] }, asked: [] as unknown[] }));

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, scroll: _s, prefetch: _p, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/network/meet", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/club/actions", () => ({}));
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/meet-actions", () => ({}));
vi.mock("@/lib/club/viewer", () => ({ loadViewer: async () => data.viewer }));
vi.mock("@/lib/club/meet", () => ({
  businessesToMeet: async (_viewer: unknown, options: unknown) => {
    data.asked.push(options);
    return data.result;
  },
}));
// The frame around every new screen (network-shell.render.test.ts tests it).
vi.mock("./screen-page", () => ({ ScreenFrame: ({ action, children }: { action: ReactNode; children: ReactNode }) => createElement("main", null, action, children) }));
vi.mock("./shell", () => ({ SIGN_UP_HREF: "/sign-up?source=network", signInHref: (next: string) => `/sign-in?next=${encodeURIComponent(next)}` }));

import { MeetPage } from "./meet-page";

const OWNED = { id: "11111111-1111-4111-8111-111111111111", handle: "my-shop", businessName: "My Shop", logoUrl: null, visibility: "visible" as const, websiteId: "w1", organizationId: "o1" };
const VISITOR: ClubViewer = { signedIn: false, userId: null, profiles: [], acting: null, unread: 0 };
const MEMBER: ClubViewer = { signedIn: true, userId: "u1", profiles: [OWNED], acting: OWNED, unread: 0 };
const business = (extra: Partial<MeetBusiness> = {}): MeetBusiness => ({
  id: "20000000-0000-4000-8000-000000000001",
  handle: "brightframe",
  name: "Brightframe Studio",
  description: "Wedding films.",
  logoUrl: null,
  coverUrl: null,
  websiteUrl: "https://brightframe.example/",
  rel: "nofollow ugc noopener",
  spotlight: null,
  category: "Photography",
  country: "Italy",
  business: true,
  rp: 0,
  followers: 1200,
  upvotes: 3,
  views: 44,
  comments: 1,
  upvoted: false,
  following: false,
  saved: false,
  ...extra,
});
const render = async (element: Promise<ReactElement>) => renderToStaticMarkup(await element);

beforeEach(() => {
  data.viewer = VISITOR;
  data.result = { total: 0, businesses: [] };
  data.asked = [];
});

describe("Meet Businesses", () => {
  it("shows one business with its details, real counts and the six buttons", async () => {
    data.result = { total: 2, businesses: [business(), business({ id: "20000000-0000-4000-8000-000000000002", handle: "second", name: "Second Shop" })] };
    const html = await render(MeetPage({ locale: "en", search: {} }));
    expect(html).toContain("Brightframe Studio");
    expect(html).not.toContain("Second Shop");
    for (const text of ["RepGet Network · Business Passport", "@brightframe", "Italy", "Photography", "Wedding films.", "1,200", "View profile"]) expect(html).toContain(text);
    expect(html).toContain('href="https://brightframe.example/" target="_blank" rel="nofollow ugc noopener"');
    const bar = /<div class="panel n17-meet-bar"[\s\S]*?<\/div>/.exec(html)?.[0] ?? "";
    for (const text of ["Previous", "Message", "Follow", "Save", "Skip", "Next"]) expect(bar).toContain(text);
    expect(html).toContain("Brightframe Studio, 1 of 2");
    expect(html).toContain("/sign-up?source=network");
  });

  it("names a website listing as one, with its cover when it has one and no invented text", async () => {
    data.viewer = MEMBER;
    data.result = { total: 1, businesses: [business({ business: false, description: null, websiteUrl: null, category: null, coverUrl: "https://img.example/cover.webp", following: true, saved: true })] };
    const html = await render(MeetPage({ locale: "en", search: { type: "web" } }));
    for (const text of ["RepGet Network · Website listing", "View listing", "n17-meet-cover has-cover", "https://img.example/cover.webp", "Following", "Saved", NETWORK_MEET_COPY.en.noDescription]) expect(html).toContain(text);
    expect(html).not.toContain("/sign-up?source=network");
    expect(data.asked).toEqual([{ locale: "en", type: "web" }]);
  });

  it("filters by address, and offers everybody when a filter finds nobody", async () => {
    const html = await render(MeetPage({ locale: "de", search: { type: "business" } }));
    expect(html).toContain('<a href="/de/network/meet?type=business" class="n17-filter" aria-current="true">');
    expect(html).toContain('<a href="/de/network/meet" class="n17-filter">');
    expect(html).toContain(NETWORK_MEET_COPY.de.empty);
    expect(html).toContain(NETWORK_MEET_COPY.de.showAll);
    expect(html).not.toContain("n17-meet-bar");
  });

  it("speaks every language of the Network", async () => {
    data.result = { total: 1, businesses: [business()] };
    for (const locale of LOCALES) {
      const html = await render(MeetPage({ locale, search: {} }));
      const copy = NETWORK_MEET_COPY[locale];
      for (const text of [copy.passport, copy.previous, copy.next, copy.skip, copy.viewProfile]) expect(html, `${locale}: ${text}`).toContain(text.replace(/'/g, "&#x27;"));
    }
  });
});
