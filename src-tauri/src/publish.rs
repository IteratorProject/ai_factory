//! Publishing to a website whose articles are markdown files in its git repo: articles/<slug>.<en|th>.md.
//! This is the ONLY code that writes into a user's folder. It runs only when the user approves an article, only adds
//! new files under articles/, commits exactly those files, and never pushes.

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SiteInfo {
    /// The folder has articles/ with both .en.md and .th.md files and is a git repo.
    pub is_site: bool,
    pub branch: Option<String>,
    pub remote: Option<String>,
    /// Commits that are not on the remote yet (as far as this clone knows).
    pub ahead: Option<u32>,
    /// `image:` of the newest article, reused as the default.
    pub image: Option<String>,
    pub slugs: Vec<String>,
}

#[derive(Deserialize)]
pub struct ArticleFile {
    pub lang: String,
    pub text: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Published {
    pub commit: String,
    pub branch: String,
    pub files: Vec<String>,
}

fn git(root: &Path, args: &[&str]) -> Result<String, String> {
    let o = Command::new("git").arg("-C").arg(root).args(args).output().map_err(|e| format!("git: {e}"))?;
    if o.status.success() {
        Ok(String::from_utf8_lossy(&o.stdout).trim().to_string())
    } else {
        Err(String::from_utf8_lossy(&o.stderr).trim().to_string())
    }
}

fn articles(root: &Path) -> Vec<(String, String, PathBuf)> {
    let mut v = vec![];
    for e in fs::read_dir(root.join("articles")).into_iter().flatten().flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        for lang in ["en", "th"] {
            if let Some(slug) = name.strip_suffix(&format!(".{lang}.md")) {
                v.push((slug.to_string(), lang.to_string(), e.path()));
            }
        }
    }
    v.sort();
    v
}

fn field(text: &str, key: &str) -> Option<String> {
    text.lines().skip(1).take_while(|l| *l != "---").find_map(|l| l.strip_prefix(&format!("{key}:")).map(|v| v.trim().to_string()))
}

pub fn site_info(root: &str) -> SiteInfo {
    let root = Path::new(root);
    let a = articles(root);
    let has = |l: &str| a.iter().any(|x| x.1 == l);
    if !has("en") || !has("th") || git(root, &["rev-parse", "--git-dir"]).is_err() {
        return SiteInfo::default();
    }
    let mut dated: Vec<(String, String)> = a
        .iter()
        .filter_map(|(_, _, p)| fs::read_to_string(p).ok())
        .filter_map(|t| Some((field(&t, "date")?, field(&t, "image")?)))
        .filter(|(_, img)| root.join("public").join(img).is_file())
        .collect();
    dated.sort();
    let mut slugs: Vec<String> = a.into_iter().map(|x| x.0).collect();
    slugs.dedup();
    SiteInfo {
        is_site: true,
        branch: git(root, &["branch", "--show-current"]).ok().filter(|b| !b.is_empty()),
        remote: git(root, &["remote", "get-url", "origin"]).ok(),
        ahead: git(root, &["rev-list", "--count", "@{u}..HEAD"]).ok().and_then(|n| n.parse().ok()),
        image: dated.pop().map(|d| d.1),
        slugs,
    }
}

fn good_slug(s: &str) -> bool {
    (3..=80).contains(&s.len()) && !s.starts_with('-') && !s.ends_with('-') && s.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

pub fn publish(root: &str, slug: &str, files: &[ArticleFile], message: &str) -> Result<Published, String> {
    if !good_slug(slug) {
        return Err(format!("\"{slug}\" is not a good address. Use a-z, 0-9 and dashes, 3 to 80 characters."));
    }
    if files.is_empty() || files.iter().any(|f| !["en", "th"].contains(&f.lang.as_str()) || f.text.trim().is_empty()) {
        return Err("An article needs text in English or Thai".into());
    }
    let info = site_info(root);
    if !info.is_site {
        return Err(format!("{root} has no articles/ folder with .en.md and .th.md files"));
    }
    let branch = info.branch.ok_or("The site's repo is not on a branch (detached HEAD). Check out a branch first.")?;
    let root = Path::new(root);
    for busy in ["MERGE_HEAD", "CHERRY_PICK_HEAD", "rebase-merge", "rebase-apply"] {
        let p = git(root, &["rev-parse", "--git-path", busy])?;
        if root.join(p).exists() {
            return Err("The site's repo is in the middle of a merge or rebase. Finish it first.".into());
        }
    }
    let rels: Vec<String> = files.iter().map(|f| format!("articles/{slug}.{}.md", f.lang)).collect();
    for r in &rels {
        if root.join(r).exists() {
            return Err(format!("{r} already exists. Choose another address."));
        }
    }
    let undo = |why: String| -> String {
        let mut args = vec!["reset", "-q", "--"];
        args.extend(rels.iter().map(String::as_str));
        let _ = git(root, &args);
        for r in &rels {
            let _ = fs::remove_file(root.join(r));
        }
        why
    };
    for (f, r) in files.iter().zip(&rels) {
        fs::write(root.join(r), format!("{}\n", f.text.trim_end())).map_err(|e| undo(format!("Cannot write {r}: {e}")))?;
    }
    let with = |head: &[&'static str]| -> Vec<String> { head.iter().map(|s| s.to_string()).chain(rels.iter().cloned()).collect() };
    let call = |a: Vec<String>| git(root, &a.iter().map(String::as_str).collect::<Vec<_>>());
    call(with(&["add", "--"])).map_err(|e| undo(format!("git add failed: {e}")))?;
    // --only: whatever else the user has staged or changed stays exactly as it is.
    let mut commit: Vec<String> = ["commit", "-q", "--only", "-m", message, "--"].iter().map(|s| s.to_string()).collect();
    commit.extend(rels.iter().cloned());
    call(commit).map_err(|e| undo(format!("git commit failed: {e}")))?;
    Ok(Published { commit: git(root, &["rev-parse", "--short", "HEAD"])?, branch, files: rels.clone() })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::tests::temp;

    fn site(name: &str) -> PathBuf {
        let d = temp(name);
        fs::create_dir_all(d.join("articles")).unwrap();
        fs::create_dir_all(d.join("public")).unwrap();
        fs::write(d.join("public/new.png"), "x").unwrap();
        for (l, date, img) in [("en", "2026-01-01", "old.png"), ("th", "2026-02-01", "new.png")] {
            fs::write(d.join(format!("articles/first.{l}.md")), format!("---\ntitle: A\ndate: {date}\nimage: {img}\n---\nbody")).unwrap();
        }
        fs::write(d.join("app.ts"), "1").unwrap();
        for a in [&["init", "-q", "-b", "main"][..], &["config", "user.email", "t@example.com"], &["config", "user.name", "t"], &["config", "commit.gpgsign", "false"], &["add", "."], &["commit", "-q", "-m", "init"]] {
            git(&d, a).unwrap();
        }
        d
    }
    fn file(l: &str) -> ArticleFile {
        ArticleFile { lang: l.into(), text: "---\ntitle: B\n---\nhello".into() }
    }

    #[test]
    fn publishes_only_its_own_files() {
        let d = site("pub");
        let r = d.to_str().unwrap();
        fs::write(d.join("app.ts"), "2").unwrap(); // the user's unstaged work
        fs::write(d.join("staged.ts"), "3").unwrap();
        git(&d, &["add", "staged.ts"]).unwrap(); // and staged work
        let i = site_info(r);
        assert!(i.is_site);
        assert_eq!((i.branch.as_deref(), i.image.as_deref()), (Some("main"), Some("new.png")));
        let p = publish(r, "my-post", &[file("en"), file("th")], "Add article: B").unwrap();
        assert_eq!(p.files, vec!["articles/my-post.en.md", "articles/my-post.th.md"]);
        let changed = git(&d, &["show", "--name-only", "--format=", "HEAD"]).unwrap();
        assert_eq!(changed, "articles/my-post.en.md\narticles/my-post.th.md");
        let st = git(&d, &["status", "--porcelain"]).unwrap();
        assert!(st.contains("M app.ts") && st.contains("A  staged.ts"), "{st}");
        assert!(publish(r, "my-post", &[file("en")], "x").unwrap_err().contains("already exists"));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn a_failed_commit_leaves_nothing_behind() {
        let d = site("hook");
        let hook = d.join(".git/hooks/pre-commit");
        fs::create_dir_all(hook.parent().unwrap()).unwrap();
        fs::write(&hook, "#!/bin/sh\necho no >&2\nexit 1\n").unwrap();
        Command::new("chmod").arg("+x").arg(&hook).status().unwrap();
        assert!(publish(d.to_str().unwrap(), "my-post", &[file("en")], "x").is_err());
        assert!(!d.join("articles/my-post.en.md").exists());
        assert_eq!(git(&d, &["status", "--porcelain"]).unwrap(), "");
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn rejects_bad_addresses_and_other_folders() {
        for s in ["../x", "A-b", "a", "-abc", "a/b", "ก-ข"] {
            assert!(!good_slug(s), "{s}");
        }
        let d = temp("nosite");
        assert!(!site_info(d.to_str().unwrap()).is_site);
        assert!(publish(d.to_str().unwrap(), "good-slug", &[file("en")], "x").is_err());
        fs::remove_dir_all(&d).unwrap();
    }
}
