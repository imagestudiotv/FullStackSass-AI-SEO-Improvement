import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
// The server API is wired by reference; nothing runs during a render.
vi.mock("@/lib/website-projects/workspace-actions", () => ({
  answerProjectApproval: vi.fn(),
  finishProjectUpload: vi.fn(),
  markProjectRead: vi.fn(),
  prepareProjectUpload: vi.fn(),
  sendProjectMessage: vi.fn(),
  startWebsiteProject: vi.fn(),
  updateProjectBrief: vi.fn(),
}));
vi.mock("@/lib/website-projects/actions", () => ({ payWebsiteProject: vi.fn() }));
vi.mock("@/lib/website-projects/draft-actions", () => ({ claimWebsiteDraft: vi.fn(async () => ({ ok: false, code: "none" })) }));

import { WEBSITE_PROJECT_WORKSPACE_COPY } from "@/lib/i18n/website-project-workspace";
import { WORKSPACE_UI_COPY } from "@/lib/i18n/website-workspace-ui";
import { WEBSITE_CREATION_COPY } from "@/lib/marketing/website-creation/copy";
import { WEBSITE_IMPROVEMENTS_COPY } from "@/lib/marketing/website-improvements/copy";
import type { ProjectDetail, ProjectMessageView } from "@/lib/website-projects/workspace-shared";

import { WorkspaceApp } from "./workspace-app";

/**
 * The customer's workspace (Dec 8 ticket, the mockups' client view): what the
 * first render shows for a project, in each track's words.
 */

const at = new Date("2026-12-08T10:02:00Z");
let n = 0;
function message(overrides: Partial<ProjectMessageView>): ProjectMessageView {
  return {
    id: `m${++n}`,
    author: "client",
    authorName: "Alex",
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

function project(overrides: Partial<ProjectDetail>): ProjectDetail {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    reference: "WP-111111",
    kind: "new",
    track: "creation",
    name: "Northline Coffee",
    siteType: "store",
    conceptTemplate: "store-v1",
    domain: "northlinecoffee.com",
    stage: 1,
    status: "quoted",
    assignee: null,
    creditCost: 2400,
    createdAt: at,
    lastMessageAt: at,
    unread: 0,
    brief: "An online store for specialty coffee, with a subscription option.",
    requirements: null,
    existingUrl: null,
    finalUrl: null,
    contactName: "Alex",
    contactEmail: "alex@example.com",
    scope: "Catalogue, checkout and subscriptions.",
    quoteTitle: "Website design and development",
    quoteRevision: "1765188120000",
    creditsPaid: null,
    paidAt: null,
    completedAt: null,
    declineReason: null,
    messages: [
      message({ body: "An online store for specialty coffee, with a subscription option." }),
      message({ author: "system", kind: "concept", title: "store-v1" }),
      message({ author: "team", authorName: "RepGet Studio", kind: "quote", title: "Website design and development", details: "Catalogue, checkout and subscriptions.", credits: 2400, status: "open" }),
      message({ author: "team", authorName: "RepGet Studio", kind: "approval", title: "Homepage design - V1", status: "pending" }),
    ],
    files: [],
    ...overrides,
  };
}

function render(p: ProjectDetail | null, extra: Partial<Parameters<typeof WorkspaceApp>[0]> = {}) {
  const g1 = WEBSITE_PROJECT_WORKSPACE_COPY.en;
  return renderToStaticMarkup(
    createElement(WorkspaceApp, {
      locale: "en",
      ui: WORKSPACE_UI_COPY.en,
      names: { teamName: g1.teamName, stages: g1.stages, statuses: g1.statuses, siteTypes: g1.siteTypes, errors: g1.errors },
      account: { name: "Alex", email: "alex@example.com" },
      concept: {
        creation: { concept: WEBSITE_CREATION_COPY.en.concept, types: WEBSITE_CREATION_COPY.en.types },
        improvements: { plan: WEBSITE_IMPROVEMENTS_COPY.en.plan, focus: WEBSITE_IMPROVEMENTS_COPY.en.focus, build: WEBSITE_IMPROVEMENTS_COPY.en.build },
      },
      projects: p ? [p, { ...p, id: "22222222-2222-4222-8222-222222222222", name: "Forma Creative" }] : [],
      project: p,
      available: 500,
      draftPending: false,
      openNew: null,
      notice: null,
      links: { creation: "/website-creation#website-type", improvements: "/website-improvements#website-type", pricing: "/pricing" },
      ...extra,
    }),
  );
}

describe("customer workspace", () => {
  it("shows the switcher, New project, the five tabs with a dot while a proposal waits", () => {
    const html = render(project({}));
    expect(html).toContain("New Website Creation");
    expect(html).toContain("New project");
    expect(html).toContain('aria-label="Project"');
    expect(html).toContain("Forma Creative");
    for (const tab of ["Conversation", "Brief", "Files", "Proposals", "Milestones"]) expect(html).toContain(`>${tab}`);
    expect(html).toContain("A proposal is waiting for you");
  });

  it("puts the concept, the proposal with Review & pay, and the review request in the conversation", () => {
    const html = render(project({}));
    expect(html).toContain("Website concept");
    expect(html).toContain("Northline Coffee · First visual direction");
    expect(html).toContain("Open concept");
    expect(html).toContain("2,400");
    expect(html).toContain("Awaiting payment");
    expect(html).toContain("Review &amp; pay");
    expect(html).toContain(">Approve<");
    expect(html).toContain("Request changes");
    // One wallet: never "service credits".
    expect(html).not.toMatch(/service credits/i);
  });

  it("offers no payment for a paid or replaced proposal", () => {
    const paid = project({
      status: "paid",
      stage: 2,
      messages: [message({ author: "team", kind: "quote", title: "Build", credits: 2400, status: "paid" }), message({ author: "team", kind: "quote", title: "Old", credits: 3000, status: "replaced" })],
    });
    const html = render(paid);
    expect(html).not.toContain("Review &amp; pay");
    expect(html).toContain("Paid");
    expect(html).toContain("Replaced");
  });

  it("shows the six-stage journey, the team and, from stage 2, the concept in the rail", () => {
    const before = render(project({ stage: 1 }));
    expect(before).toContain("Project journey");
    expect(before).toContain("33%");
    expect(before).not.toContain("Open first concept");
    const after = render(project({ stage: 3, status: "paid" }));
    expect(after).toContain("67%");
    expect(after).toContain("Open first concept");
    expect(after).toContain("RepGet Studio");
  });

  it("says Ready to grow after launch, linking to the growth plans", () => {
    const html = render(project({ stage: 5, status: "fulfilled", finalUrl: "https://northlinecoffee.com/" }));
    expect(html).toContain("Ready to grow");
    expect(html).toContain('href="/pricing"');
    expect(html).toContain("Launched");
  });

  it("reminds an improvements customer never to send passwords, in the improvement words", () => {
    const html = render(
      project({ kind: "improvements", track: "improvements", siteType: "technical", conceptTemplate: "technical-v1", messages: [message({ author: "system", kind: "concept", title: "technical-v1" })] }),
    );
    expect(html).toContain("Website Improvements");
    expect(html).toContain("Never send passwords here. Add our team as a user on your site.");
    expect(html).toContain("Improvement review plan");
    expect(render(project({}))).not.toContain("Never send passwords");
  });

  it("starts empty with the two ways to begin, or says it is saving the funnel's draft", () => {
    const empty = render(null);
    expect(empty).toContain("No website projects yet");
    expect(empty).toContain('href="/website-creation#website-type"');
    expect(empty).toContain('href="/website-improvements#website-type"');
    expect(render(null, { draftPending: true })).toContain("Saving your project...");
  });
});
