//! Import a project from local folders.
//!
//! Safety rules (keep them):
//! - Everything here only READS. Nothing writes inside the scanned folders.
//! - Secret-looking files (.env*, keys, credentials, secrets folders) are never opened, and their names are only counted.
//! - The dispatcher runs `claude -p` with no tools, no MCP servers and no user settings, so it only sees the text we send.

use serde::Serialize;
use std::collections::BTreeMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

const SKIP_DIRS: &[&str] = &[
    "node_modules", ".git", ".next", "dist", "build", "out", "target", ".venv", "venv", "__pycache__",
    ".turbo", "coverage", ".cache", ".pnpm-store", ".idea", ".vscode", "gen",
];
const IMAGE_EXT: &[&str] = &["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"];
const MAX_ENTRIES: usize = 20_000;
const MAX_TEXT: usize = 6_000;

/// Names that must never be opened (case-insensitive).
pub fn is_secret_name(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    n == ".env"
        || n.starts_with(".env.")
        || n.ends_with(".env")
        || n == ".pgpass"
        || n == ".npmrc"
        || n == ".netrc"
        || n.starts_with("id_rsa")
        || n.starts_with("id_ed25519")
        || n.ends_with(".pem")
        || n.ends_with(".key")
        || n.ends_with(".p12")
        || n.ends_with(".pfx")
        || n.contains("secret")
        || n.contains("credential")
        || n.ends_with(".token")
        || n == "token.json"
        || n == "auth.json"
}

/// The claude CLI: on PATH, or in ~/.local/bin (apps started from the desktop often lack that on PATH).
fn claude_bin() -> PathBuf {
    if let Ok(path) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path) {
            let c = dir.join("claude");
            if c.is_file() {
                return c;
            }
        }
    }
    let home = std::env::var("HOME").unwrap_or_default();
    PathBuf::from(home).join(".local/bin/claude")
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct GitInfo {
    remote: Option<String>,
    branch: Option<String>,
    commits: Vec<String>,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PackageInfo {
    name: Option<String>,
    scripts: Vec<String>,
    dependencies: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TopEntry {
    name: String,
    is_dir: bool,
    files: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocFile {
    path: String,
    excerpt: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderScan {
    path: String,
    name: String,
    readme: Option<String>,
    agent_notes: Option<String>,
    package: Option<PackageInfo>,
    git: Option<GitInfo>,
    top_level: Vec<TopEntry>,
    ext_counts: Vec<(String, usize)>,
    file_count: usize,
    images: Vec<String>,
    docs: Vec<String>,
    skipped_secrets: usize,
    truncated: bool,
}

fn read_text(path: &Path, max: usize) -> Option<String> {
    let name = path.file_name()?.to_string_lossy().to_string();
    if is_secret_name(&name) {
        return None;
    }
    let meta = fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() > 2_000_000 {
        return None;
    }
    let text = fs::read_to_string(path).ok()?;
    let mut cut: String = text.chars().take(max).collect();
    if text.chars().count() > max {
        cut.push_str("\n…");
    }
    Some(cut)
}

fn git(dir: &Path, args: &[&str]) -> Option<String> {
    let out = Command::new("git").arg("-C").arg(dir).args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if s.is_empty() { None } else { Some(s) }
}

fn git_info(dir: &Path) -> Option<GitInfo> {
    if !dir.join(".git").exists() {
        return None;
    }
    Some(GitInfo {
        remote: git(dir, &["remote", "get-url", "origin"]),
        branch: git(dir, &["rev-parse", "--abbrev-ref", "HEAD"]),
        commits: git(dir, &["log", "--oneline", "-15"])
            .map(|s| s.lines().map(String::from).collect())
            .unwrap_or_default(),
    })
}

fn package_info(dir: &Path) -> Option<PackageInfo> {
    let text = read_text(&dir.join("package.json"), 200_000)?;
    let v: serde_json::Value = serde_json::from_str(&text).ok()?;
    let keys = |k: &str| -> Vec<String> {
        v.get(k).and_then(|o| o.as_object()).map(|o| o.keys().cloned().collect()).unwrap_or_default()
    };
    let mut deps = keys("dependencies");
    deps.extend(keys("devDependencies"));
    Some(PackageInfo {
        name: v.get("name").and_then(|n| n.as_str()).map(String::from),
        scripts: keys("scripts"),
        dependencies: deps,
    })
}

struct Walk {
    root: PathBuf,
    entries: usize,
    files: usize,
    exts: BTreeMap<String, usize>,
    images: Vec<String>,
    docs: Vec<String>,
    secrets: usize,
    truncated: bool,
}

impl Walk {
    fn visit(&mut self, dir: &Path, depth: usize) -> usize {
        let Ok(rd) = fs::read_dir(dir) else { return 0 };
        let mut count = 0;
        for e in rd.flatten() {
            if self.entries >= MAX_ENTRIES {
                self.truncated = true;
                return count;
            }
            self.entries += 1;
            let name = e.file_name().to_string_lossy().to_string();
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_symlink() {
                continue;
            }
            if is_secret_name(&name) {
                self.secrets += 1;
                continue;
            }
            if ft.is_dir() {
                if SKIP_DIRS.contains(&name.as_str()) || depth > 12 {
                    continue;
                }
                count += self.visit(&e.path(), depth + 1);
            } else if ft.is_file() {
                count += 1;
                self.files += 1;
                let rel = e.path().strip_prefix(&self.root).map(|p| p.to_string_lossy().to_string()).unwrap_or(name.clone());
                let ext = Path::new(&name).extension().map(|x| x.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
                if !ext.is_empty() {
                    *self.exts.entry(ext.clone()).or_default() += 1;
                }
                if IMAGE_EXT.contains(&ext.as_str()) && self.images.len() < 200 {
                    self.images.push(rel);
                } else if (ext == "md" || ext == "mdx") && self.docs.len() < 60 {
                    self.docs.push(rel);
                }
            }
        }
        count
    }
}

pub fn scan(path: &str) -> Result<FolderScan, String> {
    let expanded = if let Some(rest) = path.strip_prefix("~/") {
        PathBuf::from(std::env::var("HOME").unwrap_or_default()).join(rest)
    } else {
        PathBuf::from(path)
    };
    let root = fs::canonicalize(&expanded).map_err(|e| format!("Cannot open {path}: {e}"))?;
    if !root.is_dir() {
        return Err(format!("{path} is not a folder"));
    }
    let mut w = Walk {
        root: root.clone(), entries: 0, files: 0, exts: BTreeMap::new(), images: vec![], docs: vec![], secrets: 0,
        truncated: false,
    };
    let mut top = vec![];
    if let Ok(rd) = fs::read_dir(&root) {
        let mut items: Vec<_> = rd.flatten().collect();
        items.sort_by_key(|e| e.file_name());
        for e in items {
            let name = e.file_name().to_string_lossy().to_string();
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_symlink() {
                continue;
            }
            if is_secret_name(&name) {
                w.secrets += 1;
                continue;
            }
            if ft.is_dir() {
                if SKIP_DIRS.contains(&name.as_str()) {
                    continue;
                }
                let n = w.visit(&e.path(), 1);
                top.push(TopEntry { name, is_dir: true, files: n });
            } else {
                w.visit_file(&e.path(), &name);
                top.push(TopEntry { name, is_dir: false, files: 1 });
            }
        }
    }
    let readme = ["README.md", "readme.md", "README", "README.txt"].iter().find_map(|f| read_text(&root.join(f), MAX_TEXT));
    let agent_notes = ["AGENTS.md", "CLAUDE.md"].iter().find_map(|f| read_text(&root.join(f), 3_000));
    let mut exts: Vec<(String, usize)> = w.exts.into_iter().collect();
    exts.sort_by(|a, b| b.1.cmp(&a.1));
    exts.truncate(12);
    Ok(FolderScan {
        name: root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
        path: root.to_string_lossy().to_string(),
        readme,
        agent_notes,
        package: package_info(&root),
        git: git_info(&root),
        top_level: top,
        ext_counts: exts,
        file_count: w.files,
        images: w.images,
        docs: w.docs,
        skipped_secrets: w.secrets,
        truncated: w.truncated,
    })
}

impl Walk {
    fn visit_file(&mut self, path: &Path, name: &str) {
        self.files += 1;
        let ext = Path::new(name).extension().map(|x| x.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
        if !ext.is_empty() {
            *self.exts.entry(ext.clone()).or_default() += 1;
        }
        let rel = path.strip_prefix(&self.root).map(|p| p.to_string_lossy().to_string()).unwrap_or(name.to_string());
        if IMAGE_EXT.contains(&ext.as_str()) {
            self.images.push(rel);
        } else if ext == "md" || ext == "mdx" {
            self.docs.push(rel);
        }
    }
}

const DISPATCH_MODELS: &[&str] = &["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"];
const DISPATCH_EFFORTS: &[&str] = &["low", "medium", "high"];

/// Runs the dispatcher: `claude -p` with no tools. `prompt` goes on stdin; `schema` is the JSON schema of the answer.
/// Returns the structured JSON answer.
pub fn dispatch(prompt: &str, system: &str, schema: &str, model: &str, effort: &str) -> Result<serde_json::Value, String> {
    if !DISPATCH_MODELS.contains(&model) || !DISPATCH_EFFORTS.contains(&effort) {
        return Err(format!("Model {model} / effort {effort} is not allowed for the dispatcher"));
    }
    serde_json::from_str::<serde_json::Value>(schema).map_err(|e| format!("Bad schema: {e}"))?;
    let tmp = std::env::temp_dir();
    let mut child = Command::new(claude_bin())
        .current_dir(&tmp)
        .args([
            "-p", "--model", model, "--effort", effort, "--tools", "", "--strict-mcp-config", "--setting-sources", "",
            "--no-session-persistence", "--output-format", "json", "--json-schema", schema, "--system-prompt", system,
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start the claude CLI: {e}. Is it installed and on PATH?"))?;
    child.stdin.take().ok_or("no stdin")?.write_all(prompt.as_bytes()).map_err(|e| e.to_string())?;

    let start = Instant::now();
    loop {
        match child.try_wait().map_err(|e| e.to_string())? {
            Some(_) => break,
            None if start.elapsed() > Duration::from_secs(300) => {
                let _ = child.kill();
                return Err("The dispatcher took longer than 5 minutes and was stopped.".into());
            }
            None => std::thread::sleep(Duration::from_millis(200)),
        }
    }
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    let stdout = String::from_utf8_lossy(&out.stdout);
    let v: serde_json::Value = serde_json::from_str(stdout.trim()).map_err(|_| {
        let err = String::from_utf8_lossy(&out.stderr);
        format!("The dispatcher gave no JSON. {}", err.chars().take(400).collect::<String>())
    })?;
    if v.get("is_error").and_then(|b| b.as_bool()).unwrap_or(false) {
        return Err(format!("The dispatcher failed: {}", v.get("result").and_then(|r| r.as_str()).unwrap_or("unknown error")));
    }
    v.get("structured_output").cloned().ok_or_else(|| "The dispatcher answer had no structured output.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn secret_names() {
        for n in [".env", ".env.local", "prod.env", "id_rsa", "server.pem", "api.key", "secrets", "credentials.json", "gh.token"] {
            assert!(is_secret_name(n), "{n} should be secret");
        }
        for n in ["README.md", "package.json", "envelope.svg", "keyboard.tsx", "tokens.css", "app"] {
            assert!(!is_secret_name(n), "{n} should not be secret");
        }
    }

    #[test]
    fn scan_skips_secrets_and_node_modules() {
        let d = std::env::temp_dir().join(format!("aif-scan-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(d.join("src")).unwrap();
        fs::create_dir_all(d.join("node_modules/x")).unwrap();
        fs::create_dir_all(d.join("secrets")).unwrap();
        fs::write(d.join("README.md"), "# Demo\nHello").unwrap();
        fs::write(d.join(".env"), "KEY=do-not-read").unwrap();
        fs::write(d.join("secrets/a.txt"), "x").unwrap();
        fs::write(d.join("src/a.ts"), "x").unwrap();
        fs::write(d.join("src/logo.png"), "x").unwrap();
        fs::write(d.join("node_modules/x/i.js"), "x").unwrap();
        let s = scan(d.to_str().unwrap()).unwrap();
        assert_eq!(s.readme.as_deref(), Some("# Demo\nHello"));
        assert_eq!(s.skipped_secrets, 2);
        assert_eq!(s.file_count, 3); // README.md, src/a.ts, src/logo.png
        assert_eq!(s.images, vec!["src/logo.png".to_string()]);
        let json = serde_json::to_string(&s).unwrap();
        assert!(!json.contains("do-not-read"));
        assert!(!json.contains("node_modules"));
        fs::remove_dir_all(&d).unwrap();
    }

    /// Manual check: `AIF_SCAN=~/some/folder cargo test scan_print -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn scan_print() {
        let p = std::env::var("AIF_SCAN").expect("set AIF_SCAN");
        println!("{}", serde_json::to_string_pretty(&scan(&p).unwrap()).unwrap());
    }

    #[test]
    fn dispatch_rejects_unknown_model() {
        assert!(dispatch("x", "y", "{}", "gpt-9", "low").is_err());
    }
}
