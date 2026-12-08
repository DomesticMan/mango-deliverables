// Case file: pinned slot tiles, the detail card, stamps, and the inbox.
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { api, joinPath, type Case, type Kind, type MediaFolder, type Slot } from "./api";
import { S, render, samePath, toast } from "./state";
import { LOCATIONS, STAMP, appBar, art, barcode, esc, fmtDate, fmtDue, fmtSize, icon, slotFacts, statusLetter } from "./ui";

const HOW = ["Drive link", "Frame.io", "WeTransfer", "USB / drive"];
const WHERE = ["YouTube", "Instagram", "TikTok", "Facebook"];

export async function openBoard(path: string) {
  try {
    const c = await api.loadCase(path);
    const first = c.slots.find((s) => s.status === "rendered") ?? c.slots[0];
    S.board = { path, case: c, sel: first?.no ?? "", filter: "all", tab: "deliverables", editing: false };
    S.screen = "board";
    render();
  } catch (e) {
    toast(String(e));
  }
}

/** A newer copy of the open case arrived from the watcher. */
export function caseArrived(path: string, c: Case) {
  const b = S.board;
  if (!b || !samePath(b.path, path)) return;
  if (saveTimer) return; // our own save is about to land; it re-applies the scan anyway
  b.case = c;
  if (!c.slots.some((s) => s.no === b.sel)) b.sel = c.slots[0]?.no ?? "";
  // Don't redraw under the cursor while typing.
  const a = document.activeElement;
  if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT")) return;
  render();
}

let saveTimer = 0;
function save() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    const b = S.board;
    saveTimer = 0;
    if (!b) return;
    try {
      const saved = await api.saveCase(b.path, b.case);
      if (S.board && samePath(S.board.path, b.path)) S.board.case = saved;
      const list = await api.listCases();
      S.cases = list;
    } catch (e) {
      toast("Couldn't save: " + String(e));
    }
  }, 300);
}

function sel(): Slot | undefined {
  const b = S.board!;
  return b.case.slots.find((s) => s.no === b.sel);
}

function change(fn: (s: Slot) => void, msg?: string) {
  const s = sel();
  if (!s) return;
  fn(s);
  save();
  if (msg) toast(msg);
  else render();
}

function matchesFilter(s: Slot, f: string) {
  if (f === "all") return true;
  if (f === "waiting") return s.status === "rendered";
  return s.kind === f;
}

export function renderBoard(): string {
  const b = S.board!;
  const c = b.case;
  const slots = c.slots;
  const out = slots.filter((s) => s.status === "sent" || s.status === "posted").length;
  const waiting = slots.filter((s) => s.status === "rendered").length;
  const bars = slots.map((s) => statusLetter(s.status)).join("");
  const stamp = waiting ? `${waiting} TO SEND` : slots.length && out === slots.length ? "ALL SENT" : slots.length ? "ON IT" : "EMPTY";
  const stampCol = waiting ? "var(--accent)" : "var(--text)";
  const s = sel();

  const tabs = `
    <button class="tabx ${b.tab === "deliverables" ? "on" : ""}" data-act="board-tab" data-v="deliverables"><span class="ico">${icon.box}</span><span class="tab-label">DELIVERABLES</span></button>
    <button class="tabx ${b.tab === "inbox" ? "on" : ""}" data-act="board-tab" data-v="inbox"><span class="ico">${icon.inbox}</span><span class="tab-label">NEW RENDERS${c.inbox.length ? ` · ${c.inbox.length}` : ""}</span></button>
    <button class="tabx ${b.tab === "media" ? "on" : ""}" data-act="board-tab" data-v="media"><span class="ico">${icon.camera}</span><span class="tab-label">MEDIA</span></button>`;

  return `<div class="board">${appBar("MANGO DELIVERABLES · " + (c.code || c.name).toUpperCase())}
  <header class="board-head">
    <div class="row gap-l center">
      ${c.code ? `<span class="case-code k">${esc(c.code)}</span>` : ""}
      <div><h1 class="k case-name">${esc(c.name.toUpperCase())}</h1>
        <div class="row gap center" style="margin-top:7px">${c.tag ? `<span class="tag k">${esc(c.tag.toUpperCase())}</span>` : ""}<span class="mono small muted">${esc([c.client, c.due ? "DUE " + fmtDue(c.due) : ""].filter(Boolean).join(" · ").toUpperCase())}</span></div></div>
    </div>
    <div class="offload-strip mono">
      <span class="lead">OFFLOAD</span>
      <span>${c.offload.files.length ? `${c.offload.files.length} FILE${c.offload.files.length > 1 ? "S" : ""} FOUND` : "NOT FOUND YET"}</span>
      <span>RENDERS FROM ${esc((c.renderFolder || "RENDER").toUpperCase())}</span>
    </div>
    <div class="row gap-l center push">
      <div style="width:160px">${barcode(bars, 10)}<div class="mono small muted row-between" style="margin-top:5px"><span>${out} OF ${slots.length} SENT</span><span>${slots.length ? Math.round((out / slots.length) * 100) : 0}%</span></div></div>
      <div class="case-stamp" style="color:${stampCol}"><i></i><span class="k">${stamp}</span></div>
    </div>
  </header>
  <div class="board-body">
    <nav class="case-nav" aria-label="Case sections">
      ${tabs}
      <div class="nav-foot">
        <div class="row gap center">${icon.flag}<span class="k sent-count">SENT TO<br>${esc((c.client || "CLIENT").toUpperCase())} · ${out}</span></div>
        <button class="nav-btn k" data-act="open-project">OPEN PROJECT FOLDER</button>
        <button class="nav-btn k" data-act="open-render">OPEN RENDER FOLDER</button>
      </div>
    </nav>
    <main class="board-main">${b.tab === "inbox" ? inboxHtml(c) : b.tab === "media" ? mediaHtml(c) : tilesHtml(c, waiting)}</main>
    <aside class="detail-wrap">${s ? detailHtml(c, s, b.editing) : `<div class="detail-card"><p class="muted">Nothing to deliver yet. Use + Add deliverable.</p></div>`}</aside>
  </div></div>`;
}

function tilesHtml(c: Case, waiting: number): string {
  const b = S.board!;
  const vis = c.slots.filter((s) => matchesFilter(s, b.filter));
  const groups = [...new Set(vis.map((s) => s.group || "Deliverables"))];
  const filters = (["all", "video", "reel", "photo", "waiting"] as const)
    .map((f) => `<button class="${b.filter === f ? "on" : ""}" data-act="board-filter" data-v="${f}">${{ all: "ALL", video: "VIDEO", reel: "REELS", photo: "PHOTO", waiting: "TO SEND" }[f]}</button>`)
    .join("");
  let k = 0;
  const sections = groups
    .map((g) => {
      const tiles = vis
        .filter((s) => (s.group || "Deliverables") === g)
        .map((s) => {
          k++;
          const st = STAMP[s.status];
          const on = s.no === b.sel;
          const planned = s.status === "planned";
          return `<button class="tile ${planned ? "planned" : ""} ${on ? "sel" : ""}" data-act="pick-slot" data-no="${esc(s.no)}" aria-label="${esc(s.title)}">
            <span class="no mono">${esc(s.no)}</span>
            ${s.kind === "photo" ? `<span class="cam">${icon.camera}</span>` : ""}
            ${s.newerSinceSent ? `<span class="newer mono">NEW v${s.version}</span>` : ""}
            <span class="tile-body">${art(s.kind, s.file || s.title, 1, planned)}</span><span class="tile-foot"><span class="tile-name k">${esc(s.title)}</span><span class="tile-sub mono">${planned ? "NOT RENDERED" : s.status === "rendered" ? "READY TO SEND" : s.kind === "photo" && s.count > 1 ? s.count + " PHOTOS" : "v" + (s.version || 1)}</span></span>
            ${st ? `<span class="tile-stamp k" style="color:${st[1]};transform:rotate(${k % 2 ? -6 : 5}deg)">${st[0]}</span>` : ""}
          </button>`;
        })
        .join("");
      const n = vis.filter((s) => (s.group || "Deliverables") === g);
      const sent = n.filter((s) => s.status === "sent" || s.status === "posted").length;
      return `<section><div class="group-head"><span class="group-label k">${esc(g.toUpperCase())}</span><span class="group-count mono">${sent} OF ${n.length} SENT</span></div><div class="tiles">${tiles}</div></section>`;
    })
    .join("");
  return `<div class="row gap-l center wrap">
      <div class="filter-bar">${filters}</div>
      ${waiting ? `<button class="bulk k" data-act="stamp-all">MARK ${waiting} AS SENT</button>` : ""}
      <button class="add-slot k" data-act="add-slot">+ ADD DELIVERABLE</button>
    </div>
    ${sections || `<p class="muted">Nothing here with this filter.</p>`}`;
}

function inboxHtml(c: Case): string {
  if (!c.inbox.length)
    return `<div class="empty-inbox"><h2 class="k">ALL SORTED</h2><p class="muted">Every render in ${esc(c.renderFolder || "the Render folder")} is on a deliverable.</p></div>`;
  const opts = c.slots.map((s) => `<option value="${esc(s.no)}">${esc(s.no)} · ${esc(s.title)}</option>`).join("");
  return `<h2 class="k inbox-title">NEW RENDERS <span class="muted">· pick which deliverable each one is</span></h2>
    <div class="inbox-list">${c.inbox
      .map(
        (f, i) => `<div class="inbox-row">
        ${art(f.isDir ? "photo" : /\.(jpe?g|png|tiff?|webp|heic|psd|gif)$/i.test(f.name) ? "photo" : "video", f.name, 0.6)}
        <span class="grow"><b>${esc(f.name)}</b><br><span class="mono small muted">${esc(f.rel)} · ${f.isDir ? f.count + " images" : fmtSize(f.size)} · ${fmtDate(f.modified)}</span></span>
        <select id="inbox-${i}" aria-label="Slot for ${esc(f.name)}">${opts}</select>
        <button class="chip" data-act="pin-inbox" data-i="${i}">PUT HERE</button>
        <button class="chip" data-act="slot-from-inbox" data-i="${i}">NEW DELIVERABLE</button>
      </div>`,
      )
      .join("")}</div>`;
}

function detailHtml(c: Case, s: Slot, editing: boolean): string {
  const st = STAMP[s.status];
  const facts = slotFacts(s, c.client);
  const locs = LOCATIONS.map(([k, n]) => `<button class="lc" data-act="toggle-loc" data-v="${k}"><span class="box ${s.filedOn.includes(k) ? "on" : ""}">✓</span>${n}</button>`).join("");
  const how = HOW.map((h) => `<button class="chip ${s.sent.how === h ? "on" : ""}" data-act="sent-how" data-v="${h}">${h}</button>`).join("");
  const where = WHERE.map((w) => `<button class="chip ${s.posted.where.includes(w) ? "on" : ""}" data-act="posted-where" data-v="${w}">${w}</button>`).join("");
  const edit = editing
    ? `<div class="edit-box">
        <label>Title<input class="inp" data-field="title" value="${esc(s.title)}"></label>
        <label>Group<input class="inp" data-field="group" value="${esc(s.group)}"></label>
        <label>Matches files named <span class="muted small">* = anything, # = a digit</span><input class="inp mono" data-field="pattern" value="${esc(s.pattern)}"></label>
        <label>Kind<select class="inp" data-field="kind">${(["video", "reel", "photo"] as Kind[]).map((k) => `<option value="${k}" ${s.kind === k ? "selected" : ""}>${k === "reel" ? "Reel (vertical)" : k === "photo" ? "Photo / photo set" : "Video"}</option>`).join("")}</select></label>
        ${s.pinned ? `<div class="small muted">Pinned by hand to ${esc(s.pinned)} <button class="link" data-act="unpin">unpin</button></div>` : ""}
        <div class="row gap"><button class="chip" data-act="edit-toggle">DONE</button><button class="chip danger" data-act="delete-slot">${deleteArmed === s.no ? "TAP AGAIN TO DELETE" : "DELETE"}</button></div>
      </div>`
    : "";
  return `<div class="detail-card">
    <div class="detail-head"><span class="row gap center grow"><span class="no-chip mono">${esc(s.no)}</span><b class="k">${esc(s.title)}</b></span><button class="edit-link k" data-act="edit-toggle">${icon.pencil}${editing ? "DONE" : "EDIT"}</button></div>
    <div class="mono small muted file-line">${esc(s.file || "Not rendered yet")}</div>
    <div class="preview">${art(s.kind, s.file || s.title, 2, s.status === "planned")}
      ${st ? `<span class="big-stamp k" style="color:${st[1]}">${st[0]}</span>` : ""}
      ${s.status === "planned" ? `<span class="awaiting k">NOT RENDERED YET</span>` : ""}
      ${s.file ? `<button class="reveal k" data-act="reveal">SHOW IN FOLDER</button>` : ""}
    </div>
    ${edit}
    <div class="facts">${facts.map((f) => `<div class="bl"><i class="${f.warn ? "warn" : f.dim ? "dim" : ""}"></i><span>${esc(f.text)}</span></div>`).join("")}</div>
    <div class="row gap stamp-row">
      <button class="stamp-btn sent k" data-act="stamp-sent" ${s.status === "planned" ? "disabled" : ""}>MARK SENT</button>
      <button class="stamp-btn posted k" data-act="stamp-posted" ${s.status === "planned" ? "disabled" : ""}>MARK POSTED</button>
      <button class="undo k" data-act="unstamp">Undo</button>
    </div>
    <div class="label k">BACKED UP ON</div>
    <div class="locs">${locs}</div>
    <div class="label k">SENT HOW</div>
    <div class="chips">${how}</div>
    <input class="inp mono" data-field="link" value="${esc(s.sent.link)}" placeholder="Paste the link you sent" aria-label="Link sent">
    <div class="label k">POSTED ON</div>
    <div class="chips">${where}</div>
    <div class="label k">NOTES</div>
    <textarea class="inp" rows="2" data-field="notes" placeholder="Client feedback, music licence…">${esc(s.notes)}</textarea>
    ${s.history.length ? `<div class="label k">OLDER VERSIONS</div><div class="mono small muted">${s.history.slice(-4).map(esc).join("<br>")}</div>` : ""}
  </div>`;
}

let deleteArmed = "";

/** The project's media folders, read when the Media tab opens. */
let media: MediaFolder[] | null = null;
let mediaFor = "";
async function loadMedia() {
  const b = S.board;
  if (!b) return;
  if (mediaFor === b.path && media) return;
  mediaFor = b.path;
  media = null;
  try { media = await api.listMedia(b.path); } catch { media = []; }
  render();
}

function mediaHtml(c: Case): string {
  if (mediaFor !== S.board!.path || !media) return `<p class="muted">Reading the media folder…</p>`;
  if (!media.length) return `<div class="empty-inbox"><h2 class="k">NO MEDIA FOUND</h2><p class="muted">Nothing in a folder with "Media" in its name.</p></div>`;
  const total = media.reduce((a, m) => a + m.files, 0);
  const size = media.reduce((a, m) => a + m.size, 0);
  const o = c.offload;
  return `<div class="row gap-l center wrap"><h2 class="k inbox-title">MEDIA <span class="muted">· ${total} files · ${fmtSize(size)}</span></h2>
      <button class="media-open k push" data-act="open-media" data-rel="${esc(media[0].rel.split(/[\\/]/)[0])}">OPEN IN MANGO EXPLORER</button></div>
    ${o.files.length ? `<div class="offload-box mono"><b class="k">FROM OFFLOAD</b>${[o.shoot && "SHOOT " + o.shoot, o.footage && "FOOTAGE " + o.footage, o.cameras && "CAMERAS " + o.cameras].filter(Boolean).map((x) => `<span>${esc(String(x).toUpperCase())}</span>`).join("") || `<span>${o.files.length} OFFLOAD FILE${o.files.length > 1 ? "S" : ""} IN DOCUMENTS</span>`}</div>` : ""}
    <div class="inbox-list">${media
      .map((m) => `<div class="inbox-row media-row">
        <span class="media-ico">${m.kinds.includes("photo") && !m.kinds.includes("video") ? icon.camera : icon.box}</span>
        <span class="grow"><b>${esc(m.name)}</b><br><span class="mono small muted">${esc(m.rel)}</span></span>
        <span class="mono small muted">${m.files} FILES</span>
        <span class="mono small muted" style="width:80px;text-align:right">${fmtSize(m.size)}</span>
        <span class="mono small muted" style="width:70px;text-align:right">${fmtDate(m.modified).toUpperCase()}</span>
        <button class="open-chip k" data-act="open-media" data-rel="${esc(m.rel)}">OPEN</button>
      </div>`)
      .join("")}</div>`;
}

export const boardActions: Record<string, (el: HTMLElement) => void> = {
  "go-home": () => { S.screen = "home"; S.board = null; S.plan = null; render(); },
  "board-tab": (el) => { S.board!.tab = el.dataset.v as "deliverables" | "inbox" | "media"; render(); if (S.board!.tab === "media") loadMedia(); },
  "open-media": (el) => {
    const b = S.board!;
    const f = media?.find((m) => m.rel === el.dataset.rel);
    if (f) api.openInExplorer(joinPath(b.path, f.rel)).catch((e) => toast(String(e)));
  },
  "board-filter": (el) => { S.board!.filter = el.dataset.v as never; render(); },
  "pick-slot": (el) => { S.board!.sel = el.dataset.no!; S.board!.editing = false; deleteArmed = ""; render(); },
  "stamp-sent": () =>
    change((s) => {
      s.status = "sent";
      s.sent.at = Date.now();
      s.sent.version = s.version;
      if (!s.sent.how) s.sent.how = "Drive link";
      if (s.sent.how === "Drive link" && !s.filedOn.includes("gdrive")) s.filedOn.push("gdrive");
      s.newerSinceSent = false;
    }, `${sel()?.title.toUpperCase()} · SENT`),
  "stamp-posted": () =>
    change((s) => {
      s.status = "posted";
      s.posted.at = Date.now();
      if (!s.sent.at) { s.sent.at = Date.now(); s.sent.version = s.version; }
    }, `${sel()?.title.toUpperCase()} · POSTED`),
  unstamp: () => change((s) => { s.status = s.file ? "rendered" : "planned"; s.newerSinceSent = false; }),
  "stamp-all": () => {
    const b = S.board!;
    const list = b.case.slots.filter((s) => s.status === "rendered");
    for (const s of list) {
      s.status = "sent";
      s.sent.at = Date.now();
      s.sent.version = s.version;
      if (!s.sent.how) s.sent.how = "Drive link";
      if (s.sent.how === "Drive link" && !s.filedOn.includes("gdrive")) s.filedOn.push("gdrive");
    }
    save();
    toast(`${list.length} MARKED SENT`);
  },
  "toggle-loc": (el) => change((s) => {
    const k = el.dataset.v!;
    s.filedOn = s.filedOn.includes(k) ? s.filedOn.filter((x) => x !== k) : [...s.filedOn, k];
  }),
  "sent-how": (el) => change((s) => { s.sent.how = s.sent.how === el.dataset.v ? "" : el.dataset.v!; }),
  "posted-where": (el) => change((s) => {
    const w = el.dataset.v!;
    s.posted.where = s.posted.where.includes(w) ? s.posted.where.filter((x) => x !== w) : [...s.posted.where, w];
  }),
  "edit-toggle": () => { S.board!.editing = !S.board!.editing; deleteArmed = ""; render(); },
  unpin: () => change((s) => { s.pinned = ""; }),
  "delete-slot": () => {
    const b = S.board!;
    if (deleteArmed !== b.sel) { deleteArmed = b.sel; render(); return; }
    b.case.slots = b.case.slots.filter((s) => s.no !== b.sel);
    b.sel = b.case.slots[0]?.no ?? "";
    b.editing = false;
    deleteArmed = "";
    save();
    toast("DELIVERABLE DELETED");
  },
  "add-slot": () => {
    const b = S.board!;
    const cur = sel();
    const next = String(Math.max(0, ...b.case.slots.map((s) => parseInt(s.no, 10) || 0)) + 1).padStart(2, "0");
    b.case.slots.push(newSlot(next, cur?.group || "Deliverables", cur?.kind || "video", "New slot", ""));
    b.sel = next;
    b.editing = true;
    b.tab = "deliverables";
    save();
    render();
  },
  "pin-inbox": (el) => {
    const b = S.board!;
    const f = b.case.inbox[Number(el.dataset.i)];
    const no = (document.getElementById(`inbox-${el.dataset.i}`) as HTMLSelectElement | null)?.value;
    const s = b.case.slots.find((x) => x.no === no);
    if (!f || !s) return;
    s.pinned = f.rel;
    b.sel = s.no;
    save();
    toast(`PUT ON ${s.title.toUpperCase()}`);
  },
  "slot-from-inbox": (el) => {
    const b = S.board!;
    const f = b.case.inbox[Number(el.dataset.i)];
    if (!f) return;
    const stem = f.isDir ? f.name : f.name.replace(/\.[^.]+$/, "");
    const base = stem.replace(/[_\-. ]v\d+$/i, "");
    const isImg = f.isDir || /\.(jpe?g|png|tiff?|webp|heic|psd|gif)$/i.test(f.name);
    const next = String(Math.max(0, ...b.case.slots.map((s) => parseInt(s.no, 10) || 0)) + 1).padStart(2, "0");
    b.case.slots.push(newSlot(next, isImg ? "Stills" : "Extras", isImg ? "photo" : "video", base.replace(/[_]+/g, " "), base + "*"));
    b.sel = next;
    b.tab = "deliverables";
    save();
    toast("NEW DELIVERABLE MADE");
  },
  reveal: async () => {
    const b = S.board!;
    const s = sel();
    if (!s?.file) return;
    try { await revealItemInDir(joinPath(b.path, b.case.renderFolder, s.file)); } catch (e) { toast(String(e)); }
  },
  "open-project": () => api.openFolder(S.board!.path).catch((e) => toast(String(e))),
  "open-render": () => api.openFolder(joinPath(S.board!.path, S.board!.case.renderFolder)).catch((e) => toast(String(e))),
};

/** Text fields in the detail card (saved when you leave the field). */
export function boardField(field: string, value: string) {
  change((s) => {
    if (field === "link") s.sent.link = value;
    else if (field === "notes") s.notes = value;
    else if (field === "title") s.title = value;
    else if (field === "group") s.group = value;
    else if (field === "pattern") { s.pattern = value; s.pinned = ""; }
    else if (field === "kind") s.kind = value as Kind;
  });
}

function newSlot(no: string, group: string, kind: Kind, title: string, pattern: string): Slot {
  return {
    no, group, kind, title, pattern, pinned: "", file: "", version: 0, size: 0, renderedAt: 0, count: 0,
    status: "planned", sent: { how: "", link: "", at: 0, version: 0 }, posted: { where: [], at: 0 },
    filedOn: [], notes: "", history: [], newerSinceSent: false,
  };
}

