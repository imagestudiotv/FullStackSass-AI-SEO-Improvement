import { noteRefusal, servicePause } from "@/lib/spending/limits";

/**
 * The `fetch` both Anthropic clients use (lib/ai/client.ts and AI
 * visibility's own, lib/geo/assistants.ts), so no call site can pass a limit
 * by. A paused service is answered here, without a request: a 400 in
 * Anthropic's own error shape, which the SDK throws as its APIError - not
 * billed (classifySpendError), not retried, and recognised by isServicePause.
 */
export async function anthropicFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const pause = await servicePause("anthropic");
  if (pause) {
    return new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: pause.message } }), {
      status: 400,
      headers: { "content-type": "application/json", "x-should-retry": "false" },
    });
  }
  const response = await fetch(input, init);
  if (!response.ok) await noteRefusal("anthropic", response.status, await response.clone().text().catch(() => ""));
  return response;
}
