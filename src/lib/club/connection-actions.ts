"use server";

import { revalidatePath } from "next/cache";

import { getSession } from "@/lib/auth-guard";

import { removeConnection, requestConnection, respondConnection, type ConnectionError } from "./business-connections";
import type { ConnectionMark } from "./connection-rules";
import { actingProfile } from "./ownership";

/**
 * The Connect button's calls from the browser: each checks the session and
 * acts only for a profile the member may act as (business-connections.ts
 * checks the side and the daily limit); errors are codes the button words
 * (lib/i18n/dec17-network.ts `connect`).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Result = { ok: true; mark: ConnectionMark } | { ok: false; error: ConnectionError | "signin" | "generic" };

async function run(work: (userId: string) => Promise<Result>): Promise<Result> {
  const session = await getSession();
  const id = session?.user?.id;
  if (!id) return { ok: false, error: "signin" };
  try {
    const result = await work(id);
    if (result.ok) {
      revalidatePath("/network", "layout");
      revalidatePath("/network-in-app", "layout");
    }
    return result;
  } catch (error) {
    console.error("[club] a connection could not be changed", error);
    return { ok: false, error: "generic" };
  }
}

export async function requestConnectionAction(profileId: string): Promise<Result> {
  return run(async (userId) => {
    if (!UUID.test(String(profileId))) return { ok: false, error: "not_found" };
    const acting = await actingProfile(userId, null);
    if (!acting) return { ok: false, error: "no_profile" };
    return requestConnection({ userId, fromProfileId: acting.id, toProfileId: profileId });
  });
}

export async function respondConnectionAction(connectionId: string, accept: boolean): Promise<Result> {
  return run(async (userId) => (UUID.test(String(connectionId)) ? respondConnection({ userId, connectionId, accept: accept === true }) : { ok: false, error: "not_found" }));
}

export async function removeConnectionAction(connectionId: string): Promise<Result> {
  return run(async (userId) => (UUID.test(String(connectionId)) ? removeConnection({ userId, connectionId }) : { ok: false, error: "not_found" }));
}
