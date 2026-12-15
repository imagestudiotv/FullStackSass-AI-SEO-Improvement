import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/website-projects/admin", () => ({}));

import type { InboxProject } from "@/lib/website-projects/service";
import type { AdminProjectDetail, ProjectMessageView } from "@/lib/website-projects/workspace-shared";

import { ProjectsApp } from "./projects-app";

/**
 * The admin inbox and chat (Dec 8 mockups' admin view): what the first
 * render shows for a project, in each track's words.
 */

const at = new Date("2026-12-08T10:02:00Z");

function message(overrides: Partial<ProjectMessageView>): ProjectMessageView {
  return {
    id: Math.random().toString(36).slice(2),
    author: "client",
    authorName: "Aurenia Studio",
    kind: "text",
    body: null,
    internal: false,
    title: null,
    details: null,
    credits: null,
    stage: null,
    status: null,
    response: null,
    respondedAt: null,
    file: null,
    createdAt: at,
    ...overrides,
  };
}

function project(overrides: Partial<AdminProjectDetail> = {}): AdminProjectDetail {
  return {
    id: "11111111-2222-4333-8444-555555555555",
    reference: "WP-111111",
    kind: "new",
    track: "creation",
    name: "Aurenia Studio",
    siteType: "business",
    conceptTemplate: null,
    domain: "aureniastudio.com",
    stage: 1,
    status: "quoted",
    assignee: null,
    creditCost: 2400,
    createdAt: at,
    lastMessageAt: at,
    unread: 0,
    brief: "We are an interior design studio.",
    requirements: null,
    existingUrl: null,
    finalUrl: null,
    contactName: "Ada",
    contactEmail: "ada@example.com",
    scope: "Homepage, services, contact.",
    quoteTitle: "Website development",
    quoteRevision: "1",
    creditsPaid: null,
    paidAt: null,
    completedAt: null,
    declineReason: null,
    organizationId: "org_1",
    organizationName: "Aurenia",
    accountEmail: "ada@example.com",
    availableCredits: 1200,
    files: [],
    messages: [
      message({ body: "We are an interior design studio." }),
      message({ author: "team", authorName: "RepGet Studio", body: "Check their budget first", internal: true }),
      message({ author: "team", authorName: "RepGet Studio", kind: "quote", title: "Website development", details: "Homepage, services, contact.", credits: 2400, status: "open" }),
    ],
    ...overrides,
  };
}

const inboxRow = (p: AdminProjectDetail, unread = 0): InboxProject => ({ ...p, unread, organizationName: p.organizationName, contactEmail: p.contactEmail });

describe("the admin project inbox and chat", () => {
  it("shows the inbox, the conversation with its cards, the composer and the rail's actions", () => {
    const p = project();
    const fresh = project({ id: "99999999-2222-4333-8444-555555555555", name: "Northline Coffee", stage: 0, status: "quote_requested", siteType: "store" });
    const html = renderToStaticMarkup(createElement(ProjectsApp, { view: "all", inbox: [inboxRow(fresh, 2), inboxRow(p)], newCount: 1, unreadCount: 1, project: p }));
    for (const text of [
      "Website projects",
      "Manage your website requests and ongoing projects.",
      "Project inbox",
      "1 new",
      "Search projects...",
      "In progress",
      "Northline Coffee",
      "New request",
      "Awaiting proposal / payment",
      "Conversation",
      "Milestones",
      "Internal note",
      "Awaiting payment",
      "2,400",
      "Message Aurenia Studio...",
      "Enter to send",
      "Project journey",
      "33%",
      "First visual direction",
      "Open first concept",
      "Assign team member",
      "Replace proposal",
      "Share progress",
      "Request approval",
      "Update milestone",
      "Complete handover",
      "Decline request",
      "Clients",
      "Credit transactions",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain('href="/admin/users"');
    expect(html).toContain('href="/admin/credits"');
    // The unread count from the client on the inbox row.
    expect(html).toMatch(/title="2 unread from the client"/);
  });

  it("speaks the improvement mockup's words for an improvement project", () => {
    const p = project({ kind: "improvements", track: "improvements", siteType: "performance", stage: 2, status: "paid", domain: null });
    const html = renderToStaticMarkup(createElement(ProjectsApp, { view: "improvements", inbox: [inboxRow(p)], newCount: 0, unreadCount: 0, project: p }));
    for (const text of ["Website improvement projects", "Scope approved", "Approved scope", "Review checklist", "Open review plan", "Faster, smoother page loads", "Complete project", "Website not specified", "Website improvements"]) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain("Decline request");
  });

  it("keeps the status pill and the details button inside the frame on a phone", () => {
    const p = project({ name: "A page for each service for a website with a long name" });
    const html = renderToStaticMarkup(createElement(ProjectsApp, { view: "all", inbox: [inboxRow(p)], newCount: 0, unreadCount: 0, project: p }));
    expect(html).toMatch(/<button[^>]*title="Project details" aria-label="Project details"/);
    // Only the name's side of the head may shrink; the pill + button side never does.
    const css = readFileSync(join(__dirname, "projects.module.css"), "utf8");
    expect(css).toMatch(/\.channelHead > \.row:last-child \{\s*flex: none;\s*\}/);
  });

  it("without any request, says where they come from", () => {
    const html = renderToStaticMarkup(createElement(ProjectsApp, { view: "all", inbox: [], newCount: 0, unreadCount: 0, project: null }));
    expect(html).toContain("No website requests yet.");
    expect(html).toContain("0 new");
  });
});
