# Mango Deliverables: start here

> **Just want to use the app?** You don't need any of this. Download the `-setup.exe` from https://github.com/DomesticMan/mango-deliverables/releases/latest and run it. The app updates itself after that. This page is only for building the app from its code.

You do steps 1–3 once (about 20–30 minutes, mostly waiting for installs). After that it's one command.

## 1. Put the folder in place

Unzip so you end up with `D:\Dev\MangoDeliverables\` holding `package.json`, `src`, `src-tauri`, etc.
Make sure it isn't `D:\Dev\MangoDeliverables\MangoDeliverables\...`.

## 2. Install the tools (one time only)

Do these in order. Each one is a normal Windows installer.

1. **Microsoft C++ Build Tools.** This is NOT the Visual Studio editor, just the compiler Rust needs.
   1. Download "Build Tools for Visual Studio" from https://visualstudio.microsoft.com/visual-cpp-build-tools/
   2. In the installer, tick **Desktop development with C++** and install.
2. **Rust.** Download and run `rustup-init.exe` from https://rustup.rs and accept the defaults.
3. **Node.js (LTS)** from https://nodejs.org. Accept the defaults.
4. **Open a new terminal** so it picks up the new tools, then turn on pnpm:
   ```
   corepack enable
   ```

WebView2 (what the app draws with) is already built into Windows 10 and 11.

## 3. First run

In a terminal:

```
cd D:\Dev\MangoDeliverables
pnpm install
pnpm tauri dev
```

The first `pnpm tauri dev` compiles everything, so allow **5–10 minutes**. After that it starts in seconds.

The Mango Deliverables window opens. While it's running:
- Edits to anything in `src\` (screens, styles) show up straight away.
- Edits to `src-tauri\` (the Rust core) rebuild and restart the app by themselves.

## 4. Try it on a real job

1. Click **+ New case** (or **Open your first case**).
2. Choose a real project folder, e.g. `G:\WD26 - World Drift Day 2026`.
   - It finds the Render and Documents folders.
   - The code and name fill in from the folder name.
3. Pick a template (**Client event** etc.). Adjust the counts and the name patterns to match how you name exports.
   - `*` = anything
   - `##` = a two-digit number
4. **Pin it**. Renders already in the Render folder drop onto their slots.
5. Export something new from Resolve into that Render folder. About 2 seconds after the export finishes, it pins itself to its slot.
6. Click a tile, then **Stamp sent** / **Stamp posted**, and tick where copies are filed.

Your status is saved in the project at `<Documents folder>\Mango Deliverables\case.json`. It travels with the project if you copy it to the NAS.

## Making the real program (.exe installer)

```
pnpm tauri build
```

The installer lands in `src-tauri\target\release\bundle\nsis\`. Install it like any program, and Mango Deliverables shows up in the Start menu.

## Working on it with Claude Code

Open Claude Code in `D:\Dev\MangoDeliverables` and start with:

> Read HANDOVER.md, then …

## If something goes wrong

| Problem | Fix |
|---|---|
| `link.exe not found` or `MSVC` errors | Step 2.1 is missing: install the C++ Build Tools with "Desktop development with C++". |
| `pnpm` not recognised | Run `corepack enable` in a new terminal (step 2.4). |
| `cargo` not recognised | Close and reopen the terminal after installing Rust. |
| Port 1420 already in use | Another `pnpm tauri dev` is still running. Close it. |
| A case shows "Project folder not found" | The drive it lives on isn't plugged in. It comes back when the drive does. |
