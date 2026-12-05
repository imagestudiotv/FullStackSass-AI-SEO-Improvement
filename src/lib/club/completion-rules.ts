import { PROFILE_ABOUT_MIN } from "./engage-config";

/**
 * The profile completion panel's ten checks (the design's profileCompletion):
 * pure, so the server, the rail's "Profile strength" and the tests share it.
 * lib/club/completion.ts re-exports it with the database read.
 */

export const COMPLETION_KEYS = ["name", "category", "country", "description", "about", "logo", "cover", "email", "socials", "website"] as const;
export type CompletionKey = (typeof COMPLETION_KEYS)[number];

export type CompletionInput = {
  businessName: string | null;
  handle: string | null;
  category: string | null;
  country: string | null;
  /** The short description (the design's tagline). */
  description: string | null;
  about: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  /** The public contact email (club_profile_contacts.email). */
  email: string | null;
  socials: Record<string, string | null | undefined> | null;
  websiteUrl: string | null;
  /** The contact page (club_profile_contacts.contact_url). */
  contactUrl: string | null;
};

export type Completion = { done: number; total: 10; percent: number; checks: { key: CompletionKey; done: boolean }[] };

const filled = (value: string | null | undefined) => Boolean(value?.trim());

export function profileCompletion(input: CompletionInput): Completion {
  const facts: Record<CompletionKey, boolean> = {
    name: filled(input.businessName) && filled(input.handle),
    category: filled(input.category),
    country: filled(input.country),
    description: filled(input.description),
    about: (input.about ?? "").trim().length >= PROFILE_ABOUT_MIN,
    logo: filled(input.logoUrl),
    cover: filled(input.coverUrl),
    email: filled(input.email),
    socials: Object.values(input.socials ?? {}).some((value) => filled(value ?? null)),
    website: filled(input.websiteUrl) || filled(input.contactUrl),
  };
  const checks = COMPLETION_KEYS.map((key) => ({ key, done: facts[key] }));
  const done = checks.filter((check) => check.done).length;
  return { done, total: 10, percent: done * 10, checks };
}
