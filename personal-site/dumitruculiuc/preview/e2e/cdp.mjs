// A small Chrome DevTools Protocol driver for the rehearsal checks (no
// dependencies: Node's own WebSocket and fetch). Starts a headless Chrome with
// a throwaway profile.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));

export async function launch({ port = 9333 } = {}) {
  const profile = mkdtempSync(path.join(tmpdir(), "dc-e2e-"));
  const proc = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", "about:blank",
  ], { stdio: "ignore" });
  let ver;
  for (let i = 0; i < 100 && !ver; i++) {
    try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(100); }
  }
  if (!ver) throw new Error("Chrome did not start");
  const browser = await connect(ver.webSocketDebuggerUrl);
  browser.close = async () => {
    try { await browser.send("Browser.close"); } catch { /* gone */ }
    proc.kill();
    await sleep(500);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* still locked */ }
  };
  return browser;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const waiting = new Map(), listeners = new Set();
    const conn = {
      send(method, params = {}, sessionId) {
        const msg = { id: ++id, method, params };
        if (sessionId) msg.sessionId = sessionId;
        ws.send(JSON.stringify(msg));
        return new Promise((res, rej) => waiting.set(msg.id, { res, rej, method }));
      },
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && waiting.has(m.id)) {
        const w = waiting.get(m.id); waiting.delete(m.id);
        m.error ? w.rej(new Error(`${w.method}: ${m.error.message}`)) : w.res(m.result);
      } else for (const fn of listeners) fn(m);
    };
    ws.onopen = () => resolve(conn);
    ws.onerror = (e) => reject(e);
  });
}

/** A tab in its own browser context (separate cookies and storage). */
export async function newPage(browser, { context, cookie, url, blockAnalytics = true } = {}) {
  const ctx = context || (await browser.send("Target.createBrowserContext", { disposeOnDetach: true })).browserContextId;
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank", browserContextId: ctx });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (m, p) => browser.send(m, p, sessionId);
  const events = [];
  const page = {
    context: ctx, send, console: [], requests: [], blocked: [],
    on(method, fn) { return browser.on((m) => { if (m.sessionId === sessionId && m.method === method) fn(m.params); }); },
  };
  browser.on((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) page.console.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Runtime.exceptionThrown") page.console.push("exception: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") page.console.push("log: " + m.params.entry.text + " " + (m.params.entry.url || ""));
    if (m.method === "Network.requestWillBeSent") page.requests.push(m.params.request.url);
    if (m.method === "Fetch.requestPaused") {
      page.blocked.push(m.params.request.url);
      send("Fetch.failRequest", { requestId: m.params.requestId, errorReason: "BlockedByClient" }).catch(() => {});
    }
    events.push(m);
  });
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable"); await send("Log.enable");
  // Present as an ordinary Chrome: plugins (e.g. Newsletter's unsubscribe) refuse "HeadlessChrome" as a bot.
  const { userAgent } = await browser.send("Browser.getVersion");
  await send("Network.setUserAgentOverride", { userAgent: userAgent.replace("HeadlessChrome", "Chrome") });
  // Rehearsal only: Playground's marker cookie keeps it from logging visitors in.
  if (cookie && url) {
    const [name, value] = cookie.split("=");
    await send("Network.setCookie", { name, value, url });
  }
  // Nothing reaches Google from the rehearsal: Analytics requests are recorded and blocked.
  if (blockAnalytics) await send("Fetch.enable", { patterns: [{ urlPattern: "*googletagmanager.com*" }, { urlPattern: "*google-analytics.com*" }] });
  page.responses = [];
  browser.on((m) => { if (m.sessionId === sessionId && m.method === "Network.responseReceived") page.responses.push([m.params.response.url, m.params.response.status]); });

  page.goto = async (url, { wait = 400 } = {}) => {
    const loaded = new Promise((res) => { const off = page.on("Page.loadEventFired", () => { off(); res(); }); });
    const r = await send("Page.navigate", { url });
    if (r.errorText) throw new Error(`navigate ${url}: ${r.errorText}`);
    await Promise.race([loaded, sleep(180000)]);
    await sleep(wait);
  };
  page.eval = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("eval: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  page.waitFor = async (expr, ms = 20000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await page.eval(expr).catch(() => false)) return true; await sleep(200); }
    return false;
  };
  page.viewport = async ({ width, height, mobile = false, dark = false }) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
    await send("Emulation.setTouchEmulationEnabled", mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  };
  page.shot = async (file, full = false) => {
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full });
    const { writeFileSync } = await import("node:fs");
    writeFileSync(file, Buffer.from(data, "base64"));
  };
  page.mouse = (type, x, y, buttons = 0) => send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", buttons, clickCount: type === "mouseMoved" ? 0 : 1 });
  page.touch = (type, points) => send("Input.dispatchTouchEvent", { type, touchPoints: points });
  page.close = () => browser.send("Target.closeTarget", { targetId });
  return page;
}
