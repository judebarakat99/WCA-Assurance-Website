// Records the demo video (draft 6): cover → app walkthrough → end page, paced by the narration cues.
// node record.mjs <workdir> → <workdir>/frames/*.jpg, frames.json, marks.json
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const W = process.argv[2];
const BASE = "http://127.0.0.1:3400";
const REPO = "/Users/mayaawwad/Desktop/Projects/WFA-Assurance-Website";
const PAGES = path.join(REPO, "demo-video/pages");
const VOICE = path.join(REPO, "demo-video/voice");
const CLIPS = path.join(VOICE, "manual/leveled");
const PDF_IN = path.join(REPO, "data/evidence/demo-documents/Aramco_Stadium_Mixed_Zone_Plan_RevB.pdf");
const FR = path.join(W, "frames");
fs.rmSync(FR, { recursive: true, force: true });
fs.mkdirSync(FR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now() / 1000;
let t0 = now();
const marks = [];
const cuts = [];
const mark = (name) => { marks.push({ name, t: now() }); console.log(name, (now() - t0).toFixed(1)); };

// ── In-page helpers: a cursor, a drag ghost and a veil for fades (installed on every page).
const INIT = `
(() => {
  const install = () => {
    if (document.getElementById("__cur")) return;
    const st = document.createElement("style");
    st.textContent = \`
      #__cur{position:fixed;left:0;top:0;width:30px;height:30px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
      .__rip{position:fixed;z-index:2147483646;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid rgba(155,81,224,.85);background:rgba(155,81,224,.18);animation:__rip .55s ease-out forwards}
      @keyframes __rip{from{transform:scale(.3);opacity:1}to{transform:scale(1.25);opacity:0}}
      #__ghost{position:fixed;z-index:2147483645;pointer-events:none;display:none;align-items:center;gap:10px;padding:10px 14px;border-radius:10px;background:#fff;box-shadow:0 10px 30px rgba(20,24,60,.28);font:600 14px/1.2 system-ui,sans-serif;color:#1f2330;opacity:.95}
      #__ghost b{display:inline-grid;place-items:center;width:30px;height:38px;border-radius:4px;background:#e5322d;color:#fff;font-size:10px}
      #__veil{position:fixed;inset:0;z-index:2147483640;pointer-events:none;background:#f7f8fc;transition:opacity .7s ease}
      html::-webkit-scrollbar{display:none}
    \`;
    document.documentElement.appendChild(st);
    const veil = document.createElement("div");
    veil.id = "__veil";
    veil.style.opacity = sessionStorage.getItem("__veil") === "1" ? "1" : "0";
    document.documentElement.appendChild(veil);
    const c = document.createElement("div");
    c.id = "__cur";
    c.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 2.5 L4 19 L8.6 14.9 L11.6 21.5 L14.4 20.3 L11.5 13.8 L17.8 13.8 Z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    const g = document.createElement("div");
    g.id = "__ghost";
    document.documentElement.appendChild(g);
    const at = (x, y) => { c.style.transform = "translate(" + (x - 5) + "px," + (y - 3) + "px)"; g.style.left = x + 18 + "px"; g.style.top = y + 14 + "px"; };
    addEventListener("mousemove", (e) => at(e.clientX, e.clientY), true);
    addEventListener("mousedown", (e) => { const r = document.createElement("div"); r.className = "__rip"; r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px"; document.documentElement.appendChild(r); setTimeout(() => r.remove(), 700); }, true);
    window.__ghost = (label) => { if (!label) { g.style.display = "none"; return; } g.innerHTML = "<b>PDF</b>" + label; g.style.display = "flex"; };
    window.__veilTo = (o, ms = 700) => { veil.style.transitionDuration = ms + "ms"; veil.style.opacity = String(o); sessionStorage.setItem("__veil", o ? "1" : "0"); };
    window.__cursor = (on) => { c.style.display = on ? "" : "none"; };
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install); else install();
})();`;

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true, colorScheme: "light" });
await ctx.addInitScript(INIT);
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERR", e.message));
// The cover and end pages, served from the app's origin so the fade carries across.
await page.route(`${BASE}/__pages/**`, (route) => {
  const rel = decodeURIComponent(new URL(route.request().url()).pathname.replace("/__pages/", ""));
  const file = path.join(PAGES, rel);
  const type = { ".html": "text/html", ".svg": "image/svg+xml", ".woff2": "font/woff2" }[path.extname(file)] || "application/octet-stream";
  route.fulfill({ path: file, contentType: type });
});

// ── Frame capture.
const cdp = await ctx.newCDPSession(page);
const frames = [];
let fi = 0;
// Acknowledge each frame at once (so the browser never waits on us) and write it in the background.
const writes = [];
cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  const file = path.join(FR, `f${String(fi++).padStart(6, "0")}.jpg`);
  frames.push({ file, t: metadata.timestamp });
  writes.push(fs.promises.writeFile(file, Buffer.from(data, "base64")));
});

// ── Cursor and scrolling.
let mx = 1500, my = 700;
async function move(x, y, ms = 900) {
  const steps = Math.max(8, Math.round(ms / 16));
  const sx = mx, sy = my;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    await page.mouse.move(sx + (x - sx) * e, sy + (y - sy) * e);
    await sleep(ms / steps);
  }
  mx = x; my = y;
}
const tap = async () => { await page.mouse.down(); await sleep(90); await page.mouse.up(); };
async function click(x, y, ms = 800) { await move(x, y, ms); await sleep(160); await tap(); }
async function box(locator) {
  await locator.waitFor({ state: "attached", timeout: 20000 });
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, b };
}
async function clickOn(locator, ms) { const { x, y } = await box(locator); await click(x, y, ms); }
const redrawCursor = () => page.mouse.move(mx, my);
const scrollY = () => page.evaluate(() => document.documentElement.scrollTop);
// Eased scroll that sets scrollTop directly (works even where window.scrollTo is disabled).
async function scrollTo(top, ms = 1200) {
  await page.evaluate(({ top, ms }) => new Promise((res) => {
    const H = document.documentElement, from = H.scrollTop, t1 = performance.now();
    const f = (t) => { const k = Math.min(1, (t - t1) / ms); const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; H.scrollTop = from + (top - from) * e; k < 1 ? requestAnimationFrame(f) : res(); };
    requestAnimationFrame(f);
  }), { top, ms });
}
const veil = (o, ms = 700) => page.evaluate(({ o, ms }) => window.__veilTo(o, ms), { o, ms });
// A page change: a short fade, the load time cut from the video, then fade back in.
async function go(fn, { fade = 260, settle = 600 } = {}) {
  if (fade) { await veil(1, fade); await sleep(fade + 40); }
  const a = now();
  await fn();
  await page.waitForLoadState("networkidle").catch(() => {});
  await sleep(settle);
  await redrawCursor();
  await sleep(120);
  cuts.push([a + 0.05, now()]);
  if (fade) { await veil(0, fade + 120); await sleep(fade + 160); }
}
const nav = (label) => page.locator("header nav a", { hasText: new RegExp(`^${label}$`) }).first();
const navTo = async (label, url) => {
  const n = await box(nav(label));
  await move(n.x, n.y, 900);
  await sleep(120);
  await go(async () => { await tap(); await page.waitForURL(url); });
};

// ── Narration cues: each waits until the previous line has finished, in video time (after cuts).
const NARR = JSON.parse(fs.readFileSync(path.join(VOICE, "narration.json"), "utf8")).scenes;
const DUR = Object.fromEntries(NARR.map((s) => [s.id, Number(/estimated duration: ([\d.]+)/.exec(execFileSync("afinfo", [path.join(CLIPS, s.id + ".wav")]).toString())[1])]));
const GAP = 0.45;
const cueMarks = [];
let last = null;
const cutBetween = (a, b) => cuts.reduce((t, [x, y]) => t + Math.max(0, Math.min(y, b) - Math.max(x, a)), 0);
const videoSince = (a) => now() - a - cutBetween(a, now());
async function cue(id) {
  if (!(id in DUR)) throw new Error("no clip " + id);
  if (last) while (videoSince(last.t) < last.dur + GAP) await sleep(20);
  last = { id, t: now(), dur: DUR[id] };
  cueMarks.push({ id, t: last.t });
  console.log("  cue", id, (last.t - t0).toFixed(1), "dur", DUR[id].toFixed(1));
}
async function spoken(frac = 1) { while (videoSince(last.t) < last.dur * frac) await sleep(20); }
// Word timings of each clip (tools/align.py): at(word, lead) waits until `lead` seconds before the narrator says
// that word in the current line, so an action that takes `lead` seconds lands on the word.
const WORDS = JSON.parse(fs.readFileSync(path.join(VOICE, "manual/words.json"), "utf8"));
const norm = (s) => s.replace(/[ً-ْٰـ]/g, "").replace(/[أإآ]/g, "ا").replace(/[^ء-ي]/g, "");
async function at(word, lead = 0) {
  const w = (WORDS[last.id] || []).find((x) => norm(x.w).startsWith(norm(word)));
  if (!w) throw new Error(`no word ${word} in ${last.id}`);
  while (videoSince(last.t) < w.start - lead) await sleep(20);
}
const CLICK = (ms) => ms / 1000 + 0.25; // a click's lead: the move, then the press

// ════ 0. Cover
await page.goto(`${BASE}/__pages/cover.html#manual`);
await page.waitForLoadState("networkidle");
await page.evaluate(() => document.fonts.ready);
await page.evaluate(() => window.__cursor(false));
await sleep(800);
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 86, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 2 });
await sleep(600);
t0 = now();
mark("cover");
await page.evaluate(() => window.__play());
await sleep(4400); // weave 2.4 s + one highlight sweep, then the cover starts settling
await cue("c00-intro");
await spoken(1);
await sleep(900);

// ── Into the app: fade to the page colour, load the map under the veil, fade in.
await veil(1, 800); await sleep(850);
{
  const a = now();
  await page.goto(`${BASE}/`);
  await page.waitForLoadState("networkidle");
  await sleep(3200); // map tiles and pins
  await page.evaluate(() => window.__cursor(true));
  mx = 1500; my = 700; await redrawCursor();
  await sleep(150);
  cuts.push([a + 0.05, now()]);
}
await veil(0, 900); await sleep(950);

// ════ 1. Overview map
mark("overview");
await cue("c01-overview");
const pin = async (name) => box(page.locator(`[aria-label^="${name}:"]`).first());
for (const [name, word] of [["Jeddah", "لكل"], ["Abha", "الفيفا"], ["Al Khobar", "اين"], ["Riyadh", "مدينة"]]) {
  const c = await pin(name);
  await at(word, 1.2);
  await move(c.x, c.y - 4, 1200);
}
await spoken(1);

// ════ 2. Delivery timeline: one example
mark("timeline");
const sb = (await box(page.locator("#atimeline-year"))).b;
const THUMB = 16;
const xFor = (year) => sb.x + THUMB / 2 + ((year - 2026) / 8) * (sb.width - THUMB);
const sy = sb.y + sb.height / 2;
await cue("c02a-timeline");
await move(xFor(2034), sy, 1800);
await cue("c02b-timeline");
await at("بحلول", 0);
await page.mouse.down();
await move(xFor(2027), sy, 1600);
await page.mouse.up();
await spoken(1);
await sleep(600);
await page.mouse.down();
await move(xFor(2034), sy, 1100);
await page.mouse.up();

// ════ 3. Readiness domains
mark("domains");
const sub = (label) => page.locator(".arail-item.sub", { hasText: label }).first();
await cue("c03-domains");
const sporting = await box(page.locator(".arail-row .arail-item").first());
await at("مجالات", 0.6);
await move(sporting.x - 40, sporting.y + 120, 1100);
await at("ومنها", 1.1);
await move(sporting.x - 40, sporting.y, 1100);
await at("البنية", CLICK(600));
await clickOn(page.locator(".arail-expand").first(), 600);
await at("كالسلامة", CLICK(700));
await clickOn(sub("Safety"), 700);
await at("والاعلام", CLICK(600));
await clickOn(sub("Media"), 600);
await at("والاضاءة", CLICK(600));
await clickOn(sub("Lighting"), 600);
await spoken(1);
await sleep(500);
await clickOn(page.locator(".arail-item", { hasText: "All requirements" }).first(), 800);

// ════ 4. Portfolio view
mark("portfolio");
await cue("c04a-portfolio");
await clickOn(page.getByRole("button", { name: "Portfolio", exact: true }).first(), 1000);
await sleep(800);
const kpis = page.locator(".pview .pv-kpi");
// National compliance, stadiums at risk, milestones at risk: each as it is named.
for (const [i, word] of [[0, "نسبة"], [1, "والملاعب"], [3, "والمعالم"]]) {
  const k = await box(kpis.nth(i));
  await at(word, 0.8);
  await move(k.x - 40, k.y + 6, 800);
}
const rows = page.locator(".pv-table tbody tr");
await at("وكل", 0.7);
for (const i of [0, 2, 4]) {
  const r = await box(rows.nth(i));
  await move(r.x - 160, r.y, 700);
  await sleep(250);
}
await spoken(1);
await cue("c04b-portfolio");
const ksRow = await box(page.locator(".pv-table tbody tr", { hasText: "King Salman International Stadium" }).first());
await move(ksRow.x - 160, ksRow.y, 900);
await spoken(0.9);
await go(async () => { await tap(); await page.waitForURL(/king-salman/); }, { settle: 1400 });

// ════ 5. Design compliance review
mark("design");
await page.locator("canvas").first().waitFor();
// Keep the page still: no focus or scroll-into-view jumps, and no height change while the side panel redraws.
const canvasTop = await page.evaluate(() => {
  const H = document.documentElement;
  document.body.style.minHeight = H.scrollHeight + 600 + "px";
  H.style.overflowAnchor = "none";
  document.body.style.overflowAnchor = "none";
  const focus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (o) { return focus.call(this, { ...(o || {}), preventScroll: true }); };
  Element.prototype.scrollIntoView = function () {};
  window.scrollTo = window.scroll = function () {};
  return document.querySelector("canvas").getBoundingClientRect().top + H.scrollTop;
});
await cue("c05a-design-review");
await scrollTo(canvasTop - 120, 1400);
const cv = await box(page.locator("canvas").first());
await move(cv.x + 60, cv.y + 80, 900);
// Each step opens as the narrator names it (step 1, Submit, is on screen from the start).
const next = () => page.locator("button", { hasText: /^Next:/ }).first();
for (const word of ["استخراج", "وتوليد", "وتشغيلها", "احالة", "واعادة", "قرار"]) {
  const n = await box(next());
  await at(word, 0.85);
  await move(n.x, n.y, 600);
  await sleep(120);
  await tap();
  await move(cv.x + (word.length % 2 ? 140 : -60), cv.y + 120, 700);
}
await spoken(1);
await scrollTo(canvasTop - 265, 900);
await cue("c05b-critical-areas");
await clickOn(page.locator('[data-tw="mode-areas"]').first(), 900);
await move(cv.x + 120, cv.y - 40, 1200);
await spoken(1);
await sleep(600);

// ════ 6. Evidence
mark("evidence");
await scrollTo(0, 900);
await navTo("Evidence", /evidence/);
await cue("c06a-evidence");
const drop = await box(page.locator(".ev-drop"));
await at("مستندات", 0.4);
await move(drop.x + 200, drop.y - 40, 2000);
await at("ترفع", 1.0);
await move(drop.x - 150, drop.y + 30, 1800);
await at("متطلبات", 0.4);
await move(140, 960, 1100);
await spoken(1);
await cue("c06b-evidence");
await at("مخطط", 1.8);
await page.evaluate(() => window.__ghost("Aramco_Stadium_Mixed_Zone_Plan_RevB.pdf"));
await move(drop.x, drop.y, 1700);
await sleep(200);
await page.evaluate(() => window.__ghost(null));
await page.setInputFiles("input[type=file]", PDF_IN);
await move(drop.x + 260, drop.y + 160, 900);
await page.locator("button", { hasText: /^Confirm evidence/ }).first().waitFor({ timeout: 30000 });
await sleep(900);
const found = await box(page.getByText("What the agent found").first());
await scrollTo(found.b.y + (await scrollY()) - 240, 1200);
const value = await box(page.getByText(/211 m²/).first());
await cue("c06c-evidence");
await at("مئتان", 0.9);
await move(value.x + 150, value.y + 22, 900);
const confirm = page.locator("button", { hasText: /^Confirm evidence/ }).first();
const cb = await box(confirm);
await at("نراجع", 0.9);
await scrollTo((await scrollY()) + cb.b.y - 700, 900);
await at("ونؤكد", CLICK(900));
await clickOn(confirm, 900);
await spoken(1);
await sleep(1200);

// ════ 7. Review queue
mark("queue");
await scrollTo(0, 600);
const filterSel = (label) => page.locator("label", { hasText: new RegExp(`^${label}`) }).locator("select").first();
{
  const n = await box(nav("Review Queue"));
  await move(n.x, n.y, 1000);
  await go(async () => {
    await tap();
    await page.waitForURL(/review/);
    for (const l of ["Host city", "Stadium"]) {
      const s = filterSel(l);
      await s.waitFor();
      if ((await s.evaluate((e) => e.selectedIndex)) !== 0) await s.selectOption({ index: 0 });
    }
    await sleep(300);
  });
}
// The new document as it "appears at once", then the donut for "everything waiting for a decision".
const qTop = await scrollY();
await cue("c07a-queue");
const fresh = await box(page.locator(".rq-new").first());
await scrollTo(qTop + fresh.b.y - 620, 900);
const fresh2 = await box(page.locator(".rq-new").first());
await move(fresh2.x + 200, fresh2.y + 20, 800);
await at("كل", 0.9);
await scrollTo(qTop, 800);
const donut = await box(page.locator(".rqs").first());
await move(donut.x - 120, donut.y, 900);
await spoken(1);
await cue("c07b-queue");
const stadiumSel = filterSel("Stadium");
const ss = await box(stadiumSel);
await at("تصفية", CLICK(1000));
await click(ss.x, ss.y, 1000);
const options = await stadiumSel.evaluate((s) => [...s.options].map((o) => o.text));
// The native drop-down is drawn by the OS and not captured, so its options are shown as a list in the page.
await page.evaluate(({ r, options }) => {
  const m = document.createElement("div");
  m.id = "__menu";
  m.style.cssText = `position:fixed;left:${r.x}px;top:${r.y + r.height + 4}px;min-width:${r.width}px;z-index:2147483600;background:#fff;border:1px solid #c9cde0;border-radius:10px;box-shadow:0 12px 30px rgba(20,24,60,.22);padding:5px;font:14px/1.2 system-ui,sans-serif;color:#1f2330`;
  m.innerHTML = options.map((o, i) => `<div data-i="${i}" style="padding:6px 10px;border-radius:6px">${o}</div>`).join("");
  const st = document.createElement("style");
  st.textContent = "#__menu div:hover{background:#2e3569;color:#fff}";
  m.appendChild(st);
  document.documentElement.appendChild(m);
}, { r: ss.b, options });
const ksIdx = options.findIndex((o) => /King Salman/.test(o));
const opt = await box(page.locator(`#__menu div[data-i="${ksIdx}"]`));
await move(opt.x, opt.y - 60, 700);
await at("كملعب", 1.4);
await move(opt.x, opt.y, 1100);
await sleep(200);
await tap();
await page.evaluate(() => document.getElementById("__menu")?.remove());
await stadiumSel.selectOption({ index: ksIdx });
await sleep(500);
const firstItem = await box(page.locator(".rq-item").first());
await at("تنتظر", 1.0);
await move(firstItem.x + 120, firstItem.y, 1000);
await spoken(1);

// ════ 8. Project progress
mark("progress");
await scrollTo(0, 700);
await navTo("Project Progress", /project-progress/);
await cue("c08a-control-room");
// Programme progress and schedule, open risks, open issues, late milestones: each as it is named.
const tiles = page.locator(".pp-room .pv-kpi");
for (const [i, word, ms] of [[0, "نسبة", 800], [1, "الانجاز", 600], [2, "والمخاطر", 700], [3, "والمشكلات", 600], [4, "والمعالم", 700]]) {
  const t = await box(tiles.nth(i));
  await at(word, ms / 1000);
  await move(t.x, t.y + 10, ms);
}
const stg = await box(page.locator(".pp-stages").first());
await at("وتوزيع", 0.9);
await move(stg.x, stg.y, 900);
await spoken(1);
const gantt = await box(page.locator(".pp-gantt").first());
await cue("c08b-stage-gates");
await scrollTo((await scrollY()) + gantt.b.y - 100, 1100);
const abar = await box(page.locator(".pp-gantt").getByText("Aramco Stadium", { exact: true }).first());
await move(abar.x + 470, abar.y + 6, 700);
const gates = await box(page.locator(".pp-gates").first());
await at("وبوابات", 0.3);
await scrollTo((await scrollY()) + gates.b.y - 100, 1200);
const okCell = await box(page.locator(".pp-gate-table td.good").first());
await at("يسير", 0.9);
await move(okCell.x, okCell.y, 900);
const lateCell = await box(page.locator(".pp-gate-table td.bad, .pp-gate-table td.warn").first());
await at("تاخر", 0.9);
await move(lateCell.x, lateCell.y, 900);
await spoken(1);
const tabs = await box(page.locator(".pp-tabs").first());
await scrollTo((await scrollY()) + tabs.b.y - 120, 1100);
await cue("c08c-cost-review");
await clickOn(page.locator(".pp-tabs button", { hasText: "Cost review" }).first(), 900);
// Approved budget, committed, spent to date, cost performance: each as it is named.
const ctiles = page.locator(".pp-cost-kpis .pv-kpi");
for (const [i, word] of [[0, "الميزانية"], [1, "والمبالغ"], [2, "والمصروف"], [3, "واداء"]]) {
  const t = await box(ctiles.nth(i));
  await at(word, 0.7);
  await move(t.x, t.y + 10, 700);
}
const costCard = await box(page.locator(".pp-cost").first());
await at("لكل", 0.5);
await scrollTo((await scrollY()) + costCard.b.y - 110, 1200);
const cpi = await box(page.getByText(/CPI 0\.8\d/).first());
await at("سيتجاوز", 1.0);
await move(cpi.x, cpi.y, 1000);
await spoken(1);

// ════ 9. Reports
mark("reports");
await scrollTo(0, 800);
await navTo("Reports", /reports/);
await cue("c09a-reports");
// What a report is for, then its format, in the order the narration names them; PDF is chosen as it is said.
for (const [name, word] of [["Every stadium in the programme", "للبرنامج"], ["The stadiums in one host city", "لمدينة"], ["One stadium, requirement", "لملعب"], ["What one owner", "لجهة"], ["Word document", "وورد"], ["Excel workbook", "اكسل"]]) {
  const c = await box(page.locator(".rp-choice", { hasText: name }).first());
  await at(word, 0.7);
  await move(c.x, c.y + 8, 700);
}
await at("بي", CLICK(700));
await clickOn(page.getByRole("radio", { name: /^PDF/ }).first(), 700);
await spoken(1);
await cue("c09b-reports");
await at("تقرير", CLICK(900));
await clickOn(page.getByRole("radio", { name: /^FIFA report/ }).first(), 900);
const pv = await box(page.locator(".rp-fifa-visuals"));
const y0 = await scrollY();
await at("معاينة", 0.6);
await scrollTo(y0 + pv.b.y - 140, 1200);
const cards = page.locator(".rp-fifa-visual-card");
for (const [i, word] of [[0, "الوضع"], [1, "ومراجعة"], [2, "وتغييرات"]]) {
  const c = await box(cards.nth(i));
  await at(word, 0.7);
  await move(c.x, c.y, 700);
}
await at("وبنقرة", 1.9);
await scrollTo(y0, 1000);
const eb = await box(page.locator("button", { hasText: /^Export/ }).first());
await move(eb.x, eb.y, 900);
const dlPromise = page.waitForEvent("download", { timeout: 60000 });
await tap();
const dl = await dlPromise;
await dl.saveAs(path.join(W, dl.suggestedFilename()));
await spoken(1);

// ════ 10. Nabd
mark("nabd");
{
  const n = await box(nav("Overview"));
  await move(n.x, n.y, 1000);
  await go(async () => {
    await tap();
    await page.waitForURL((u) => new URL(u).pathname === "/");
    const mapBtn = page.getByRole("button", { name: "Map", exact: true }).first();
    if ((await mapBtn.getAttribute("aria-pressed")) === "false") { await mapBtn.click(); await sleep(1500); }
    await sleep(1200);
  });
}
await cue("c10a-nabd");
await at("نبض", CLICK(1100));
await clickOn(page.locator(".ai-fab").first(), 1100);
await sleep(700);
const chip = await box(page.locator(".ai-chipq", { hasText: "Which stadiums are behind schedule?" }).first());
await at("لنساله", 0.3);
await move(chip.x, chip.y, 1200);
await at("اي", 0.1);
await tap();
await spoken(1);
await cue("c10b-nabd");
const msgs = await box(page.locator(".ai-msgs").first());
await move(msgs.x, msgs.y + 60, 1100);
await spoken(1);
await sleep(1400);
await clickOn(page.getByRole("button", { name: "Close Nabd" }).first(), 900);
await sleep(700);

// ════ 11. End page
mark("end-page");
await veil(1, 900); await sleep(950);
{
  const a = now();
  await page.goto(`${BASE}/__pages/end.html#manual`);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.__cursor(false));
  await sleep(400);
  cuts.push([a + 0.05, now()]);
}
await veil(0, 500);
await page.evaluate(() => window.__play());
await sleep(1300);
await cue("c11-closing");
await spoken(1);
await sleep(2400);
await veil(1, 1200); await sleep(1300);
const end = now();
await cdp.send("Page.stopScreencast");
await sleep(300);
await Promise.all(writes);
mark("end");
fs.writeFileSync(path.join(W, "frames.json"), JSON.stringify({ frames, cuts, end }));
fs.writeFileSync(path.join(W, "marks.json"), JSON.stringify({ t0, marks, cuts, cues: cueMarks }, null, 1));
console.log("frames", frames.length, "cuts", cuts.length, "raw", (end - t0).toFixed(1), "s");
await browser.close();
