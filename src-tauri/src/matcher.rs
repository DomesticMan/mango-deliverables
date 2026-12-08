//! Matching render names to slot patterns, and reading version numbers.
//!
//! Pattern rules (case-insensitive):
//!   `*` matches any run of characters (including none)
//!   `#` matches exactly one digit
//!   everything else matches itself
//! The pattern is tested against the file name without its extension.

/// True if `name` (no extension) matches `pattern`.
pub fn matches(pattern: &str, name: &str) -> bool {
    let p: Vec<char> = pattern.to_lowercase().chars().collect();
    let n: Vec<char> = name.to_lowercase().chars().collect();
    // Classic wildcard match with backtracking on the last `*`.
    let (mut pi, mut ni) = (0usize, 0usize);
    let (mut star, mut mark) = (None::<usize>, 0usize);
    while ni < n.len() {
        if pi < p.len() && (p[pi] == n[ni] || (p[pi] == '#' && n[ni].is_ascii_digit())) {
            pi += 1;
            ni += 1;
        } else if pi < p.len() && p[pi] == '*' {
            star = Some(pi);
            mark = ni;
            pi += 1;
        } else if let Some(s) = star {
            pi = s + 1;
            mark += 1;
            ni = mark;
        } else {
            return false;
        }
    }
    while pi < p.len() && p[pi] == '*' {
        pi += 1;
    }
    pi == p.len()
}

/// Reads a version from the end of a name: `_v3`, `-v3`, ` v3`, `.v3` or `v03`.
/// Returns 1 when there is no version mark.
pub fn version_of(stem: &str) -> u32 {
    let lower = stem.to_lowercase();
    let b = lower.as_bytes();
    // Walk back over trailing digits.
    let mut end = b.len();
    while end > 0 && !b[end - 1].is_ascii_digit() {
        // allow trailing junk like "_final"? No: version must be last, but tolerate spaces.
        if b[end - 1] == b' ' {
            end -= 1;
        } else {
            break;
        }
    }
    let mut start = end;
    while start > 0 && b[start - 1].is_ascii_digit() {
        start -= 1;
    }
    if start == end || start == 0 {
        return 1;
    }
    if b[start - 1] != b'v' {
        return 1;
    }
    // The `v` must start the word: beginning, or after a separator.
    if start >= 2 {
        let sep = b[start - 2];
        if !(sep == b'_' || sep == b'-' || sep == b' ' || sep == b'.') {
            return 1;
        }
    }
    lower[start..end].parse().unwrap_or(1)
}

/// Splits "name.ext" into ("name", "ext").
pub fn split_ext(file: &str) -> (&str, &str) {
    match file.rfind('.') {
        Some(i) if i > 0 => (&file[..i], &file[i + 1..]),
        _ => (file, ""),
    }
}

/// Makes the pattern for slot `i` (1-based) of a planner row.
/// `##` becomes the two-digit number. With no `#` and more than one slot,
/// the number is added before the first `*` (or at the end).
pub fn expand_pattern(pattern: &str, i: u32, count: u32) -> String {
    let nn = format!("{:02}", i);
    if pattern.contains("##") {
        return pattern.replacen("##", &nn, 1);
    }
    if pattern.contains('#') {
        return pattern.replacen('#', &i.to_string(), 1);
    }
    if count <= 1 {
        return pattern.to_string();
    }
    match pattern.find('*') {
        Some(k) => format!("{}{}{}", &pattern[..k], nn, &pattern[k..]),
        None => format!("{}{}", pattern, nn),
    }
}

pub const VIDEO_EXT: &[&str] = &["mp4", "mov", "mxf", "mkv", "m4v", "avi", "webm", "wmv", "mts", "m2ts", "mpg", "mpeg", "braw"];
pub const IMAGE_EXT: &[&str] = &["jpg", "jpeg", "png", "tif", "tiff", "webp", "heic", "psd", "gif", "exr", "dpx", "dng", "tga", "bmp", "avif"];
pub const AUDIO_EXT: &[&str] = &["wav", "mp3", "aac", "m4a", "flac"];

pub fn is_media(ext: &str) -> bool {
    let e = ext.to_lowercase();
    VIDEO_EXT.contains(&e.as_str()) || IMAGE_EXT.contains(&e.as_str()) || AUDIO_EXT.contains(&e.as_str())
}

pub fn is_image(ext: &str) -> bool {
    IMAGE_EXT.contains(&ext.to_lowercase().as_str())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wildcard_and_digits() {
        assert!(matches("WD26_Reel03_9x16*", "WD26_Reel03_9x16_v3"));
        assert!(matches("wd26_reel##_9x16*", "WD26_Reel07_9x16"));
        assert!(!matches("WD26_Reel##_9x16*", "WD26_ReelA7_9x16"));
        assert!(matches("*hero*", "WD26_Hero_16x9_v2"));
        assert!(!matches("WD26_Hero", "WD26_Hero_v2"));
        assert!(matches("Stills_*", "Stills_Selects"));
        assert!(matches("*", "anything"));
    }

    #[test]
    fn versions() {
        assert_eq!(version_of("WD26_Reel03_9x16_v3"), 3);
        assert_eq!(version_of("Hero-v12"), 12);
        assert_eq!(version_of("Hero v2"), 2);
        assert_eq!(version_of("Hero_V04"), 4);
        assert_eq!(version_of("WD26_Reel03_9x16"), 1);
        assert_eq!(version_of("Rev3"), 1);
        assert_eq!(version_of("v2"), 2);
    }

    #[test]
    fn expanding() {
        assert_eq!(expand_pattern("WD26_Reel##_9x16*", 3, 6), "WD26_Reel03_9x16*");
        assert_eq!(expand_pattern("Short*", 2, 3), "Short02*");
        assert_eq!(expand_pattern("Hero*", 1, 1), "Hero*");
    }
}
