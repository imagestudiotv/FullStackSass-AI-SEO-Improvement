import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  "Recompute profiles" (Admin -> Partner Network -> Operations) queues its job
  through the outbox like every job. It used to call inngest.send directly,
  which crashed the page on a preview with no Inngest key (14 Dec 2026), and
  would on the live site during an Inngest outage.
*/

const mocks = vi.hoisted(() => ({
  queueJob: vi.fn(async () => true),
  send: vi.fn(async () => {
    throw new Error("no Inngest key");
  }),
  recordAdminAction: vi.fn(async () => undefined),
}));
vi.mock("@/inngest/send", () => ({ queueJob: mocks.queueJob }));
vi.mock("@/inngest/client", () => ({ inngest: { send: mocks.send } }));
vi.mock("@/lib/admin/guard", () => ({ requireAdmin: async () => ({ email: "admin@test" }) }));
vi.mock("@/lib/admin/audit", () => ({ recordAdminAction: mocks.recordAdminAction }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: {} }));

import { recomputeProfiles } from "./admin-actions";
import { PROFILES_EVENT } from "./events";

describe("recomputeProfiles", () => {
  beforeEach(() => {
    mocks.queueJob.mockClear();
    mocks.send.mockClear();
  });

  it("queues every website's profiles through the outbox, once per ten minutes, never straight to Inngest", async () => {
    expect(await recomputeProfiles()).toEqual({ ok: true, data: { queued: true } });
    expect(mocks.queueJob).toHaveBeenCalledTimes(1);
    expect(mocks.queueJob).toHaveBeenCalledWith(expect.objectContaining({ name: PROFILES_EVENT, data: {} }));
    expect((mocks.queueJob.mock.calls[0] as unknown as [{ id: string }])[0].id).toMatch(/^v2-profiles:\d+$/);
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
