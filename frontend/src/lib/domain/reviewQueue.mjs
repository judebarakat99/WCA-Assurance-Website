// Review queue: every in-scope assessment that needs a person, across all
// stadiums. Two kinds:
//  - evidence submitted, waiting for a reviewer's decision;
//  - not fulfilled (non-compliant or partially compliant), waiting for the facility to
//    remediate and resubmit.
// Evidence just confirmed on the Evidence page comes first. Then ordered by
// delivery date (earliest stadium first), then by what the
// evidence suggests: a failed check is most likely to end non-compliant.
import { inArea } from "@/lib/domain/readinessDomains.mjs";
import { stadiumRequirements } from "@/lib/domain/assessment.mjs";
import { FACILITY_REGISTER } from "@/lib/domain/facilities.mjs";

export const QUEUE_STATUSES = ["evidence-submitted", "non-compliant"];

// Lower is more urgent within a stadium.
const RANK = { fail: 0, "non-compliant": 1, "partially-compliant": 1, "needs-review": 2, pass: 3 };

export const QUEUE_REASON = {
  fail: "Evidence is below the criterion",
  "needs-review": "Evidence needs a reviewer's judgement",
  pass: "Evidence meets the criterion; confirm",
  "non-compliant": "Non-compliant; waiting for new evidence",
  "partially-compliant": "Partially compliant; waiting for remedial evidence",
};

/** Evidence notes written when a document is confirmed on the Evidence page (lib/store/intakeLocal). */
export const EVIDENCE_PAGE_NOTE = "Filed from the Evidence page";

/** Submitted evidence that came from a document confirmed on the Evidence page: shown first, marked new. */
const isNew = (record) =>
  record.status === "evidence-submitted" && String(record.evidence.at(-1)?.note || "").startsWith(EVIDENCE_PAGE_NOTE);

/** Why an item is in the queue: "fail" | "needs-review" | "pass" | "non-compliant" | "partially-compliant". */
function reasonOf(record) {
  if (record.status === "non-compliant") return record.partial ? "partially-compliant" : "non-compliant";
  return record.evidence.at(-1)?.check || "needs-review";
}

/**
 * Items needing attention, filtered. Every filter is optional:
 * cityId, category (requirement area: a readiness domain or a stadium-book family), year (stadiums due complete by then), status
 * ("evidence-submitted", "non-compliant", or "reopened": back in review
 * because a requirement change made compliant evidence fail).
 */
export function reviewQueue(records, { cityId = null, stadiumId = null, category = null, year = null, status = null } = {}) {
  const cities = Object.fromEntries(FACILITY_REGISTER.hostCities.map((c) => [c.id, c]));
  const items = [];
  for (const stadium of FACILITY_REGISTER.stadiums) {
    if (cityId && stadium.cityId !== cityId) continue;
    if (stadiumId && stadium.id !== stadiumId) continue;
    if (year && stadium.completionYear > year) continue;
    for (const row of stadiumRequirements(stadium)) {
      if (row.applicability.value === "not-applicable") continue;
      if (!inArea(row.requirement, category)) continue;
      const record = records[row.key];
      if (!record || !QUEUE_STATUSES.includes(record.status)) continue;
      if (status === "reopened" ? !(record.reopenedBy && record.status === "evidence-submitted") : status && record.status !== status)
        continue;
      const reason = reasonOf(record);
      items.push({
        key: row.key,
        stadium,
        city: cities[stadium.cityId],
        requirement: row.requirement,
        applicability: row.applicability,
        record,
        evidence: record.evidence.at(-1) || null,
        reason,
        reopenedBy: record.status === "evidence-submitted" ? record.reopenedBy || null : null,
        isNew: isNew(record),
      });
    }
  }
  items.sort(
    (a, b) =>
      b.isNew - a.isNew ||
      a.stadium.completionYear - b.stadium.completionYear ||
      RANK[a.reason] - RANK[b.reason] ||
      a.stadium.name.localeCompare(b.stadium.name) ||
      a.requirement.id.localeCompare(b.requirement.id),
  );
  return items;
}

/**
 * The queue by review status, as the "Showing" filter divides it: awaiting review (of which reopened by a requirement
 * change) and non-compliant (of which partially compliant). Pass the queue without a status filter.
 */
export function statusBreakdown(items) {
  const b = { total: items.length, awaiting: 0, reopened: 0, nonCompliant: 0, partial: 0 };
  for (const i of items) {
    if (i.record.status === "evidence-submitted") {
      b.awaiting++;
      if (i.reopenedBy) b.reopened++;
    } else {
      b.nonCompliant++;
      if (i.record.partial) b.partial++;
    }
  }
  return b;
}

/** Counts by kind for a list of queue items. "non-compliant" includes the partially compliant ones. */
export function queueCounts(items) {
  const c = { total: items.length, "evidence-submitted": 0, "non-compliant": 0, partial: 0, fail: 0, new: 0 };
  for (const i of items) {
    if (i.isNew) c.new++;
    c[i.record.status]++;
    if (i.record.partial) c.partial++;
    if (i.reason === "fail") c.fail++;
  }
  return c;
}
