import { describe, expect, it } from "vitest";

import { manualPayPalInstruction } from "./manual-paypal";

/** What an administrator reads before recording a manual PayPal payment: "send it" only while it may be sent. */
describe("manualPayPalInstruction", () => {
  const base = { amount: "EUR 49.50", receiver: "p@example.test" };

  it("says how much to send, and where, when nothing stands in the way", () => {
    const text = manualPayPalInstruction({ ...base, problem: null });
    expect(text).toContain("send exactly EUR 49.50 in PayPal to p@example.test");
    expect(text).not.toContain("do NOT send");
  });

  it.each(["payouts_disabled", "cash_payouts_off", "paypal_payouts_off", "money_movement_blocked", "payout_hold", "partner_suspended", "allocations_changed", "paypal_address_changed", "something_new"])(
    "%s: never asks to send it, only to record or cancel",
    (problem) => {
      const text = manualPayPalInstruction({ ...base, problem });
      expect(text).toContain("do NOT send it now");
      expect(text).toContain("p@example.test");
      expect(text).not.toContain("send exactly");
      expect(text).not.toContain("_");
    },
  );
});
