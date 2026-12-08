# Mango Deliverables — HANDOVER

Build brief for Claude Code. Read this first, every session. Keep it up to date as the build moves.

- **Project folder:** `D:\Dev\MangoDeliverables`
- **Owner:** Jon (DomesticMango)
- **First time on this PC?** See START-HERE.md.
- **Design reference:** the "Mango Deliverables" design canvas, page **D · Case files (Offload colours)**: https://claude.ai/artifact/5cvjoEw2HpMQqYHHAFkwND
  - `DHome`: case files home (timeline, report sheet, stamp, needs attention)
  - `DBoard`: case file (pinned slot tiles, detail card, stamps, filed-on ticks)
  - `DPlan`: open a case (folder, Offload details, slot templates, board preview)

---

## 1. What the app does

It tracks **deliverables** (finished renders) for every project: client jobs, GTA 6 content and personal projects.

- Each project is a **case file**.
- Each thing Jon owes is a **slot**, e.g. "Reel 03 9x16".
- When a render lands in the project's Render folder, the app pins it to its slot.
- Jon stamps each slot **Sent** or **Posted** and can see **where copies live**: Home PC, NAS, Google Drive, external SSD.

How it's used:

1. **Quick check (most of the time):** open the app, see what's waiting, close it.
2. **Deep look:** open a case file and go through it slot by slot.

Priorities, in order: **fast**, **simple to use**, **simple to update**, then fun.

---

## 2. Tech stack

**Tauri 2 + plain TypeScript (no UI framework) + Rust.**

Why:

- **No Visual Studio IDE.** You build and run from a terminal with two commands, and edit in any editor (VS Code, or just Claude Code).
- **The designs are already HTML/CSS.** The canvas mockups carry over almost directly, so changing the look means editing a CSS file, not XAML.
- **Fast and light.**
  - Rust does all the disk work (scanning, watching folders, checking drives).
  - The UI only draws.
  - It uses the WebView2 that Windows 10/11 already has, so the app is small and starts fast.
- **Easy to update.** `pnpm tauri dev` reloads the UI as you save.

One-time setup on the PC:

1. Microsoft C++ Build Tools: the "Desktop development with C++" workload only. This is the build tools, not the Visual Studio editor.
2. Rust (rustup).
3. Node + pnpm.
4. `pnpm install` in the project folder (already scaffolded, see START-HERE.md).

Everyday commands:

- `pnpm tauri dev`: run with live reload
- `pnpm tauri build`: make the installer / exe (NSIS installer in `src-tauri/target/release/bundle/nsis`). Needs the updater signing key in `TAURI_SIGNING_PRIVATE_KEY` (+ `_PASSWORD`); `Build on this PC (advanced).cmd` sets them from `.updater-key\`. Normal releases are built by GitHub, see §12.
- `pnpm test`: run the Rust tests (matching, versions, scanning real folders)

Rules for the build:

- **Rust owns the file system.** The UI never reads folders itself. It calls Rust commands and listens for events.
- **Watching:** use the Rust `notify` crate for render-folder watching, with debouncing. Don't use the JS fs plugin.
- **No front-end framework.** Plain TS modules, one `tokens.css`, one CSS file per screen. Only add a framework if it becomes clearly painful.
- **Fonts are bundled locally** (Barlow Semi Condensed, IBM Plex Sans, IBM Plex Mono, all OFL). There are no web requests at runtime.
- **Never move, rename or delete Jon's media.** The app only writes its own `case.json` files and its cache.

---

## 3. Performance targets

| What | Target |
|---|---|
| Cold start to home screen drawn | under 1 s (draw from cache first, refresh after) |
| New render appears on its slot | under 1 s after the file finishes writing |
| Open a case file | under 150 ms |
| Full rescan of all cases | in the background, never blocks the UI |
| Idle | near-zero CPU; no polling of local drives (use watchers) |

How:

- Keep an **index cache** in `%APPDATA%\MangoDeliverables\index.json`. Show it instantly, then reconcile.
- Read video details (duration, resolution) **once per file**, cached by path + size + modified time.
- Make thumbnails lazily (phase 3), cached on disk.
- Treat a render as "finished" when its size has been stable for about 2 s, so half-written exports aren't pinned.

---

## 4. Jon's folders (how the app finds things)

Project template:

```
<Code> - <Project Name>\
  01 - Editing
  02 - Media\Footage, Photos
  03 - Audio
  04 - Visual
  05 - Render  (or 06 - Render; it varies)
  0x - Documents  ← Offload writes its project data here
```

- **Render folder** = the top-level folder whose name contains `Render` (any number prefix).
- **Documents folder** = the top-level folder whose name contains `Documents`.
- **GTA 6 photo shoots:** `Cars\<Vehicle>\<Set>\` holds the shots, and `Cars\<Vehicle>\Render\` holds the finished renders. Each vehicle can be one case (phase 3).

### Offload data

- Offload saves its project details in the project's **Documents** folder.
- **TODO (Jon):** copy one real Offload project file here so the exact format can be read. Until then, step 2 of "Open a case" is filled in by hand.
- Fields to pull once known: client, shoot date, location, cards, clip count, total footage time, cameras.
- **Read only.** Never write to Offload's files.

---

## 5. Data: `case.json`

- One file per project, saved at `<Documents folder>\Mango Deliverables\case.json`.
- It travels with the project (copy to NAS → status goes with it).
- Write it as a temp file, then rename, so a crash never leaves a half-written file.

```json
{
  "version": 1,
  "code": "WD26",
  "name": "World Drift Day 2026",
  "library": "client",            
  "client": "Monster Energy",
  "tag": "11 Oct · Winton skid pad",
  "due": "2026-12-12",
  "renderFolder": "06 - Render",
  "slots": [
    {
      "no": "05",
      "group": "Reels 9x16",
      "kind": "reel",               
      "title": "Reel 03",
      "pattern": "WD26_Reel03_9x16*",
      "file": "WD26_Reel03_9x16_v3.mp4",
      "version": 3,
      "renderedAt": "2026-12-04T16:20:00+10:00",
      "status": "rendered",         
      "sent": { "how": "Drive link", "link": "", "at": null },
      "posted": { "where": [], "at": null },
      "filedOn": ["pc"],
      "notes": ""
    }
  ],
  "inbox": []
}
```

Allowed values:

- `library`: client | gta | personal
- `kind`: video | reel | photo
- `status`: planned | rendered | sent | posted

The app-wide cache (`index.json`) holds just enough to draw the home screen: per case, the code, name, tag, slot statuses (for the barcode), latest render and waiting count.

---

## 6. Matching renders to slots

- Each slot has a name pattern.
  - `*` matches anything.
  - `##` matches a two-digit number.
  - A slot template with a count of 6 makes six slots, `Reel01…Reel06`.
- **Versions:** `_v2`, `_v3`, `-v3` or ` v3` at the end of the name. The highest version wins, and older versions are kept in the slot's history.
- If a new version lands after a slot was stamped Sent, flag it: **"Newer version since sent"** (needs attention).
- A file that matches no slot goes to the case's **inbox**. Jon drags it onto a slot, or makes a new slot from it.
- Photo slots match a **folder** (e.g. `Stills_Selects\`). The count is the number of image files inside.

---

## 7. Where copies live ("Filed on")

Locations are set once in Settings:

| Location | How it's checked |
|---|---|
| Home PC | the project folder itself |
| Mango NAS | a root path, e.g. `\\NAS\Archive`; looks for the same project folder name |
| Google Drive | the Google Drive for desktop folder / drive letter; same matching |
| Ultimate SSD | found by **volume label** whatever drive letter it gets; remembers "last seen" when unplugged |

Rules:

- A copy counts if a file with the **same name and size** exists under that location's copy of the project.
- Checks run in the background: on startup, when a drive is plugged in, and on demand.
- An unplugged drive keeps its last known result, greyed, with "seen N days ago".
- Jon can always tick or untick by hand. A manual tick wins until the next check proves otherwise.
- **Needs attention:** anything **Sent or Posted that exists in only one place**.

---

## 8. Screens for v0.1

Match the canvas (page D). Design tokens, taken from Offload:

```
--bg #161617  --panel #1B1B1D  --head #222225  --well #131314  --edge #0B0B0C
--line #2C2C30  --text #E2E2E3  --soft #B4B4B7  --muted #8E8E93  --dim #6B6B70
--accent #F5A524  --accent2 #FFC35C  --ink #1A1206  --accentBg #2A1F0C  --warn #F87171
Fonts: Barlow Semi Condensed (titles, tabs, stamps), IBM Plex Sans (body), IBM Plex Mono (data)
```

### Home (`DHome`)

- Selected case: big thin title over a faded outline number, white tag, short description.
- Barcode: tall = posted, mid = sent, short = rendered, outline = planned.
- Report sheet: latest render, due date, counts, round status stamp.
- Bottom timeline of cases (newest right), ending in a "+ New case" tile.
- Right column: **Needs attention** and **New in Offload** (projects with Offload data but no case file).
- Filter: All / Clients / GTA 6 / Personal.

### Case file (`DBoard`)

- **Header:** code, name, tag, From-Offload strip, barcode, `x / y out`, status stamp.
- **Left tabs:** Deliverables (v0.1). Shoot log, Locations and Completion come in later phases.
- **Board:** slots grouped by `group`, as pinned numbered tiles. Planned slots are dashed. The selected tile gets an amber frame.
- **Filters:** All / Video / Reels / Photo / Waiting. The "Stamp N waiting as sent" bulk button.
- **Detail card:**
  - title, No., file name, preview
  - summary with markers (red for one copy)
  - Stamp Sent / Stamp Posted / Undo
  - Filed-on ticks
  - sent how + link
  - Offload note
- Every change saves `case.json` straight away (debounced about 300 ms). There is no Save button.

### Open a case (`DPlan`)

1. **Folder:** pick, or drop a folder. Detect the template and the Render folder.
2. **Offload:** pre-filled if found. Anything missing gets typed in.
3. **Slots:** templates (Client event, Personal video, GTA car shoot, Blank). Each row has a +/- count and an editable pattern.
4. **Pin it:** writes `case.json`, then opens the case file. Existing renders are matched straight away.

---

## 9. Build order

Each step ends with something Jon can run and check on real folders.

1. **Shell:** Tauri app, window, tokens, fonts, the three empty screens with navigation.
   - ✅ Check: opens in under 1 s, looks like the canvas.
2. **Case files on disk:** read and write `case.json`; "Open a case" makes one.
   - ✅ Check: make a case for a real project, close the app, reopen, and it's still there.
3. **Render matching:** scan the Render folder, match to slots, versions, inbox.
   - ✅ Check: WD26's real renders land on the right slots.
4. **Live watching:** `notify` watcher on every case's Render folder, with the stable-size check.
   - ✅ Check: export from Resolve, and the tile appears within about 1 s of the export finishing.
5. **Stamps and edits:** stamp buttons, bulk stamp, filed-on ticks, sent how/link, autosave.
6. **Home screen:** index cache, timeline, barcode, needs attention.
   - ✅ Check: cold start under 1 s with 15+ cases.
7. **Locations:** settings, background checks, SSD by volume label, last seen.
8. **Offload link:** read Offload's Documents data (needs a sample file) and the "New in Offload" list.

Later:

- **Phase 3:** GTA 6 car shoots (vehicle cases, set tiles, shot counts), thumbnails and video details.
- **Phase 4:** polish.
  - stamp animation and sound
  - drag from inbox to slot
  - "open in Mango Explorer" / reveal in folder
  - tray icon with waiting count
- **Ideas:** publish calendar; Night Shift hand-off; shared code with Offload.

---

## 10. Working rules for Claude Code

- Read this file at the start of every session. Update **§11 Status** at the end of every session.
- Also read **NOTES.md**: Jon's own list of tweaks and changes, written from the Notes panel in the app. Tick (`[x]`) a note once it's built. **HOW-IT-WORKS.md** is the plain guide for Jon; keep it in step when behaviour changes.
- Small steps. Run `pnpm tauri dev` and check before moving on.
- Keep files short and plainly named. No clever abstractions.
- Any change that touches Jon's media folders must be read-only. The only files written are `case.json` (with temp + rename) and the app's own cache and settings.
- If something in this brief turns out wrong on real folders (naming, Offload format), fix the brief first, then the code.

---

## 11. Status

v0.1 was built on 7 Dec 2026 in a cloud session, not on Jon's PC. What was checked there:

- the full app compiles (Linux)
- 6 Rust tests pass
- TypeScript type-checks and builds
- all three screens were screenshotted with sample data

**First job on Jon's PC: run `pnpm tauri dev` and check it on real folders.**

### Built

- [x] **Step 1 · Shell:** Tauri 2 + plain TS. Window 1440×900. Tokens, local fonts (@fontsource), M app icon.
- [x] **Step 2 · Case files on disk:** `case.json` in `<Documents>\Mango Deliverables\`, written temp + rename. "Open a case" makes one; "Add existing" opens one.
- [x] **Step 3 · Render matching:**
  - `*` and `#` patterns
  - versions `_v3`, `-v3`, ` v3`; highest wins, older ones go to history
  - photo slots match folders or count loose images
  - the inbox, with pin-to-slot and new-slot-from-file
  - manual pins
- [x] **Step 4 · Live watching:** `notify` watches every case's Render folder. A rescan runs 2.3 s after the last change, and files changed in the last 2 s are ignored, so half-written exports never pin.
- [x] **Step 5 · Stamps and edits:**
  - Stamp sent / posted / undo, plus bulk "stamp N waiting as sent"
  - filed-on ticks (manual)
  - sent how + link, posted on, notes
  - edit details (title, group, pattern, kind), add / delete slots
  - autosave 300 ms after each change
  - "newer version since sent" flag
- [x] **Step 6 · Home screen:** cached `index.json` in `%APPDATA%\com.domesticmango.deliverables\` so it draws instantly, then rescans in the background. Includes the timeline, report sheet, stamp, barcode, needs-attention list and filters.
- [ ] **Step 7 · Locations:** ticks are manual for now. Still to do:
  - Settings for NAS / Drive / SSD paths
  - background checks
  - SSD by volume label
  - "last seen"
- [ ] **Step 8 · Offload link:** files in the Documents folder are *listed* (shown in "Open a case" and the case header strip) but not *read* yet. Needs a sample Offload file.

### 7 Dec 2026 (evening) · first fixes on Jon's PC

- Grid background lines removed (base.css `.grid-bg`, board.css `.board-main/.plan-main`); Jon found them distracting.
- Render reading made more forgiving: folders reached through shortcuts/junctions now count, Render scan goes 5 folders deep (was 3), more file types (m2ts, mpg, braw, exr, dpx, dng, tga, bmp, avif).
- Still to confirm with Jon: which project's `05 - Render` wasn't read, and what the screen showed.
- **Notes panel** added: NOTES button bottom-right on every screen opens a side panel (add / tick / edit / delete). Saved as a Markdown checklist to `NOTES.md` in the source folder (falls back to the app data folder if the source folder isn't there, e.g. an installed build). Code: `src/notes.ts`, `src/styles/notes.css`, `src-tauri/src/notes.rs`, commands `read_notes` / `write_notes`.
- Added **HOW-IT-WORKS.md**, a plain guide for Jon.
- Jon dislikes the terminal: added **Install or update Mango Deliverables.cmd** (pnpm install, `pnpm tauri build`, then opens the NSIS installer). Jon now uses the installed app from the Start menu and re-runs that file after code changes. `Run Mango Deliverables.cmd` (dev mode) is only for live-editing sessions.

### 8 Dec 2026 · installs and auto-updates (PC + laptop)

- Code now lives on GitHub: https://github.com/DomesticMan/mango-deliverables (public, Jon's choice, so the updater can download releases without a token). **GitHub is the master copy.** See §12.
- Tauri updater + process plugins added. `src/updater.ts` checks 4 s after start-up (and every 6 h) and shows a bottom bar (`.update-bar`, `src/styles/update.css`), outside `#app` so redraws don't wipe it. Skipped in `pnpm tauri dev`.
- `notes.rs`: NOTES.md also looks in `D:\Dev\MangoDeliverables` (builds made on GitHub don't have Jon's path baked in). On the laptop notes fall back to the app data folder.
- `Install or update Mango Deliverables.cmd` renamed to `Build on this PC (advanced).cmd` (now loads the signing key). Added `Get the installer (opens GitHub).cmd`.
- Version bumped to 0.2.0 (first release with the updater). Copies built locally before this (0.1.0) have no updater: install 0.2.0 from the release page once on each machine.

### File map

```
src/                     screens (plain TypeScript, HTML strings)
  main.ts                start-up, drawing, routes clicks (data-act) to actions
  state.ts               all app state
  api.ts                 types + calls into Rust
  home.ts board.ts plan.ts   the three screens and their actions
  notes.ts               Notes panel (Jon's change requests -> NOTES.md)
  ui.ts                  helpers: barcode, placeholder art, dates, facts, icons
  styles/                tokens.css (colours/fonts) + one CSS file per screen
src-tauri/src/
  lib.rs                 commands, index.json, folder watcher
  project.rs             detect project, scan Render, apply scan, read/write case.json (+ tests)
  matcher.rs             pattern matching, versions, pattern expansion (+ tests)
  model.rs               case.json / index shapes
  notes.rs               read/write NOTES.md
harness/                 browser test page with fake data (pnpm dev, open /harness/) for checking screens without Rust
```

### Next up

1. Run it on real jobs (WD26, a GTA 6 car). Fix anything about naming or folders.
2. Step 8 (Offload link), once Jon pastes an Offload file.
3. Step 7 (Locations).
4. Phase 3: real thumbnails (ffmpeg frame grab, cached) to replace the tinted placeholders; GTA car shoots.

### Open questions for Jon

- Offload's project file format: please paste one real file from a project's Documents folder.
- The NAS root path and the Google Drive for desktop drive letter/path.
- The external SSD's volume label.

---

## 12. Releases and auto-updates

- **Repo:** https://github.com/DomesticMan/mango-deliverables (public). Jon's PC folder `D:\Dev\MangoDeliverables` is **not** a git clone; Claude edits in a cloud clone, pushes, then copies changed files back to the PC folder with folder access so `pnpm tauri dev` there stays current.
- **Shipping a version:** bump `version` in `src-tauri/tauri.conf.json` (also `package.json` and `Cargo.toml` to keep them in step) and push to `main`. `.github/workflows/release.yml` sees a version with no `v<version>` tag, builds the Windows NSIS installer on `windows-latest` with `tauri-action`, signs the updater files and publishes release `v<version>` with `latest.json`. Pushes that don't bump the version build nothing.
- **Updater endpoint:** `https://github.com/DomesticMan/mango-deliverables/releases/latest/download/latest.json` (in `tauri.conf.json` → `plugins.updater`, with the public key). Windows install mode `passive`.
- **Signing key:** minisign keypair made with `tauri signer generate` (with a password). Public key is in `tauri.conf.json`. Private key + password: repo secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, and a backup in `D:\Dev\MangoDeliverables\.updater-key\` (git-ignored). **Never commit it. If it's lost, every installed copy must be reinstalled by hand once with a new key.**
- If the key secret is missing, the workflow skips the build with a warning instead of failing.
- Key secrets added by Jon on 8 Dec 2026; v0.2.0 is the first online release.
- Claude can't set repo secrets, create repos or trigger workflows through its GitHub access; Jon does those in the GitHub website. A push to `main` is what triggers a build.
