# Releasing theme 1.4.0 on dumitruculiuc.com

Do the steps in order. **Owner** marks a step only the site owner can do; the rest is done with the Application Password.

## 0. Backup first (owner, with guidance)
1. Set up the backup kit: `D:\Project\Freelancer\RepGet\ops\dumitru-backup\README.md`, "One-time setup".
2. Make the first set by hand: cPanel → Terminal → `bash ~/dc-backup/dc-backup.sh --now`.
3. Pull it to the PC (`pull-offsite.ps1`), then run `restore-check.ps1 -Site`. It must end with `RESTORE-VERIFIED`.

**Do not continue without `RESTORE-VERIFIED`.**

## 1. Application Password (owner)
1. WordPress → *Users → Profile → Application Passwords*: name it `setup 2026-11`, then *Add*.
2. Save `{ "url": "https://dumitruculiuc.com", "user": "<login name>", "password": "<the generated password>" }` as a `.json` file **outside Git**, e.g. `%USERPROFILE%\.dumitru-backup\wp-app.json`.
3. Say where the file is. Never paste the password into chat.

## 2. Theme 1.4.0 (owner or Application Password)
1. Make the zip from the repository root: `git archive --format=zip --prefix=dumitru/ HEAD:personal-site/dumitruculiuc/theme/dumitru -o dumitru-1.4.0.zip`.
2. *Appearance → Themes → Add New → Upload Theme* → choose the zip → **Replace current with uploaded**.
3. *Appearance → Themes* should show Dumitru 1.4.0.

## 3. Content and settings
1. `node deploy/setup-site.mjs <cred.json> --dry-run` reads only. Check that all five widgets show "found".
2. `node deploy/setup-site.mjs <cred.json>`:
   - plugins: Polylang, Newsletter;
   - newsletter rules;
   - languages;
   - placeholder pictures;
   - home widgets;
   - Blog as the posts page;
   - the Projects page;
   - the Italian and Romanian pages;
   - a small **Newsletter** page per language (`/newsletter/`, `/it/newsletter-it/`, `/ro/newsletter-ro/`) where the plugin shows "check your email", "confirmed" and "unsubscribed".

   Before changing anything, it saves the Home page's current Elementor content next to `cred.json`.
3. *Languages → Settings → URL modifications* should show: "The language is set from the directory name in pretty permalinks", "Hide URL language information for default language" ticked (Polylang defaults), and "The front page URL contains the language code instead of the page name" ticked (set by the script, so the Italian home page is `/it/`).
4. **Owner, optional:** publish the *Privacy Policy* page (*Settings → Privacy*). The newsletter's consent box then links to it. Run the newsletter step again: `setup-site.mjs` is safe to rerun.

## 4. Newsletter delivery test (owner gives one test address)
1. Subscribe the test address on the live home page.
2. The confirmation email must arrive. Check that its sender is info@dumitruculiuc.com and that it is not in spam.
3. Click the link; *Newsletter → Subscribers* shows the address as **Confirmed**.
4. Use the unsubscribe link from an email; the subscriber is shown as **Unsubscribed**.
5. Delete the test subscriber.

**If the email does not arrive:** the hosting's PHP mail is not delivering. Use cPanel → Email Deliverability (SPF/DKIM for dumitruculiuc.com), or an SMTP plugin with the info@ mailbox. Do not change the MX records.

## 5. Google Analytics 4 (owner)
1. In analytics.google.com (imagestudiotv@gmail.com): *Admin → Create → Property* "dumitruculiuc.com", then a **Web** data stream for `https://dumitruculiuc.com`. Copy the Measurement ID `G-…`.
2. WordPress → *Settings → General → Google Analytics 4 ID*: paste the ID and *Save*. (Or: `POST /wp-json/wp/v2/settings {"dumitru_ga4_id":"G-…"}`.)
3. Do not add GA anywhere else: no plugin, no Site Kit, no Elementor custom code. The theme loads it only after *Accept*.

## 6. Search engines
1. `node deploy/setup-site.mjs <cred.json> --index`. It allows indexing; this is the same as unticking *Settings → Reading → Discourage search engines*.
2. **Owner:** Google Search Console (imagestudiotv@gmail.com): add the property `https://dumitruculiuc.com/`, verify it (DNS TXT record in cPanel Zone Editor, or the HTML file method), then submit `https://dumitruculiuc.com/wp-sitemap.xml`.

## 7. Caches and smoke check
1. There is no cache plugin today. If LiteSpeed Cache is installed later: *LiteSpeed Cache → Toolbox → Purge All*.
2. Elementor: *Elementor → Tools → Regenerate Files & Data*. The set-up already clears Elementor's CSS.
3. `node deploy/smoke.mjs https://dumitruculiuc.com <out dir> --ga G-…`. It must pass every check. Then GA4 → *Reports → Realtime* shows the smoke check's visit.
4. **Owner:**
   - check on a real phone: grab the face, scroll over it, switch the language, switch light/dark;
   - in Elementor, change one word on the Home page, click *Update* and see it live, then change it back.

## Rollback
- **Theme only:**
  - upload the 1.3.7 zip with *Replace current with uploaded*;
  - the new pages and plugins stay, and 1.3.7 ignores the languages and the newsletter widget.
- **Home page content only:** send the saved `elementor-home-<id>-before-….json` back:
  - switch the set-up endpoints on (`POST /wp/v2/settings {"dumitru_setup_api":true}`);
  - `POST /wp-json/dumitru/v1/elementor/<id>` with `{"data": <the saved "data">}`;
  - switch the endpoints off again.
- **Plugins:**
  - deactivating Polylang: the extra language pages show as ordinary pages, so set them to draft;
  - deactivating Newsletter: the band hides its form by itself.
- **Indexing:** *Settings → Reading → Discourage search engines*.
- **Everything:** restore the backup from step 0 (backup README, "Restoring the live site").
