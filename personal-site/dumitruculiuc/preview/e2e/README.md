# Rehearsal and browser test (local only)

This is a disposable WordPress that looks like the live site before 1.4.0. `deploy/setup-site.mjs` runs against it exactly as it will run live, then `e2e.mjs` checks the result in headless Chrome. Nothing here may ever run on the live site.

| File | What it does |
|---|---|
| `rehearsal.php` | Builds the starting state: the preview seed's test content, 12 more test posts, the Home page from the theme's own Elementor set-up button, and `/blog` as an ordinary page (as live). It writes an Application Password to `/rehearsal/cred.json`. |
| `bootstrap-mu.php` | Must-use plugin that runs the two set-up stages on the first requests (theme and Elementor on, then `rehearsal.php`). |
| `rehearsal-mu.php` | Must-use plugin, installed by `rehearsal.php`. It keeps outgoing mail in `/rehearsal/mail/` and provides a `rehearsal/v1/production` switch, so Analytics can be tested on a local address. |
| `blueprint.json` | The same set-up as a Playground blueprint (for non-Windows machines; its runner hung on Windows in Nov 2026). |
| `cdp.mjs` | A small Chrome DevTools driver (no dependencies). In the rehearsal, Google requests are recorded and blocked. |
| `e2e.mjs` | The integrated check:<ul><li>home, projects, blog, posts;</li><li>three languages with reciprocal hreflang;</li><li>portrait hover, drag and touch;</li><li>light/dark at desktop and phone width;</li><li>newsletter: validation, consent, confirmation mail, unsubscribe, plugin-off state;</li><li>Analytics consent;</li><li>Elementor edit → Update → public page;</li><li>PHP notices.</li></ul>It writes `results.json` and screenshots. |

## Running it (Windows)

1. Unpack WordPress (`~/.wordpress-playground/<version>.zip`) into a scratch folder.
2. Download Elementor 4.4.0 (as live), Polylang and Newsletter from downloads.wordpress.org, and unpack them.
3. Start Playground. Copy `bootstrap-mu.php` into `wp-content/mu-plugins/` first.
   ```
   node cli.js server --php 8.2 --port 9413 --login
     --mount-dir-before-install <wp> /wordpress --wordpress-install-mode install-from-existing-files-if-needed
     --define WP_ENVIRONMENT_TYPE local --define WP_DEBUG_LOG /rehearsal/debug.log
     --define-bool WP_DEBUG true --define-bool WP_DEBUG_DISPLAY false
     --mount-dir theme/dumitru /wordpress/wp-content/themes/dumitru
     --mount-dir <elementor> /wordpress/wp-content/plugins/elementor   (same for polylang, newsletter)
     --mount-dir preview /preview --mount-dir <scratch> /rehearsal
   ```
4. Request `/` twice: `/rehearsal/bootstrap.txt` then says `done`. Add `"cookie": "playground_auto_login_already_happened=1"` to `cred.json`; it stops `--login` from logging visitors in.
5. Run `node deploy/setup-site.mjs <scratch>/cred.json`.
6. Run `node preview/e2e/e2e.mjs http://127.0.0.1:9413 <scratch>/cred.json <out> <scratch>`.
