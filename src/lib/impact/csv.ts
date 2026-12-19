/**
 * A CSV file's text. Every cell is quoted; one that a spreadsheet would read
 * as a formula gets an apostrophe in front, so a title like "=HYPERLINK(...)"
 * stays a text. Starts with a byte order mark, so Excel reads it as UTF-8. Pure.
 */
export function csvText(rows: readonly (readonly (string | number | null)[])[]): string {
  const cell = (value: string | number | null) => {
    const text = value === null ? "" : String(value);
    const safe = typeof value === "string" ? text.replace(/^(\s*[=+@\t\r-])/, "'$1") : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return `\ufeff${rows.map((row) => row.map(cell).join(",")).join("\r\n")}`;
}
