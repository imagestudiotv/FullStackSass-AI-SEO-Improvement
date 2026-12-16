/** How two businesses stand with each other (club_connections), pure and browser-safe: the Connect button and the server read the same rule. */

/** "sent" and "received" are open requests; "declined" is only what the declined side sees. */
export type ConnectionState = "none" | "sent" | "received" | "connected" | "declined";

export type ConnectionMark = { id: string | null; state: ConnectionState };

export const NOT_CONNECTED: ConnectionMark = { id: null, state: "none" };

/** A stored row as `mine` sees it. A request `mine` declined reads "none": it may still ask. */
export function connectionStateOf(row: { requesterProfileId: string; status: string } | null | undefined, mine: string): ConnectionState {
  if (!row) return "none";
  if (row.status === "accepted") return "connected";
  const asked = row.requesterProfileId === mine;
  if (row.status === "pending") return asked ? "sent" : "received";
  return asked ? "declined" : "none";
}
