// Small shared helpers for building screens as HTML strings.
import type { Kind, Slot, Status } from "./api";

export const esc = (s: unknown): string =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 4 Dec, or 4 Dec 2025 if not this year. */
export function fmtDate(ms: number): string {
  if (!ms) return "—";
  const d = new Date(ms);
  const y = d.getFullYear() === new Date().getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${y}`;
}

/** "2026-12-12" -> 12 Dec 2026 */
export function fmtDue(due: string): string {
  if (!due) return "No date";
  const [y, m, d] = due.split("-").map(Number);
  if (!y || !m || !d) return due;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function daysAgo(ms: number): number {
  return Math.max(0, Math.floor((Date.now() - ms) / 86_400_000));
}

export function fmtSize(b: number): string {
  if (!b) return "";
  if (b > 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  if (b > 1e6) return `${Math.round(b / 1e6)} MB`;
  return `${Math.max(1, Math.round(b / 1e3))} KB`;
}

/** Stable tint for a thumbnail placeholder, picked from a name. */
const TINTS = ["#3B3F47,#17181B", "#6B5A40,#1F1A13", "#3E5A63,#121A1D", "#5A4363,#1A141E", "#566346,#161B12", "#4B4F57,#1B1D21"];
export function tint(key: string): string {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** Barcode: one bar per slot. Letters: P posted, S sent, R rendered, O planned. */
export function barcode(bars: string, height = 34): string {
  if (!bars) return `<div class="barcode empty" style="height:${height}px"><span>NO SLOTS YET</span></div>`;
  return `<div class="barcode" style="height:${height}px">${[...bars].map((c) => `<i class="b-${c}"></i>`).join("")}</div>`;
}

export const statusLetter = (s: Status) => ({ posted: "P", sent: "S", rendered: "R", planned: "O" })[s] ?? "O";

/** Placeholder artwork for a slot, shaped by kind. `scale` 1 = tile size. */
export function art(kind: Kind, key: string, scale = 1, planned = false): string {
  const dims = kind === "reel" ? [44, 78] : kind === "photo" ? [80, 56] : [100, 56];
  const [w, h] = dims.map((d) => Math.round(d * scale));
  const cls = planned ? "art planned" : `art k-${kind}`;
  const bg = planned ? "" : `background:linear-gradient(165deg,${tint(key)});`;
  return `<span class="${cls}" style="width:${w}px;height:${h}px;${bg}"></span>`;
}

export const STAMP: Record<string, [string, string]> = {
  sent: ["SENT", "var(--accent)"],
  posted: ["POSTED", "var(--text)"],
};

export const LOCATIONS: [string, string][] = [
  ["pc", "Home PC"],
  ["nas", "Mango NAS"],
  ["gdrive", "Google Drive"],
  ["ssd", "External SSD"],
];

export const icon = {
  box: `<svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 4h12v9H2zM6 4V2.5h4V4M2 8h12"/></svg>`,
  inbox: `<svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 9l2-6h8l2 6v4H2zM2 9h4l1 2h2l1-2h4"/></svg>`,
  camera: `<svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 4.5h3l1-1.5h4l1 1.5h3v8H2zM8 11a2.3 2.3 0 100-4.6A2.3 2.3 0 008 11z"/></svg>`,
  drives: `<svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 2.5h10v11H3zM3 6.5h10M3 10h10"/></svg>`,
  pin: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 3l7 7-3 1-4 4 1 4-2 1-4-5-6 6M9 9l6 6"/></svg>`,
  pencil: `<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M11 2l3 3-8 8H3v-3zM9 4l3 3"/></svg>`,
  check: `<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2.5 2.5h11v11h-11zM5 8l2 2 4-4.5"/></svg>`,
  folder: `<svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M1.5 3.5h5l1.5 2h6.5v7.5h-13z"/></svg>`,
  flag: `<svg width="28" height="24" viewBox="0 0 20 18" fill="currentColor" aria-hidden="true"><path d="M2 1h16v10H8l-4 5v-5H2z"/></svg>`,
  clip: `<svg width="32" height="72" viewBox="0 0 34 74" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M8 52V12a9 9 0 0118 0v46a6 6 0 01-12 0V18"/></svg>`,
};

/** Facts for a slot's summary list. `warn` marks red. */
export function slotFacts(s: Slot, client: string): { text: string; warn?: boolean; dim?: boolean }[] {
  if (s.status === "planned") {
    return [
      { text: `Planned · waiting for ${s.pattern || "a render"}`, dim: true },
      { text: "Pins itself here when a matching render lands in the Render folder", dim: true },
    ];
  }
  const out: { text: string; warn?: boolean; dim?: boolean }[] = [];
  const what = s.kind === "photo" && s.count > 1 ? `${s.count} images` : `v${s.version || 1}`;
  out.push({ text: `Rendered ${fmtDate(s.renderedAt)} · ${what}${s.size ? " · " + fmtSize(s.size) : ""}` });
  const who = client || "the client";
  if (s.status === "rendered") out.push({ text: `Not sent to ${who} yet` });
  if (s.status === "sent") out.push({ text: `Sent to ${who}${s.sent.how ? " · " + s.sent.how : ""}${s.sent.at ? " · " + fmtDate(s.sent.at) : ""}` });
  if (s.status === "posted") out.push({ text: `Posted${s.posted.where.length ? " on " + s.posted.where.join(", ") : ""}${s.posted.at ? " · " + fmtDate(s.posted.at) : ""}` });
  if (s.newerSinceSent) out.push({ text: `v${s.version} rendered after v${s.sent.version} was sent`, warn: true });
  if (s.filedOn.length < 2) {
    const where = LOCATIONS.find(([k]) => s.filedOn.includes(k))?.[1] ?? "nowhere";
    out.push({ text: `Only one copy · ${where}`, warn: true });
  } else out.push({ text: `Filed in ${s.filedOn.length} places` });
  return out;
}

/** The bar along the top of every screen except Home: back to all projects, or start a new one. */
export function appBar(where: string, showNew = true): string {
  return `<div class="app-bar">
    <button class="bar-home k" data-act="go-home" title="Back to all your projects (Esc)"><span aria-hidden="true">←</span> ALL PROJECTS</button>
    <span class="mono small dim bar-where">${esc(where)}</span>
    ${showNew ? `<button class="btn bar-new k" data-act="new-case">+ NEW PROJECT</button>` : ""}
  </div>`;
}
