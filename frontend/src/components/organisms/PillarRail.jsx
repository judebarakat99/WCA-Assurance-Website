"use client";

import { useState } from "react";
import { DOMAINS, FAMILY_AREAS, SPORTING, hasRequirements } from "@/lib/domain/readinessDomains.mjs";

// Whether the rail is collapsed to numbers is remembered per browser.
const KEY = "vch-rail-collapsed";
const readCollapsed = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
const saveCollapsed = (v) => {
  try {
    localStorage.setItem(KEY, v ? "1" : "0");
  } catch {
    /* storage unavailable: the choice lasts for this page only */
  }
};

function Item({ id, number, label, title, active, onChange, sub = false }) {
  const on = active === id;
  const empty = !hasRequirements(id);
  return (
    <button
      type="button"
      className={["arail-item", sub && "sub", on && "on", empty && "empty"].filter(Boolean).join(" ")}
      aria-pressed={on}
      title={empty ? `${title} · no requirements in the register yet` : title}
      onClick={() => onChange(id)}
    >
      <b>{number}</b>
      <span>{label}</span>
    </button>
  );
}

/**
 * The host-city readiness domains; the active one filters the map, the briefing and the portfolio. Sporting
 * Infrastructure opens to the stadium book's chapters, which is where stadium compliance is assessed.
 */
export default function PillarRail({ active, onChange }) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [open, setOpen] = useState(false);
  const inFamily = FAMILY_AREAS.some((f) => f.id === active);
  const showFamilies = open || inFamily;
  const [sporting, ...others] = DOMAINS;
  const toggleRail = () => {
    setCollapsed(!collapsed);
    saveCollapsed(!collapsed);
  };
  return (
    <nav className={`arail${collapsed ? " collapsed" : ""}`} aria-label="Readiness domains">
      <div className="arail-head">
        <span>Readiness domains</span>
        <button
          type="button"
          className="arail-collapse"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand the sidebar" : "Collapse the sidebar"}
          title={collapsed ? "Expand the sidebar" : "Collapse the sidebar"}
          onClick={toggleRail}
        >
          {collapsed ? "»" : "«"}
        </button>
      </div>
      <Item id={null} number="All" label="All requirements" title="All requirements" active={active} onChange={onChange} />
      <div className={`arail-group${showFamilies ? " open" : ""}`}>
        <div className="arail-row">
          <Item
            id={SPORTING}
            number={sporting.number}
            label={sporting.short}
            title={`${sporting.number} · ${sporting.name}`}
            active={active}
            onChange={onChange}
          />
          <button
            type="button"
            className="arail-expand"
            aria-expanded={showFamilies}
            aria-controls="arail-sporting"
            aria-label={`${showFamilies ? "Hide" : "Show"} the stadium book's chapters`}
            title={`${showFamilies ? "Hide" : "Show"} the stadium book's chapters`}
            disabled={inFamily}
            onClick={() => setOpen(!open)}
          >
            ▾
          </button>
        </div>
        {showFamilies && (
          <div className="arail-sub" id="arail-sporting">
            {FAMILY_AREAS.map((f) => (
              <Item
                key={f.id}
                id={f.id}
                number={f.number}
                label={f.short}
                title={`${f.number} · ${f.name}`}
                active={active}
                onChange={onChange}
                sub
              />
            ))}
          </div>
        )}
      </div>
      {others.map((d) => (
        <Item key={d.id} id={d.id} number={d.number} label={d.short} title={`${d.number} · ${d.name}`} active={active} onChange={onChange} />
      ))}
      <p className="arail-note">Domains 2–12 have no requirements in the register yet.</p>
    </nav>
  );
}
