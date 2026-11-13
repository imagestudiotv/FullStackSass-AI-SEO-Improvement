// Signs in to WordPress in a visible browser window and saves the session
// for setup-site.mjs, for hosts that drop the Authorization header so
// Application Passwords never reach WordPress (seen on dumitruculiuc.com's
// LiteSpeed host).
//
//   node deploy/browser-login.mjs https://dumitruculiuc.com <session.json>
//
// The owner types the login in the window (this script never reads the form).
// Once the dashboard opens, it saves { url, cookie, nonce } to session.json
// (keep it outside Git; the session ends when the owner logs out or after
// WordPress's normal 2 days) and closes the window. Then:
//   node deploy/setup-site.mjs <session.json> --dry-run
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const [site, out] = process.argv.slice(2);
if (!site || !out) {
  console.error("usage: node deploy/browser-login.mjs <site url> <session.json>");
  process.exit(1);
}
const base = site.replace(/\/$/, "");
const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));
const port = 9441;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(path.join(tmpdir(), "dc-login-"));
const proc = spawn(CHROME, [
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
  "--new-window", `${base}/wp-login.php?redirect_to=${encodeURIComponent(base + "/wp-admin/")}`,
], { stdio: "ignore" });

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  };
  return new Promise((ok) => {
    ws.onopen = () => ok({
      send: (method, params = {}) => new Promise((done, fail) => {
        const n = ++id;
        waiting.set(n, (m) => (m.error ? fail(new Error(m.error.message)) : done(m.result)));
        ws.send(JSON.stringify({ id: n, method, params }));
      }),
      close: () => ws.close(),
    });
  });
}

let saved = false;
try {
  console.log("A browser window opened. Log in to WordPress there; this waits up to 15 minutes.");
  let page;
  for (let i = 0; i < 900 && !page; i++) {
    await sleep(1000);
    let tabs = [];
    try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { continue; }
    page = tabs.find((t) => t.type === "page" && t.url.startsWith(`${base}/wp-admin/`));
  }
  if (!page) throw new Error("No WordPress dashboard within 15 minutes.");
  await sleep(1500);
  const cdp = await connect(page.webSocketDebuggerUrl);
  const { cookies } = await cdp.send("Network.getCookies", { urls: [`${base}/`, `${base}/wp-admin/`] });
  const cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const nonce = (await cdp.send("Runtime.evaluate", {
    expression: `fetch("/wp-admin/admin-ajax.php?action=rest-nonce", { credentials: "same-origin" }).then((r) => r.text())`,
    awaitPromise: true, returnByValue: true,
  })).result.value;
  cdp.close();
  if (!/^[0-9a-f]{10}$/.test(nonce || "")) throw new Error("Could not get a REST nonce (not logged in as an administrator?)");
  const me = await (await fetch(`${base}/wp-json/wp/v2/users/me?context=edit`, { headers: { Cookie: cookie, "X-WP-Nonce": nonce } })).json();
  if (!me.capabilities?.manage_options) throw new Error(`The session is not an administrator's (${me.code || me.slug}).`);
  writeFileSync(out, JSON.stringify({ url: base, cookie, nonce }), { mode: 0o600 });
  saved = true;
  console.log(`Signed in as ${me.slug}; session saved to ${out}. The window closes now.`);
} finally {
  proc.kill();
  await sleep(800);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* still locked */ }
  if (!saved) process.exitCode = 1;
}
