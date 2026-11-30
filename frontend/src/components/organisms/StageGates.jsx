import { fmtM } from "@/components/organisms/ProgressGantt";
import { GATES, GATE_STATUS } from "@/lib/domain/delivery.mjs";

/** Each stadium's five stage gates: achieved, late, forecast late or upcoming, with the planned (or forecast) month. */
export default function StageGates({ rows }) {
  return (
    <section className="pv-card pp-gates" aria-labelledby="pp-gates">
      <h3 id="pp-gates">Stage gates</h3>
      <div className="tablewrap">
        <table className="pp-gate-table">
          <thead>
            <tr>
              <th scope="col">Stadium</th>
              {GATES.map((g) => (
                <th key={g.id} scope="col">
                  <b>{g.id}</b>
                  <small>{g.label}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">
                  {r.name}
                  <small>{r.city}</small>
                </th>
                {r.gates.map((g) => {
                  const s = GATE_STATUS[g.status];
                  const moved = g.status !== "achieved" && fmtM(g.forecast) !== fmtM(g.planned);
                  return (
                    <td key={g.id} className={`gate ${s.tone}`} title={`${g.id} ${g.label}: ${s.label}`}>
                      <span>{s.label}</span>
                      <small>{moved ? `${fmtM(g.planned)} → ${fmtM(g.forecast)}` : fmtM(g.planned)}</small>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small pp-note">
        Each gate&apos;s planned date is when the planned S-curve reaches its share of progress (design freeze 10%,
        structure 55%, construction 90%, test event 97%, handover at the planned finish). Forecast late means the
        stadium&apos;s current slip moves the gate by more than a month.
      </p>
    </section>
  );
}
