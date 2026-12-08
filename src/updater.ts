// Auto-update: a few seconds after start-up, ask GitHub if there's a newer version.
// If there is, show a small bar at the bottom. "Update now" downloads it, installs it
// and restarts the app. Errors (offline, GitHub down) are ignored quietly.
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

let bar: HTMLDivElement | null = null;

function show(html: string) {
  if (!bar) {
    bar = document.createElement("div");
    bar.className = "update-bar";
    document.body.appendChild(bar); // outside #app, so screen redraws don't wipe it
  }
  bar.innerHTML = html;
}

function hide() {
  bar?.remove();
  bar = null;
}

async function install(update: Update) {
  let total = 0;
  let got = 0;
  show(`<span>Downloading version ${update.version}…</span>`);
  try {
    await update.downloadAndInstall((ev) => {
      if (ev.event === "Started") total = ev.data.contentLength ?? 0;
      if (ev.event === "Progress") {
        got += ev.data.chunkLength;
        if (total) show(`<span>Downloading version ${update.version}… ${Math.round((got / total) * 100)}%</span>`);
      }
      if (ev.event === "Finished") show(`<span>Installing… the app will restart by itself.</span>`);
    });
    await relaunch();
  } catch (e) {
    show(`<span>The update didn't work. It'll try again next time you open the app.</span><button data-up="later">OK</button>`);
    console.error("update failed", e);
  }
}

async function look() {
  try {
    const update = await check();
    if (!update) return;
    show(
      `<span><b>New version ${update.version}</b> is ready.</span>` +
        `<button data-up="now" class="primary">Update now</button>` +
        `<button data-up="later">Later</button>`,
    );
    bar!.onclick = (ev) => {
      const act = (ev.target as HTMLElement).closest<HTMLElement>("[data-up]")?.dataset.up;
      if (act === "now") install(update);
      if (act === "later") hide();
    };
  } catch (e) {
    console.warn("update check skipped", e);
  }
}

export function startUpdateCheck() {
  // Only in the installed app, not while live-editing with `pnpm tauri dev`.
  if (import.meta.env.DEV) return;
  setTimeout(look, 4000);
  setInterval(look, 6 * 60 * 60 * 1000); // and every 6 hours if left open
}
