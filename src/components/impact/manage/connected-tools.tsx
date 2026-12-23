"use client";

import { useState } from "react";

import { channelName } from "@/components/impact/parts";
import { format } from "@/lib/i18n/format";
import type { ConnectedChannel } from "@/lib/impact/calc";
import type { ConnectedSent } from "@/lib/impact/connected";
import { connectedSentAction, importOlderAction } from "@/lib/impact/manage-actions";
import type { ManageRow } from "@/lib/impact/manage-types";

import { useChange, useDesk } from "./shared";

/** How many more posts "Look for older posts" asks for (lib/impact/connected.ts OLDER_STEP; kept here so the browser does not load that server file). */
const OLDER_STEP = 30;

/**
 * Under a connected platform's table (Daniel, 23 Dec 2026): "Look for older
 * posts" when a link of the account is not found, and for administrators
 * "What {platform} sent", the posts bundle.social imported as it gives them.
 */
export function ConnectedTools({ channel, rows }: { channel: ConnectedChannel; rows: ManageRow[] }) {
  const desk = useDesk();
  const { own, project, connected } = desk;
  const words = own.connected;
  const platform = channelName(desk.copy, channel);
  const say = (text: string) => format(text, { platform, step: OLDER_STEP });
  const older = useChange(desk);
  const link = connected.channels[channel];
  const unmatched = rows.some((row) => row.url && !row.networkPostId && row.source !== "connected");
  if (!connected.on || !link.connected) return null;
  const look = () =>
    older.send(
      () => importOlderAction(project.id, channel),
      ({ older: done }) => {
        const said: Record<typeof done.state, string> = {
          started: words.olderStarted,
          importing: words.importing,
          wait: words.olderWait,
          found: words.olderFound,
          no_room: words.olderNoRoom,
          off: words.off,
          not_connected: words.not_connected,
          refused: words.refused,
          none: words.none,
        };
        desk.say(say(said[done.state]));
      },
    );
  return (
    <>
      {unmatched ? (
        <div className="row head">
          <p className="note">{say(words.olderNote)}</p>
          <button type="button" className="compact" disabled={older.busy} onClick={look}>
            {words.older}
          </button>
          <span className="said bad" role="alert">
            {older.error}
          </span>
        </div>
      ) : null}
      {desk.admin ? <SentList channel={channel} platform={platform} /> : null}
    </>
  );
}

/** "What {platform} sent": administrators only, in English like the admin pages. */
function SentList({ channel, platform }: { channel: ConnectedChannel; platform: string }) {
  const desk = useDesk();
  const { busy, error, send } = useChange(desk);
  const [sent, setSent] = useState<ConnectedSent | null>(null);
  const read = () => send(() => connectedSentAction(desk.project.id, channel), ({ sent: got }) => setSent(got));
  return (
    <details className="note">
      <summary>What {platform} sent (administrators only)</summary>
      <p>
        The posts bundle.social imported for this workspace&apos;s connected {platform} accounts, as it gives them, and whether a link of this project opens each one.{" "}
        <button type="button" className="compact" disabled={busy} onClick={read}>
          {sent ? "Read again" : "Show"}
        </button>
      </p>
      <span className="said bad" role="alert">
        {error}
      </span>
      {sent && sent.state !== "done" ? <p>Not read: {sent.state}.</p> : null}
      {sent && sent.state === "done" ? (
        <div className="table-wrap">
          <p>
            {sent.total} imported posts{sent.remaining === null ? "" : `, import room left: ${sent.remaining}`}. Latest imports:{" "}
            {sent.imports.length
              ? sent.imports.map((item) => `${item.status} ${item.createdAt?.slice(0, 16).replace("T", " ") ?? ""} (asked ${item.requestedCount ?? "?"}${item.onlyLatest ? ", newest only" : ""})${item.error ? ` ${item.error}` : ""}`).join("; ")
              : "none"}
            .
          </p>
          <p>Links of this project:</p>
          <ul>
            {sent.links.map((item) => (
              <li key={item.url}>
                {item.matched ? "found" : "NOT FOUND"}: {item.url} (keys: {item.keys.join(", ") || "none"})
              </li>
            ))}
          </ul>
          <table>
            <thead>
              <tr>
                <th>Published</th>
                <th>Kind</th>
                <th>Address</th>
                <th>Id</th>
                <th>Views / likes / comments / shares</th>
                <th>Linked</th>
              </tr>
            </thead>
            <tbody>
              {sent.posts.map((post, index) => (
                <tr key={`${post.externalId ?? post.permalink ?? ""}:${index}`}>
                  <td>{post.publishedAt?.slice(0, 16).replace("T", " ") ?? ""}</td>
                  <td>{post.kind ?? ""}</td>
                  <td style={{ wordBreak: "break-all" }}>
                    {post.permalink ?? ""}
                    {Object.keys(post.extra).length ? (
                      <small>
                        <br />
                        {Object.entries(post.extra)
                          .map(([key, value]) => `${key}: ${value}`)
                          .join(" · ")}
                      </small>
                    ) : null}
                  </td>
                  <td style={{ wordBreak: "break-all" }}>{post.externalId ?? ""}</td>
                  <td>{post.numbers ? `${post.numbers.views} / ${post.numbers.likes} / ${post.numbers.comments} / ${post.numbers.shares}` : ""}</td>
                  <td>{post.matched ? "yes" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </details>
  );
}
