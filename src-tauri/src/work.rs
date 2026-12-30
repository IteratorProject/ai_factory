//! Runs agents. Two ways:
//! - `ask`: one question to a Claude model with no tools, answered as JSON (leads: chat, reviews, plans).
//! - `work`: a task through `agent-run` (claude | agy | opencode) with its READ profile: the agent can read the
//!   project folder but can only write into its own artifacts folder. Its files come back as text.
//!
//! Every process is registered by id, so the user can stop it and nothing keeps running after the app closes.

use crate::import::{home, is_secret_name};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

const MODELS: &[&str] = &["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"];
const EFFORTS: &[&str] = &["low", "medium", "high", "xhigh", "max"];
const MAX_FILE: u64 = 400_000;
/// agy and opencode get the brief as one argument; Linux allows 128 KiB for one argument.
const MAX_BRIEF: usize = 120_000;

#[derive(Default)]
struct Running {
    pids: HashMap<String, u32>,
    cancelled: HashSet<String>,
}
static RUNNING: LazyLock<Mutex<Running>> = LazyLock::new(Mutex::default);

/// PATH for child processes. Apps started from the desktop often lack the user's own bin folders.
pub fn child_path() -> String {
    let h = home();
    let mut dirs: Vec<PathBuf> = [".local/bin", ".opencode/bin", ".cargo/bin", "go/bin"].iter().map(|d| h.join(d)).collect();
    dirs.extend(["/usr/local/bin", "/opt/homebrew/bin", "/usr/bin", "/bin"].iter().map(PathBuf::from));
    let mut all: Vec<PathBuf> = std::env::var("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    for d in dirs {
        if !all.contains(&d) {
            all.push(d);
        }
    }
    std::env::join_paths(all).map(|s| s.to_string_lossy().to_string()).unwrap_or_default()
}

pub fn find_bin(name: &str) -> Option<PathBuf> {
    std::env::split_paths(&child_path()).map(|d| d.join(name)).find(|p| p.is_file())
}

/// A process and everything it started (agent-run starts its worker in a new session, so killing a group is not enough).
fn tree(pid: u32, out: &mut Vec<u32>) {
    if let Ok(o) = Command::new("pgrep").args(["-P", &pid.to_string()]).output() {
        for c in String::from_utf8_lossy(&o.stdout).split_whitespace().filter_map(|s| s.parse().ok()) {
            tree(c, out);
        }
    }
    out.push(pid);
}

fn kill_tree(pid: u32) {
    let mut pids = vec![];
    tree(pid, &mut pids);
    let args: Vec<String> = pids.iter().map(|p| p.to_string()).collect();
    let _ = Command::new("kill").arg("-TERM").args(&args).stderr(Stdio::null()).status();
}

pub fn cancel(id: &str) {
    let pid = {
        let Ok(mut r) = RUNNING.lock() else { return };
        r.cancelled.insert(id.to_string());
        r.pids.get(id).copied()
    };
    if let Some(p) = pid {
        kill_tree(p);
    }
}

pub fn cancel_all() {
    let pids: Vec<u32> = RUNNING.lock().map(|r| r.pids.values().copied().collect()).unwrap_or_default();
    pids.into_iter().for_each(kill_tree);
}

struct Output {
    stdout: String,
    stderr: String,
    cancelled: bool,
    timed_out: bool,
}

/// Runs a command to its end. Reads both pipes while it runs (a full pipe would block the child for ever).
fn run(id: &str, mut cmd: Command, stdin: Option<&str>, timeout: Duration) -> Result<Output, String> {
    if id.is_empty() {
        return Err("no work id".into());
    }
    cmd.env("PATH", child_path())
        .stdin(if stdin.is_some() { Stdio::piped() } else { Stdio::null() })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let name = cmd.get_program().to_string_lossy().to_string();
    let mut child = {
        let mut r = RUNNING.lock().map_err(|e| e.to_string())?;
        if r.pids.contains_key(id) {
            return Err(format!("{id} is already running"));
        }
        // Stopped before it started: ids are used once, so this can only be about this very run.
        if r.cancelled.remove(id) {
            return Ok(Output { stdout: String::new(), stderr: String::new(), cancelled: true, timed_out: false });
        }
        let c = cmd.spawn().map_err(|e| format!("Could not start {name}: {e}"))?;
        r.pids.insert(id.to_string(), c.id());
        c
    };
    let mut o = child.stdout.take().expect("piped");
    let mut e = child.stderr.take().expect("piped");
    let out = std::thread::spawn(move || { let mut b = vec![]; let _ = o.read_to_end(&mut b); b });
    let err = std::thread::spawn(move || { let mut b = vec![]; let _ = e.read_to_end(&mut b); b });
    if let (Some(text), Some(mut pipe)) = (stdin, child.stdin.take()) {
        let text = text.to_string();
        std::thread::spawn(move || { let _ = pipe.write_all(text.as_bytes()); });
    }
    let start = Instant::now();
    let mut timed_out = false;
    loop {
        match child.try_wait() {
            Ok(Some(_)) | Err(_) => break,
            Ok(None) => {
                if !timed_out && start.elapsed() > timeout {
                    timed_out = true;
                    kill_tree(child.id());
                } else if timed_out && start.elapsed() > timeout + Duration::from_secs(5) {
                    let _ = child.kill();
                }
                std::thread::sleep(Duration::from_millis(150));
            }
        }
    }
    let cancelled = {
        let mut r = RUNNING.lock().map_err(|e| e.to_string())?;
        r.pids.remove(id);
        r.cancelled.remove(id)
    };
    let text = |b: std::thread::JoinHandle<Vec<u8>>| String::from_utf8_lossy(&b.join().unwrap_or_default()).to_string();
    Ok(Output { stdout: text(out), stderr: text(err), cancelled, timed_out })
}

fn tail(s: &str, n: usize) -> String {
    let c: Vec<char> = s.trim().chars().collect();
    c[c.len().saturating_sub(n)..].iter().collect()
}

// ---------- ask ----------

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AskSpec {
    pub id: String,
    pub prompt: String,
    pub system: String,
    pub schema: String,
    pub model: String,
    pub effort: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Answer {
    pub output: serde_json::Value,
    pub cost_usd: f64,
}

pub const CANCELLED: &str = "cancelled";

/// `claude -p` with no tools, no MCP servers and no user settings: the model sees only the text we send.
pub fn ask(s: &AskSpec) -> Result<Answer, String> {
    if !MODELS.contains(&s.model.as_str()) || !EFFORTS.contains(&s.effort.as_str()) {
        return Err(format!("Model {} / effort {} is not allowed", s.model, s.effort));
    }
    serde_json::from_str::<serde_json::Value>(&s.schema).map_err(|e| format!("Bad schema: {e}"))?;
    let bin = find_bin("claude").ok_or("The claude CLI was not found. Install Claude Code and sign in, then try again.")?;
    let mut cmd = Command::new(bin);
    cmd.current_dir(std::env::temp_dir()).args([
        "-p", "--model", &s.model, "--effort", &s.effort, "--tools", "", "--strict-mcp-config", "--setting-sources", "",
        "--no-session-persistence", "--output-format", "json", "--json-schema", &s.schema, "--system-prompt", &s.system,
    ]);
    let out = run(&s.id, cmd, Some(&s.prompt), Duration::from_secs(420))?;
    if out.cancelled {
        return Err(CANCELLED.into());
    }
    if out.timed_out {
        return Err("The model took longer than 7 minutes and was stopped.".into());
    }
    let v: serde_json::Value = serde_json::from_str(out.stdout.trim())
        .map_err(|_| format!("The model gave no JSON. {}", tail(&format!("{} {}", out.stdout, out.stderr), 400)))?;
    if v.get("is_error").and_then(|b| b.as_bool()).unwrap_or(false) {
        return Err(format!("The model failed: {}", v.get("result").and_then(|r| r.as_str()).unwrap_or("unknown error")));
    }
    Ok(Answer {
        output: v.get("structured_output").cloned().ok_or("The answer had no structured output.")?,
        cost_usd: v.get("total_cost_usd").and_then(|c| c.as_f64()).unwrap_or(0.0),
    })
}

// ---------- work ----------

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkSpec {
    pub id: String,
    /// Run folder name under ~/.agents/runs, for example "aif-iterator-project".
    pub run: String,
    pub worker: String,
    pub model: String,
    pub effort: Option<String>,
    pub cwd: Option<String>,
    pub brief: String,
    /// Files the agent must write in its artifacts folder.
    pub files: Vec<String>,
    pub timeout_sec: u64,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WorkResult {
    pub status: String,
    pub summary: String,
    pub questions: Vec<String>,
    pub files: BTreeMap<String, String>,
    pub cost_usd: f64,
    pub seconds: u64,
    pub log: String,
}

fn safe_name(s: &str) -> bool {
    !s.is_empty() && s.len() <= 80 && !s.starts_with('.') && s.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c))
}

pub fn task_file(s: &WorkSpec, cwd: &Path) -> Result<String, String> {
    if !safe_name(&s.id) || !safe_name(&s.run) || !s.files.iter().all(|f| safe_name(f)) {
        return Err("Bad work id or file name".into());
    }
    if !["claude", "agy", "opencode"].contains(&s.worker.as_str()) {
        return Err(format!("Unknown worker {}", s.worker));
    }
    if s.model.is_empty() || !s.model.chars().all(|c| c.is_ascii_alphanumeric() || "-_./".contains(c)) {
        return Err(format!("Bad model name {}", s.model));
    }
    let cwd = cwd.to_string_lossy();
    if cwd.contains(['\n', '"', '#']) {
        return Err("The project folder's path has a character agent-run cannot read (a quote, # or line break)".into());
    }
    if s.brief.len() > MAX_BRIEF {
        return Err("The brief is too long. Shorten the project facts or the shared notes.".into());
    }
    Ok(format!(
        "---\nworker: {}\nmodel: {}\nprofile: read\ncwd: {}\ntimeout: {}\nworktree: false\n---\n{}\n",
        s.worker, s.model, cwd, s.timeout_sec.clamp(60, 3600), s.brief
    ))
}

pub fn work(s: &WorkSpec, data_dir: &Path) -> Result<WorkResult, String> {
    let bin = find_bin("agent-run").ok_or("agent-run was not found on PATH (~/.local/bin/agent-run).")?;
    let cwd = match &s.cwd {
        Some(c) => fs::canonicalize(c).map_err(|e| format!("The project folder {c} cannot be opened: {e}"))?,
        None => {
            let d = data_dir.join("empty");
            fs::create_dir_all(&d).map_err(|e| e.to_string())?;
            d
        }
    };
    let text = task_file(s, &cwd)?;
    let dir = home().join(".agents/runs").join(&s.run);
    for sub in ["tasks", "results", "logs", "artifacts"] {
        fs::create_dir_all(dir.join(sub)).map_err(|e| e.to_string())?;
    }
    let task = dir.join("tasks").join(format!("{}.md", s.id));
    fs::write(&task, text).map_err(|e| e.to_string())?;
    let result = dir.join("results").join(format!("{}.json", s.id));
    let art = dir.join("artifacts").join(&s.id);
    let mut cmd = Command::new(bin);
    cmd.arg("run").arg(&task).current_dir(&dir);
    if let Some(e) = &s.effort {
        if !EFFORTS.contains(&e.as_str()) {
            return Err(format!("Bad effort {e}"));
        }
        cmd.env("CLAUDE_CODE_EFFORT_LEVEL", e);
    }
    let start = Instant::now();
    let out = run(&s.id, cmd, None, Duration::from_secs(s.timeout_sec.clamp(60, 3600) + 90))?;
    let _ = fs::remove_file(dir.join("results").join(format!("{}.running", s.id)));
    let v: serde_json::Value = fs::read_to_string(&result).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
    let get = |k: &str| v.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
    let mut files = BTreeMap::new();
    for f in &s.files {
        if let Some(t) = read_limited(&art.join(f))
            && !t.trim().is_empty() {
                files.insert(f.clone(), t);
            }
    }
    // Small models sometimes give the one document they were asked for their own name.
    if let ([want], true) = (s.files.as_slice(), files.is_empty())
        && want.ends_with(".md") {
            let md: Vec<PathBuf> = fs::read_dir(&art).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "md")).collect();
            if let ([only], Some(t)) = (md.as_slice(), md.first().and_then(|p| read_limited(p))) {
                log::info!("{}: used {} as {want}", s.id, only.display());
                files.insert(want.clone(), t);
            }
        }
    let status = if out.cancelled {
        CANCELLED.into()
    } else if out.timed_out {
        "timeout".into()
    } else if v.is_null() {
        "failed".into()
    } else {
        get("status")
    };
    Ok(WorkResult {
        status,
        summary: if v.is_null() { tail(&format!("{} {}", out.stdout, out.stderr), 500) } else { get("summary") },
        questions: v.get("questions").and_then(|q| q.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default(),
        files,
        cost_usd: v.pointer("/usage/cost_usd").and_then(|c| c.as_f64()).unwrap_or(0.0),
        seconds: start.elapsed().as_secs(),
        log: dir.join("logs").join(format!("{}.out", s.id)).to_string_lossy().to_string(),
    })
}

fn read_limited(p: &Path) -> Option<String> {
    let m = fs::symlink_metadata(p).ok()?;
    if !m.is_file() || m.len() > MAX_FILE {
        return None;
    }
    fs::read_to_string(p).ok()
}

// ---------- sources of facts ----------

/// Text of the files that facts cite, as "<folder name>/<relative path>". Files that do not exist, are outside the
/// project's folders or look secret are left out, so a made-up source shows up as missing.
pub fn read_sources(folders: &[String], sources: &[String]) -> BTreeMap<String, String> {
    let roots: Vec<(String, PathBuf)> = folders
        .iter()
        .filter_map(|f| fs::canonicalize(f).ok())
        .map(|p| (p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), p))
        .collect();
    let mut out = BTreeMap::new();
    for s in sources.iter().take(200) {
        for (name, root) in &roots {
            let Some(rel) = s.strip_prefix(&format!("{name}/")) else { continue };
            let Ok(p) = fs::canonicalize(root.join(rel)) else { continue };
            if !p.starts_with(root) || p.strip_prefix(root).is_ok_and(|r| r.components().any(|c| is_secret_name(&c.as_os_str().to_string_lossy()))) {
                continue;
            }
            if let Some(t) = fs::metadata(&p).ok().filter(|m| m.is_file() && m.len() < 2_000_000).and_then(|_| fs::read_to_string(&p).ok()) {
                out.insert(s.clone(), t);
                break;
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::tests::temp;

    fn spec() -> WorkSpec {
        WorkSpec {
            id: "t-1".into(), run: "aif-x".into(), worker: "claude".into(), model: "claude-haiku-5-5".into(), effort: None,
            cwd: None, brief: "do it".into(), files: vec!["a.md".into()], timeout_sec: 60,
        }
    }

    #[test]
    fn task_file_is_read_only_and_checked() {
        let t = task_file(&spec(), Path::new("/tmp/x")).unwrap();
        assert!(t.contains("profile: read\n") && t.contains("worktree: false"));
        assert!(task_file(&WorkSpec { id: "../x".into(), ..spec() }, Path::new("/tmp")).is_err());
        assert!(task_file(&WorkSpec { files: vec!["../../a".into()], ..spec() }, Path::new("/tmp")).is_err());
        assert!(task_file(&WorkSpec { model: "x\nprofile: edit".into(), ..spec() }, Path::new("/tmp")).is_err());
        assert!(task_file(&WorkSpec { worker: "bash".into(), ..spec() }, Path::new("/tmp")).is_err());
        assert!(task_file(&spec(), Path::new("/tmp/a\nprofile: edit")).is_err());
    }

    #[test]
    fn big_output_does_not_block() {
        let mut c = Command::new("sh");
        c.args(["-c", "head -c 300000 /dev/zero | tr '\\0' x"]);
        let o = run("big", c, None, Duration::from_secs(10)).unwrap();
        assert_eq!(o.stdout.len(), 300_000);
        assert!(!o.timed_out);
    }

    #[test]
    fn cancel_stops_the_whole_tree() {
        let h = std::thread::spawn(|| {
            let mut c = Command::new("sh");
            c.args(["-c", "setsid sh -c 'sleep 31.7' & wait"]);
            run("tree", c, None, Duration::from_secs(60)).unwrap()
        });
        std::thread::sleep(Duration::from_millis(500));
        cancel("tree");
        let t = Instant::now();
        assert!(h.join().unwrap().cancelled);
        assert!(t.elapsed() < Duration::from_secs(5));
        std::thread::sleep(Duration::from_millis(200));
        let left = Command::new("pgrep").args(["-f", "sleep 31[.]7"]).output().unwrap();
        assert!(left.stdout.is_empty(), "a child process was left running");
    }

    #[test]
    fn a_cancel_that_comes_first_is_not_lost() {
        cancel("early");
        let mut c = Command::new("sleep");
        c.arg("30");
        let t = Instant::now();
        assert!(run("early", c, None, Duration::from_secs(60)).unwrap().cancelled);
        assert!(t.elapsed() < Duration::from_secs(1));
    }

    #[test]
    fn timeout_stops_the_command() {
        let mut c = Command::new("sleep");
        c.arg("30");
        assert!(run("slow", c, None, Duration::from_millis(300)).unwrap().timed_out);
    }

    #[test]
    fn sources_stay_inside_the_project() {
        let d = temp("src");
        let p = d.join("proj");
        fs::create_dir_all(p.join("secrets")).unwrap();
        fs::write(p.join("README.md"), "65 sites").unwrap();
        fs::write(p.join(".env"), "KEY=1").unwrap();
        fs::write(p.join("secrets/a.md"), "x").unwrap();
        fs::write(d.join("outside.md"), "x").unwrap();
        let ask: Vec<String> = ["proj/README.md", "proj/.env", "proj/secrets/a.md", "proj/../outside.md", "proj/none.md"].iter().map(|s| s.to_string()).collect();
        let got = read_sources(&[p.to_string_lossy().to_string()], &ask);
        assert_eq!(got.keys().collect::<Vec<_>>(), vec!["proj/README.md"]);
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn ask_rejects_unknown_model() {
        let s = AskSpec { id: "x".into(), prompt: "x".into(), system: "y".into(), schema: "{}".into(), model: "gpt-9".into(), effort: "low".into() };
        assert!(ask(&s).is_err());
    }
}
