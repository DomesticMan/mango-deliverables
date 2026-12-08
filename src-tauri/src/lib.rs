//! Mango Deliverables: Tauri commands, the app index, and render-folder watching.

mod matcher;
mod model;
mod notes;
mod project;

use model::*;
use notify::{RecursiveMode, Watcher};
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

/// Wait this long after the last change in a Render folder before rescanning,
/// so a render that's still being written isn't pinned half-done.
const QUIET: Duration = Duration::from_millis(2300);

struct Inner {
    data_dir: PathBuf,
    index: Mutex<Index>,
    /// Render folder -> case root, for every case being watched.
    watched: Mutex<HashMap<PathBuf, String>>,
    watcher: Mutex<Option<notify::RecommendedWatcher>>,
    /// Only one read-modify-write of any case.json at a time.
    io: Mutex<()>,
}

#[derive(Clone)]
struct AppState(Arc<Inner>);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct CaseUpdated {
    path: String,
    summary: Summary,
    case: Option<Case>,
}

impl AppState {
    fn index_path(&self) -> PathBuf {
        self.0.data_dir.join("index.json")
    }

    fn load_index(&self) {
        if let Ok(text) = fs::read_to_string(self.index_path())
            && let Ok(ix) = serde_json::from_str::<Index>(&text) {
                *self.0.index.lock().unwrap() = ix;
            }
    }

    fn save_index(&self) {
        let ix = self.0.index.lock().unwrap().clone();
        let _ = fs::create_dir_all(&self.0.data_dir);
        let tmp = self.index_path().with_extension("json.tmp");
        if let Ok(text) = serde_json::to_string(&ix)
            && fs::write(&tmp, text).is_ok() {
                let _ = fs::rename(&tmp, self.index_path());
            }
    }

    fn put_summary(&self, s: Summary) {
        {
            let mut ix = self.0.index.lock().unwrap();
            match ix.cases.iter_mut().find(|c| same_path(&c.path, &s.path)) {
                Some(slot) => *slot = s,
                None => ix.cases.push(s),
            }
        }
        self.save_index();
    }

    fn watch(&self, root: &str, case: &Case) {
        let dir = project::render_dir(Path::new(root), case);
        if !dir.is_dir() {
            return;
        }
        let mut w = self.0.watcher.lock().unwrap();
        if let Some(w) = w.as_mut()
            && w.watch(&dir, RecursiveMode::Recursive).is_ok() {
                self.0.watched.lock().unwrap().insert(dir, root.to_string());
            }
    }

    fn unwatch(&self, root: &str) {
        let dirs: Vec<PathBuf> = self
            .0
            .watched
            .lock()
            .unwrap()
            .iter()
            .filter(|(_, r)| same_path(r, root))
            .map(|(d, _)| d.clone())
            .collect();
        let mut w = self.0.watcher.lock().unwrap();
        for d in dirs {
            if let Some(w) = w.as_mut() {
                let _ = w.unwatch(&d);
            }
            self.0.watched.lock().unwrap().remove(&d);
        }
    }

    /// Rescan one case and tell the window.
    fn refresh_and_emit(&self, app: &AppHandle, root: &str, with_case: bool) {
        let result = {
            let _g = self.0.io.lock().unwrap();
            project::refresh(Path::new(root))
        };
        match result {
            Ok(case) => {
                let s = project::summarize(root, &case);
                self.put_summary(s.clone());
                let _ = app.emit("case-updated", CaseUpdated { path: root.into(), summary: s, case: if with_case { Some(case) } else { None } });
            }
            Err(_) => {
                // Project not reachable (drive unplugged, moved). Keep it, mark offline.
                let s = {
                    let mut ix = self.0.index.lock().unwrap();
                    ix.cases.iter_mut().find(|c| same_path(&c.path, root)).map(|c| {
                        c.online = false;
                        c.clone()
                    })
                };
                if let Some(s) = s {
                    self.save_index();
                    let _ = app.emit("case-updated", CaseUpdated { path: root.into(), summary: s, case: None });
                }
            }
        }
    }
}

fn same_path(a: &str, b: &str) -> bool {
    let n = |s: &str| s.replace('\\', "/").trim_end_matches('/').to_lowercase();
    n(a) == n(b)
}

/// Starts the folder watcher and the thread that turns bursts of changes into one rescan.
fn start_watcher(app: AppHandle, state: AppState) {
    let (tx, rx) = channel::<PathBuf>();
    let tx: Sender<PathBuf> = tx;
    let watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        if let Ok(ev) = res {
            for p in ev.paths {
                let _ = tx.send(p);
            }
        }
    });
    match watcher {
        Ok(w) => *state.0.watcher.lock().unwrap() = Some(w),
        Err(e) => eprintln!("watcher failed to start: {e}"),
    }

    std::thread::spawn(move || {
        let mut pending: HashMap<String, Instant> = HashMap::new();
        loop {
            match rx.recv_timeout(Duration::from_millis(400)) {
                Ok(p) => {
                    let root = state
                        .0
                        .watched
                        .lock()
                        .unwrap()
                        .iter()
                        .find(|(dir, _)| p.starts_with(dir))
                        .map(|(_, r)| r.clone());
                    if let Some(r) = root {
                        pending.insert(r, Instant::now());
                    }
                }
                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
                Err(_) => break,
            }
            let ready: Vec<String> = pending.iter().filter(|(_, t)| t.elapsed() >= QUIET).map(|(r, _)| r.clone()).collect();
            for r in ready {
                pending.remove(&r);
                state.refresh_and_emit(&app, &r, true);
            }
        }
    });
}

// ---------- commands ----------

/// Instant: the cached list for the home screen.
#[tauri::command]
fn list_cases(state: State<AppState>) -> Vec<Summary> {
    state.0.index.lock().unwrap().cases.clone()
}

/// Rescan every case in the background; results arrive as "case-updated" events.
#[tauri::command]
fn refresh_all(app: AppHandle, state: State<AppState>) {
    let st = state.inner().clone();
    std::thread::spawn(move || {
        let roots: Vec<String> = st.0.index.lock().unwrap().cases.iter().map(|c| c.path.clone()).collect();
        for r in roots {
            st.refresh_and_emit(&app, &r, false);
            if let Ok(c) = project::read_case(Path::new(&r)) {
                st.watch(&r, &c);
            }
        }
        let _ = app.emit("refresh-done", ());
    });
}

#[tauri::command]
fn detect_project(path: String) -> Result<ProjectInfo, String> {
    project::detect(&path)
}

#[tauri::command]
fn create_case(path: String, draft: NewCase, state: State<AppState>) -> Result<Case, String> {
    let root = PathBuf::from(&path);
    if project::case_path(&root).is_file() {
        return Err("This folder already has a case file. Use \"Add existing\" to open it.".into());
    }
    let case = project::build_case(draft);
    let case = {
        let _g = state.0.io.lock().unwrap();
        project::write_case(&root, &case)?;
        project::refresh(&root)?
    };
    state.put_summary(project::summarize(&path, &case));
    state.watch(&path, &case);
    Ok(case)
}

/// Register a folder that already has a case.json (e.g. moved from another PC).
#[tauri::command]
fn add_existing(path: String, state: State<AppState>) -> Result<Case, String> {
    let case = {
        let _g = state.0.io.lock().unwrap();
        project::refresh(Path::new(&path))?
    };
    state.put_summary(project::summarize(&path, &case));
    state.watch(&path, &case);
    Ok(case)
}

#[tauri::command]
fn load_case(path: String, state: State<AppState>) -> Result<Case, String> {
    let case = {
        let _g = state.0.io.lock().unwrap();
        project::refresh(Path::new(&path))?
    };
    state.put_summary(project::summarize(&path, &case));
    Ok(case)
}

/// Save edits from the window. The scan is re-applied so file info is always current.
#[tauri::command]
fn save_case(path: String, case: Case, state: State<AppState>) -> Result<Case, String> {
    let root = PathBuf::from(&path);
    let mut case = case;
    {
        let _g = state.0.io.lock().unwrap();
        let files = project::scan_render(&project::render_dir(&root, &case));
        project::apply_scan(&mut case, &files);
        project::write_case(&root, &case)?;
    }
    state.put_summary(project::summarize(&path, &case));
    Ok(case)
}

/// Takes a case off the home screen. The case.json file stays in the project.
#[tauri::command]
fn remove_case(path: String, state: State<AppState>) {
    state.unwatch(&path);
    state.0.index.lock().unwrap().cases.retain(|c| !same_path(&c.path, &path));
    state.save_index();
}

#[tauri::command]
fn open_folder(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let cmd = "explorer";
    #[cfg(target_os = "macos")]
    let cmd = "open";
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let cmd = "xdg-open";
    std::process::Command::new(cmd).arg(&path).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Jon's notes about the app (NOTES.md).
#[tauri::command]
fn read_notes(state: State<AppState>) -> (String, String) {
    let d = &state.0.data_dir;
    (notes::read(d), notes::notes_path(d).display().to_string())
}

#[tauri::command]
fn write_notes(text: String, state: State<AppState>) -> Result<String, String> {
    notes::write(&state.0.data_dir, &text)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            let data_dir = app.path().app_data_dir().unwrap_or_else(|_| PathBuf::from("."));
            let state = AppState(Arc::new(Inner {
                data_dir,
                index: Mutex::new(Index::default()),
                watched: Mutex::new(HashMap::new()),
                watcher: Mutex::new(None),
                io: Mutex::new(()),
            }));
            state.load_index();
            start_watcher(app.handle().clone(), state.clone());
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_cases,
            refresh_all,
            detect_project,
            create_case,
            add_existing,
            load_case,
            save_case,
            remove_case,
            open_folder,
            read_notes,
            write_notes
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
