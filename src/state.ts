// App state in one place. Screens read it; actions change it and call render().
import type { Case, ProjectInfo, SlotRow, Summary } from "./api";

export type Screen = "home" | "board" | "plan";

export interface BoardState {
  path: string;
  case: Case;
  sel: string; // slot no
  filter: "all" | "video" | "reel" | "photo" | "waiting";
  tab: "deliverables" | "inbox" | "media";
  editing: boolean;
}

export interface PlanState {
  info: ProjectInfo | null;
  busy: boolean;
  error: string;
  code: string;
  name: string;
  library: "client" | "gta" | "personal";
  client: string;
  tag: string;
  due: string;
  description: string;
  renderFolder: string;
  template: string;
  rows: SlotRow[];
}

export const S = {
  screen: "home" as Screen,
  cases: [] as Summary[],
  homeFilter: "all" as "all" | "client" | "gta" | "personal",
  homeSel: "" as string,
  refreshing: false,
  board: null as BoardState | null,
  plan: null as PlanState | null,
  toast: "",
};

let renderFn: () => void = () => {};
export function onRender(fn: () => void) {
  renderFn = fn;
}
export function render() {
  renderFn();
}

let toastTimer = 0;
export function toast(msg: string) {
  S.toast = msg;
  render();
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    S.toast = "";
    render();
  }, 1700);
}

export function upsertSummary(s: Summary) {
  const i = S.cases.findIndex((c) => samePath(c.path, s.path));
  if (i >= 0) S.cases[i] = s;
  else S.cases.push(s);
}

export const samePath = (a: string, b: string) =>
  a.replace(/\\/g, "/").replace(/\/$/, "").toLowerCase() === b.replace(/\\/g, "/").replace(/\/$/, "").toLowerCase();
