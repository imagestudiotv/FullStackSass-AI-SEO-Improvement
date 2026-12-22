/**
 * Sign-ups whose name is a random string of letters (Daniel, 22 Dec 2026:
 * "Are this users legit, the names are strange"). Accounts came with names
 * that were random strings of letters (like "KdLWpqRTzvXYbnMs"): e-mail and
 * password, never confirmed, no website. Each one also queued our welcome
 * emails to the address typed.
 *
 * Refused before the account is created (lib/auth.ts, the user create hook),
 * with a message asking for a real name (app.auth.nameLooksRandom), so a
 * person who typed something odd can simply correct it.
 *
 * The rule is narrow on purpose: ONE word of Latin letters, at least 12
 * long, with two or more capitals side by side inside it and at least two
 * changes from a small letter to a capital. Real names written together
 * ("DeShawnMcKenzie", "OConnorSmith") have at most one pair of capitals;
 * a name in capitals ("JOHNSMITH") has no small letters; any name with a
 * space, an accent or another script is never touched. Pure.
 */
export const RANDOM_NAME_CODE = "NAME_LOOKS_RANDOM";

export function looksLikeRandomName(raw: string | null | undefined): boolean {
  const name = String(raw ?? "").trim();
  if (!/^[A-Za-z]{12,}$/.test(name)) return false;
  const isUpper = (char: string) => char >= "A" && char <= "Z";
  let capitalPairs = 0;
  let rises = 0;
  for (let at = 1; at < name.length; at += 1) {
    const before = isUpper(name[at - 1]);
    const now = isUpper(name[at]);
    if (before && now) capitalPairs += 1;
    if (!before && now) rises += 1;
  }
  return capitalPairs >= 2 && rises >= 2;
}
