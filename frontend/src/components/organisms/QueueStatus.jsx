"use client";

import Ring from "@/components/atoms/Ring";

const COLOR = {
  awaiting: "var(--warn)",
  reopened: "var(--highlight)",
  nonCompliant: "var(--bad)",
  claims: "var(--accent)",
};
const share = (n, total) => (total ? `${Math.round((n / total) * 100)}%` : "–");

function Row({ status, current, onStatus, color, label, n, total, note, sub = false }) {
  const on = (current || "") === status;
  const body = (
    <>
      <i style={{ background: color }} aria-hidden="true" />
      <span>
        {label}
        {note && <small>{note}</small>}
      </span>
      <b>{n}</b>
      <em>{share(n, total)}</em>
    </>
  );
  if (status === null) return <li className={`rqs-row static${sub ? " sub" : ""}`}>{body}</li>;
  return (
    <li>
      <button
        type="button"
        className={`rqs-row${sub ? " sub" : ""}${on ? " on" : ""}`}
        aria-pressed={on}
        onClick={() => onStatus(on && status ? "" : status)}
      >
        {body}
      </button>
    </li>
  );
}

/**
 * The queue by review status: a donut and a legend whose rows set the "Showing" filter.
 * breakdown: statusBreakdown() of the queue without a status filter; claims: progress claims awaiting a reviewer;
 * status: the current filter; onStatus(value).
 */
export default function QueueStatus({ breakdown: b, claims, status, onStatus }) {
  const total = b.total + claims;
  const parts = [
    { n: b.awaiting - b.reopened, c: COLOR.awaiting },
    { n: b.reopened, c: COLOR.reopened },
    { n: b.nonCompliant, c: COLOR.nonCompliant },
    { n: claims, c: COLOR.claims },
  ];
  return (
    <section className="rqs" aria-labelledby="rqs-title">
      <div className="rqs-chart">
        <Ring parts={parts} value={total} label="need a person" size="lg" />
      </div>
      <div className="rqs-legend">
        <h2 id="rqs-title">Review status</h2>
        <ul>
          <Row status="" current={status} onStatus={onStatus} color="var(--ink)" label="Everything" n={total} total={total} />
          <Row
            status="evidence-submitted"
            current={status}
            onStatus={onStatus}
            color={COLOR.awaiting}
            label="Awaiting review"
            note="evidence submitted, waiting for a decision"
            n={b.awaiting}
            total={total}
          />
          <Row
            status="reopened"
            current={status}
            onStatus={onStatus}
            color={COLOR.reopened}
            label="Reopened by a change"
            n={b.reopened}
            total={total}
            sub
          />
          <Row
            status="non-compliant"
            current={status}
            onStatus={onStatus}
            color={COLOR.nonCompliant}
            label="Non-compliant"
            note={b.partial ? `waiting for new evidence · ${b.partial} partially compliant` : "waiting for new evidence"}
            n={b.nonCompliant}
            total={total}
          />
          {claims > 0 && (
            <Row
              status={null}
              color={COLOR.claims}
              label="Progress claims"
              note="flagged by the agent; listed under Everything"
              n={claims}
              total={total}
            />
          )}
        </ul>
      </div>
    </section>
  );
}
