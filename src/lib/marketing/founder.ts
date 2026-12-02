/**
 * Who the founder is, as the client's design gives it: his name, his own
 * site and his two profiles. The homepage's "Built by" section
 * (app/(marketing)/_home/sections/founder.tsx) and his author page on the
 * blog (lib/blog/authors.ts, 2026-12-02) both read this, so it is the one
 * place to correct them. No server-only imports: the blog's byline, which
 * the admin editor's preview also draws in the browser, reads it too.
 */
export const FOUNDER = {
  name: "Dumitru Culiuc",
  website: "https://dumitruculiuc.com/",
  profiles: [
    { network: "linkedin", label: "LinkedIn", url: "https://www.linkedin.com/in/imagestudio" },
    { network: "instagram", label: "Instagram", url: "https://www.instagram.com/dumitruculiuc/" },
  ],
} as const;
