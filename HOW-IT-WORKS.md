# How Mango Deliverables works

A plain guide for Jon. Last updated 8 Dec 2026.

## Opening the app

- **Normal use:** open **Mango Deliverables** from the Start menu (or the desktop shortcut). No terminal.
- **Run Mango Deliverables.cmd** is the developer mode with the terminal. You only need it while Claude is making lots of changes and you want to see them live.

## Installing and updates (PC and laptop)

- **Installing on a new computer:** go to https://github.com/DomesticMan/mango-deliverables/releases/latest (or double-click **Get the installer (opens GitHub).cmd**), download the file ending in **-setup.exe**, and run it. Do this once per computer.
- **Updates are automatic.** A few seconds after the app opens, it checks for a newer version. If there is one, a bar appears at the bottom: **Update now** downloads it, installs it and restarts the app. **Later** hides it until next time.
- **Where new versions come from:** when Claude finishes a change, it puts the code on GitHub and bumps the version number. GitHub builds the installer online (about 10 to 15 minutes) and publishes it. Then every installed copy offers the update.
- **Build on this PC (advanced).cmd** builds the app on this PC instead of online. You normally don't need it.
- **Keep the `.updater-key` folder safe** (in `D:\Dev\MangoDeliverables`). It's the key that proves updates really come from you. Never share it or put it online. If it's lost, installed copies can't update any more and need reinstalling by hand once.

## The big idea

Every project is a **case file**. Everything you owe the client (or yourself) is a **slot**, like "Reel 03 9x16". When a finished render lands in the project's Render folder, the app spots it and pins it to the right slot. Then you stamp each slot **Sent** or **Posted**.

The app never moves, renames or deletes your media. The only things it writes are its own `case.json` file in each project, its cache, and your notes.

## The three screens

**1. Home** (what opens first)
- **+ New project** button, top right.
- **Your projects** on the right: every project, newest first. Click one to open it.
- The selected project shows its title, a little barcode (tall bar = posted, middle = sent, short = rendered, outline = not rendered yet), and a "report sheet" with the latest render, due date and counts. The row along the bottom picks which one is shown.
- **Needs attention** lists things to look at, like a newer render than the one you sent.
- Filter buttons: All / Clients / GTA 6 / Personal.

**Getting back to Home:** every other screen has an **← All projects** button at the top left (or press Esc). There's a **+ New project** button at the top right too.

**2. New project** (the "+ New project" button)
1. The folder picker opens straight away. Pick the project folder. The app finds the folder with "Render" in its name (like `05 - Render`) and the one with "Documents" in its name. If that folder is already a project, it just opens it.
2. The name and code are filled in from the folder name. Change them if you like, and add the client, date and so on (all optional).
3. Choose a slot template (Client event, YouTube video, GTA car shoot, Blank). Use + and − to set how many of each, and edit the name pattern.
4. Click **Create project**. The app saves it and matches any renders already in the folder. You can change everything later.

**3. Project** (click a project)
- Tiles for every slot, grouped (Videos, Reels 9x16, Photos…). Dashed tile = nothing rendered yet.
- Click a tile to see its detail card: file name, version, Stamp Sent / Stamp Posted / Undo, where copies live, how it was sent, link, notes.
- **Inbox** tab: renders that didn't match any slot. Pin them to a slot, or make a new slot from them.
- "Stamp N waiting as sent" does them all at once.
- Every change saves straight away. There's no Save button.

## How a render finds its slot

Each slot has a **name pattern**. A render pins to the slot whose pattern matches its file name.
- `*` means "anything here". So `WD26_Reel03*` matches `WD26_Reel03_9x16_v2.mp4`.
- `##` means a two-digit number, so one pattern can make Reel01 to Reel06.
- Versions like `_v2`, `-v3` or ` v3` at the end are understood. The highest version wins, and older ones are kept in the slot's history.
- If a new version lands after you stamped Sent, the slot gets flagged "Newer version since sent".
- Photo slots can match a whole folder (like `Stills_Selects`) and count the images inside.
- The app waits about 2 seconds after a file stops changing, so half-finished exports never get pinned.

**If a render doesn't show on a tile, it's almost always in the Inbox** because its name didn't match a pattern. Fix the slot's pattern (the Edit button on the detail card), or pin it by hand from the Inbox.

## Where things are saved

| What | Where |
|---|---|
| Each case's status | `<project>\<Documents folder>\Mango Deliverables\case.json` (travels with the project) |
| The home screen cache | `%APPDATA%\com.domesticmango.deliverables\index.json` |
| Your notes about the app | `D:\Dev\MangoDeliverables\NOTES.md` on the PC. On the laptop they're kept in the app's own folder (`%APPDATA%\com.domesticmango.deliverables\NOTES.md`). |

## Notes panel

The **NOTES** button in the bottom-right corner opens a side panel on any screen.
- Type a tweak or change you want, then press **Add note** (or Ctrl+Enter).
- Tick a note when it's done, or Edit / Delete it.
- They're saved to `NOTES.md` next to the app's code. Next time you ask Claude for changes, say "work through my notes" and it can read them.

## What you can tweak yourself

| You want to change… | Edit this file |
|---|---|
| Colours or fonts for the whole app | `src\styles\tokens.css` |
| The look of the home screen | `src\styles\home.css` |
| The look of a case file (tiles, detail card) | `src\styles\board.css` |
| The look of "Open a case" | `src\styles\plan.css` |
| Buttons, inputs, background | `src\styles\base.css` |
| The slot templates (Client event, etc.) | `src\plan.ts`, near the top (`TEMPLATES`) |
| Which file types count as renders | `src-tauri\src\matcher.rs` (`VIDEO_EXT`, `IMAGE_EXT`) |

While `pnpm tauri dev` is running, changes to `src\` show up as soon as you save. Changes to `src-tauri\` rebuild the app by themselves, which takes about a minute.

## Not built yet

- **Locations:** automatic checks of NAS, Google Drive and the SSD. For now you tick "Filed on" by hand.
- **Offload link:** reading Offload's project details. This needs one sample Offload file from a project's Documents folder.
- Thumbnails, GTA car shoots, and polish (stamp sounds, drag from Inbox) come later.
