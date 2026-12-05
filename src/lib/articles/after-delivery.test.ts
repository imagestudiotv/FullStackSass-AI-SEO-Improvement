import { describe, expect, it } from "vitest";

import { afterDelivery, afterDeliveryOperation, afterDeliveryRecord } from "./after-delivery";

describe("a failure after delivery", () => {
  it("is thrown again, with its operation named first, so Inngest still retries it", async () => {
    const failed = afterDelivery("publish_request", async () => {
      throw new Error("the queue is down");
    });
    await expect(failed).rejects.toThrow("Publishing could not be requested: the queue is down");
    await expect(afterDelivery("ready_notice", async () => 42)).resolves.toBe(42);
  });

  it("is read back from the message, and only from a message it named", () => {
    expect(afterDeliveryOperation("Publishing could not be requested: the queue is down")).toBe("publish_request");
    expect(afterDeliveryOperation("The article-ready notice could not be sent: notifications are down")).toBe("ready_notice");
    // A generation failure, a publish job's own failure, a resent notice: none of them.
    expect(afterDeliveryOperation("529 overloaded")).toBeNull();
    expect(afterDeliveryOperation("WordPress returned 401")).toBeNull();
    expect(afterDeliveryOperation("Sent again after: The article-ready notice could not be sent: x")).toBeNull();
    expect(afterDeliveryOperation(null)).toBeNull();
  });

  it("is recorded so a recovery resumes: pending and told still show on the article, sent-again does not", () => {
    const publish = afterDeliveryRecord("Publishing could not be requested: the queue is down");
    expect(afterDeliveryOperation(publish.pending)).toBe("publish_request");
    expect(afterDeliveryOperation(publish.told)).toBe("publish_request");
    const notice = afterDeliveryRecord("The article-ready notice could not be sent: x");
    expect(afterDeliveryOperation(notice.pending)).toBe("ready_notice");
    expect(afterDeliveryOperation(notice.sentAgain)).toBeNull();
    // Three different values, so each state is told apart.
    expect(new Set([publish.pending, publish.told, publish.sentAgain]).size).toBe(3);
    expect(afterDeliveryRecord("x".repeat(900)).pending).toHaveLength(500);
  });
});
