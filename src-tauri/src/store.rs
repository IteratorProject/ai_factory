//! The factory's data on disk: one JSON file, written atomically, with hourly backups.
//! The web view owns the shape of the JSON; Rust only checks that it is JSON.

use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

const KEEP_BACKUPS: usize = 24;
static WRITE: Mutex<()> = Mutex::new(());

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Loaded {
    pub json: Option<String>,
    /// Set when state.json was damaged and a backup (or nothing) was used instead.
    pub warning: Option<String>,
}

pub fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn valid(text: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(text).map(|v| v.is_object()).unwrap_or(false)
}

fn backups(dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = fs::read_dir(dir.join("backups"))
        .map(|rd| rd.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "json")).collect())
        .unwrap_or_default();
    v.sort();
    v
}

pub fn load(dir: &Path) -> Result<Loaded, String> {
    let file = dir.join("state.json");
    if !file.exists() {
        return Ok(Loaded { json: None, warning: None });
    }
    // An unreadable file is an error, not an empty factory: the app must not start fresh and save over it.
    let bytes = fs::read(&file).map_err(|e| format!("Cannot read {}: {e}", file.display()))?;
    let text = String::from_utf8_lossy(&bytes).to_string();
    if valid(&text) {
        return Ok(Loaded { json: Some(text), warning: None });
    }
    let aside = dir.join(format!("state.damaged-{}.json", now_secs()));
    fs::rename(&file, &aside).map_err(|e| e.to_string())?;
    for b in backups(dir).into_iter().rev() {
        if let Ok(t) = fs::read_to_string(&b)
            && valid(&t) {
                let name = b.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                return Ok(Loaded { json: Some(t), warning: Some(format!("The saved data was damaged. Restored the backup {name}.")) });
            }
    }
    Ok(Loaded { json: None, warning: Some(format!("The saved data was damaged and there was no backup. The old file is {}.", aside.display())) })
}

pub fn write_atomic(file: &Path, text: &str) -> Result<(), String> {
    let dir = file.parent().ok_or("no parent folder")?;
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let tmp = file.with_extension("tmp");
    let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
    f.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
    f.sync_all().map_err(|e| e.to_string())?;
    fs::rename(&tmp, file).map_err(|e| e.to_string())
}

pub fn save(dir: &Path, json: &str) -> Result<(), String> {
    if !valid(json) {
        return Err("Refusing to save: not a JSON object".into());
    }
    let _guard = WRITE.lock().map_err(|e| e.to_string())?;
    let file = dir.join("state.json");
    if file.exists() {
        let b = dir.join("backups").join(format!("state-{}.json", now_secs() / 3600));
        if !b.exists() {
            fs::create_dir_all(dir.join("backups")).map_err(|e| e.to_string())?;
            fs::copy(&file, &b).map_err(|e| e.to_string())?;
            let all = backups(dir);
            for old in all.iter().take(all.len().saturating_sub(KEEP_BACKUPS)) {
                let _ = fs::remove_file(old);
            }
        }
    }
    write_atomic(&file, json)
}

/// The shared context other agents can read: context/INDEX.md and one file per project.
/// Replaces the files this function wrote before; names are checked, so nothing outside the folder is touched.
pub fn write_context(dir: &Path, files: &[(String, String)]) -> Result<String, String> {
    let _guard = WRITE.lock().map_err(|e| e.to_string())?;
    let ctx = dir.join("context");
    fs::create_dir_all(&ctx).map_err(|e| e.to_string())?;
    for (name, text) in files {
        let ok = name.ends_with(".md") && name.len() < 100 && name.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c)) && !name.starts_with('.');
        if !ok {
            return Err(format!("Bad context file name {name}"));
        }
        write_atomic(&ctx.join(name), text)?;
    }
    for e in fs::read_dir(&ctx).map_err(|e| e.to_string())?.flatten() {
        let n = e.file_name().to_string_lossy().to_string();
        if n.ends_with(".md") && !files.iter().any(|(f, _)| *f == n) {
            let _ = fs::remove_file(e.path());
        }
    }
    Ok(ctx.to_string_lossy().to_string())
}

#[cfg(test)]
pub mod tests {
    use super::*;

    pub fn temp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("aif-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn saves_loads_and_restores_a_backup() {
        let d = temp("store");
        assert!(load(&d).unwrap().json.is_none());
        save(&d, r#"{"a":1}"#).unwrap();
        save(&d, r#"{"a":2}"#).unwrap();
        assert_eq!(load(&d).unwrap().json.unwrap(), r#"{"a":2}"#);
        assert!(save(&d, "not json").is_err());
        assert_eq!(load(&d).unwrap().json.unwrap(), r#"{"a":2}"#);
        fs::write(d.join("state.json"), "{\"a\":").unwrap(); // a cut-off file
        let l = load(&d).unwrap();
        assert_eq!(l.json.unwrap(), r#"{"a":1}"#);
        assert!(l.warning.unwrap().contains("Restored"));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn context_names_are_checked() {
        let d = temp("ctx");
        write_context(&d, &[("INDEX.md".into(), "x".into()), ("a.md".into(), "y".into())]).unwrap();
        write_context(&d, &[("INDEX.md".into(), "x".into())]).unwrap();
        assert!(!d.join("context/a.md").exists());
        assert!(write_context(&d, &[("../evil.md".into(), "x".into())]).is_err());
        fs::remove_dir_all(&d).unwrap();
    }
}
