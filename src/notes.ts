// Jon's notes about the app: tweaks and changes he wants.
// Saved by Rust to NOTES.md (next to HANDOVER.md) as a Markdown checklist,
// so a future Claude session can read it and work through it.
import { api } from "./api";
import { render, toast } from "./state";
import { esc } from "./ui";

interface Note { done: boolean; date: string; text: string; }

export const N = {
  open: false,
  loaded: false,
  items: [] as Note[],
  draft: "",
  path: "",
  editing: -1,
  deleteArmed: -1,
};

const LINE = /^- \[( |x|X)\] (?:(\d{4}-\d{2}-\d{2}) · )?(.*)$/;

function parse(md: string): Note[] {
  const out: Note[] = [];
  for (const raw of md.split(/\r?\n/)) {
    const m = LINE.exec(raw.trim());
    if (m) out.push({ done: m[1] !== " ", date: m[2] ?? "", text: m[3].trim() });
  }
  return out;
}

function toMarkdown(items: Note[]): string {
  const line = (n: Note) => `- [${n.done ? "x" : " "}] ${n.date ? n.date + " · " : ""}${n.text.replace(/\r?\n/g, " ")}`;
  return [
    "# Mango Deliverables · Jon's notes",
    "",
    "Changes and tweaks Jon wants in the app. Written from the Notes panel in the app.",
    "Claude: read these at the start of a session. Tick a note ([x]) once it's built.",
    "",
    "## To do",
    "",
    ...items.filter((n) => !n.done).map(line),
    "",
    "## Done",
    "",
    ...items.filter((n) => n.done).map(line),
    "",
  ].join("\n");
}

async function load() {
  try {
    const [text, path] = await api.readNotes();
    N.items = parse(text);
    N.path = path;
  } catch (e) {
    toast(String(e));
  }
  N.loaded = true;
  render();
}

let saveTimer = 0;
function save() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    try { N.path = await api.writeNotes(toMarkdown(N.items)); } catch (e) { toast(String(e)); }
  }, 300);
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function addNote() {
  const text = N.draft.trim();
  if (!text) return;
  N.items.push({ done: false, date: today(), text });
  N.draft = "";
  save();
  render();
  requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(".notes-new")?.focus());
}

export function renderNotes(): string {
  const todo = N.items.filter((n) => !n.done).length;
  const tab = `<button class="notes-tab k" data-act="notes-toggle">NOTES${todo ? ` <b>${todo}</b>` : ""}</button>`;
  if (!N.open) return tab;
  const row = (n: Note, i: number) => {
    if (N.editing === i) {
      return `<li class="note editing"><textarea class="inp notes-edit" data-nedit="${i}" rows="3">${esc(n.text)}</textarea>
        <div class="note-acts"><button class="link" data-act="note-edit-done">DONE EDITING</button></div></li>`;
    }
    return `<li class="note${n.done ? " done" : ""}">
      <button class="note-tick${n.done ? " on" : ""}" data-act="note-tick" data-i="${i}" title="Mark done">${n.done ? "✓" : ""}</button>
      <div class="grow"><p>${esc(n.text)}</p><span class="mono dim small">${esc(n.date)}</span></div>
      <div class="note-acts">
        <button class="link" data-act="note-edit" data-i="${i}">EDIT</button>
        <button class="link${N.deleteArmed === i ? " warn" : ""}" data-act="note-del" data-i="${i}">${N.deleteArmed === i ? "SURE?" : "DELETE"}</button>
      </div></li>`;
  };
  const list = N.items.map((n, i) => ({ n, i }));
  const open = list.filter((x) => !x.n.done).reverse();
  const done = list.filter((x) => x.n.done).reverse();
  return `${tab}<aside class="notes-panel">
    <div class="row-between"><h2 class="k">NOTES</h2><button class="link" data-act="notes-toggle">CLOSE ✕</button></div>
    <p class="small muted">Jot down tweaks and changes you want in the app. Claude reads these next time.</p>
    <textarea class="inp notes-new" data-nfield="draft" rows="3" placeholder="e.g. Make the tiles bigger. Ctrl+Enter adds it.">${esc(N.draft)}</textarea>
    <button class="btn wide" data-act="note-add">ADD NOTE</button>
    ${!N.loaded ? `<p class="small muted">Loading…</p>` : ""}
    <ul class="notes-list">${open.map((x) => row(x.n, x.i)).join("") || (N.loaded ? `<li class="small muted">No notes yet.</li>` : "")}</ul>
    ${done.length ? `<h3 class="k notes-sub">DONE</h3><ul class="notes-list">${done.map((x) => row(x.n, x.i)).join("")}</ul>` : ""}
    ${N.path ? `<p class="mono dim small notes-path">Saved to ${esc(N.path)}</p>` : ""}
  </aside>`;
}

export const notesActions: Record<string, (el: HTMLElement) => void> = {
  "notes-toggle": () => {
    N.open = !N.open; N.editing = -1; N.deleteArmed = -1;
    if (N.open && !N.loaded) load();
    render();
  },
  "note-add": () => addNote(),
  "note-tick": (el) => { const n = N.items[Number(el.dataset.i)]; n.done = !n.done; save(); render(); },
  "note-edit": (el) => { N.editing = Number(el.dataset.i); N.deleteArmed = -1; render(); },
  "note-edit-done": () => { N.editing = -1; render(); },
  "note-del": (el) => {
    const i = Number(el.dataset.i);
    if (N.deleteArmed !== i) { N.deleteArmed = i; render(); return; }
    N.items.splice(i, 1); N.deleteArmed = -1; save(); render();
  },
};

/** Typing in the panel. Returns true if the event was ours. */
export function notesInput(el: HTMLElement): boolean {
  const t = el as HTMLTextAreaElement;
  if (t.dataset.nfield === "draft") { N.draft = t.value; return true; }
  if (t.dataset.nedit) {
    const n = N.items[Number(t.dataset.nedit)];
    if (n) { n.text = t.value; save(); }
    return true;
  }
  return false;
}
