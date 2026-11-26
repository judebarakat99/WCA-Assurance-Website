// The PDF, laid out directly with pdf-lib: A4 landscape, a branded title block, KPI tiles, tables that wrap their
// text and repeat the header row across pages, status cells in the on-screen colours, and a footer with the date
// and page numbers. The standard Helvetica fonts only encode Western characters, so text is cleaned first (the
// report wording avoids symbols such as ≥ already).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { columnsFor, rowsFor } from "@/lib/reports/model.mjs";
import { num } from "@/lib/reports/text.mjs";
import { publicAssetUrl } from "@/lib/assets.mjs";

const PAGE = [841.89, 595.28];
const M = 36;
const hex = (h) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
const BLUE = hex("2E3569");
const GREY = hex("5A5F80");
const INK = hex("1F2330");
const LINE = hex("D6DAE8");
const ZEBRA = hex("F6F7FB");
const WHITE = rgb(1, 1, 1);
const TONE = { good: ["E2F2E3", "2F7D37"], warn: ["FDEEDB", "B45F06"], bad: ["FDE4E0", "C9301E"], info: ["E6E8F3", "2E3569"], mute: ["ECEEF6", "5A5F80"] };
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
const FIFA_COVER = publicAssetUrl("/reports/fifa-compliance-report-cover.png", BASE);
const FIFA_DESIGN = publicAssetUrl("/reports/king-salman-3d-model.jpg", BASE);

const SWAP = { "≥": ">=", "≤": "<=", "→": "to", "−": "-", "‑": "-", "\u00a0": " ", "\u202f": " ", "‐": "-", "✓": "", "•": "-" };

class Pdf {
  constructor(doc, regular, bold, italic, pageSize = PAGE) {
    this.doc = doc;
    this.f = { regular, bold, italic };
    this.pageSize = pageSize;
    this.page = null;
    this.y = 0;
    this.safe = new Map();
  }
  clean(text, font) {
    const s = String(text ?? "");
    const key = `${font.name}|${s}`;
    if (this.safe.has(key)) return this.safe.get(key);
    let out = "";
    for (const ch of s) {
      const c = SWAP[ch] ?? ch;
      try {
        font.encodeText(c);
        out += c;
      } catch {
        out += "?";
      }
    }
    this.safe.set(key, out);
    return out;
  }
  width(text, font, size) {
    return font.widthOfTextAtSize(this.clean(text, font), size);
  }
  /** Break text into lines that fit maxWidth. */
  wrap(text, font, size, maxWidth) {
    const lines = [];
    for (const para of String(text ?? "").split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        let w = word;
        while (this.width(w, font, size) > maxWidth) {
          let cut = w.length - 1;
          while (cut > 1 && this.width(w.slice(0, cut), font, size) > maxWidth) cut--;
          if (line) { lines.push(line); line = ""; }
          lines.push(w.slice(0, cut));
          w = w.slice(cut);
        }
        const tryLine = line ? `${line} ${w}` : w;
        if (this.width(tryLine, font, size) <= maxWidth) line = tryLine;
        else { lines.push(line); line = w; }
      }
      lines.push(line);
    }
    return lines.length ? lines : [""];
  }
  newPage() {
    this.page = this.doc.addPage(this.pageSize);
    this.y = this.pageSize[1] - M;
    return this.page;
  }
  need(h) {
    if (!this.page || this.y - h < M + 14) { this.newPage(); return true; }
    return false;
  }
  text(s, x, y, { font = this.f.regular, size = 9, color = INK } = {}) {
    this.page.drawText(this.clean(s, font), { x, y, size, font, color });
  }
  rect(x, y, w, h, fill, border) {
    const options = { x, y, width: w, height: h, color: fill, borderWidth: border ? 0.5 : 0 };
    if (border) options.borderColor = border;
    this.page.drawRectangle(options);
  }
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

async function svgToPngBytes(svgText) {
  if (typeof window === "undefined") return null;
  const viewBox = /viewBox\s*=\s*"\s*([\d.+-]+)\s+([\d.+-]+)\s+([\d.+-]+)\s+([\d.+-]+)\s*"/i.exec(svgText);
  const widthAttr = /\bwidth\s*=\s*"\s*([\d.+-]+)/i.exec(svgText);
  const heightAttr = /\bheight\s*=\s*"\s*([\d.+-]+)/i.exec(svgText);
  const svgW = viewBox ? Number(viewBox[3]) : widthAttr ? Number(widthAttr[1]) : 1600;
  const svgH = viewBox ? Number(viewBox[4]) : heightAttr ? Number(heightAttr[1]) : 900;
  const quality = 2.5;
  const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  const src = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = src;
    });
    const w = Math.max(1, Math.round((svgW || img.naturalWidth || img.width || 1600) * quality));
    const h = Math.max(1, Math.round((svgH || img.naturalHeight || img.height || 900) * quality));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/png");
    const b64 = dataUrl.split(",")[1] || "";
    return Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  } finally {
    URL.revokeObjectURL(src);
  }
}

async function embedPublicImage(p, url) {
  const response = await fetch(url);
  if (!response.ok) return null;
  const type = (response.headers.get("content-type") || "").toLowerCase();
  if (type.includes("png") || /\.png($|\?)/i.test(url)) return p.doc.embedPng(await response.arrayBuffer());
  if (type.includes("jpeg") || type.includes("jpg") || /\.jpe?g($|\?)/i.test(url)) return p.doc.embedJpg(await response.arrayBuffer());
  if (type.includes("svg") || /\.svg($|\?)/i.test(url)) {
    const png = await svgToPngBytes(await response.text());
    return png ? p.doc.embedPng(png) : null;
  }
  return null;
}

function titleBlock(p, report) {
  p.newPage();
  const PW = p.pageSize[0];
  const h = 96;
  p.rect(M, p.y - h, PW - 2 * M, h, BLUE);
  const lines = p.wrap(report.title, p.f.bold, 22, PW - 2 * M - 40);
  let y = p.y - 34;
  for (const l of lines) { p.text(l, M + 20, y, { font: p.f.bold, size: 22, color: WHITE }); y -= 26; }
  p.text(report.scopeLine, M + 20, y - 2, { size: 11, color: hex("E6E8F3") });
  p.text(report.subtitle, M + 20, y - 18, { size: 9, color: hex("C8CCE6") });
  p.y -= h + 18;
}

async function fifaCover(p, report, coverImage) {
  const [PW, PH] = p.pageSize;
  const cover = p.doc.addPage(p.pageSize);
  const scale = Math.max(PW / coverImage.width, PH / coverImage.height);
  const w = coverImage.width * scale;
  const h = coverImage.height * scale;
  cover.drawImage(coverImage, { x: (PW - w) / 2, y: (PH - h) / 2, width: w, height: h });
  const tx = PW * 0.075;
  const titleSize = clamp(PH * 0.06, 24, 34);
  const subtitleSize = clamp(PH * 0.034, 13, 19);
  cover.drawText(p.clean("FIFA Compliance Report", p.f.bold), { x: tx, y: PH * 0.21, size: titleSize, font: p.f.bold, color: WHITE });
  cover.drawText(p.clean(report.coverSubject || "Saudi Arabia · All stadiums", p.f.regular), { x: tx, y: PH * 0.16, size: subtitleSize, font: p.f.regular, color: WHITE });
}

function fifaHeader(p, title, subtitle) {
  p.newPage();
  const PW = p.pageSize[0];
  p.rect(M, p.y - 58, PW - 2 * M, 58, BLUE);
  p.text("FIFA", M + 18, p.y - 24, { font: p.f.bold, size: 17, color: WHITE });
  p.text(title, M + 92, p.y - 24, { font: p.f.bold, size: 17, color: WHITE });
  p.text(subtitle, M + 92, p.y - 42, { size: 8.5, color: hex("E6E8F3") });
  p.y -= 78;
}

function fifaCard(p, x, y, w, h, label, value, detail, tone = "2E3569") {
  p.rect(x, y - h, w, h, WHITE, hex("D6DAE8"));
  p.rect(x, y - h, 4, h, hex(tone));
  p.text(label, x + 14, y - 19, { font: p.f.bold, size: 8.5, color: GREY });
  p.text(value, x + 14, y - 43, { font: p.f.bold, size: 22, color: hex(tone) });
  if (detail) p.text(detail, x + 14, y - h + 14, { size: 8, color: GREY });
}

const pctText = (part, whole) => `${whole ? Math.round((part / whole) * 100) : 0}%`;
const STATUS_BAR = [
  ["compliant", "Compliant", "2F7D37"],
  ["evidence-submitted", "Awaiting review", "B45F06"],
  ["non-compliant", "Not fulfilled", "C9301E"],
  ["unassessed", "Not assessed", "A3A8C3"],
];
const CHECK = { pass: ["2F7D37", "Pass"], fail: ["C9301E", "Fail"] };
const checkOf = (c) => CHECK[c] || ["B45F06", "Needs review"];

/** One line of text cut to fit width, with an ellipsis when it was cut. */
function fit(p, text, font, size, width) {
  const lines = p.wrap(text, font, size, width);
  if (lines.length === 1) return lines[0];
  let line = lines[0];
  while (line && p.width(`${line}...`, font, size) > width) line = line.slice(0, -1);
  return `${line.trimEnd()}...`;
}

/** A plain table: a blue header row, then one line per row. cols: [{ label, w, right }]; rows: arrays of cells
 * (a cell is text, or { text, color, bold }). Returns the y below the table. */
function fifaTable(p, x, y, cols, rows, rowH = 26) {
  const W = cols.reduce((s, c) => s + c.w, 0);
  p.rect(x, y - rowH, W, rowH, BLUE);
  let cx = x;
  for (const c of cols) {
    const t = fit(p, c.label, p.f.bold, 9, c.w - 16);
    p.text(t, c.right ? cx + c.w - 8 - p.width(t, p.f.bold, 9) : cx + 8, y - rowH + 9, { font: p.f.bold, size: 9, color: WHITE });
    cx += c.w;
  }
  y -= rowH;
  rows.forEach((row, i) => {
    p.rect(x, y - rowH, W, rowH, i % 2 ? ZEBRA : WHITE, LINE);
    let rx = x;
    row.forEach((cell, j) => {
      const c = cols[j];
      const { text, color = INK, bold = false } = typeof cell === "object" && cell ? cell : { text: cell };
      const font = bold ? p.f.bold : p.f.regular;
      const t = fit(p, text ?? "", font, 9, c.w - 16);
      p.text(t, c.right ? rx + c.w - 8 - p.width(t, font, 9) : rx + 8, y - rowH + 9, { font, size: 9, color });
      rx += c.w;
    });
    y -= rowH;
  });
  return y;
}

async function fifaVisualPages(p, report) {
  const PW = p.pageSize[0];
  const v = report.fifaVisuals || {};
  const o = v.overview;
  const gap = 12;
  const cardW = (n) => (PW - 2 * M - gap * (n - 1)) / n;

  // Programme overview: the Overview page's figures.
  fifaHeader(p, "Programme overview", "The figures on the Venue Compliance Hub Overview page on the report date");
  const w4 = cardW(4);
  [
    ["Stadiums", String(v.stadiums || 0), `in ${o.cities.length} host cities`, "2E3569"],
    ["Assured", pctText(o.compliant, o.inScope), `${num(o.compliant)} of ${num(o.inScope)} in-scope requirements accepted`, "2F7D37"],
    ["Need attention", num(o.needsAttention), "awaiting review or not fulfilled", "C9301E"],
    ["Open alerts", num(v.alerts || 0), "owners asked to act", "B45F06"],
  ].forEach((card, i) => fifaCard(p, M + i * (w4 + gap), p.y, w4, 82, ...card));
  p.y -= 108;
  const panelH = p.y - (M + 24);
  const leftW = Math.round((PW - 2 * M - gap) * 0.42);
  const rightX = M + leftW + gap;
  const rightW = PW - M - rightX;
  p.rect(M, p.y - panelH, leftW, panelH, hex("F6F7FB"), LINE);
  p.text("National programme status", M + 20, p.y - 30, { font: p.f.bold, size: 14, color: BLUE });
  const lead = `${pctText(o.compliant, o.inScope)} of ${num(o.inScope)} in-scope requirements across all ${v.stadiums} stadiums are accepted by a reviewer. ${num(o.assessed)} (${pctText(o.assessed, o.inScope)}) have been assessed.`;
  p.wrap(lead, p.f.regular, 10.5, leftW - 40).forEach((l, i) => p.text(l, M + 20, p.y - 56 - i * 15, { size: 10.5 }));
  const barY = p.y - 120;
  const barW = leftW - 40;
  let bx = M + 20;
  for (const [key, , color] of STATUS_BAR) {
    const w = o.inScope ? (o[key] / o.inScope) * barW : 0;
    if (w > 0) p.rect(bx, barY - 22, w, 22, hex(color));
    bx += w;
  }
  STATUS_BAR.forEach(([key, label, color], i) => {
    const y = barY - 60 - i * 34;
    p.rect(M + 20, y - 4, 14, 14, hex(color));
    p.text(label, M + 44, y, { font: p.f.bold, size: 11 });
    const n = `${num(o[key])}  (${pctText(o[key], o.inScope)})`;
    p.text(n, M + 20 + barW - p.width(n, p.f.bold, 11), y, { font: p.f.bold, size: 11, color: hex(color) });
  });
  p.rect(rightX, p.y - panelH, rightW, panelH, WHITE, LINE);
  p.text("By host city", rightX + 20, p.y - 30, { font: p.f.bold, size: 14, color: BLUE });
  const cityRows = [...o.cities].sort((a, b) => b.needsAttention - a.needsAttention);
  const cw = rightW - 40;
  const cols = [
    { label: "Host city", w: cw * 0.26 },
    { label: "Stadiums", w: cw * 0.13, right: true },
    { label: "Assured", w: cw * 0.34 },
    { label: "Assessed", w: cw * 0.12, right: true },
    { label: "Need attention", w: cw * 0.15, right: true },
  ];
  const top = p.y - 48;
  fifaTable(p, rightX + 20, top, cols, cityRows.map((c) => [{ text: c.name, bold: true }, String(c.stadiums), "", pctText(c.assessed, c.inScope), { text: num(c.needsAttention), bold: true, color: hex("C9301E") }]), 34);
  // assured bars in the third column
  const barX = rightX + 20 + cols[0].w + cols[1].w + 8;
  const barMax = cols[2].w - 60;
  cityRows.forEach((c, i) => {
    const y = top - 34 - (i + 1) * 34 + 12;
    p.rect(barX, y, barMax, 10, hex("ECEEF6"));
    const share = c.inScope ? c.compliant / c.inScope : 0;
    const tone = share >= 0.85 ? "2F7D37" : share >= 0.5 ? "B45F06" : "C9301E";
    if (share > 0) p.rect(barX, y, barMax * share, 10, hex(tone));
    p.text(pctText(c.compliant, c.inScope), barX + barMax + 8, y + 1, { font: p.f.bold, size: 9, color: hex(tone) });
  });

  // 3D design review: the model, and the results the review recorded in the register.
  const d = v.design;
  fifaHeader(p, "3D design review", "King Salman International Stadium: the design model checked against the FIFA requirements");
  const w4b = cardW(4);
  [
    ["Model revision", d?.revision ? `Rev ${d.revision}` : "Not run", d ? "latest design package checked" : "no design package checked yet", "2E3569"],
    ["Checks passed", d ? String(d.pass) : "-", "meet the requirement", "2F7D37"],
    ["Checks failed", d ? String(d.fail) : "-", "below the requirement", "C9301E"],
    ["Needs review", d ? String(d.review) : "-", "need evidence or a reviewer", "B45F06"],
  ].forEach((card, i) => fifaCard(p, M + i * (w4b + gap), p.y, w4b, 82, ...card));
  p.y -= 108;
  const dH = p.y - (M + 24);
  const imgW = Math.round((PW - 2 * M - gap) * 0.5);
  p.rect(M, p.y - dH, imgW, dH, hex("15183A"));
  const model = await embedPublicImage(p, FIFA_DESIGN);
  if (model) {
    const s = Math.min((imgW - 2) / model.width, (dH - 2) / model.height);
    const w = model.width * s;
    const h = model.height * s;
    p.page.drawImage(model, { x: M + (imgW - w) / 2, y: p.y - dH + (dH - h) / 2, width: w, height: h });
  }
  const lx = M + imgW + gap;
  const lw = PW - M - lx;
  p.rect(lx, p.y - dH, lw, dH, WHITE, LINE);
  p.text("Results recorded in the register", lx + 20, p.y - 30, { font: p.f.bold, size: 14, color: BLUE });
  if (d) {
    p.text("Each result is evidence for the stadium; a reviewer accepts or rejects it in the review queue.", lx + 20, p.y - 48, { size: 9, color: GREY });
    fifaTable(
      p,
      lx + 20,
      p.y - 62,
      [{ label: "Requirement", w: (lw - 40) * 0.74 }, { label: "Result", w: (lw - 40) * 0.26 }],
      d.items.slice(0, 12).map((i) => {
        const [color, label] = checkOf(i.check);
        return [`${i.requirementId}  ${i.title}`, { text: label, bold: true, color: hex(color) }];
      }),
      30,
    );
  } else {
    p.wrap("The design review has not been recorded yet. Its results are recorded when the checks are run on the stadium's page.", p.f.regular, 10.5, lw - 40).forEach((l, i) =>
      p.text(l, lx + 20, p.y - 56 - i * 15, { size: 10.5, color: GREY }),
    );
  }
  p.y -= dH + 18;

  // Requirement watch: changes applied to the register, and the what-if changes on the Overview's change panel.
  fifaHeader(p, "Requirement watch", "Changes to the FIFA requirements: those applied to the register, and what-if changes and their impact");
  const changes = v.changes || [];
  const scenarios = v.scenarios || [];
  const w3 = cardW(3);
  [
    ["Applied changes", String(changes.length), "requirements on a new version", "2E3569"],
    ["What-if changes", String(scenarios.length), "impact previewed before applying", "B45F06"],
    ["Decision rule", "Human review", "nothing changes in the register until confirmed", "2F7D37"],
  ].forEach((card, i) => fifaCard(p, M + i * (w3 + gap), p.y, w3, 82, ...card));
  p.y -= 108;
  const tw = PW - 2 * M;
  const watchCols = [
    { label: "Change", w: tw * 0.25 },
    { label: "Requirement", w: tw * 0.1 },
    { label: "Criterion now", w: tw * 0.18 },
    { label: "Criterion after the change", w: tw * 0.2 },
    { label: "Stadiums", w: tw * 0.08, right: true },
    { label: "Would reopen", w: tw * 0.09, right: true },
    { label: "State", w: tw * 0.1 },
  ];
  const watchRows = [
    ...changes.map((c) => [{ text: c.title, bold: true }, c.requirementId, "-", c.required, "", "", { text: `Applied ${c.on}`, bold: true, color: hex("2F7D37") }]),
    ...scenarios.map((s) => [
      { text: s.title, bold: true },
      s.requirementId,
      s.from,
      s.to,
      String(s.stadiums),
      { text: String(s.reopened), bold: !!s.reopened, color: s.reopened ? hex("C9301E") : INK },
      { text: "What-if", color: hex("B45F06"), bold: true },
    ]),
  ];
  if (watchRows.length) fifaTable(p, M, p.y, watchCols, watchRows.slice(0, 14), 30);
  else p.text("No requirement changes are under watch.", M, p.y - 14, { size: 10.5, color: GREY });
}

function heading(p, text, firstBlock) {
  // a heading moves to the next page together with a small table that follows it
  const w = firstBlock && firstBlock.type === "table" ? wholeTableHeight(p, firstBlock) : 0;
  p.need(w > 0 && w <= 340 ? 60 + w + (firstBlock.title ? 30 : 0) : 60);
  p.y -= 8;
  p.text(text, M, p.y - 14, { font: p.f.bold, size: 15, color: BLUE });
  p.page.drawLine({ start: { x: M, y: p.y - 20 }, end: { x: p.pageSize[0] - M, y: p.y - 20 }, thickness: 0.75, color: LINE });
  p.y -= 32;
}

function paragraph(p, text, { size = 10, color = INK, font = p.f.regular, gap = 8 } = {}) {
  const lines = p.wrap(text, font, size, p.pageSize[0] - 2 * M);
  for (const l of lines) {
    p.need(size + 4);
    p.text(l, M, p.y - size, { font, size, color });
    p.y -= size + 4;
  }
  p.y -= gap;
}

function kpis(p, block) {
  const n = block.items.length;
  const gap = 8;
  const w = (p.pageSize[0] - 2 * M - gap * (n - 1)) / n;
  const h = 62;
  p.need(h + 12);
  block.items.forEach((k, i) => {
    const [fill, color] = TONE[k.tone] || TONE.mute;
    const x = M + i * (w + gap);
    p.rect(x, p.y - h, w, h, hex(fill));
    p.rect(x, p.y - h, 3, h, hex(color));
    p.text(k.value, x + 12, p.y - 26, { font: p.f.bold, size: 20, color: hex(color) });
    p.text(k.label, x + 12, p.y - 40, { font: p.f.bold, size: 8.5 });
    const sub = p.wrap(k.sub || "", p.f.regular, 7.5, w - 20)[0];
    p.text(sub, x + 12, p.y - 52, { size: 7.5, color: GREY });
  });
  p.y -= h + 14;
}

function facts(p, block) {
  const a = 120;
  for (const f of block.items) {
    const lines = p.wrap(f.value, p.f.regular, 9.5, p.pageSize[0] - 2 * M - a);
    p.need(lines.length * 13 + 4);
    p.text(f.label, M, p.y - 10, { font: p.f.bold, size: 9.5, color: GREY });
    lines.forEach((l, i) => p.text(l, M + a, p.y - 10 - i * 13, { size: 9.5 }));
    p.y -= lines.length * 13 + 3;
  }
  p.y -= 8;
}

/** The height of a whole table in the PDF, used to keep a table that fits on one page together (0 for an empty table). */
function wholeTableHeight(p, block) {
  const columns = columnsFor(block, "pdf");
  const { rows } = rowsFor(block, "pdf");
  if (!rows.length) return 0;
  const total = columns.reduce((a, c) => a + c.w, 0);
  const widths = columns.map((c) => (c.w / total) * (p.pageSize[0] - 2 * M));
  const size = 7.8;
  const lh = 10;
  const pad = 4;
  const show = (c, v) => (c.kind === "pct" ? `${Math.round(v * 100)}%` : c.kind === "num" && typeof v === "number" ? num(v) : String(v ?? ""));
  const head = Math.max(...columns.map((c, i) => p.wrap(c.label, p.f.bold, size, widths[i] - 2 * pad).length)) * lh + 2 * pad;
  return head + rows.reduce((t, row) => t + Math.max(...columns.map((c, i) => p.wrap(show(c, row[c.key]), p.f.regular, size, widths[i] - 2 * pad).length)) * lh + 2 * pad, 0);
}
function drawTable(p, block) {
  const columns = columnsFor(block, "pdf");
  const { rows, hidden } = rowsFor(block, "pdf");
  const total = columns.reduce((a, c) => a + c.w, 0);
  const full = p.pageSize[0] - 2 * M;
  const widths = columns.map((c) => (c.w / total) * full);
  const size = 7.8;
  const lh = 10;
  const pad = 4;
  const right = (c) => c.kind === "num" || c.kind === "year" || c.kind === "pct";
  const show = (c, v) => (c.kind === "pct" ? `${Math.round(v * 100)}%` : c.kind === "num" && typeof v === "number" ? num(v) : String(v ?? ""));

  // A table that fits on one page stays together: if the space left is too small it starts on the next page.
  const whole = wholeTableHeight(p, block);
  const keep = whole > 0 && whole <= 340 ? whole + (block.title ? 30 : 0) : 46;
  if (block.title) {
    p.need(keep);
    p.text(block.title, M, p.y - 12, { font: p.f.bold, size: 11, color: BLUE });
    p.y -= 22;
  }
  if (!rows.length) {
    paragraph(p, block.empty || "Nothing to show.", { font: p.f.italic, color: GREY });
    return;
  }
  const headLines = columns.map((c, i) => p.wrap(c.label, p.f.bold, size, widths[i] - 2 * pad));
  const headH = Math.max(...headLines.map((l) => l.length)) * lh + 2 * pad;
  const drawHeader = () => {
    p.rect(M, p.y - headH, full, headH, BLUE);
    let x = M;
    columns.forEach((c, i) => {
      headLines[i].forEach((l, k) => {
        const tx = right(c) ? x + widths[i] - pad - p.width(l, p.f.bold, size) : x + pad;
        p.text(l, tx, p.y - pad - size - k * lh + 1, { font: p.f.bold, size, color: WHITE });
      });
      x += widths[i];
    });
    p.y -= headH;
  };
  p.need(Math.max(headH + 40, block.title ? 0 : keep));
  drawHeader();
  rows.forEach((row, r) => {
    const cells = columns.map((c, i) => p.wrap(show(c, row[c.key]), (c.kind === "tone" || c.tone) && row[`${c.key}_tone`] ? p.f.bold : p.f.regular, size, widths[i] - 2 * pad));
    const h = Math.max(...cells.map((l) => l.length)) * lh + 2 * pad;
    if (p.y - h < M + 14) {
      p.newPage();
      drawHeader();
    }
    p.rect(M, p.y - h, full, h, r % 2 ? ZEBRA : WHITE);
    let x = M;
    columns.forEach((c, i) => {
      const toneKey = row[`${c.key}_tone`];
      const tone = (c.kind === "tone" || c.tone) && toneKey ? TONE[toneKey] : null;
      if (tone) p.rect(x, p.y - h, widths[i], h, hex(tone[0]));
      cells[i].forEach((l, k) => {
        const f = tone ? p.f.bold : p.f.regular;
        const tx = right(c) ? x + widths[i] - pad - p.width(l, f, size) : x + pad;
        p.text(l, tx, p.y - pad - size - k * lh + 1, { font: f, size, color: tone ? hex(tone[1]) : INK });
      });
      x += widths[i];
    });
    p.page.drawLine({ start: { x: M, y: p.y - h }, end: { x: M + full, y: p.y - h }, thickness: 0.4, color: LINE });
    p.y -= h;
  });
  p.y -= 6;
  if (hidden) paragraph(p, `Showing the first ${rows.length} of ${rows.length + hidden} rows. The Excel workbook has the full list.`, { size: 8, font: p.f.italic, color: GREY });
  p.y -= 8;
}

/** The PDF as bytes (a Uint8Array). */
export async function renderPdf(report) {
  const doc = await PDFDocument.create();
  doc.setTitle(report.title);
  doc.setAuthor("Venue Compliance Hub");
  doc.setCreator("Venue Compliance Hub");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);
  let pageSize = PAGE;
  let coverImage = null;
  if (report.kind === "fifa") {
    const response = await fetch(FIFA_COVER);
    if (!response.ok) throw new Error("The FIFA cover image could not be loaded.");
    coverImage = await doc.embedPng(await response.arrayBuffer());
    pageSize = [coverImage.width, coverImage.height];
  }
  const p = new Pdf(doc, regular, bold, italic, pageSize);
  if (report.kind === "fifa") {
    await fifaCover(p, report, coverImage);
    await fifaVisualPages(p, report);
    if (report.sections?.length) p.newPage();
  } else titleBlock(p, report);
  for (const section of report.sections) {
    heading(p, section.title, section.blocks[0]);
    for (const b of section.blocks) {
      if (b.type === "kpis") kpis(p, b);
      else if (b.type === "facts") facts(p, b);
      else if (b.type === "text") paragraph(p, b.text, { size: 10.5 });
      else if (b.type === "note") paragraph(p, b.text, { size: 8.5, color: GREY, gap: 4 });
      else drawTable(p, b);
    }
  }
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const { width } = page.getSize();
    page.drawText(p.clean(`Venue Compliance Hub · ${report.generatedText}`, p.f.regular), { x: M, y: 20, size: 7.5, font: p.f.regular, color: GREY });
    const label = p.clean(`Page ${i + 1} of ${pages.length}`, p.f.regular);
    page.drawText(label, { x: width - M - p.f.regular.widthOfTextAtSize(label, 7.5), y: 20, size: 7.5, font: p.f.regular, color: GREY });
  });
  return doc.save();
}
