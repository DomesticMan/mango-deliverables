// Mango Deliverables: start-up, drawing, and routing clicks to actions.
import "@fontsource/barlow-semi-condensed/500.css";
import "@fontsource/barlow-semi-condensed/600.css";
import "@fontsource/barlow-semi-condensed/700.css";
import "@fontsource/barlow-semi-condensed/800.css";
import "@fontsource/ibm-plex-sans/200.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/home.css";
import "./styles/board.css";
import "./styles/plan.css";
import "./styles/notes.css";
import "./styles/update.css";

import { listen } from "@tauri-apps/api/event";
import { api, type CaseUpdated } from "./api";
import { boardActions, boardField, caseArrived, renderBoard } from "./board";
import { homeActions, renderHome } from "./home";
import { N, addNote, notesActions, notesInput, renderNotes } from "./notes";
import { planActions, planInput, renderPlan } from "./plan";
import { S, onRender, render, upsertSummary } from "./state";
import { esc } from "./ui";
import { startUpdateCheck } from "./updater";

const app = document.getElementById("app")!;
const actions: Record<string, (el: HTMLElement) => void> = { ...homeActions, ...boardActions, ...planActions, ...notesActions };

let frame = 0;
onRender(() => {
  // Batch several state changes into one draw.
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    const scrollEl = app.querySelector(".board-main, .plan-main") as HTMLElement | null;
    const scroll = scrollEl?.scrollTop ?? 0;
    // Keep the cursor where it was if Jon is typing a note while the screen redraws.
    const typing = document.activeElement as HTMLTextAreaElement | null;
    const typingKey = typing?.dataset?.nfield ? "[data-nfield]" : typing?.dataset?.nedit ? `[data-nedit="${typing.dataset.nedit}"]` : "";
    const caret = typingKey ? typing!.selectionStart : 0;
    const notesScroll = app.querySelector(".notes-panel")?.scrollTop ?? 0;
    const body =
      S.screen === "board" && S.board ? renderBoard() : S.screen === "plan" && S.plan ? renderPlan() : renderHome();
    app.innerHTML = body + renderNotes() + (S.toast ? `<div class="toast k">${esc(S.toast)}</div>` : "");
    const panel = app.querySelector(".notes-panel");
    if (panel && notesScroll) panel.scrollTop = notesScroll;
    if (typingKey) {
      const t = app.querySelector<HTMLTextAreaElement>(typingKey);
      if (t) { t.focus(); t.setSelectionRange(caret, caret); }
    }
    const again = app.querySelector(".board-main, .plan-main") as HTMLElement | null;
    if (again && scroll) again.scrollTop = scroll;
  });
});

app.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (!el || (el as HTMLButtonElement).disabled) return;
  const fn = actions[el.dataset.act!];
  if (fn) {
    ev.preventDefault();
    fn(el);
  }
});

app.addEventListener("input", (ev) => {
  const el = ev.target as HTMLInputElement;
  if (notesInput(el)) return;
  if (el.dataset.pfield || el.dataset.rfield) {
    planInput(el);
    if (el.dataset.pfield === "name") {
      const pin = app.querySelector<HTMLButtonElement>('[data-act="pin-it"]');
      if (pin) pin.disabled = !el.value.trim() || !S.plan?.info;
    }
  }
});

app.addEventListener("change", (ev) => {
  const el = ev.target as HTMLInputElement;
  if (el.dataset.field) boardField(el.dataset.field, el.value);
  else if (el.tagName === "SELECT" && el.dataset.rfield) render();
});

window.addEventListener("keydown", (ev) => {
  const t = ev.target as HTMLElement;
  if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey) && t.dataset?.nfield === "draft") {
    ev.preventDefault();
    addNote();
    return;
  }
  if (ev.key === "Escape" && N.open) {
    N.open = false;
    N.editing = -1;
    render();
    return;
  }
  if (ev.key === "Escape" && !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) && S.screen !== "home") {
    S.screen = "home";
    S.board = null;
    S.plan = null;
    render();
  }
});

async function start() {
  render();
  S.cases = await api.listCases();
  render();
  await listen<CaseUpdated>("case-updated", (e) => {
    upsertSummary(e.payload.summary);
    if (e.payload.case) caseArrived(e.payload.path, e.payload.case);
    if (S.screen === "home") render();
  });
  await listen("refresh-done", () => {
    S.refreshing = false;
    render();
  });
  S.refreshing = true;
  render();
  await api.refreshAll();
}

start();
startUpdateCheck();
