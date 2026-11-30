"use client";

const VIEWS = [
  ["map", "Map"],
  ["portfolio", "Portfolio"],
];

/**
 * A two-way (or more) switch between views. views: [[id, label]] (default: the home page's map and portfolio);
 * label: what the group switches, for screen readers.
 */
export default function ViewToggle({ view, onChange, className = "", views = VIEWS, label = "Home view" }) {
  return (
    <div className={`view-toggle ${className}`.trim()} role="group" aria-label={label}>
      {views.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={view === id} className={view === id ? "on" : undefined} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}
