import { describe, expect, it, vi } from "vitest";

import { readOnlySql, readOnlyStripe } from "../../../scripts/dry-run.mjs";

/** --dry-run of stripe:setup and paypal:setup: whatever the script does, nothing is written. */

describe("a dry run's Stripe client", () => {
  const client = () => ({
    prices: { retrieve: vi.fn(async (id: string) => ({ id, unit_amount: 8200 })), create: vi.fn(), update: vi.fn() },
    billingPortal: { configurations: { list: vi.fn(async () => ({ data: [] })), create: vi.fn(), update: vi.fn() } },
    subscriptions: { cancel: vi.fn(), del: vi.fn() },
  });

  it("reads for real", async () => {
    const real = client();
    const dry = readOnlyStripe(real, () => {});
    expect(await dry.prices.retrieve("price_1")).toEqual({ id: "price_1", unit_amount: 8200 });
    expect(await dry.billingPortal.configurations.list()).toEqual({ data: [] });
  });

  it("never reaches a method that writes, however deep, and says what it would have sent", async () => {
    const real = client();
    const said: string[] = [];
    const dry = readOnlyStripe(real, (line: string) => said.push(line));
    const made = await dry.prices.create({ unit_amount: 8200, currency: "eur" });
    await dry.prices.update("price_1", { active: false });
    await dry.billingPortal.configurations.create({ features: {} });
    await dry.subscriptions.cancel("sub_1");
    await dry.subscriptions.del("sub_1");
    expect(real.prices.create).not.toHaveBeenCalled();
    expect(real.prices.update).not.toHaveBeenCalled();
    expect(real.billingPortal.configurations.create).not.toHaveBeenCalled();
    expect(real.subscriptions.cancel).not.toHaveBeenCalled();
    expect(real.subscriptions.del).not.toHaveBeenCalled();
    expect(made).toMatchObject({ unit_amount: 8200, id: expect.stringContaining("dry-run") });
    expect(said).toHaveLength(5);
    expect(said[0]).toContain('prices.create {"unit_amount":8200,"currency":"eur"}');
  });
});

describe("a dry run's database client", () => {
  const client = () => Object.assign(vi.fn((..._args: unknown[]) => "ran"), { end: vi.fn(), unsafe: vi.fn(), begin: vi.fn() });

  it("runs selects, fragments and helpers", () => {
    const real = client();
    const sql = readOnlySql(real, () => {});
    expect(sql`select 1`).toBe("ran");
    expect(sql`, paypal_offer_plan_id`).toBe("ran");
    expect(sql("stripe_price_id")).toBe("ran");
  });

  it("holds back every statement that writes, and every other way in", async () => {
    const real = client();
    const sql = readOnlySql(real, () => {});
    expect(await sql`
      update plans set stripe_price_id = ${"price_1"}`).toEqual([]);
    expect(await sql`insert into paypal_plan_versions (plan_id) values (${"x"})`).toEqual([]);
    expect(await sql`with a as (delete from plans returning *) select * from a`).toEqual([]);
    expect(real).not.toHaveBeenCalled();
    expect(() => (sql as unknown as { unsafe: unknown }).unsafe).toThrow();
    expect(() => (sql as unknown as { begin: unknown }).begin).toThrow();
  });
});
