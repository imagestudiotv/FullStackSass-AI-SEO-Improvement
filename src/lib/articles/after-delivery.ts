/**
 * What can still fail once an article is delivered - saved, complete, its
 * monthly slot used (lib/articles/spending.ts) - and how that failure is
 * named.
 *
 * The generation job's steps after save-article ask for publication and send
 * the customer's "ready" notice. Either can fail on every attempt (the queue
 * down, the notifications table unreachable), and Inngest then runs the job's
 * onFailure. That failure is NOT the article failing: the article stays as
 * saved, its slot stays used, and the customer is told what actually did not
 * happen (owner, 5 Dec 2026). So the step that fails names its operation in
 * the error it throws; onFailure, the stored error and the article page read
 * the name back.
 *
 * The name travels in the message, not in an error class: Inngest serialises
 * the error between the step and onFailure.
 */

export type AfterDeliveryOperation = "publish_request" | "ready_notice";

export const AFTER_DELIVERY_LABELS: Record<AfterDeliveryOperation, string> = {
  publish_request: "Publishing could not be requested",
  ready_notice: "The article-ready notice could not be sent",
};

/**
 * Runs one operation that comes after delivery. A failure is thrown again -
 * so Inngest still retries it - with the operation named first.
 */
export async function afterDelivery<T>(operation: AfterDeliveryOperation, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${AFTER_DELIVERY_LABELS[operation]}: ${reason}`, { cause: error });
  }
}

/**
 * What is stored on the article (articles.error) while a failure after
 * delivery is being recovered, so a recovery that stopped part-way resumes
 * instead of being skipped:
 *
 *   pending  - recorded; its history entry and notice may not be done yet;
 *   told     - publishing not requested, its history entry and notice done
 *              (still shown on the article until it is published);
 *   sentAgain - the ready notice went on the retry (not shown).
 */
export function afterDeliveryRecord(message: string) {
  const pending = message.slice(0, 500);
  return { pending, told: `${pending} (customer told)`, sentAgain: `Sent again after: ${pending}` };
}

/** The operation a reported or stored failure names, or null when it names none. */
export function afterDeliveryOperation(message: string | null | undefined): AfterDeliveryOperation | null {
  if (!message) return null;
  for (const [operation, label] of Object.entries(AFTER_DELIVERY_LABELS) as [AfterDeliveryOperation, string][]) {
    if (message.startsWith(`${label}: `)) return operation;
  }
  return null;
}
