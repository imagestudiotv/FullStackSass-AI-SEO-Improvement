/**
 * Whether two typed addresses name the same website, whatever way they were
 * typed (scheme, www., a path, case). The Network funnel's "Back" to the
 * website step uses it: the same address goes straight back to the plans.
 */
export function sameHost(a: string, b: string): boolean {
  const host = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/^[a-z]+:\/\//, "")
      .replace(/^www\./, "")
      .split(/[/?#]/)[0] ?? "";
  return host(a) !== "" && host(a) === host(b);
}
