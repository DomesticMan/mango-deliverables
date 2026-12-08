//! Jon's notes about the app itself: tweaks and changes he wants.
//! Saved as plain Markdown so a future Claude session can read them.
//! Never touches Jon's media.

use std::fs;
use std::path::{Path, PathBuf};

pub const NOTES_FILE: &str = "NOTES.md";

/// Where Jon's source folder usually lives on his PC. Builds made online (GitHub)
/// don't know it, so look here too.
const PC_SOURCE: &str = r"D:\Dev\MangoDeliverables";

/// The app's own source folder (e.g. D:\Dev\MangoDeliverables) when it exists,
/// so the notes sit next to HANDOVER.md. Otherwise the app's data folder
/// (e.g. on the laptop).
pub fn notes_path(data_dir: &Path) -> PathBuf {
    let built_here = Path::new(env!("CARGO_MANIFEST_DIR")).parent().map(|p| p.to_path_buf());
    let candidates = built_here.into_iter().chain(std::iter::once(PathBuf::from(PC_SOURCE)));
    for dir in candidates {
        if dir.join("HANDOVER.md").is_file() {
            return dir.join(NOTES_FILE);
        }
    }
    data_dir.join(NOTES_FILE)
}

pub fn read(data_dir: &Path) -> String {
    fs::read_to_string(notes_path(data_dir)).unwrap_or_default()
}

/// Temp file then rename, like case.json.
pub fn write(data_dir: &Path, text: &str) -> Result<String, String> {
    let p = notes_path(data_dir);
    if let Some(dir) = p.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("Couldn't make {}: {e}", dir.display()))?;
    }
    let tmp = p.with_extension("md.tmp");
    fs::write(&tmp, text).map_err(|e| format!("Couldn't write {}: {e}", tmp.display()))?;
    fs::rename(&tmp, &p).map_err(|e| format!("Couldn't save {}: {e}", p.display()))?;
    Ok(p.display().to_string())
}
