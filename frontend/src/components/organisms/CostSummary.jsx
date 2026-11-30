const bn = (v) => `SAR ${(v / 1000).toFixed(1)}bn`;
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

function Metric({ label, value, note, tone }) {
  return (
    <div className="pv-kpi stack">
      <span className="pv-kpi-label">{label}</span>
      <b>{value}</b>
      {note && <span className={`pv-kpi-note ${tone || ""}`.trim()}>{note}</span>}
    </div>
  );
}

/** The programme's budget position: approved, committed, spent and cost performance. totals: delivery().totals. */
export default function CostSummary({ totals: t }) {
  return (
    <div className="pv-kpis pp-cost-kpis">
      <Metric label="Approved budget" value={bn(t.budget)} note={`across ${t.stages.reduce((n, s) => n + s.count, 0)} stadiums`} tone="muted" />
      <Metric label="Committed" value={bn(t.committed)} note={`${pct(t.committed, t.budget)}% of the approved budget`} tone="muted" />
      <Metric
        label="Spent to date"
        value={bn(t.spent)}
        note={`${pct(t.spent, t.budget)}% of budget · ${pct(t.spent, t.committed)}% of committed`}
        tone="muted"
      />
      <Metric
        label="Cost performance (CPI)"
        value={t.cpi?.toFixed(2) ?? "–"}
        note={t.overBudget ? `${t.overBudget} stadium${t.overBudget === 1 ? "" : "s"} forecast ${bn(t.overrun)} over` : "all within budget at completion"}
        tone={t.overBudget ? (t.cpi < 0.9 ? "bad" : "warn") : "good"}
      />
    </div>
  );
}
