import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LocalTime } from "./local-time";

vi.stubGlobal("React", React);

/**
 * The server render (and the first client pass) of a moment shown in the
 * reader's zone: UTC, so hydration matches; the browser then redraws it in
 * the reader's own zone.
 */
describe("LocalTime", () => {
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" };

  it("renders a <time> with the instant, in UTC on the server, with the UTC moment as a tooltip", () => {
    const html = renderToStaticMarkup(React.createElement(LocalTime, { value: "2026-12-11T17:10:00.000Z", options, utcTitle: true }));
    expect(html).toContain('dateTime="2026-12-11T17:10:00.000Z"');
    expect(html).toContain(">11 Dec 2026, 17:10</time>");
    expect(html).toContain('title="11 Dec 2026, 17:10 UTC"');
  });

  it("places the date in a sentence, in the reader's language", () => {
    const html = renderToStaticMarkup(
      React.createElement(LocalTime, { value: "2026-12-09T10:00:00.000Z", locale: "de", options: { weekday: "short", day: "numeric", month: "short" }, template: "Online seit {date}" }),
    );
    expect(html).toContain("Online seit Mi., 9. Dez.");
    expect(html).not.toContain("title=");
  });
});
