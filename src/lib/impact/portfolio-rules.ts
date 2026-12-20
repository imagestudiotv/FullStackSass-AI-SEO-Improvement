/**
 * Whose portfolio a project belongs to (docs/impact.md, "Portfolio"). A
 * project belongs to a workspace, and a workspace can have several Network
 * profiles (one per website), so the report's own "Prepared by" line
 * decides. Pure.
 */
export type PortfolioProfile = { id: string; handle: string; businessName: string };

const words = (text: string) =>
  ` ${text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/**
 * The profile named in "Prepared by", the first one when it names several.
 * When it names none: the workspace's profile if there is only one; with
 * more, nobody's. A project is never put under a business by guessing.
 */
export function portfolioProfile(preparedBy: string, profiles: readonly PortfolioProfile[]): PortfolioProfile | null {
  const line = words(preparedBy);
  const named = profiles
    .map((profile) => ({ profile, name: words(profile.businessName) }))
    .map(({ profile, name }) => ({ profile, length: name.length, at: name.trim() ? line.indexOf(name) : -1 }))
    .filter((found) => found.at >= 0)
    // "Alpine Bakery Como" before "Alpine Bakery" when both are in the line at the same place.
    .sort((a, b) => a.at - b.at || b.length - a.length || a.profile.handle.localeCompare(b.profile.handle));
  return named[0]?.profile ?? (profiles.length === 1 ? profiles[0] : null);
}
