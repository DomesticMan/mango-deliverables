// Home: pick a case on the timeline, see its report, see what needs attention.
import { api, type Summary } from "./api";
import { openBoard } from "./board";
import { startPlan } from "./plan";
import { S, render, toast } from "./state";
import { barcode, esc, fmtDate, fmtDue, icon, tint } from "./ui";

function visibleCases(): Summary[] {
  return S.cases
    .filter((c) => S.homeFilter === "all" || c.library === S.homeFilter)
    .sort((a, b) => a.createdAt - b.createdAt);
}

function stampFor(c: Summary): [string, string] {
  if (!c.online) return ["OFFLINE", "var(--dim)"];
  if (c.total === 0) return ["NO SLOTS", "var(--dim)"];
  if (c.waiting > 0) return [`${c.waiting} WAITING`, "var(--accent)"];
  if (c.out === c.total) return ["ALL OUT", "var(--text)"];
  if (c.out === 0 && c.waiting === 0) return ["PLANNED", "var(--muted)"];
  return ["IN PROGRESS", "var(--accent2)"];
}

/** Splits a name over two lines for the big title. */
function twoLines(name: string): [string, string] {
  const w = name.toUpperCase().split(/\s+/).filter(Boolean);
  if (w.length <= 1) return [w[0] ?? "", ""];
  let best = 1, diff = Infinity;
  for (let i = 1; i < w.length; i++) {
    const d = Math.abs(w.slice(0, i).join(" ").length - w.slice(i).join(" ").length);
    if (d < diff) { diff = d; best = i; }
  }
  return [w.slice(0, best).join(" "), w.slice(best).join(" ")];
}

function attention(): { path: string; title: string; text: string; color: string }[] {
  const out: { path: string; title: string; text: string; color: string }[] = [];
  for (const c of S.cases) {
    const t = c.code || c.name;
    if (!c.online) out.push({ path: c.path, title: t, text: "Project folder not found (drive unplugged?)", color: "var(--dim)" });
    if (c.waiting) out.push({ path: c.path, title: t, text: `${c.waiting} rendered, not sent`, color: "var(--accent)" });
    if (c.newer) out.push({ path: c.path, title: t, text: `${c.newer} newer version${c.newer > 1 ? "s" : ""} since sent`, color: "var(--accent2)" });
    if (c.oneCopy) out.push({ path: c.path, title: t, text: `${c.oneCopy} with only one copy`, color: "var(--warn)" });
    if (c.inbox) out.push({ path: c.path, title: t, text: `${c.inbox} unsorted render${c.inbox > 1 ? "s" : ""} in the inbox`, color: "var(--soft)" });
  }
  return out.slice(0, 9);
}

/** Every project, newest first. One click opens it. */
function projectList(): string {
  if (!S.cases.length) return `<p class="muted small">None yet. Click + New project.</p>`;
  return `<div class="proj-list">${[...S.cases]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((c) => {
      const [stamp, col] = stampFor(c);
      return `<button class="proj" data-act="open-case" data-path="${esc(c.path)}" title="${esc(c.path)}">
        <span class="proj-code k" style="background:linear-gradient(165deg,${tint(c.code || c.name)})">${esc(c.code || c.name.slice(0, 4).toUpperCase())}</span>
        <span class="grow"><b>${esc(c.name || c.code)}</b><br><span class="mono small" style="color:${col}">${esc(stamp)}</span></span>
        <span class="proj-go" aria-hidden="true">→</span></button>`;
    })
    .join("")}</div>`;
}

export function renderHome(): string {
  const list = visibleCases();
  const sel = list.find((c) => c.path === S.homeSel) ?? list[list.length - 1];
  const idx = sel ? list.indexOf(sel) : -1;
  const att = attention();
  const filters = (["all", "client", "gta", "personal"] as const)
    .map((f) => `<button class="seg ${S.homeFilter === f ? "on" : ""}" data-act="home-filter" data-v="${f}">${{ all: "ALL", client: "CLIENTS", gta: "GTA 6", personal: "PERSONAL" }[f]}</button>`)
    .join("");

  const hero = sel ? heroHtml(sel, idx) : emptyHero();
  const strip = list
    .map((c) => {
      const on = sel && c.path === sel.path;
      const date = c.due ? fmtDue(c.due).replace(/ \d{4}$/, "").toUpperCase() : fmtDate(c.createdAt).toUpperCase();
      return `<button class="tl ${on ? "on" : ""}" data-act="home-pick" data-path="${esc(c.path)}" aria-label="Show ${esc(c.name)}">
        <span class="tl-thumb" style="background:linear-gradient(165deg,${tint(c.code || c.name)})"><b>${esc(c.code || c.name.slice(0, 4).toUpperCase())}</b></span>
        <span class="tl-line"><i></i></span>
        <span class="tl-date">${esc(date)}</span></button>`;
    })
    .join("");

  return `<div class="home">
    <div class="watermark" aria-hidden="true">CASE FILES</div>
    <div class="home-top">
      <span class="mono dim">MANGO DELIVERABLES</span>
      <nav class="segs" aria-label="Filter">${filters}</nav>
      <button class="ghost" data-act="refresh">${S.refreshing ? "SCANNING…" : "RESCAN"}</button>
      <button class="btn k home-new" data-act="new-case">+ NEW PROJECT</button>
    </div>
    <div class="home-main">${hero}
      <aside class="attention">
        <h2 class="k">YOUR PROJECTS <span class="count">${S.cases.length}</span></h2>
        ${projectList()}
        <h2 class="k" style="margin-top:26px">NEEDS ATTENTION <span class="count">${att.length}</span></h2>
        ${att.length ? att.map((a) => `<button class="at" data-act="open-case" data-path="${esc(a.path)}"><i style="background:${a.color}"></i><span><b>${esc(a.title)}</b><br><span class="muted">${esc(a.text)}</span></span></button>`).join("") : `<p class="muted small">Nothing waiting. Nice.</p>`}
      </aside>
    </div>
    <div class="timeline"><div class="tl-row">${strip}
      <button class="tl new" data-act="new-case"><span class="tl-thumb">+</span><span class="tl-line"></span><span class="tl-date k">NEW PROJECT</span></button>
    </div></div>
  </div>`;
}

function heroHtml(c: Summary, idx: number): string {
  const [l1, l2] = twoLines(c.name || c.code);
  const [stamp, col] = stampFor(c);
  return `<div class="hero">
      <div class="ghost-no" aria-hidden="true">${String(idx + 1).padStart(2, "0")}</div>
      <h1 class="hero-title">${esc(l1)}${l2 ? "<br>" + esc(l2) : ""}</h1>
      ${c.tag || c.client ? `<div class="tag k">${esc((c.tag || c.client).toUpperCase())}</div>` : ""}
      ${c.description ? `<p class="hero-desc">${esc(c.description)}</p>` : ""}
      <div class="hero-code">${barcode(c.bars, 40)}<div class="mono small row-between muted"><span>${esc((c.client || { client: "CLIENT", gta: "GTA 6", personal: "PERSONAL" }[c.library] || "").toUpperCase())}</span><span>${c.out} OF ${c.total} OUT</span></div></div>
      <div class="row gap">
        <button class="btn-outline k" data-act="open-case" data-path="${esc(c.path)}">OPEN PROJECT</button>
      </div>
    </div>
    <div class="sheet-wrap"><div class="sheet">
      <div class="photo"><div class="photo-img" style="background:linear-gradient(165deg,${tint(c.code || c.name)})"></div>
        <div class="photo-label"><div class="k">LATEST RENDER</div><div class="mono">${c.latestFile ? esc(c.latestFile) + " · " + fmtDate(c.latestAt) : "Nothing rendered yet"}</div></div>
        <span class="clip">${icon.clip}</span></div>
      <div class="sheet-head"><b class="k">DELIVERY REPORT · ${esc((c.client || { client: "CLIENT", gta: "GTA 6", personal: "PERSONAL" }[c.library] || "").toUpperCase())}</b><span class="mono accent2">${esc(c.code)}</span></div>
      <div class="sheet-grid">
        <div>
          <div class="rr"><b>DUE DATE</b><span>${esc(fmtDue(c.due))}</span></div>
          <div class="rr"><b>DELIVERABLES</b><span>${c.total}</span></div>
          <div class="rr"><b>SENT / POSTED</b><span>${c.out}</span></div>
          <div class="rr"><b>WAITING</b><span>${c.waiting}</span></div>
          <div class="rr last"><b>UNSORTED</b><span>${c.inbox}</span></div>
        </div>
        <div class="sheet-stamp"><b class="k muted">STATUS:</b>
          <div class="round-stamp" style="color:${col}"><i></i><span class="stars">★ ★</span><span class="k stamp-label"><span>${esc(stamp)}</span></span></div>
          <div class="sign"><span>Signature</span><span>Date</span></div>
        </div>
      </div>
    </div></div>`;
}

function emptyHero(): string {
  return `<div class="hero">
      <div class="ghost-no" aria-hidden="true">00</div>
      <h1 class="hero-title">NO PROJECTS<br>YET</h1>
      <p class="hero-desc">Pick a project folder. The app finds its Render folder, you list what you owe, and renders pin themselves to their slots as they land.</p>
      <div class="row gap"><button class="btn k" data-act="new-case">+ NEW PROJECT</button></div>
    </div><div class="sheet-wrap"></div>`;
}

export const homeActions: Record<string, (el: HTMLElement) => void> = {
  "home-filter": (el) => { S.homeFilter = el.dataset.v as typeof S.homeFilter; render(); },
  "home-pick": (el) => { S.homeSel = el.dataset.path!; render(); },
  "open-case": (el) => openBoard(el.dataset.path!),
  "new-case": () => startPlan(),
  refresh: async () => {
    if (S.refreshing) return;
    S.refreshing = true;
    render();
    try { await api.refreshAll(); } catch (e) { S.refreshing = false; toast(String(e)); }
  },
};
