/**
 * The --dry-run of scripts/stripe-setup.mjs and scripts/paypal-setup.mjs: the
 * same script runs to its end, but nothing it calls can write. Made here, at the
 * boundary, rather than with an `if` at each write: a write added to a script
 * later is then held back as well. src/lib/billing/setup-dry-run.test.ts.
 */

/** Stripe methods that only read. Anything else is held back. */
const READS = new Set(["retrieve", "list", "search"]);

/**
 * A Stripe client that reads as usual and, for anything else, answers with the
 * parameters and a made-up id, so the script can print what it would do.
 */
export function readOnlyStripe(client, log = console.log) {
  let made = 0;
  const wrap = (node, path) =>
    new Proxy(node, {
      get(target, key) {
        const value = Reflect.get(target, key);
        if (typeof key === "symbol" || value === null || value === undefined) return value;
        const at = [...path, key];
        if (typeof value === "function") {
          if (READS.has(key)) return value.bind(target);
          return async (...args) => {
            made += 1;
            const params = args.find((arg) => arg && typeof arg === "object") ?? {};
            const id = typeof args[0] === "string" ? args[0] : (params.id ?? `(dry-run-${made})`);
            log(`  [dry run] would call ${at.join(".")} ${typeof args[0] === "string" ? `${args[0]} ` : ""}${JSON.stringify(params)}`);
            return { ...params, id };
          };
        }
        return typeof value === "object" ? wrap(value, at) : value;
      },
    });
  return wrap(client, []);
}

/** A `postgres` client that runs selects and answers any other statement with no rows. */
export function readOnlySql(client, log = console.log) {
  return new Proxy(client, {
    apply(target, self, args) {
      const [strings] = args;
      // sql(name) and other helpers are not statements; a fragment (an empty or ", column" piece) is part of one.
      if (!Array.isArray(strings) || !("raw" in strings)) return Reflect.apply(target, self, args);
      const text = strings.join("?").trim();
      if (!/^(insert|update|delete|alter|create|drop|truncate|merge|with)\b/i.test(text)) return Reflect.apply(target, self, args);
      log(`  [dry run] would run ${text.replace(/\s+/g, " ").slice(0, 120)}`);
      return Promise.resolve([]);
    },
    get(target, key) {
      if (key === "end" || key === "options") {
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      }
      throw new Error(`The dry run does not allow sql.${String(key)}`);
    },
  });
}
