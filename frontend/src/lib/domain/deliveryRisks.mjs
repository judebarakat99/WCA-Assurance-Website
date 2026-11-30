// Open risks and issues for the Project progress control room, from the compliance register.
// Risks: findings whose exposure is critical or material (they threaten readiness if not mitigated).
// Issues: requirements found not fulfilled; overdue once the response time for their exposure class
// (mitigation DUE_DAYS) has run out since the reviewer's decision, as at the data date.
import { FACILITY_REGISTER } from "@/lib/domain/facilities.mjs";
import { stadiumExposure } from "@/lib/domain/exposure.mjs";
import { dueDate } from "@/lib/domain/mitigation.mjs";

export function risksAndIssues(records, asOf) {
  const at = new Date(`${asOf}T00:00:00Z`);
  const out = { risks: 0, critical: 0, issues: 0, overdue: 0 };
  for (const stadium of FACILITY_REGISTER.stadiums) {
    const { counts, findings } = stadiumExposure(stadium, records);
    out.risks += counts.critical + counts.material;
    out.critical += counts.critical;
    for (const f of findings) {
      if (f.record?.status !== "non-compliant") continue;
      out.issues++;
      const decided = f.record.review?.on || f.record.evidence?.at(-1)?.on;
      const due = decided ? dueDate(f.level, new Date(`${decided}T00:00:00Z`)) : null;
      if (due && due < at) out.overdue++;
    }
  }
  return out;
}
