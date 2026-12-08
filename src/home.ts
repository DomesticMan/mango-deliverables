// Home: pick a case on the timeline, see its report, see what needs attention.
import { api, type Summary } from "./api";
import { openBoard } from "./board";
import { startPlan } from "./plan";
import { S, render, toast } from "./state";
import { barcode, esc, fmtDate, fmtDue, icon, tint } from "./ui";

function visibleCases(): Summary[] {
  return S.cases
    .sort((a, b) => a.createdAt - b.createdAt);
}

function stampFor(c: Summary): [string, string] {
  if (!c.online) return ["OFFLINE", "var(--dim)"];
  if (c.total === 0) return ["NOTHING YET", "var(--dim)"];
  if (c.waiting > 0) return [`${c.waiting} TO SEND`, "var(--accent)"];
  if (c.out === c.total) return ["ALL SENT", "var(--text)"];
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

type Need = { text: string; color: string };
/** What needs doing, grouped by project. */
function attention(): { path: string; title: string; items: Need[] }[] {
  const out: { path: string; title: string; items: Need[] }[] = [];
  for (const c of S.cases) {
    const items: Need[] = [];
    if (!c.online) items.push({ text: "Folder not found (drive unplugged?)", color: "var(--dim)" });
    if (c.waiting) items.push({ text: `${c.waiting} ready to send`, color: "var(--accent)" });
    if (c.newer) items.push({ text: `${c.newer} newer version${c.newer > 1 ? "s" : ""} since sent`, color: "var(--accent2)" });
    if (c.oneCopy) items.push({ text: `${c.oneCopy} not backed up`, color: "var(--warn)" });
    if (c.inbox) items.push({ text: `${c.inbox} new render${c.inbox > 1 ? "s" : ""} to sort`, color: "var(--soft)" });
    if (items.length) out.push({ path: c.path, title: c.name || c.code, items });
  }
  return out.slice(0, 6);
}

/** Every project, newest first. One click opens it. */
function projectList(selPath?: string): string {
  if (!S.cases.length) return `<p class="muted small">None yet. Click + New project.</p>`;
  return `<div class="proj-list">${[...S.cases]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((c) => {
      const [stamp, col] = stampFor(c);
      return `<button class="proj ${c.path === selPath ? "on" : ""}" data-act="home-pick" data-path="${esc(c.path)}" title="${esc(c.path)}">
        <span class="proj-code k" style="background:linear-gradient(165deg,${tint(c.code || c.name)})">${esc(c.code || c.name.slice(0, 4).toUpperCase())}</span>
        <span class="grow"><b>${esc(c.name || c.code)}</b><br><span class="mono small" style="color:${col}">${esc(stamp)}</span>${c.due ? `<span class="mono small dim"> · DUE ${esc(fmtDue(c.due).replace(/ \d{4}$/, "").toUpperCase())}</span>` : ""}</span>
        <span class="proj-go" aria-hidden="true">→</span></button>`;
    })
    .join("")}</div>`;
}

export function renderHome(): string {
  const list = visibleCases();
  const sel = list.find((c) => c.path === S.homeSel) ?? list[list.length - 1];
  const att = attention();

  const hero = sel ? heroHtml(sel) : emptyHero();

  return `<div class="home">
    <div class="home-top">
      <span class="mono dim">MANGO DELIVERABLES</span>
      <button class="ghost" style="margin-left:auto" data-act="refresh">${S.refreshing ? "CHECKING…" : "CHECK FOR NEW RENDERS"}</button>
      <button class="btn k home-new" data-act="new-case">+ NEW PROJECT</button>
    </div>
    <div class="home-main">${hero}
      <aside class="attention">
        <h2 class="k">YOUR PROJECTS <span class="count">${S.cases.length}</span></h2>
        ${projectList(sel?.path)}
        <h2 class="k" style="margin-top:26px">NEEDS YOU <span class="count">${att.reduce((n, a) => n + a.items.length, 0)}</span></h2>
        ${att.length ? att.map((a) => `<button class="at" data-act="open-case" data-path="${esc(a.path)}"><b>${esc(a.title)}</b>${a.items.map((n) => `<span class="need"><i style="background:${n.color}"></i>${esc(n.text)}</span>`).join("")}</button>`).join("") : `<p class="muted small">Nothing waiting. Nice.</p>`}
      </aside>
    </div>
  </div>`;
}

function heroHtml(c: Summary): string {
  const [l1, l2] = twoLines(c.name || c.code);
  const [stamp, col] = stampFor(c);
  return `<div class="hero">
      <h1 class="hero-title">${esc(l1)}${l2 ? "<br>" + esc(l2) : ""}</h1>
      ${c.tag || c.client ? `<div class="tag k">${esc((c.tag || c.client).toUpperCase())}</div>` : ""}
      ${c.description ? `<p class="hero-desc">${esc(c.description)}</p>` : ""}
      <div class="hero-code">${barcode(c.bars, 10)}<div class="mono small row-between muted"><span>${esc((c.client || { client: "CLIENT", gta: "GTA 6", personal: "PERSONAL" }[c.library] || "").toUpperCase())}</span><span>${c.out} OF ${c.total} SENT</span></div></div>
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
          <div class="rr"><b>RENDERS</b><span>${c.total}</span></div>
          <div class="rr"><b>SENT / POSTED</b><span>${c.out}</span></div>
          <div class="rr"><b>READY TO SEND</b><span>${c.waiting}</span></div>
          <div class="rr last"><b>NEW, NOT SORTED</b><span>${c.inbox}</span></div>
        </div>
        <div class="sheet-stamp"><b class="k muted">STATUS:</b>
          <div class="round-stamp" style="color:${col}"><i></i><span class="stars">★ ★</span><span class="k stamp-label"><span>${esc(stamp)}</span></span></div>
        </div>
      </div>
    </div></div>`;
}

function emptyHero(): string {
  return `<div class="hero">
      <div class="ghost-no" aria-hidden="true">00</div>
      <h1 class="hero-title">NO PROJECTS<br>YET</h1>
      <p class="hero-desc">Pick a project folder. The app finds its Render folder and lists your renders as they land.</p>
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
