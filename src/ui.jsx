import React, { useMemo, useState } from "react";
import { C, FONT_DISPLAY, BOX } from "./palette";

// Shared building blocks for the league, team and player pages — the same
// section heading, link, tile and table styles the NBA site uses.

// --- formatting -------------------------------------------------------------
export const dash = <span style={{ color: C.MUTE }}>—</span>;
export const one = (v) => (v == null ? dash : Number(v).toFixed(1));
export const pct = (v, digits = 1) => (v == null ? dash : `${(v * 100).toFixed(digits)}%`);
export const pct0 = (v) => (v == null ? dash : (v * 100).toFixed(1));
export const signed = (v, digits = 1) => (v == null ? dash : `${v > 0 ? "+" : ""}${Number(v).toFixed(digits)}`);
export const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
export const shortName = (full) => {
  const parts = String(full).trim().split(/\s+/);
  return parts.length < 2 ? parts[0] || "" : `${parts[0].charAt(0)}. ${parts.slice(1).join(" ")}`;
};

/** "2026-12-13" -> "Dec 13". */
export const shortDate = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** Rank colored by where it sits in D1: top third green, bottom third red. */
export function RankChip({ rank, of }) {
  if (!rank) return null;
  const share = rank / (of || 365);
  const color = share <= 1 / 3 ? "#1F8A3B" : share >= 2 / 3 ? C.LOSS_FG : C.MUTE;
  return (
    <span style={{ fontFamily: FONT_DISPLAY, fontSize: 11, fontWeight: 600, color }}>
      {ordinal(rank)}
    </span>
  );
}

// --- layout -----------------------------------------------------------------
export function Section({ title, hint, children, style, boxed, id }) {
  return (
    <section id={id} style={{ marginBottom: boxed ? 22 : 40, ...(boxed && BOX), ...style }}>
      {title && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          <h2 style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, margin: 0 }}>{title}</h2>
          {hint && <span style={{ fontSize: 11, color: C.MUTE }}>{hint}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

/** A real link the app takes over on a plain left click. */
export function Go({ href, onGo, children, style, title }) {
  if (!href) return <span style={style}>{children}</span>;
  return (
    <a
      href={href}
      title={title}
      onClick={(e) => {
        if (!onGo || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onGo(href);
      }}
      style={{ color: C.TXT, ...style }}
    >
      {children}
    </a>
  );
}

export function Tile({ label, value, sub, color }) {
  return (
    <div style={{ background: C.PANEL, border: `1px solid ${C.LINE}`, borderRadius: 16, padding: "14px 16px", minWidth: 0 }}>
      <div style={{ fontSize: 10.5, color: C.MUTE, letterSpacing: 1.2, textTransform: "uppercase", fontWeight: 600 }}>{label}</div>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 26, lineHeight: 1.2, marginTop: 4, color: color || C.TXT }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: C.MUTE, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

export function Tiles({ children, min = 150 }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))`, gap: 12 }}>{children}</div>
  );
}

// --- sortable table -----------------------------------------------------------
const th = {
  fontFamily: FONT_DISPLAY,
  fontSize: 11,
  fontWeight: 600,
  color: C.MUTE,
  textAlign: "right",
  padding: "8px 8px",
  borderBottom: `1px solid ${C.SEPARATOR}`,
  whiteSpace: "nowrap",
  userSelect: "none",
};
const td = {
  fontFamily: FONT_DISPLAY,
  fontSize: 13,
  textAlign: "right",
  padding: "7px 8px",
  borderBottom: `1px solid ${C.LINE}`,
  whiteSpace: "nowrap",
};

/**
 * columns: [{ key, label, value(row) -> sortable, cell(row) -> node, best: "high"|"low",
 *             align, sticky, title, color(row) }]
 * The first click on a column sorts its good end to the top.
 */
export function SortTable({ columns, rows, initialSort, initialDir, rowKey, limit, minWidth, highlight, numbered }) {
  const [sort, setSort] = useState(initialSort || null);
  const [dir, setDir] = useState(initialDir || "desc");
  const [all, setAll] = useState(false);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort);
    if (!col) return rows;
    const val = col.value || ((r) => r[col.key]);
    const out = [...rows].sort((a, b) => {
      const va = val(a), vb = val(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === "string") return dir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
      return dir === "asc" ? va - vb : vb - va;
    });
    return out;
  }, [rows, sort, dir, columns]);

  const shown = limit && !all ? sorted.slice(0, limit) : sorted;

  const click = (col) => {
    if (col.sortable === false) return;
    if (sort === col.key) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setSort(col.key);
      setDir(col.best === "low" || col.best === "alpha" ? "asc" : "desc");
    }
  };

  return (
    <div>
      <div className="scroll-x">
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: minWidth || 0 }}>
          <thead>
            <tr>
              {numbered && <th style={{ ...th, width: 28 }}>#</th>}
              {columns.map((col) => (
                <th
                  key={col.key}
                  title={col.title}
                  onClick={() => click(col)}
                  style={{
                    ...th,
                    textAlign: col.align || "right",
                    cursor: col.sortable === false ? "default" : "pointer",
                    color: sort === col.key ? C.BRAND : C.MUTE,
                    ...(col.sticky && { position: "sticky", left: 0, background: C.PANEL, zIndex: 1 }),
                  }}
                >
                  {col.label}
                  {sort === col.key ? (dir === "asc" ? " ↑" : " ↓") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => (
              <tr key={rowKey ? rowKey(row) : i} style={{ background: highlight && highlight(row) ? "#F7EEF5" : undefined }}>
                {numbered && <td style={{ ...td, color: C.MUTE, fontSize: 12 }}>{i + 1}</td>}
                {columns.map((col) => (
                  <td
                    key={col.key}
                    style={{
                      ...td,
                      textAlign: col.align || "right",
                      color: col.color ? col.color(row) : C.TXT,
                      fontWeight: col.weight || 400,
                      ...(col.sticky && { position: "sticky", left: 0, background: highlight && highlight(row) ? "#F7EEF5" : C.PANEL, zIndex: 1 }),
                    }}
                  >
                    {col.cell ? col.cell(row) : row[col.key] ?? dash}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {limit && sorted.length > limit && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="hf-btn hf-btn--ghost"
          style={{ marginTop: 12, padding: "7px 16px", fontSize: 13 }}
        >
          {all ? "Show fewer" : `Show all ${sorted.length}`}
        </button>
      )}
    </div>
  );
}

/** Capsule toggle group: [{ key, label }]. */
export function Pills({ options, value, onChange }) {
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          className={`pill-toggle hf-btn ${value === o.key ? "hf-btn--primary" : "hf-btn--ghost"}`}
          style={{ padding: "5px 13px", fontSize: 12 }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A native <select> drawn as a capsule (same trick as the NBA site's pickers). */
export function Picker({ label, display, value, onChange, children, ariaLabel }) {
  return (
    <div
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        border: `1px solid ${C.LINE}`,
        borderRadius: 999,
        padding: "7px 14px",
        background: C.PANEL,
      }}
    >
      {label && (
        <span style={{ fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase", color: C.MUTE, fontWeight: 700 }}>{label}</span>
      )}
      <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 14, lineHeight: 1 }}>{display}</span>
      <span aria-hidden="true" style={{ color: C.BRAND, fontSize: 12, lineHeight: 1 }}>▾</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel || label}
        style={{
          position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0,
          appearance: "none", WebkitAppearance: "none", border: "none", background: "transparent", cursor: "pointer",
        }}
      >
        {children}
      </select>
    </div>
  );
}
