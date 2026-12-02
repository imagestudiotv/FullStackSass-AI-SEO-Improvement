import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { DUMITRU_COPY } from "@/lib/blog/authors";
import { BLOG_CHROME } from "@/lib/blog/locale";
import type { BlogPost } from "@/lib/blog/shared";
import { LOCALES } from "@/lib/i18n/config";

/**
 * Dumitru Culiuc as the blog's named author (Daniel, 2026-12-02, Google News
 * readiness): his author page in every language, with his portrait, bio,
 * links, the AI disclosure and his posts; ProfilePage + Person structured
 * data; and a post he signs links its byline to that page and names him as a
 * Person in its Article data.
 */

const { POSTS, state } = vi.hoisted(() => {
  const base = { publishedAt: "2026-12-02", author: "Dumitru Culiuc", readingMinutes: 5, body: "<p>Testo.</p>", description: "Descrizione." };
  const POSTS = {
    italian: { ...base, slug: "farsi-trovare-su-google", title: "Farsi trovare su Google", category: "Playbooks", categoryLabel: "Strategie", categorySlug: "playbooks", locale: "it" as const },
    english: { ...base, slug: "get-found-on-google", title: "Get found on Google", category: "Guides", categoryLabel: "Guides", categorySlug: "guides", locale: "en" as const },
    team: { ...base, author: "RepGet team", slug: "a-team-post", title: "A team post", category: "Guides", categoryLabel: "Guides", categorySlug: "guides", locale: "en" as const },
  };
  const state = { posts: {} as Record<string, unknown[]> };
  return { POSTS, state };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));
vi.mock("@/app/(marketing)/_home/sections/final-cta", () => ({ FinalCta: () => null }));
vi.mock("@/components/post-cover", () => ({ PostCover: () => null }));
vi.mock("@/lib/blog/posts", async () => {
  const { BLOG_PAGE_SIZE: size } = await import("@/lib/blog/pagination");
  return {
    listPostPage: async (page: number, filter: { locale?: string; author?: string } = {}) => {
      const posts = (state.posts[filter.locale ?? "en"] ?? []) as { author: string }[];
      const mine = posts.filter((post) => !filter.author || post.author.toLowerCase() === filter.author.toLowerCase());
      return { posts: mine.slice((page - 1) * size, page * size), total: mine.length };
    },
  };
});

import { BlogArticle } from "@/components/blog-article";

import LocaleDumitruAuthorPage, { generateMetadata as localeMetadata } from "@/app/(localized)/[locale]/(pages)/blog/author/dumitru-culiuc/page";
import TeamAuthorPage from "@/app/(marketing)/blog/author/repget-team/page";
import { BlogPostView } from "../post-view";
import DumitruAuthorPage, { generateMetadata as englishMetadata } from "./dumitru-culiuc/page";

beforeAll(() => vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.repget.com"));
afterAll(() => vi.unstubAllEnvs());
beforeEach(() => {
  state.posts = { en: [POSTS.english, POSTS.team], it: [POSTS.italian] };
});

const localeProps = (locale: string, page?: string) => ({
  params: Promise.resolve({ locale }),
  searchParams: Promise.resolve(page ? { page } : {}),
});
const englishProps = (page?: string) => ({ searchParams: Promise.resolve(page ? { page } : {}) });
const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);
/** As React writes text: apostrophes escaped. */
const escaped = (text: string) => text.replace(/'/g, "&#x27;");
const jsonLd = (page: string) =>
  [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((match) => JSON.parse(match[1]) as Record<string, unknown>[]);

describe("/blog/author/dumitru-culiuc", () => {
  it("shows his portrait, name, role, bio, links and how the articles are written", async () => {
    const page = html(await DumitruAuthorPage(englishProps()));
    expect(page).toMatch(/<h1[^>]*>Dumitru Culiuc<\/h1>/);
    expect(page).toContain('<img src="/images/authors/dumitru-culiuc.webp" alt="Portrait of Dumitru Culiuc"/>');
    expect(page).toContain(">Founder of RepGet and Image Studio</p>");
    expect(page).toContain(
      "Dumitru Culiuc is a filmmaker, photographer and creative director, and the founder of Image Studio, a production company based in Rome and Milan. He has worked in photography and film for more than 20 years, on destination weddings, commercials, music videos, documentaries and brand campaigns in Italy and abroad. He also founded RepGet, an AI-powered growth platform, and GrowEco.",
    );
    expect(page).toContain('href="https://dumitruculiuc.com/"');
    expect(page).toContain('href="https://www.linkedin.com/in/imagestudio"');
    expect(page).toContain('href="https://www.instagram.com/dumitruculiuc/"');
    expect(page).toContain('rel="noopener noreferrer me"');
    expect(page).toContain("Our articles are drafted with AI, then edited and fact-checked by the RepGet team.");
    // Only his posts.
    expect(page).toContain(">1 article</p>");
    expect(page).toContain('href="/blog/get-found-on-google"');
    expect(page).not.toContain("a-team-post");
  });

  it("is a ProfilePage about a Person, with the same trail", async () => {
    const [profile, trail] = jsonLd(html(await DumitruAuthorPage(englishProps())));
    expect(profile).toMatchObject({
      "@type": "ProfilePage",
      url: "https://www.repget.com/blog/author/dumitru-culiuc",
      inLanguage: "en",
      mainEntity: {
        "@type": "Person",
        name: "Dumitru Culiuc",
        url: "https://www.repget.com/blog/author/dumitru-culiuc",
        description: DUMITRU_COPY.en.bio,
        image: "https://www.repget.com/images/authors/dumitru-culiuc.webp",
        jobTitle: "Founder",
        worksFor: { "@type": "Organization", "@id": "https://www.repget.com/#organization", name: "RepGet" },
        sameAs: ["https://dumitruculiuc.com/", "https://www.linkedin.com/in/imagestudio", "https://www.instagram.com/dumitruculiuc/"],
      },
    });
    expect(trail).toMatchObject({ "@type": "BreadcrumbList" });
    expect(JSON.stringify(trail)).toContain('"name":"Dumitru Culiuc","item":"https://www.repget.com/blog/author/dumitru-culiuc"');
  });

  it("names its versions in every language, with hreflang", async () => {
    const metadata = await englishMetadata(englishProps());
    expect(metadata.title).toBe("Dumitru Culiuc");
    expect(metadata.description).toBe(`${DUMITRU_COPY.en.metaDescription}.`);
    expect(metadata.alternates?.canonical).toBe("/blog/author/dumitru-culiuc");
    expect(metadata.alternates?.languages).toMatchObject({
      en: "/blog/author/dumitru-culiuc",
      es: "/es/blog/author/dumitru-culiuc",
      fr: "/fr/blog/author/dumitru-culiuc",
      it: "/it/blog/author/dumitru-culiuc",
      de: "/de/blog/author/dumitru-culiuc",
      "x-default": "/blog/author/dumitru-culiuc",
    });
  });

  it("with no English post: says so", async () => {
    state.posts.en = [];
    const page = html(await DumitruAuthorPage(englishProps()));
    expect(page).toContain("Nothing here yet");
    expect(page).toContain(escaped(DUMITRU_COPY.en.noneYet));
  });
});

describe("/it/blog/author/dumitru-culiuc and the other languages", () => {
  it.each(LOCALES.filter((locale) => locale !== "en"))("%s: his bio, role and the AI disclosure in the language", async (locale) => {
    state.posts[locale] = [{ ...POSTS.italian, locale }];
    const page = html(await LocaleDumitruAuthorPage(localeProps(locale)));
    expect(page).toContain(escaped(DUMITRU_COPY[locale].bio));
    expect(page).toContain(escaped(DUMITRU_COPY[locale].role));
    expect(page).toContain(escaped(BLOG_CHROME[locale].aiDisclosure));
    expect(page).toContain(`alt="${DUMITRU_COPY[locale].portraitAlt}"`);
    const [profile] = jsonLd(page);
    expect(profile).toMatchObject({ url: `https://www.repget.com/${locale}/blog/author/dumitru-culiuc`, inLanguage: locale, mainEntity: { description: DUMITRU_COPY[locale].bio, jobTitle: DUMITRU_COPY[locale].jobTitle } });
  });

  it("in Italian: his Italian posts, and the Italian trail", async () => {
    const page = html(await LocaleDumitruAuthorPage(localeProps("it")));
    expect(page).toContain('href="/it/blog/farsi-trovare-su-google"');
    expect(page).toMatch(/<a href="\/it"[^>]*>Home<\/a>[\s\S]*<a href="\/it\/blog"[^>]*>Blog<\/a>/);
  });

  it("with no Italian post yet: says so in Italian and shows the English ones", async () => {
    state.posts.it = [];
    const page = html(await LocaleDumitruAuthorPage(localeProps("it")));
    expect(page).toContain(escaped(DUMITRU_COPY.it.noneYet));
    expect(page).toMatch(/<ul [^>]*lang="en"[^>]*>[\s\S]*href="\/blog\/get-found-on-google"/);
    expect(page).toMatch(new RegExp(`<a href="/blog/author/dumitru-culiuc"[^>]*>${BLOG_CHROME.it.readInEnglish}</a>`));
  });

  it("is titled and described in Italian", async () => {
    const metadata = await localeMetadata(localeProps("it"));
    expect(metadata.description).toBe(`${DUMITRU_COPY.it.metaDescription}.`);
    expect(metadata.alternates?.canonical).toBe("/it/blog/author/dumitru-culiuc");
  });

  it("is a 404 for English under a prefix, an unknown language, and past the last page", async () => {
    const notFound = /NEXT_HTTP_ERROR_FALLBACK;404/;
    await expect(LocaleDumitruAuthorPage(localeProps("en"))).rejects.toThrow(notFound);
    await expect(LocaleDumitruAuthorPage(localeProps("xx"))).rejects.toThrow(notFound);
    await expect(LocaleDumitruAuthorPage(localeProps("it", "2"))).rejects.toThrow(notFound);
  });
});

describe("the team's author page", () => {
  it("says how the articles are written", async () => {
    expect(html(await TeamAuthorPage(englishProps()))).toContain("Our articles are drafted with AI, then edited and fact-checked by the RepGet team.");
  });
});

describe("a post signed Dumitru Culiuc", () => {
  it("links its byline to his page in the post's language", () => {
    expect(html(createElement(BlogArticle, { post: POSTS.italian as BlogPost }))).toMatch(
      /<a href="\/it\/blog\/author\/dumitru-culiuc" rel="author"[^>]*>Dumitru Culiuc<\/a>/,
    );
    expect(html(createElement(BlogArticle, { post: POSTS.english as BlogPost }))).toMatch(
      /<a href="\/blog\/author\/dumitru-culiuc" rel="author"[^>]*>Dumitru Culiuc<\/a>/,
    );
  });

  it("in any letter case", () => {
    expect(html(createElement(BlogArticle, { post: { ...POSTS.english, author: "dumitru culiuc" } as BlogPost }))).toContain('href="/blog/author/dumitru-culiuc" rel="author"');
  });

  it("names him as a Person in its Article data: his page, portrait and own links", () => {
    const [article] = jsonLd(html(createElement(BlogPostView, { post: POSTS.italian as BlogPost, versions: [], related: [] })));
    expect(article.author).toEqual({
      "@type": "Person",
      name: "Dumitru Culiuc",
      url: "https://www.repget.com/it/blog/author/dumitru-culiuc",
      image: "https://www.repget.com/images/authors/dumitru-culiuc.webp",
      sameAs: ["https://dumitruculiuc.com/", "https://www.linkedin.com/in/imagestudio", "https://www.instagram.com/dumitruculiuc/"],
    });
  });

  it("someone unlisted: their name, no link, as before", () => {
    const article = html(createElement(BlogArticle, { post: { ...POSTS.english, author: "Jane Doe" } as BlogPost }));
    expect(article).toContain("Jane Doe");
    expect(article).not.toContain("/blog/author/");
  });
});
