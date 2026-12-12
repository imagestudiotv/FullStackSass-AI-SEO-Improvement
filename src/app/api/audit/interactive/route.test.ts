import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * /api/audit/interactive: off unless the admin switch is on; on, it streams
 * the scan's events one JSON object per line.
 */

const mocks = vi.hoisted(() => ({ enabled: vi.fn(), run: vi.fn() }));
vi.mock("@/lib/audit/interactive/switch", () => ({ interactiveAuditEnabled: mocks.enabled }));
vi.mock("@/lib/audit/interactive/run", () => ({ runInteractiveAudit: mocks.run }));
vi.mock("@/lib/conversions/meta-request", () => ({ metaLeadEvent: async () => null }));
vi.mock("@/lib/conversions/meta-capi", () => ({ sendMetaEvents: vi.fn() }));

import { POST } from "./route";

const request = (body: unknown) =>
  new Request("https://repget.test/api/audit/interactive", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

beforeEach(() => vi.clearAllMocks());

describe("the live scan endpoint", () => {
  it("does not exist while the switch is off", async () => {
    mocks.enabled.mockResolvedValue(false);
    const response = await POST(request({ domain: "example.com" }) as never);
    expect(response.status).toBe(404);
    expect(mocks.run).not.toHaveBeenCalled();
  });

  it("streams each event as a line, ending with the report", async () => {
    mocks.enabled.mockResolvedValue(true);
    mocks.run.mockImplementation(async (_domain: string, _visitor: string, emit: (event: unknown) => void) => {
      emit({ type: "step", step: "homepage", status: "running" });
      emit({ type: "done", reportId: "R".repeat(22) });
    });
    const response = await POST(request({ domain: "example.com", locale: "xx" }) as never);
    expect(response.headers.get("content-type")).toContain("application/x-ndjson");
    const lines = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
    expect(lines).toEqual([
      { type: "step", step: "homepage", status: "running" },
      { type: "done", reportId: "R".repeat(22) },
    ]);
    expect(mocks.run.mock.calls[0][0]).toBe("example.com");
  });

  it("turns a crash into an error line instead of a broken stream", async () => {
    mocks.enabled.mockResolvedValue(true);
    mocks.run.mockRejectedValue(new Error("boom"));
    const text = await (await POST(request({ domain: "example.com" }) as never)).text();
    expect(JSON.parse(text.trim())).toMatchObject({ type: "error", kind: "failed" });
  });
});
