// Case file: pinned slot tiles, the detail card, stamps, and the inbox.
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { api, joinPath, type Case, type Kind, type Slot } from "./api";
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
  const stamp = waiting ? `${waiting} WAITING` : slots.length && out === slots.length ? "ALL OUT" : slots.length ? "ON IT" : "NO SLOTS";
  const stampCol = waiting ? "var(--accent)" : "var(--text)";
  const s = sel();

  const tabs = `
    <button class="tabx ${b.tab === "deliverables" ? "on" : ""}" data-act="board-tab" data-v="deliverables"><span class="ico">${icon.box}</span><span class="tab-label">DELIVERABLES</span></button>
    <button class="tabx ${b.tab === "inbox" ? "on" : ""}" data-act="board-tab" data-v="inbox"><span class="ico">${icon.inbox}</span><span class="tab-label">INBOX${c.inbox.length ? ` · ${c.inbox.length}` : ""}</span></button>
    <div class="tabx off" title="Coming in a later step"><span class="ico">${icon.camera}</span><span class="tab-label">SHOOT LOG</span></div>
    <div class="tabx off" title="Coming in a later step"><span class="ico">${icon.drives}</span><span class="tab-label">LOCATIONS</span></div>`;

  return `<div class="board">${appBar("MANGO DELIVERABLES · " + (c.code || c.name).toUpperCase())}
  <header class="board-head">
    <div class="row gap-l center">
      <span class="case-code k">${esc(c.code || "CASE")}</span>
      <div><h1 class="k case-name">${esc(c.name.toUpperCase())}</h1>
        <div class="row gap center" style="margin-top:7px">${c.tag ? `<span class="tag k">${esc(c.tag.toUpperCase())}</span>` : ""}<span class="mono small muted">${esc([c.client, c.due ? "DUE " + fmtDue(c.due) : ""].filter(Boolean).join(" · ").toUpperCase())}</span></div></div>
    </div>
    <div class="offload-strip mono">
      <span class="lead">${c.offload.files.length ? "FROM OFFLOAD" : "OFFLOAD"}</span>
      <span>${c.offload.files.length ? `${c.offload.files.length} FILE${c.offload.files.length > 1 ? "S" : ""} IN DOCUMENTS` : "NOTHING FOUND YET"}</span>
      <span>WATCHING ${esc((c.renderFolder || "RENDER").toUpperCase())}</span>
    </div>
    <div class="row gap-l center push">
      <div style="width:160px">${barcode(bars, 34)}<div class="mono small muted row-between" style="margin-top:5px"><span>${out} / ${slots.length} OUT</span><span>${slots.length ? Math.round((out / slots.length) * 100) : 0}%</span></div></div>
      <div class="case-stamp" style="color:${stampCol}"><i></i><span class="k">${stamp}</span></div>
    </div>
  </header>
  <div class="board-body">
    <nav class="case-nav" aria-label="Case sections">
      <div class="ring" aria-hidden="true"></div>
      ${tabs}
      <div class="nav-foot">
        <div class="row gap center">${icon.flag}<span class="k sent-count">SENT TO<br>${esc((c.client || "CLIENT").toUpperCase())} · ${out}</span></div>
        <button class="link mono" data-act="open-project">OPEN PROJECT FOLDER</button>
        <button class="link mono" data-act="open-render">OPEN RENDER FOLDER</button>
      </div>
    </nav>
    <main class="board-main">${b.tab === "inbox" ? inboxHtml(c) : tilesHtml(c, waiting)}</main>
    <aside class="detail-wrap">${s ? detailHtml(c, s, b.editing) : `<div class="detail-card"><p class="muted">No slots yet. Use + Add slot.</p></div>`}</aside>
  </div></div>`;
}

function tilesHtml(c: Case, waiting: number): string {
  const b = S.board!;
  const vis = c.slots.filter((s) => matchesFilter(s, b.filter));
  const groups = [...new Set(vis.map((s) => s.group || "Deliverables"))];
  const filters = (["all", "video", "reel", "photo", "waiting"] as const)
    .map((f) => `<button class="${b.filter === f ? "on" : ""}" data-act="board-filter" data-v="${f}">${{ all: "ALL", video: "VIDEO", reel: "REELS", photo: "PHOTO", waiting: "WAITING" }[f]}</button>`)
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
            <span class="string"></span><span class="pinhead"></span>
            <span class="no mono">${esc(s.no)}</span>
            ${s.kind === "photo" ? `<span class="cam">${icon.camera}</span>` : ""}
            ${s.newerSinceSent ? `<span class="newer mono">NEW v${s.version}</span>` : ""}
            <span class="tile-body">${art(s.kind, s.file || s.title, 1, planned)}<span class="tile-name mono">${esc(s.title.toUpperCase())}</span></span>
            ${st ? `<span class="tile-stamp k" style="color:${st[1]};transform:rotate(${k % 2 ? -9 : 7}deg)">${st[0]}</span>` : ""}
          </button>`;
        })
        .join("");
      return `<section><div class="group-head"><span class="group-label k">${esc(g.toUpperCase())}</span></div><div class="tiles">${tiles}</div></section>`;
    })
    .join("");
  return `<div class="row gap-l center wrap">
      <div class="k total"><span>Total ══</span><b>${c.slots.length}</b></div>
      <div class="filter-bar">${filters}</div>
      ${waiting ? `<button class="bulk k" data-act="stamp-all">STAMP ${waiting} WAITING AS SENT</button>` : ""}
      <button class="add-slot k" data-act="add-slot">+ ADD SLOT</button>
    </div>
    ${sections || `<p class="muted">Nothing here with this filter.</p>`}`;
}

function inboxHtml(c: Case): string {
  if (!c.inbox.length)
    return `<div class="empty-inbox"><h2 class="k">INBOX EMPTY</h2><p class="muted">Every render in ${esc(c.renderFolder || "the Render folder")} is pinned to a slot.</p></div>`;
  const opts = c.slots.map((s) => `<option value="${esc(s.no)}">${esc(s.no)} · ${esc(s.title)}</option>`).join("");
  return `<h2 class="k inbox-title">UNSORTED RENDERS <span class="muted">· matched no slot</span></h2>
    <div class="inbox-list">${c.inbox
      .map(
        (f, i) => `<div class="inbox-row">
        ${art(f.isDir ? "photo" : /\.(jpe?g|png|tiff?|webp|heic|psd|gif)$/i.test(f.name) ? "photo" : "video", f.name, 0.6)}
        <span class="grow"><b>${esc(f.name)}</b><br><span class="mono small muted">${esc(f.rel)} · ${f.isDir ? f.count + " images" : fmtSize(f.size)} · ${fmtDate(f.modified)}</span></span>
        <select id="inbox-${i}" aria-label="Slot for ${esc(f.name)}">${opts}</select>
        <button class="chip" data-act="pin-inbox" data-i="${i}">PIN TO SLOT</button>
        <button class="chip" data-act="slot-from-inbox" data-i="${i}">NEW SLOT</button>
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
        <label>Name pattern <span class="muted small">* = anything, # = a digit</span><input class="inp mono" data-field="pattern" value="${esc(s.pattern)}"></label>
        <label>Kind<select class="inp" data-field="kind">${(["video", "reel", "photo"] as Kind[]).map((k) => `<option value="${k}" ${s.kind === k ? "selected" : ""}>${k === "reel" ? "Reel (vertical)" : k === "photo" ? "Photo / photo set" : "Video"}</option>`).join("")}</select></label>
        ${s.pinned ? `<div class="small muted">Pinned by hand to ${esc(s.pinned)} <button class="link" data-act="unpin">unpin</button></div>` : ""}
        <div class="row gap"><button class="chip" data-act="edit-toggle">DONE</button><button class="chip danger" data-act="delete-slot">${deleteArmed === s.no ? "TAP AGAIN TO DELETE" : "DELETE SLOT"}</button></div>
      </div>`
    : "";
  return `<div class="clip-tab"></div><div class="detail-card">
    <div class="detail-head"><span class="row gap center grow">${icon.pin}<b class="k">${esc(s.title)}</b></span><span class="k no-box"><span>No.</span><b>${esc(s.no)}</b></span></div>
    <div class="mono small muted file-line">${esc(s.file || s.pattern || "—")}</div>
    <div class="preview">${art(s.kind, s.file || s.title, 2, s.status === "planned")}
      ${st ? `<span class="big-stamp k" style="color:${st[1]}">${st[0]}</span>` : ""}
      ${s.status === "planned" ? `<span class="awaiting k">AWAITING RENDER</span>` : ""}
      ${s.file ? `<button class="reveal" data-act="reveal" aria-label="Show in folder" title="Show in folder"><svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M7 12A5 5 0 107 2a5 5 0 000 10zM10.5 10.5L14 14"/></svg></button>` : ""}
    </div>
    <div class="edit-row"><button class="edit-btn" data-act="edit-toggle"><span class="edit-ico">${icon.pencil}</span><span class="k">${editing ? "CLOSE EDIT" : "EDIT DETAILS"}</span></button></div>
    ${edit}
    <div class="sub-head">${icon.check}<b class="k">SUMMARY</b></div>
    <div class="facts">${facts.map((f) => `<div class="bl"><i class="${f.warn ? "warn" : f.dim ? "dim" : ""}"></i><span>${esc(f.text)}</span></div>`).join("")}</div>
    <div class="dash"></div>
    <div class="row gap">
      <button class="stamp-btn sent k" data-act="stamp-sent" ${s.status === "planned" ? "disabled" : ""}>STAMP SENT</button>
      <button class="stamp-btn posted k" data-act="stamp-posted" ${s.status === "planned" ? "disabled" : ""}>STAMP POSTED</button>
      <button class="undo k" data-act="unstamp">Undo</button>
    </div>
    <div class="label k">FILED ON · TAP TO TICK</div>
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

export const boardActions: Record<string, (el: HTMLElement) => void> = {
  "go-home": () => { S.screen = "home"; S.board = null; S.plan = null; render(); },
  "board-tab": (el) => { S.board!.tab = el.dataset.v as "deliverables" | "inbox"; render(); },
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
    toast(`${list.length} STAMPED SENT`);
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
    toast("SLOT DELETED");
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
    toast(`PINNED TO ${s.title.toUpperCase()}`);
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
    toast("NEW SLOT MADE");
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

