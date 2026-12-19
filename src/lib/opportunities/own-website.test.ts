import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import { PLATFORM_HOSTS } from "@/lib/club/handles";
import { NOT_OWN_WEBSITE_HOSTS } from "@/lib/websites/platform-domains";
import { createTestDb, type TestDb } from "@/test/db";

import { isScannableWebsite, ownWebsiteSql } from "./own-website";

/** The rule in code and the same rule in a query: every address must get one answer from both. */

const NOT_WEBSITES = ["vm.tiktok.com", "vt.tiktok.com", "www.tiktok.com", "m.facebook.com", "instagram.com", "youtu.be", "linktr.ee", "bit.ly", "maps.google.com", "maps.app.goo.gl", "g.page", "it.linkedin.com", "VM.TikTok.com", "https://vm.tiktok.com/ZMabc/", "www.etsy.com"];
const WEBSITES = ["example.test", "shop.example.test", "sites.google.com", "my-store.myshopify.com", "name.wordpress.com", "mytiktok.com", "tiktok.com.example.org", "box.com", "chat.me", "example.it"];

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
});

async function inSql(domain: string): Promise<boolean> {
  const result = await test.db.execute(sql`select ${ownWebsiteSql(sql`v.domain`)} as ok from (values (${domain}::text)) v(domain)`);
  return (result as unknown as { rows: { ok: boolean }[] }).rows[0].ok;
}

describe("which addresses RepGet looks for improvements on", () => {
  it("leaves out social pages, share links and other platforms", async () => {
    for (const domain of NOT_WEBSITES) {
      expect(isScannableWebsite(domain), domain).toBe(false);
      expect(await inSql(domain), domain).toBe(false);
    }
  });

  it("keeps people's own websites, the hosted ones and look-alikes too", async () => {
    for (const domain of WEBSITES) {
      expect(isScannableWebsite(domain), domain).toBe(true);
      expect(await inSql(domain), domain).toBe(true);
    }
  });

  it("gives every platform in the two lists the same answer in code and in a query", async () => {
    for (const host of new Set([...NOT_OWN_WEBSITE_HOSTS, ...PLATFORM_HOSTS])) {
      for (const domain of [host, `sub.${host}`]) expect(await inSql(domain), domain).toBe(isScannableWebsite(domain));
    }
  });
});
