"use client";

import { useState } from "react";
import { rowsFor } from "@/lib/reports/model.mjs";
import { sheetsOf } from "@/lib/reports/sheets.mjs";
import { num } from "@/lib/reports/text.mjs";
import { publicAssetUrl } from "@/lib/assets.mjs";

const PAPER_ROWS = 6;
const SHEET_ROWS = 10;
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
const FIFA_COVER = publicAssetUrl("/reports/fifa-compliance-report-cover.png", BASE);
const FIFA_DESIGN = publicAssetUrl("/reports/king-salman-3d-model.jpg", BASE);

const show = (c, v) => (c.kind === "pct" && typeof v === "number" ? `${Math.round(v * 100)}%` : c.kind === "num" && typeof v === "number" ? num(v) : v ?? "");
const right = (c) => c.kind === "num" || c.kind === "year" || c.kind === "pct";

function Table({ block, columns, rows, hidden, grid }) {
  if (!rows.length) return <p className="muted small">{block.empty || "Nothing to show."}</p>;
  return (
    <div className={`rp-tablewrap${grid ? " grid" : ""}`}>
      {block.title && <p className="rp-table-title">{block.title}</p>}
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={right(c) ? "r" : undefined}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((c) => {
                const tone = (c.kind === "tone" || c.tone || c.key === "value") && row[`${c.key}_tone`];
                return (
                  <td key={c.key} className={`${right(c) ? "r" : ""} ${tone ? `tone ${tone}` : ""}`.trim() || undefined}>
                    {show(c, row[c.key])}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {hidden > 0 && <p className="rp-more">+ {hidden} more row{hidden === 1 ? "" : "s"} in the file</p>}
    </div>
  );
}

function PaperBlock({ block, format }) {
  if (block.type === "kpis")
    return (
      <div className="rp-kpis">
        {block.items.map((k) => (
          <div key={k.label} className={`rp-kpi ${k.tone || ""}`.trim()}>
            <b>{k.value}</b>
            <span>{k.label}</span>
            <small>{k.sub}</small>
          </div>
        ))}
      </div>
    );
  if (block.type === "facts")
    return (
      <dl className="rp-facts">
        {block.items.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
    );
  if (block.type === "text") return <p className="rp-text">{block.text}</p>;
  if (block.type === "note") return <p className="rp-note">{block.text}</p>;
  const { rows, hidden } = rowsFor(block, format);
  const shown = rows.slice(0, PAPER_ROWS);
  return <Table block={block} columns={block.columns.filter((c) => !c.formats || c.formats.includes(format))} rows={shown} hidden={hidden + (rows.length - shown.length)} />;
}

function Paper({ report, format }) {
  return (
    <div className="rp-paper" role="region" aria-label="Report preview">
      <header>
        <h2>{report.title}</h2>
        <p>{report.scopeLine}</p>
        <p className="sub">{report.subtitle}</p>
      </header>
      {report.sections.map((s) => (
        <section key={s.id}>
          <h3>{s.title}</h3>
          {s.blocks.map((b, i) => (
            <PaperBlock key={i} block={b} format={format} />
          ))}
        </section>
      ))}
      <footer>Venue Compliance Hub · {report.generatedText}</footer>
    </div>
  );
}

function Sheets({ report }) {
  const sheets = sheetsOf(report);
  const [active, setActive] = useState(0);
  const sheet = sheets[Math.min(active, sheets.length - 1)];
  return (
    <div className="rp-sheets" role="region" aria-label="Workbook preview">
      <div className="rp-sheetbar" role="tablist" aria-label="Sheets">
        {sheets.map((s, i) => (
          <button key={s.name} type="button" role="tab" aria-selected={i === active} className={i === active ? "on" : undefined} onClick={() => setActive(i)}>
            {s.name}
          </button>
        ))}
      </div>
      <div className="rp-grid">
        {sheet.blocks.map((b, i) =>
          b.type === "text" ? (
            <p key={i} className={b.note ? "rp-note" : "rp-text"}>
              {b.text}
            </p>
          ) : (
            <Table key={i} block={b} columns={b.columns} rows={b.rows.slice(0, SHEET_ROWS)} hidden={Math.max(0, b.rows.length - SHEET_ROWS)} grid />
          ),
        )}
      </div>
    </div>
  );
}

function FifaCoverPreview({ report }) {
  return (
    <div className="rp-fifa-cover" role="img" aria-label="FIFA report cover preview">
      <img src={FIFA_COVER} alt="FIFA World Cup 2034 report cover" />
      <div className="rp-fifa-cover-title">FIFA Compliance Report</div>
      <div className="rp-fifa-cover-subject">{report.coverSubject || "Saudi Arabia · All stadiums"}</div>
    </div>
  );
}

const pct = (part, whole) => `${whole ? Math.round((part / whole) * 100) : 0}%`;

/** The FIFA report's visual pages in brief: the Overview's figures, the 3D design review and the requirement watch. */
function FifaVisualPreview({ report }) {
  const v = report.fifaVisuals || {};
  const o = v.overview;
  const d = v.design;
  const scenarios = v.scenarios || [];
  return (
    <section className="rp-fifa-visuals" aria-label="FIFA report visuals preview">
      <article className="rp-fifa-visual-card">
        <h3>Programme overview</h3>
        <p>
          {pct(o.compliant, o.inScope)} of {num(o.inScope)} in-scope requirements across {v.stadiums} stadiums are accepted by a reviewer;{" "}
          {num(o.needsAttention)} need attention.
        </p>
        <ul className="rp-fifa-legend">
          <li className="pass">
            <i />
            Compliant: {num(o.compliant)}
          </li>
          <li className="review">
            <i />
            Awaiting review: {num(o["evidence-submitted"])}
          </li>
          <li className="fail">
            <i />
            Not fulfilled: {num(o["non-compliant"])}
          </li>
          <li className="manageable">
            <i />
            Not assessed: {num(o.unassessed)}
          </li>
        </ul>
      </article>
      <article className="rp-fifa-visual-card">
        <h3>3D design review</h3>
        <p>{d ? `King Salman International Stadium, Rev ${d.revision}: the results recorded in the register.` : "King Salman International Stadium. The design review has not been recorded yet."}</p>
        <img src={FIFA_DESIGN} alt="The King Salman International Stadium 3D model with its check pins" />
        {d && (
          <ul className="rp-fifa-legend">
            <li className="pass">
              <i />
              Pass: {d.pass}
            </li>
            <li className="fail">
              <i />
              Fail: {d.fail}
            </li>
            <li className="review">
              <i />
              Needs review: {d.review}
            </li>
          </ul>
        )}
      </article>
      <article className="rp-fifa-visual-card">
        <h3>Requirement watch</h3>
        <p>
          {(v.changes || []).length} applied to the register · {scenarios.length} what-if changes with their impact previewed.
        </p>
        <ul className="rp-fifa-legend column">
          {scenarios.slice(0, 4).map((s) => (
            <li key={s.id} className={s.reopened ? "fail" : "manageable"}>
              <i />
              {s.title}: {s.reopened ? `${s.reopened} would reopen` : `${s.stadiums} stadiums re-checked`}
            </li>
          ))}
        </ul>
      </article>
    </section>
  );
}

/** What the file will contain: a page for Word and PDF, sheets for Excel. Long tables show their first rows. */
export default function ReportPreview({ report, format }) {
  if (format === "xlsx") return <Sheets report={report} />;
  if (report.kind === "fifa") {
    return (
      <div className="rp-fifa-preview">
        <FifaCoverPreview report={report} />
        <FifaVisualPreview report={report} />
        <Paper report={report} format={format} />
      </div>
    );
  }
  return <Paper report={report} format={format} />;
}
