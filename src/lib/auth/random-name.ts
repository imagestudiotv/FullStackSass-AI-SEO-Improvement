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
 * Only ONE word of Latin letters, at least 12 long, is ever looked at: any
 * name with a space, an accent or another script is never touched, and a
 * name in capitals ("JOHNSMITH") has no small letters to judge. Such a word
 * is random when either holds:
 *
 *  - two or more capitals side by side inside it, and at least two changes
 *    from a small letter to a capital ("KdLWpqRTzvXYbnMs"). Real names
 *    written together ("DeShawnMcKenzie", "OConnorSmith") have at most one
 *    pair of capitals.
 *  - five or more changes from a small letter to a capital, and at least two
 *    of its parts without a vowel (23 Dec: "kRqjBlIxorVmJfRwhoyMJqlh" had
 *    one pair of capitals only and got through). A part is a capital with
 *    the small letters after it ("Vm", "Jf"), or the small letters it starts
 *    with. Every part of a real name has a vowel, so even a long one written
 *    together ("JuanCarlosDeLaCruzGarcia") is left alone; "Mc" is the one
 *    vowelless part real names have, and is not counted.
 *
 * Pure.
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
  if (capitalPairs >= 2 && rises >= 2) return true;
  if (rises < 5) return false;
  const vowelless = (name.match(/[A-Z]?[a-z]+/g) ?? []).filter((part) => part !== "Mc" && !/[aeiouyAEIOUY]/.test(part)).length;
  return vowelless >= 2;
}
