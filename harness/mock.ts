import { mockIPC } from "@tauri-apps/api/mocks";
const now = Date.now(), d = 86400000;
const slot = (no: string, group: string, kind: string, title: string, status: string, file: string, filedOn: string[], extra: any = {}) => ({
  no, group, kind, title, pattern: file ? file.replace(/_v\d+.*$/, "") + "*" : "WD26_Reel06_9x16*", pinned: "", file, version: 1, size: 86e6,
  renderedAt: file ? now - 3 * d : 0, count: kind === "photo" ? 48 : 0, status, sent: { how: status !== "rendered" && status !== "planned" ? "Drive link" : "", link: "", at: 0, version: 1 },
  posted: { where: status === "posted" ? ["Instagram"] : [], at: 0 }, filedOn, notes: "", history: [], newerSinceSent: false, ...extra });
const wd: any = { version: 1, code: "WD26", name: "World Drift Day 2026", library: "client", client: "Monster Energy", tag: "11 Oct · Winton skid pad",
  description: "Hero edit, a cutdown, six reels and photo sets.", due: "2026-12-12", renderFolder: "06 - Render", createdAt: now - 50 * d,
  offload: { found: true, files: ["offload_project.json", "cards.json"], shoot: "6 Dec 2026", footage: "770 GB", cameras: "FX3, A7S III, Mavic 3", note: "" },
  slots: [
    slot("01", "Main edit", "video", "Hero edit", "sent", "WD26_Hero_16x9_v2.mp4", ["pc", "nas", "gdrive"]),
    slot("02", "Main edit", "video", "Cutdown", "sent", "WD26_Cutdown_v1.mp4", ["pc", "gdrive"], { newerSinceSent: true, version: 2 }),
    slot("03", "Reels 9x16", "reel", "Reel 01", "posted", "WD26_Reel01_9x16.mp4", ["pc", "gdrive"]),
    slot("04", "Reels 9x16", "reel", "Reel 02", "rendered", "WD26_Reel02_9x16_v3.mp4", ["pc"]),
    slot("05", "Reels 9x16", "reel", "Reel 03", "rendered", "WD26_Reel03_9x16.mp4", ["pc"]),
    slot("06", "Reels 9x16", "reel", "Reel 04", "planned", "", []),
    slot("07", "Stills", "photo", "Photo sets", "sent", "Stills_Selects", ["pc", "nas"]),
  ],
  inbox: [{ rel: "random_export.mov", name: "random_export.mov", isDir: false, size: 3e8, modified: now - d, count: 0 }] };
const sum = (path: string, c: any, bars: string, extra: any = {}) => ({ path, code: c.code, name: c.name, library: c.library, client: c.client, tag: c.tag,
  description: c.description, due: c.due, bars, total: bars.length, waiting: [...bars].filter(x => x === "R").length, out: [...bars].filter(x => x === "S" || x === "P").length,
  oneCopy: 2, newer: 1, inbox: 1, latestFile: "WD26_Reel03_9x16.mp4", latestAt: now - d, createdAt: c.createdAt, online: true, ...extra });
const cases = [
  sum("G:\\GC500 - GC 500", { ...wd, code: "GC500", name: "GC 500", tag: "05 Oct · Race weekend", createdAt: now - 60 * d }, "PPPPSSSSSSSSSS", { oneCopy: 0, newer: 0, inbox: 0 }),
  sum("G:\\WD26 - World Drift Day 2026", wd, "SSPRROS"),
  sum("D:\\GTA 6\\Cars\\Infernus", { ...wd, code: "INF", name: "Infernus studio set", library: "gta", client: "", tag: "GTA 6 · Cars / Infernus", createdAt: now - 5 * d }, "RRRO", { oneCopy: 0, newer: 0, inbox: 0 }),
];
const info = { path: "G:\\TR - Tray Repaint + Burnout", folderName: "TR - Tray Repaint + Burnout", code: "TR", name: "Tray Repaint + Burnout",
  folders: ["01 - Editing", "02 - Media", "03 - Audio", "04 - Visual", "05 - Documents", "06 - Render"], renderFolder: "06 - Render", documentsFolder: "05 - Documents",
  hasCase: false, offloadFiles: ["offload_project.json"], renderCount: 3 };
mockIPC((cmd, args: any) => {
  if (cmd === "list_cases") return (window as any).__empty ? [] : cases;
  if (cmd === "load_case") return wd;
  if (cmd === "save_case") return args.case;
  if (cmd === "detect_project") return info;
  if (cmd === "plugin:dialog|open") return info.path;
  if (cmd === "list_media") return [
    { rel: "02 - Media\\Footage\\A-cam", name: "A-cam · FX3", files: 214, size: 412e9, modified: now - 2 * d, kinds: "video" },
    { rel: "02 - Media\\Footage\\B-cam", name: "B-cam · A7S III", files: 168, size: 276e9, modified: now - 2 * d, kinds: "video" },
    { rel: "02 - Media\\Drone", name: "Drone · Mavic 3", files: 42, size: 61e9, modified: now - 2 * d, kinds: "video" },
    { rel: "02 - Media\\Photos", name: "Photos", files: 386, size: 18e9, modified: now - 1 * d, kinds: "photo" },
    { rel: "02 - Media\\Audio", name: "Audio · Zoom F3", files: 24, size: 3e9, modified: now - 2 * d, kinds: "audio" },
  ];
  return null;
}, { shouldMockEvents: true });
(window as any).__empty = location.hash === "#empty";
import("../src/main");
