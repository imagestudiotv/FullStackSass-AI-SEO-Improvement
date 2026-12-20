import { describe, expect, it } from "vitest";

import { activeNavItem, adminCrumbs, ADMIN_NAV_ITEMS } from "@/app/(site)/admin/_ui/nav";

/**
 * The admin navigation map: every route lights exactly the item it belongs
 * to, and detail pages keep their section in the breadcrumb trail.
 */

describe("activeNavItem", () => {
  const label = (path: string) => activeNavItem(path)?.label ?? null;

  it("lights each section on its own page and its detail pages", () => {
    expect(label("/admin")).toBe("Overview");
    expect(label("/admin/analytics")).toBe("Site analytics");
    expect(label("/admin/organizations")).toBe("Organizations");
    expect(label("/admin/websites")).toBe("Websites");
    expect(label("/admin/free-grow")).toBe("Free Grow");
    expect(label("/admin/users")).toBe("Users");
    expect(label("/admin/articles")).toBe("Articles");
    expect(label("/admin/articles/abc")).toBe("Articles");
    expect(label("/admin/blog/new")).toBe("Blog");
    expect(label("/admin/impact/8f0e")).toBe("Impact");
    expect(label("/admin/payments")).toBe("Payments");
    expect(label("/admin/activity")).toBe("Activity");
    expect(label("/admin/onboarding-help")).toBe("Onboarding help");
    expect(label("/admin/email-broadcasts")).toBe("Email broadcasts");
    expect(label("/admin/emails")).toBe("Emails");
    expect(label("/admin/service-orders")).toBe("Service orders");
    expect(label("/admin/social-posting")).toBe("Social posting");
    expect(label("/admin/free-tools")).toBe("Free tools");
    expect(label("/admin/trusted-logos")).toBe("Trusted logos");
  });

  it("lights the affiliate program's sections, on their detail pages too", () => {
    expect(label("/admin/partners")).toBe("Affiliate program");
    expect(label("/admin/partners/partners/8f0e")).toBe("Partners");
    expect(label("/admin/partners/payouts")).toBe("Partner payouts");
    expect(label("/admin/partners/payouts/8f0e")).toBe("Partner payouts");
    expect(label("/admin/partners/commissions")).toBe("Partner commissions");
    expect(label("/admin/partners/reviews")).toBe("Partner review cases");
  });

  it("tells Network Operations from Partner Network, and a review page from both", () => {
    expect(label("/admin/network")).toBe("Partner Network");
    expect(label("/admin/network/operations")).toBe("Network Operations");
    expect(label("/admin/network/8f0e-article")).toBe("Partner Network");
  });

  it("never lights Overview for another section, nor matches a look-alike path", () => {
    expect(label("/admin/networking")).toBeNull();
    expect(label("/adminx")).toBeNull();
  });

  it("lists every admin route exactly once", () => {
    const hrefs = ADMIN_NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/admin",
        "/admin/analytics",
        "/admin/organizations",
        "/admin/websites",
        "/admin/users",
        "/admin/customer-activity",
        "/admin/articles",
        "/admin/network",
        "/admin/blog",
        "/admin/network/operations",
        "/admin/payments",
        "/admin/activity",
        "/admin/onboarding-help",
        "/admin/email-broadcasts",
        "/admin/service-orders",
        "/admin/social-posting",
        "/admin/free-tools",
      ]),
    );
  });
});

describe("adminCrumbs", () => {
  const trail = (path: string) => adminCrumbs(path).map((crumb) => `${crumb.label}${crumb.current ? "*" : ""}`);

  it("names the current page last", () => {
    expect(trail("/admin")).toEqual(["Overview*"]);
    expect(trail("/admin/payments")).toEqual(["Admin", "Payments*"]);
  });

  it("keeps the section on detail pages", () => {
    expect(trail("/admin/articles/42")).toEqual(["Admin", "Articles", "Article*"]);
    expect(trail("/admin/network/42")).toEqual(["Admin", "Partner Network", "Review*"]);
    expect(trail("/admin/network/operations")).toEqual(["Admin", "Network Operations*"]);
    expect(trail("/admin/blog/new")).toEqual(["Admin", "Blog", "New post*"]);
    expect(trail("/admin/blog/9")).toEqual(["Admin", "Blog", "Edit post*"]);
    expect(trail("/admin/blog/sponsorships")).toEqual(["Admin", "Blog", "Featured placements*"]);
    // The new blog writer's rewrite tool and a rewrite's preview (2026-12-12), not "Edit post".
    expect(trail("/admin/blog/rewrite")).toEqual(["Admin", "Blog", "Rewrite posts*"]);
    expect(trail("/admin/blog/rewrite/9")).toEqual(["Admin", "Blog", "Rewrite preview*"]);
    expect(trail("/admin/blog/made-with")).toEqual(["Admin", "Blog", "RepGet's own website*"]);
    expect(trail("/admin/blog/made-with/9")).toEqual(["Admin", "Blog", "Preview*"]);
  });
});
