// Open a case: pick the folder, fill in the details, plan the slots, pin it.
import { open } from "@tauri-apps/plugin-dialog";
import { api, type Kind, type SlotRow } from "./api";
import { openBoard } from "./board";
import { S, render, toast } from "./state";
import { appBar, art, esc, icon } from "./ui";

type Row = SlotRow;

const TEMPLATES: Record<string, { library: "client" | "gta" | "personal"; rows: (code: string) => Row[] }> = {
  "CLIENT EVENT": {
    library: "client",
    rows: (c) => [
      { group: "Main edit", title: "Hero edit", kind: "video", pattern: `${c}_Hero*`, count: 1 },
      { group: "Main edit", title: "Cutdown", kind: "video", pattern: `${c}_Cutdown*`, count: 1 },
      { group: "Reels 9x16", title: "Reel", kind: "reel", pattern: `${c}_Reel##*`, count: 6 },
      { group: "Stills", title: "Photo sets", kind: "photo", pattern: `*Stills*`, count: 1 },
    ],
  },
  "YOUTUBE VIDEO": {
    library: "personal",
    rows: (c) => [
      { group: "Main edit", title: "YouTube edit", kind: "video", pattern: `${c}_Final*`, count: 1 },
      { group: "Main edit", title: "Thumbnail", kind: "photo", pattern: `${c}_Thumb*`, count: 1 },
      { group: "Shorts 9x16", title: "Short", kind: "reel", pattern: `${c}_Short##*`, count: 3 },
    ],
  },
  "GTA CAR SHOOT": {
    library: "gta",
    rows: (c) => [
      { group: "Photos", title: "Instagram set", kind: "photo", pattern: `${c}_IG*`, count: 1 },
      { group: "Photos", title: "Wallpaper", kind: "photo", pattern: `${c}_Wallpaper*`, count: 1 },
      { group: "Photos", title: "YouTube thumb", kind: "photo", pattern: `${c}_Thumb*`, count: 1 },
      { group: "Video", title: "Reel", kind: "reel", pattern: `${c}_Reel*`, count: 1 },
    ],
  },
  BLANK: { library: "personal", rows: () => [{ group: "Deliverables", title: "Deliverable", kind: "video", pattern: "", count: 1 }] },
};

/** "+ New project": straight to the folder picker, so it's one click to get going. */
export function startPlan() {
  S.board = null;
  S.plan = {
    info: null, busy: false, error: "", code: "", name: "", library: "client", client: "", tag: "", due: "",
    description: "", renderFolder: "", template: "CLIENT EVENT", rows: TEMPLATES["CLIENT EVENT"].rows("CODE"),
  };
  S.screen = "plan";
  render();
  void pickFolder();
}

async function pickFolder() {
  const p = S.plan;
  if (!p) return;
  const chosen = await open({ directory: true, multiple: false, title: "Choose the project folder" });
  if (!chosen || Array.isArray(chosen) || S.plan !== p) return;
  p.busy = true; p.error = ""; render();
  try {
    const info = await api.detectProject(chosen);
    if (info.hasCase) {
      // Already set up: just open it instead of asking again.
      await api.addExisting(info.path);
      S.cases = await api.listCases();
      S.plan = null;
      await openBoard(info.path);
      toast("ALREADY A PROJECT · OPENED IT");
      return;
    }
    const oldCode = p.code || "CODE";
    p.info = info;
    p.code = info.code || p.code;
    p.name = info.name || info.folderName || p.name;
    p.renderFolder = info.renderFolder;
    if (p.code) rebuildRows(oldCode, p.code);
  } catch (e) {
    p.error = String(e);
  }
  p.busy = false;
  render();
}

function total(): number {
  return S.plan!.rows.reduce((a, r) => a + (r.count || 0), 0);
}

export function renderPlan(): string {
  const p = S.plan!;
  const i = p.info;
  const step = !i ? 1 : 3;
  const tab = (n: number, label: string, done: boolean) =>
    `<div class="tabx ${step === n ? "on" : ""} ${!done && step < n ? "off" : ""}"><span class="mono small step-no">0${n}</span><span class="tab-label">${label}${done ? " ✓" : ""}</span></div>`;

  const folderBlock = i
    ? `<div class="folder-card">${icon.folder}<span class="grow"><b>${esc(i.folderName)}</b><br><span class="mono small muted">${esc(i.path)}</span></span><button class="link mono" data-act="pick-folder">CHANGE</button></div>
       <div class="folder-chips mono">${i.folders.map((f) => `<span class="${f === p.renderFolder ? "on" : ""}">${esc(f.toUpperCase())}${f === p.renderFolder ? " · WATCHING" : ""}</span>`).join("")}</div>
       ${!p.renderFolder ? `<p class="warn small">No folder with "Render" in its name. Type the folder renders go to:</p><input class="inp mono" data-pfield="renderFolder" placeholder="e.g. 06 - Render">` : `<p class="small muted">${i.renderCount} render${i.renderCount === 1 ? "" : "s"} already in ${esc(p.renderFolder)}. They'll pin to slots straight away.</p>`}
       ${i.hasCase ? `<div class="notice"><b>This folder already has a case file.</b><button class="btn k" data-act="add-existing">OPEN IT</button></div>` : ""}`
    : `<button class="drop-zone" data-act="pick-folder">${icon.folder}<span><b class="k">CHOOSE THE PROJECT FOLDER</b><br><span class="muted small">The folder with your edit, media and Render folders in it.</span><br><span class="muted small">e.g. G:\\WD26 - World Drift Day 2026</span></span></button>`;

  const lib = (["client", "gta", "personal"] as const)
    .map((l) => `<button class="seg ${p.library === l ? "on" : ""}" data-act="plan-lib" data-v="${l}">${{ client: "CLIENT", gta: "GTA 6", personal: "PERSONAL" }[l]}</button>`)
    .join("");

  const details = i
    ? `<section><h2 class="h">DETAILS <span>FILL WHAT YOU KNOW</span></h2>
      <div class="form-grid">
        <label>Code<input class="inp mono" data-pfield="code" value="${esc(p.code)}" placeholder="WD26"></label>
        <label class="span2">Name<input class="inp" data-pfield="name" value="${esc(p.name)}" placeholder="World Drift Day 2026"></label>
        <label>Client<input class="inp" data-pfield="client" value="${esc(p.client)}" placeholder="Monster Energy"></label>
        <label>Tag line<input class="inp" data-pfield="tag" value="${esc(p.tag)}" placeholder="11 Oct · Winton skid pad"></label>
        <label>Due<input class="inp mono" type="date" data-pfield="due" value="${esc(p.due)}"></label>
        <label class="span3">Short description<input class="inp" data-pfield="description" value="${esc(p.description)}" placeholder="What this job is, in a line or two"></label>
      </div>
      <div class="segs" style="margin-top:10px">${lib}</div>
    </section>
    <section><h2 class="h">FOUND IN OFFLOAD <span>${i.offloadFiles.length ? "READ COMES IN A LATER STEP" : ""}</span></h2>
      ${i.offloadFiles.length
        ? `<div class="of-list">${i.offloadFiles.slice(0, 6).map((f) => `<div class="of"><i></i><span class="mono small">${esc(f)}</span></div>`).join("")}${i.offloadFiles.length > 6 ? `<div class="of"><i class="dim"></i><span class="muted small">+ ${i.offloadFiles.length - 6} more</span></div>` : ""}</div>`
        : `<p class="muted small">Nothing in ${esc(i.documentsFolder || "a Documents folder")} yet.</p>`}
    </section>`
    : "";

  const templates = Object.keys(TEMPLATES).map((t) => `<button class="chip k ${p.template === t ? "on" : ""}" data-act="plan-tpl" data-v="${t}">${t}</button>`).join("");
  const rows = p.rows
    .map(
      (r, n) => `<div class="slot-row">
      <b class="k row-no">${String(n + 1).padStart(2, "0")}</b>
      <span class="grow col">
        <input class="inp bare k" data-rfield="title" data-i="${n}" value="${esc(r.title)}" aria-label="Slot name">
        <input class="inp bare mono small" data-rfield="pattern" data-i="${n}" value="${esc(r.pattern)}" placeholder="name pattern, e.g. WD26_Reel##*" aria-label="Name pattern">
      </span>
      <span class="col">
        <input class="inp bare small" data-rfield="group" data-i="${n}" value="${esc(r.group)}" aria-label="Group">
        <select class="inp bare small" data-rfield="kind" data-i="${n}" aria-label="Kind">${(["video", "reel", "photo"] as Kind[]).map((k) => `<option value="${k}" ${r.kind === k ? "selected" : ""}>${k === "reel" ? "9x16 reel" : k}</option>`).join("")}</select>
      </span>
      <span class="stepper"><button class="sb" data-act="row-dec" data-i="${n}" aria-label="One less">−</button><b class="k">${r.count}</b><button class="sb" data-act="row-inc" data-i="${n}" aria-label="One more">+</button></span>
      <button class="x" data-act="row-del" data-i="${n}" aria-label="Remove row">✕</button>
    </div>`,
    )
    .join("");

  const slots = i
    ? `<section><h2 class="h">DELIVERABLE SLOTS <span>ONE SLOT PER THING YOU OWE · * = ANYTHING, ## = NUMBER</span></h2>
      <div class="chips" style="margin-bottom:14px">${templates}</div>
      <div class="rows">${rows}<button class="add-row k" data-act="row-add">+ ADD A ROW</button></div>
    </section>`
    : "";

  let n = 0;
  const preview = p.rows
    .flatMap((r) => Array.from({ length: r.count }, () => r))
    .map((r) => { n++; return `<span class="pv"><i></i>${art(r.kind, "", 0.5, true)}<span class="mono">${String(n).padStart(2, "0")}</span></span>`; })
    .join("");

  return `<div class="screen">${appBar("NEW PROJECT", false)}<div class="plan">
    <nav class="case-nav" aria-label="Steps">
      <div class="k plan-title">NEW<br>PROJECT</div>
      ${tab(1, "FOLDER", !!i)}${tab(2, "DETAILS", !!i)}${tab(3, "SLOTS", false)}${tab(4, "CREATE", false)}
    </nav>
    <main class="plan-main">
      <section><h2 class="h">FOLDER <span>01</span></h2>${folderBlock}${p.error ? `<p class="warn">${esc(p.error)}</p>` : ""}</section>
      ${details}${slots}
      ${i ? `<section class="create-bottom"><button class="btn k" data-act="pin-it" ${p.busy ? "disabled" : ""}>${p.busy ? "CREATING…" : "CREATE PROJECT"}</button><span class="small muted">You can change all of this later.</span></section>` : ""}
    </main>
    <aside class="detail-wrap"><div class="clip-tab"></div><div class="detail-card">
      <div class="detail-head"><b class="k grow">Board preview</b><span class="k no-box"><span>Slots</span><b>${total()}</b></span></div>
      <div class="pv-grid">${preview || `<span class="muted small">Add a row to see slots.</span>`}</div>
      <div class="sub-head"><b class="k">HOW IT FILLS</b></div>
      <div class="facts">
        <div class="bl"><i></i><span>A render that matches a slot's name pattern pins itself there</span></div>
        <div class="bl"><i></i><span>Highest version wins: _v2, _v3, -v3</span></div>
        <div class="bl"><i></i><span>Anything that matches nothing waits in the case's inbox</span></div>
      </div>
      <button class="btn k wide" data-act="pin-it" ${!i || p.busy ? "disabled" : ""}>${p.busy ? "CREATING…" : "CREATE PROJECT"}</button>
      ${!i ? `<p class="small muted" style="margin-top:8px">Choose the project folder first.</p>` : ""}
    </div></aside>
  </div></div>`;
}

function rebuildRows(oldCode: string, newCode: string) {
  if (!oldCode || oldCode === newCode) return;
  for (const r of S.plan!.rows) if (r.pattern.startsWith(oldCode + "_")) r.pattern = newCode + r.pattern.slice(oldCode.length);
}

export const planActions: Record<string, (el: HTMLElement) => void> = {
  "pick-folder": () => pickFolder(),
  "add-existing": async () => {
    const p = S.plan!;
    try {
      await api.addExisting(p.info!.path);
      S.cases = await api.listCases();
      await openBoard(p.info!.path);
    } catch (e) { toast(String(e)); }
  },
  "plan-lib": (el) => { S.plan!.library = el.dataset.v as "client"; render(); },
  "plan-tpl": (el) => {
    const p = S.plan!;
    const t = TEMPLATES[el.dataset.v!];
    p.template = el.dataset.v!;
    p.rows = t.rows(p.code || "CODE");
    p.library = t.library;
    render();
  },
  "row-inc": (el) => { const r = S.plan!.rows[Number(el.dataset.i)]; r.count = Math.min(24, r.count + 1); render(); },
  "row-dec": (el) => { const r = S.plan!.rows[Number(el.dataset.i)]; r.count = Math.max(0, r.count - 1); render(); },
  "row-del": (el) => { S.plan!.rows.splice(Number(el.dataset.i), 1); render(); },
  "row-add": () => { S.plan!.rows.push({ group: "Deliverables", title: "New slot", kind: "video", pattern: `${S.plan!.code || "CODE"}_*`, count: 1 }); render(); },
  "pin-it": async () => {
    const p = S.plan!;
    if (!p.info || p.busy) return;
    p.busy = true; render();
    try {
      await api.createCase(p.info.path, {
        code: p.code.trim(), name: p.name.trim() || p.info.name || p.info.folderName, library: p.library, client: p.client.trim(), tag: p.tag.trim(),
        description: p.description.trim(), due: p.due, renderFolder: p.renderFolder.trim(),
        offload: { found: p.info.offloadFiles.length > 0, files: p.info.offloadFiles, shoot: "", footage: "", cameras: "", note: "" },
        rows: p.rows.filter((r) => r.count > 0),
      });
      S.cases = await api.listCases();
      S.plan = null;
      await openBoard(p.info.path);
      toast("PROJECT CREATED");
    } catch (e) {
      p.busy = false;
      p.error = String(e);
      render();
    }
  },
};

/** Typing in the plan form: update state without redrawing (keeps the cursor). */
export function planInput(el: HTMLInputElement | HTMLSelectElement) {
  const p = S.plan!;
  const f = el.dataset.pfield;
  if (f) {
    if (f === "code") { const old = p.code || "CODE"; p.code = el.value.trim(); rebuildRows(old, p.code || "CODE"); }
    else (p as unknown as Record<string, string>)[f] = el.value;
    return;
  }
  const rf = el.dataset.rfield;
  if (rf) {
    const r = p.rows[Number(el.dataset.i)] as unknown as Record<string, string>;
    r[rf] = el.value;
  }
}
