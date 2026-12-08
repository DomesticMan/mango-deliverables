//! Reading project folders, scanning the Render folder, and saving case.json.
//! Everything here only READS Jon's media. The one file written is case.json.

use crate::matcher::{self, split_ext};
use crate::model::*;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub const CASE_DIR: &str = "Mango Deliverables";
pub const CASE_FILE: &str = "case.json";

pub fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

fn ms(t: std::io::Result<SystemTime>) -> i64 {
    t.ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Top-level folder names inside a project, sorted.
fn top_folders(root: &Path) -> Vec<String> {
    let mut out: Vec<String> = fs::read_dir(root)
        .map(|rd| {
            rd.flatten()
                // fs::metadata follows shortcuts/junctions, so a linked Render folder still counts
                .filter(|e| fs::metadata(e.path()).map(|m| m.is_dir()).unwrap_or(false))
                .map(|e| e.file_name().to_string_lossy().to_string())
                .filter(|n| !n.starts_with('.') && !n.starts_with('$'))
                .collect()
        })
        .unwrap_or_default();
    out.sort_by_key(|n| n.to_lowercase());
    out
}

fn find_folder(folders: &[String], word: &str) -> String {
    folders
        .iter()
        .find(|f| f.to_lowercase().contains(word))
        .cloned()
        .unwrap_or_default()
}

/// Where case.json lives: <Documents folder>/Mango Deliverables/case.json,
/// or <project>/Mango Deliverables/case.json if there's no Documents folder.
pub fn case_path(root: &Path) -> PathBuf {
    let docs = find_folder(&top_folders(root), "document");
    let base = if docs.is_empty() { root.to_path_buf() } else { root.join(docs) };
    base.join(CASE_DIR).join(CASE_FILE)
}

/// "WD26 - World Drift Day 2026" -> ("WD26", "World Drift Day 2026")
fn split_folder_name(name: &str) -> (String, String) {
    match name.split_once(" - ") {
        Some((a, b)) if a.len() <= 12 && !a.contains(' ') => (a.trim().to_string(), b.trim().to_string()),
        _ => (String::new(), name.trim().to_string()),
    }
}

pub fn detect(path: &str) -> Result<ProjectInfo, String> {
    let root = PathBuf::from(path);
    if !root.is_dir() {
        return Err(format!("Folder not found: {path}"));
    }
    let folder_name = root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let folders = top_folders(&root);
    let render_folder = find_folder(&folders, "render");
    let documents_folder = find_folder(&folders, "document");
    let (code, name) = split_folder_name(&folder_name);

    // Anything in Documents that isn't ours is probably Offload's.
    let mut offload_files = Vec::new();
    if !documents_folder.is_empty() {
        collect_names(&root.join(&documents_folder), "", 2, &mut offload_files);
        offload_files.retain(|f| !f.starts_with(CASE_DIR));
    }
    let render_count = if render_folder.is_empty() {
        0
    } else {
        scan_render(&root.join(&render_folder)).len() as u32
    };
    Ok(ProjectInfo {
        path: path.to_string(),
        folder_name,
        code,
        name,
        has_case: case_path(&root).is_file(),
        folders,
        render_folder,
        documents_folder,
        offload_files,
        render_count,
    })
}

fn collect_names(dir: &Path, prefix: &str, depth: u32, out: &mut Vec<String>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let n = e.file_name().to_string_lossy().to_string();
        if n.starts_with('.') || n.starts_with('~') {
            continue;
        }
        let rel = if prefix.is_empty() { n.clone() } else { format!("{prefix}/{n}") };
        let is_dir = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
        if is_dir {
            if depth > 1 {
                collect_names(&e.path(), &rel, depth - 1, out);
            }
        } else if out.len() < 200 {
            out.push(rel);
        }
    }
}

/// Lists media files (up to 5 folders deep) and folders that hold images.
pub fn scan_render(dir: &Path) -> Vec<RenderFile> {
    let mut out = Vec::new();
    walk(dir, "", 5, &mut out);
    out.sort_by_key(|a| a.rel.to_lowercase());
    out
}

fn walk(dir: &Path, prefix: &str, depth: u32, out: &mut Vec<RenderFile>) -> u32 {
    let Ok(rd) = fs::read_dir(dir) else { return 0 };
    let mut images_here = 0u32;
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if name.starts_with('.') || name.starts_with('~') || name.starts_with('$') {
            continue;
        }
        let rel = if prefix.is_empty() { name.clone() } else { format!("{prefix}/{name}") };
        let Ok(meta) = fs::metadata(e.path()) else { continue };
        if meta.is_dir() {
            if depth == 0 {
                continue;
            }
            let imgs = walk(&e.path(), &rel, depth - 1, out);
            if imgs > 0 {
                out.push(RenderFile { rel, name, is_dir: true, size: 0, modified: ms(meta.modified()), count: imgs });
            }
        } else {
            let (_, ext) = split_ext(&name);
            if !matcher::is_media(ext) {
                continue;
            }
            if matcher::is_image(ext) {
                images_here += 1;
            }
            out.push(RenderFile { rel, name, is_dir: false, size: meta.len(), modified: ms(meta.modified()), count: 0 });
        }
    }
    images_here
}

/// Ignore files still being written (changed in the last 2 s).
const SETTLE_MS: i64 = 2000;

/// Points each slot at its newest matching render and rebuilds the inbox.
/// Keeps everything Jon set by hand (status, sent, posted, filed-on, notes).
pub fn apply_scan(case: &mut Case, files: &[RenderFile]) {
    let now = now_ms();
    let settled: Vec<&RenderFile> = files.iter().filter(|f| now - f.modified >= SETTLE_MS).collect();
    let mut used: HashSet<String> = HashSet::new();

    for slot in case.slots.iter_mut() {
        let want_dir = slot.kind == "photo";
        let mut best: Option<(&RenderFile, u32)> = None;
        if !slot.pinned.is_empty()
            && let Some(f) = settled.iter().find(|f| f.rel == slot.pinned) {
                best = Some((f, matcher::version_of(split_ext(&f.name).0)));
            }
        if best.is_none() && !slot.pattern.trim().is_empty() {
            for f in settled.iter() {
                // Photo slots match folders; others match files. Photo slots
                // also accept single images, so a one-image slot works.
                let ok_kind = if want_dir { f.is_dir || matcher::is_image(split_ext(&f.name).1) } else { !f.is_dir };
                if !ok_kind {
                    continue;
                }
                let stem = if f.is_dir { f.name.as_str() } else { split_ext(&f.name).0 };
                if !matcher::matches(&slot.pattern, stem) {
                    continue;
                }
                let v = matcher::version_of(stem);
                let better = match best {
                    None => true,
                    Some((b, bv)) => v > bv || (v == bv && f.modified > b.modified),
                };
                if better {
                    best = Some((f, v));
                }
            }
        }
        // Everything that matched this slot is "used" (older versions too).
        if !slot.pattern.trim().is_empty() {
            for f in settled.iter() {
                let stem = if f.is_dir { f.name.as_str() } else { split_ext(&f.name).0 };
                if matcher::matches(&slot.pattern, stem) {
                    used.insert(f.rel.clone());
                    // a matched folder also covers the images inside it
                    if f.is_dir {
                        let pre = format!("{}/", f.rel);
                        for g in settled.iter().filter(|g| g.rel.starts_with(&pre)) {
                            used.insert(g.rel.clone());
                        }
                    }
                }
            }
        }
        if !slot.pinned.is_empty() {
            used.insert(slot.pinned.clone());
        }

        match best {
            Some((f, v)) => {
                if !slot.file.is_empty() && slot.file != f.rel && !slot.history.contains(&slot.file) {
                    slot.history.push(slot.file.clone());
                }
                slot.file = f.rel.clone();
                slot.version = v;
                slot.size = f.size;
                slot.count = f.count;
                // A photo slot matching loose images counts all of them.
                if want_dir && !f.is_dir && slot.pinned.is_empty() {
                    slot.count = settled
                        .iter()
                        .filter(|g| !g.is_dir && matcher::is_image(split_ext(&g.name).1))
                        .filter(|g| matcher::matches(&slot.pattern, split_ext(&g.name).0))
                        .count() as u32;
                }
                slot.rendered_at = f.modified;
                if slot.status.is_empty() || slot.status == "planned" {
                    slot.status = "rendered".into();
                }
                if !slot.filed_on.iter().any(|x| x == "pc") {
                    slot.filed_on.insert(0, "pc".into());
                }
                slot.newer_since_sent = (slot.status == "sent" || slot.status == "posted")
                    && slot.sent.version > 0
                    && v > slot.sent.version;
            }
            None => {
                if slot.status.is_empty() || slot.status == "rendered" {
                    slot.status = "planned".into();
                    slot.file.clear();
                    slot.version = 0;
                }
                slot.newer_since_sent = false;
            }
        }
    }

    // Inbox: settled media that no slot claimed, skipping files inside folders already listed.
    let dirs: Vec<String> = settled.iter().filter(|f| f.is_dir).map(|f| format!("{}/", f.rel)).collect();
    case.inbox = settled
        .iter()
        .filter(|f| !used.contains(&f.rel))
        .filter(|f| f.is_dir || !dirs.iter().any(|d| f.rel.starts_with(d)))
        .map(|f| (*f).clone())
        .collect();
}

pub fn read_case(root: &Path) -> Result<Case, String> {
    let p = case_path(root);
    let text = fs::read_to_string(&p).map_err(|e| format!("Couldn't read {}: {e}", p.display()))?;
    serde_json::from_str(&text).map_err(|e| format!("case.json is damaged ({}): {e}", p.display()))
}

/// Writes to a temp file then renames, so a crash never leaves half a file.
pub fn write_case(root: &Path, case: &Case) -> Result<(), String> {
    let p = case_path(root);
    if let Some(dir) = p.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("Couldn't make {}: {e}", dir.display()))?;
    }
    let tmp = p.with_extension("json.tmp");
    let text = serde_json::to_string_pretty(case).map_err(|e| e.to_string())?;
    fs::write(&tmp, text).map_err(|e| format!("Couldn't write {}: {e}", tmp.display()))?;
    fs::rename(&tmp, &p).map_err(|e| format!("Couldn't save {}: {e}", p.display()))
}

pub fn render_dir(root: &Path, case: &Case) -> PathBuf {
    if !case.render_folder.is_empty() && root.join(&case.render_folder).is_dir() {
        return root.join(&case.render_folder);
    }
    let f = find_folder(&top_folders(root), "render");
    if f.is_empty() { root.join(&case.render_folder) } else { root.join(f) }
}

/// Read case.json, rescan renders, save if anything changed.
pub fn refresh(root: &Path) -> Result<Case, String> {
    let mut case = read_case(root)?;
    let before = serde_json::to_string(&case).unwrap_or_default();
    let dir = render_dir(root, &case);
    let files = scan_render(&dir);
    apply_scan(&mut case, &files);
    if serde_json::to_string(&case).unwrap_or_default() != before {
        write_case(root, &case)?;
    }
    Ok(case)
}

pub fn build_case(draft: NewCase) -> Case {
    let mut slots = Vec::new();
    let mut n = 0u32;
    for row in draft.rows.iter().filter(|r| r.count > 0) {
        for i in 1..=row.count {
            n += 1;
            let title = if row.count > 1 { format!("{} {:02}", row.title, i) } else { row.title.clone() };
            slots.push(Slot {
                no: format!("{:02}", n),
                group: if row.group.is_empty() { row.title.clone() } else { row.group.clone() },
                kind: if row.kind.is_empty() { "video".into() } else { row.kind.clone() },
                title,
                pattern: matcher::expand_pattern(&row.pattern, i, row.count),
                status: "planned".into(),
                ..Default::default()
            });
        }
    }
    Case {
        version: 1,
        code: draft.code,
        name: draft.name,
        library: if draft.library.is_empty() { "client".into() } else { draft.library },
        client: draft.client,
        tag: draft.tag,
        description: draft.description,
        due: draft.due,
        render_folder: draft.render_folder,
        created_at: now_ms(),
        offload: draft.offload,
        slots,
        inbox: Vec::new(),
    }
}

pub fn summarize(path: &str, c: &Case) -> Summary {
    let mut s = Summary {
        path: path.to_string(),
        code: c.code.clone(),
        name: c.name.clone(),
        library: c.library.clone(),
        client: c.client.clone(),
        tag: c.tag.clone(),
        description: c.description.clone(),
        due: c.due.clone(),
        created_at: c.created_at,
        online: true,
        total: c.slots.len() as u32,
        inbox: c.inbox.len() as u32,
        ..Default::default()
    };
    for sl in &c.slots {
        let ch = match sl.status.as_str() {
            "posted" => 'P',
            "sent" => 'S',
            "rendered" => 'R',
            _ => 'O',
        };
        s.bars.push(ch);
        match ch {
            'R' => s.waiting += 1,
            'S' | 'P' => s.out += 1,
            _ => {}
        }
        if ch != 'O' && sl.filed_on.len() < 2 {
            s.one_copy += 1;
        }
        if sl.newer_since_sent {
            s.newer += 1;
        }
        if sl.rendered_at > s.latest_at && !sl.file.is_empty() {
            s.latest_at = sl.rendered_at;
            s.latest_file = sl.file.rsplit('/').next().unwrap_or(&sl.file).to_string();
        }
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rf(rel: &str, modified: i64) -> RenderFile {
        let name = rel.rsplit('/').next().unwrap().to_string();
        RenderFile { rel: rel.into(), name, is_dir: false, size: 10, modified, count: 0 }
    }

    #[test]
    fn scan_picks_newest_version_and_fills_inbox() {
        let mut c = build_case(NewCase {
            code: "WD26".into(),
            rows: vec![SlotRow { group: "Reels".into(), title: "Reel".into(), kind: "reel".into(), pattern: "WD26_Reel##_9x16*".into(), count: 3 }],
            ..Default::default()
        });
        assert_eq!(c.slots.len(), 3);
        assert_eq!(c.slots[1].pattern, "WD26_Reel02_9x16*");
        let old = 1_000;
        let files = vec![
            rf("WD26_Reel01_9x16_v1.mp4", old),
            rf("WD26_Reel01_9x16_v2.mp4", old),
            rf("random_export.mov", old),
            rf("WD26_Reel03_9x16.mp4", now_ms()), // still being written
        ];
        apply_scan(&mut c, &files);
        assert_eq!(c.slots[0].file, "WD26_Reel01_9x16_v2.mp4");
        assert_eq!(c.slots[0].version, 2);
        assert_eq!(c.slots[0].status, "rendered");
        assert_eq!(c.slots[2].status, "planned");
        assert_eq!(c.inbox.len(), 1);
        assert_eq!(c.inbox[0].name, "random_export.mov");

        // Sent v2, then v3 lands -> flagged.
        c.slots[0].status = "sent".into();
        c.slots[0].sent.version = 2;
        let mut more = files.clone();
        more.push(rf("WD26_Reel01_9x16_v3.mp4", old));
        apply_scan(&mut c, &more);
        assert!(c.slots[0].newer_since_sent);
        assert_eq!(c.slots[0].status, "sent");
        let s = summarize("x", &c);
        assert_eq!(s.bars, "SOO");
        assert_eq!(s.newer, 1);
    }

    #[test]
    fn folder_name_split() {
        assert_eq!(split_folder_name("WD26 - World Drift Day 2026"), ("WD26".into(), "World Drift Day 2026".into()));
        assert_eq!(split_folder_name("Tray repaint"), ("".into(), "Tray repaint".into()));
    }
}

#[cfg(test)]
mod disk_tests {
    use super::*;

    #[test]
    fn real_folders_round_trip() {
        let root = std::env::temp_dir().join(format!("md-test-{}", now_ms()));
        for d in ["01 - Editing", "05 - Documents/Offload", "06 - Render/Stills_Selects"] {
            fs::create_dir_all(root.join(d)).unwrap();
        }
        fs::write(root.join("05 - Documents/Offload/project.json"), "{}").unwrap();
        for f in ["06 - Render/WD26_Hero_16x9_v1.mp4", "06 - Render/WD26_Hero_16x9_v2.mp4", "06 - Render/odd.mov",
                  "06 - Render/Stills_Selects/a.jpg", "06 - Render/Stills_Selects/b.jpg"] {
            fs::write(root.join(f), b"x").unwrap();
        }
        // pretend the files were written a while ago
        let old = SystemTime::now() - std::time::Duration::from_secs(60);
        for f in ["06 - Render/WD26_Hero_16x9_v1.mp4", "06 - Render/WD26_Hero_16x9_v2.mp4", "06 - Render/odd.mov",
                  "06 - Render/Stills_Selects/a.jpg", "06 - Render/Stills_Selects/b.jpg"] {
            fs::File::options().write(true).open(root.join(f)).unwrap().set_modified(old).unwrap();
        }
        fs::File::open(root.join("06 - Render/Stills_Selects")).unwrap().set_modified(old).unwrap();
        let path = root.to_string_lossy().to_string();
        let info = detect(&path).unwrap();
        assert_eq!(info.render_folder, "06 - Render");
        assert_eq!(info.documents_folder, "05 - Documents");
        assert_eq!(info.offload_files, vec!["Offload/project.json".to_string()]);
        assert!(!info.has_case);

        let case = build_case(NewCase {
            code: "WD26".into(),
            name: "World Drift Day".into(),
            render_folder: info.render_folder.clone(),
            rows: vec![
                SlotRow { group: "Main".into(), title: "Hero".into(), kind: "video".into(), pattern: "WD26_Hero*".into(), count: 1 },
                SlotRow { group: "Stills".into(), title: "Selects".into(), kind: "photo".into(), pattern: "Stills_*".into(), count: 1 },
            ],
            ..Default::default()
        });
        write_case(&root, &case).unwrap();
        assert!(root.join("05 - Documents/Mango Deliverables/case.json").is_file());
        let c = refresh(&root).unwrap();
        assert_eq!(c.slots[0].file, "WD26_Hero_16x9_v2.mp4");
        assert_eq!(c.slots[0].version, 2);
        assert_eq!(c.slots[1].file, "Stills_Selects");
        assert_eq!(c.slots[1].count, 2);
        assert_eq!(c.inbox.len(), 1);
        assert_eq!(c.inbox[0].name, "odd.mov");
        assert!(detect(&path).unwrap().has_case);
        fs::remove_dir_all(&root).unwrap();
    }
}
