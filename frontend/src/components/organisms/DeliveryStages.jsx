import Ring from "@/components/atoms/Ring";

// One colour per delivery stage, from first to last.
const COLOR = {
  "not-started": "var(--line)",
  design: "var(--highlight)",
  procurement: "var(--warn)",
  construction: "var(--accent)",
  "close-out": "var(--good)",
};

/** Stadiums by delivery stage: a donut and its legend. stages: [{ id, label, count }]. */
export default function DeliveryStages({ stages }) {
  const total = stages.reduce((t, s) => t + s.count, 0);
  return (
    <section className="pv-card pp-stages" aria-labelledby="pp-stages">
      <h3 id="pp-stages">Stadiums by delivery stage</h3>
      <div className="pp-stages-body">
        <Ring parts={stages.map((s) => ({ n: s.count, c: COLOR[s.id] }))} value={total} label="stadiums" />
        <ul>
          {stages.map((s) => (
            <li key={s.id} className={s.count ? undefined : "none"}>
              <i style={{ background: COLOR[s.id] }} aria-hidden="true" />
              <span>{s.label}</span>
              <b>{s.count}</b>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
