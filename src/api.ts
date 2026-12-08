// Talking to the Rust side. Every disk operation goes through here.
import { invoke } from "@tauri-apps/api/core";

export type Status = "planned" | "rendered" | "sent" | "posted";
export type Kind = "video" | "reel" | "photo";

export interface RenderFile { rel: string; name: string; isDir: boolean; size: number; modified: number; count: number; }
export interface Sent { how: string; link: string; at: number; version: number; }
export interface Posted { where: string[]; at: number; }
export interface Slot {
  no: string; group: string; kind: Kind; title: string; pattern: string; pinned: string;
  file: string; version: number; size: number; renderedAt: number; count: number;
  status: Status; sent: Sent; posted: Posted; filedOn: string[]; notes: string;
  history: string[]; newerSinceSent: boolean;
}
export interface Offload { found: boolean; files: string[]; shoot: string; footage: string; cameras: string; note: string; }
export interface Case {
  version: number; code: string; name: string; library: string; client: string; tag: string;
  description: string; due: string; renderFolder: string; createdAt: number; offload: Offload;
  slots: Slot[]; inbox: RenderFile[];
}
export interface Summary {
  path: string; code: string; name: string; library: string; client: string; tag: string;
  description: string; due: string; bars: string; total: number; waiting: number; out: number;
  oneCopy: number; newer: number; inbox: number; latestFile: string; latestAt: number;
  createdAt: number; online: boolean;
}
export interface ProjectInfo {
  path: string; folderName: string; code: string; name: string; folders: string[];
  renderFolder: string; documentsFolder: string; hasCase: boolean; offloadFiles: string[]; renderCount: number;
}
export interface SlotRow { group: string; title: string; kind: Kind; pattern: string; count: number; }
export interface NewCase {
  code: string; name: string; library: string; client: string; tag: string; description: string;
  due: string; renderFolder: string; offload: Offload; rows: SlotRow[];
}
export interface CaseUpdated { path: string; summary: Summary; case: Case | null; }

export const api = {
  listCases: () => invoke<Summary[]>("list_cases"),
  refreshAll: () => invoke<void>("refresh_all"),
  detectProject: (path: string) => invoke<ProjectInfo>("detect_project", { path }),
  createCase: (path: string, draft: NewCase) => invoke<Case>("create_case", { path, draft }),
  addExisting: (path: string) => invoke<Case>("add_existing", { path }),
  loadCase: (path: string) => invoke<Case>("load_case", { path }),
  saveCase: (path: string, c: Case) => invoke<Case>("save_case", { path, case: c }),
  removeCase: (path: string) => invoke<void>("remove_case", { path }),
  openFolder: (path: string) => invoke<void>("open_folder", { path }),
  listMedia: (path: string) => invoke<MediaFolder[]>("list_media", { path }),
  openInExplorer: (path: string) => invoke<void>("open_in_explorer", { path }),
  readNotes: () => invoke<[string, string]>("read_notes"),
  writeNotes: (text: string) => invoke<string>("write_notes", { text }),
};

/** Joins a project path with a relative path using the right slash for the path. */
export function joinPath(root: string, ...parts: string[]): string {
  const sep = root.includes("\\") ? "\\" : "/";
  return [root.replace(/[\\/]+$/, ""), ...parts.filter(Boolean).map((p) => p.replace(/[\\/]/g, sep))].join(sep);
}

/** One folder of media (footage, photos, audio) inside the project's Media folder. */
export interface MediaFolder { rel: string; name: string; files: number; size: number; modified: number; kinds: string }
