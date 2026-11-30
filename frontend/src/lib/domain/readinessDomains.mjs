// The 12 domains host-city readiness is checked against, and the requirement area a filter selects.
// Stadium compliance (the chapters of the FIFA stadium book) feeds Sporting Infrastructure; the register holds no
// requirements for the other domains yet, so selecting one of them shows nothing in scope.
//
// An area is null (everything), a domain id ("domain:…") or a stadium-book family's name.
import { FAMILIES } from "@/lib/register/data.mjs";

const domain = (number, name, short) => ({ id: `domain:${name.toLowerCase().replace(/[^a-z]+/g, "-")}`, number, name, short });

export const DOMAINS = [
  domain(1, "Sporting Infrastructure", "Sporting infrastructure"),
  domain(2, "Transport and Logistics", "Transport, logistics"),
  domain(3, "Accommodation and Hospitality", "Accommodation"),
  domain(4, "Safety and Security", "Safety, security"),
  domain(5, "Healthcare and Medical Services", "Healthcare"),
  domain(6, "Information Technology and Telecommunications", "IT, telecoms"),
  domain(7, "Energy and Power", "Energy, power"),
  domain(8, "Utilities", "Utilities"),
  domain(9, "Human Capability Development", "Human capability"),
  domain(10, "Legal Affairs and Governance", "Legal, governance"),
  domain(11, "Marketing and Communications", "Marketing, comms"),
  domain(12, "Tournament Operational Requirements", "Tournament operations"),
];

/** The domain the stadium book's families belong to. */
export const SPORTING = DOMAINS[0].id;

/** The stadium book's families (its chapters that apply to stadiums), in book order. */
export const FAMILY_AREAS = FAMILIES.filter((f) => f.forStadiums).map((f) => ({
  id: f.name,
  number: f.id,
  name: f.name,
  short: f.short,
}));

export const isDomain = (area) => typeof area === "string" && area.startsWith("domain:");

/** Whether the register has requirements in an area. */
export const hasRequirements = (area) => !isDomain(area) || area === SPORTING;

/** Whether a requirement falls in an area. */
export function inArea(requirement, area) {
  if (!area || area === SPORTING) return true;
  if (isDomain(area)) return false;
  return requirement.category === area;
}

/** An area's name, as headings show it (null for everything). */
export function areaName(area) {
  if (!area) return null;
  return (DOMAINS.find((d) => d.id === area) || FAMILY_AREAS.find((f) => f.id === area))?.name || area;
}

/**
 * Choices for a drop-down, as [value, label, disabled]: everything, then each domain, with the families under
 * Sporting Infrastructure. Domains with no requirements yet are listed but cannot be chosen.
 */
export const AREA_OPTIONS = [
  ["", "All requirements"],
  ...DOMAINS.flatMap((d) => [
    [d.id, `${d.number} · ${d.name}`, !hasRequirements(d.id)],
    ...(d.id === SPORTING ? FAMILY_AREAS.map((f) => [f.id, ` ${f.number} · ${f.name}`]) : []),
  ]),
];
