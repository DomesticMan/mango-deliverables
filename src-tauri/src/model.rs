//! Data saved in each project's case.json, plus the small summary the home screen uses.

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Case {
    pub version: u32,
    pub code: String,
    pub name: String,
    /// client | gta | personal
    pub library: String,
    pub client: String,
    pub tag: String,
    pub description: String,
    /// yyyy-mm-dd or empty
    pub due: String,
    /// Folder name inside the project, e.g. "06 - Render"
    pub render_folder: String,
    pub created_at: i64,
    pub offload: Offload,
    pub slots: Vec<Slot>,
    /// Renders that matched no slot. Rebuilt on every scan.
    pub inbox: Vec<RenderFile>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Offload {
    pub found: bool,
    pub files: Vec<String>,
    pub shoot: String,
    pub footage: String,
    pub cameras: String,
    pub note: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Slot {
    pub no: String,
    pub group: String,
    /// video | reel | photo
    pub kind: String,
    pub title: String,
    /// Name pattern: `*` = anything, `#` = one digit. Case-insensitive.
    pub pattern: String,
    /// A render pinned by hand (path relative to the render folder). Wins over the pattern.
    pub pinned: String,
    /// Current render (path relative to the render folder), empty if none yet.
    pub file: String,
    pub version: u32,
    pub size: u64,
    pub rendered_at: i64,
    /// For photo slots: how many images are in the matched folder.
    pub count: u32,
    /// planned | rendered | sent | posted
    pub status: String,
    pub sent: Sent,
    pub posted: Posted,
    /// pc | nas | gdrive | ssd
    pub filed_on: Vec<String>,
    pub notes: String,
    /// Older versions seen for this slot.
    pub history: Vec<String>,
    /// Set by the scan: a newer version landed after it was sent.
    pub newer_since_sent: bool,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Sent {
    pub how: String,
    pub link: String,
    pub at: i64,
    /// Which version was sent.
    pub version: u32,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Posted {
    #[serde(rename = "where")]
    pub where_: Vec<String>,
    pub at: i64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct RenderFile {
    /// Path relative to the render folder, with forward slashes.
    pub rel: String,
    pub name: String,
    pub is_dir: bool,
    pub size: u64,
    pub modified: i64,
    /// Images inside, for folders.
    pub count: u32,
}

/// What the home screen needs for one case. Kept in the app's index.json.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Summary {
    pub path: String,
    pub code: String,
    pub name: String,
    pub library: String,
    pub client: String,
    pub tag: String,
    pub description: String,
    pub due: String,
    /// One letter per slot: O planned, R rendered, S sent, P posted.
    pub bars: String,
    pub total: u32,
    pub waiting: u32,
    pub out: u32,
    pub one_copy: u32,
    pub newer: u32,
    pub inbox: u32,
    pub latest_file: String,
    pub latest_at: i64,
    pub created_at: i64,
    /// False if the project folder couldn't be found last time we looked.
    pub online: bool,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Index {
    pub cases: Vec<Summary>,
}

/// What "Open a case" learns from a folder before the case exists.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ProjectInfo {
    pub path: String,
    pub folder_name: String,
    pub code: String,
    pub name: String,
    pub folders: Vec<String>,
    pub render_folder: String,
    pub documents_folder: String,
    pub has_case: bool,
    pub offload_files: Vec<String>,
    pub render_count: u32,
}

/// One row of the slot planner. `count` slots are made from it.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SlotRow {
    pub group: String,
    pub title: String,
    pub kind: String,
    pub pattern: String,
    pub count: u32,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct NewCase {
    pub code: String,
    pub name: String,
    pub library: String,
    pub client: String,
    pub tag: String,
    pub description: String,
    pub due: String,
    pub render_folder: String,
    pub offload: Offload,
    pub rows: Vec<SlotRow>,
}
