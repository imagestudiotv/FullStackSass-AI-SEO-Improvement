import { beforeEach, describe, expect, it, vi } from "vitest";

/** A post exists at most once at bundle.social, whatever becomes of the answer. */

vi.mock("server-only", () => ({}));
const find = vi.hoisted(() => vi.fn());
vi.mock("./bundle", () => ({
  BundleError: class BundleError extends Error {
    constructor(message: string, readonly status?: number, readonly type?: string) {
      super(message);
    }
  },
  findPostByReference: find,
}));

import { BundleError, type BundlePost } from "./bundle";
import { deliver } from "./deliver";

const post = { id: "post_1", status: "SCHEDULED" } as BundlePost;
const timeout = () => new DOMException("The operation timed out", "TimeoutError");
beforeEach(() => {
  find.mockReset().mockResolvedValue(null);
});

describe("handing a post over", () => {
  it("is accepted or refused on a clear answer, in one try", async () => {
    const create = vi.fn(async () => post);
    expect(await deliver("key", create)).toEqual({ kind: "accepted", post });
    const refused = vi.fn().mockRejectedValue(new BundleError("too long", 400));
    expect(await deliver("key", refused)).toMatchObject({ kind: "refused", error: { status: 400 } });
    expect(refused).toHaveBeenCalledTimes(1);
    expect(await deliver("key", vi.fn().mockRejectedValue(new BundleError("not configured")))).toMatchObject({ kind: "refused" });
    expect(find).not.toHaveBeenCalled();
  });

  it("lost after it was accepted: the second try is a 409, and the first post is read back", async () => {
    find.mockResolvedValue(post);
    const create = vi.fn().mockRejectedValueOnce(timeout()).mockRejectedValueOnce(new BundleError("reference key exists", 409));
    expect(await deliver("key", create)).toEqual({ kind: "accepted", post });
    expect(find).toHaveBeenCalledWith("key");
  });

  it("is unknown - never refused - when no answer tells, even if the second try is turned down", async () => {
    expect(await deliver("key", vi.fn().mockRejectedValue(new BundleError("bad gateway", 502)))).toMatchObject({ kind: "unknown" });
    expect(await deliver("key", vi.fn().mockRejectedValueOnce(timeout()).mockRejectedValueOnce(new BundleError("slow down", 429)))).toMatchObject({ kind: "unknown" });
    find.mockRejectedValue(timeout());
    expect(await deliver("key", vi.fn().mockRejectedValue(timeout()))).toMatchObject({ kind: "unknown" });
  });

  it("goes on when the second try is accepted", async () => {
    const create = vi.fn().mockRejectedValueOnce(timeout()).mockResolvedValueOnce(post);
    expect(await deliver("key", create)).toEqual({ kind: "accepted", post });
  });
});
