import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";

import { NotAdminError } from "./admin/guard";
import { dropExpectedErrors } from "./sentry-expected";

const event = (...types: (string | undefined)[]): ErrorEvent =>
  ({ type: undefined, exception: { values: types.map((type) => ({ type, value: "x" })) } }) as ErrorEvent;

describe("dropExpectedErrors (Sentry, 10 Dec)", () => {
  it("drops a non-admin's 404 on /admin", () => {
    expect(new NotAdminError().name).toBe("NotAdminError");
    expect(dropExpectedErrors(event("NotAdminError"))).toBeNull();
    expect(dropExpectedErrors(event("Error", "NotAdminError"))).toBeNull();
  });

  it("keeps every other error", () => {
    const real = event("TypeError");
    expect(dropExpectedErrors(real)).toBe(real);
    expect(dropExpectedErrors(event(undefined))).not.toBeNull();
    expect(dropExpectedErrors({ type: undefined } as ErrorEvent)).not.toBeNull();
  });
});
