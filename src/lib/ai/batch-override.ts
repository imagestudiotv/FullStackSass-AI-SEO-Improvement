import { AsyncLocalStorage } from "node:async_hooks";

import type Anthropic from "@anthropic-ai/sdk";

/**
 * How a batched article call (lib/ai/batch.ts) takes over the shared client's
 * `messages.create` for exactly one call: the call sites keep writing
 * `anthropic.messages.create(params, options)` and the batch receives the
 * very same params. Outside `withCreateOverride` nothing changes.
 */
export type CreateOverride = (params: Anthropic.MessageCreateParamsNonStreaming, options?: Anthropic.RequestOptions) => Promise<Anthropic.Message>;

const overrides = new AsyncLocalStorage<CreateOverride>();

export function withCreateOverride<T>(create: CreateOverride, work: () => T): T {
  return overrides.run(create, work);
}

/** Read by the shared client (lib/ai/client.ts) whenever `messages` is asked for. */
export function createOverride(): CreateOverride | undefined {
  return overrides.getStore();
}

/** `messages` with `create` replaced; everything else as it is. */
export function messagesWith<M extends object>(messages: M, create: CreateOverride): M {
  return new Proxy(messages, { get: (target, property) => (property === "create" ? create : Reflect.get(target, property)) });
}
