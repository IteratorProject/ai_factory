mod import;
mod publish;
mod store;
mod work;

use serde::Serialize;
use std::path::PathBuf;
use tauri::Manager;

/// Runs blocking code away from the UI thread.
async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

/// The factory's data folder. AIF_DATA_DIR replaces it (used by the end-to-end tests).
fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if let Some(d) = std::env::var_os("AIF_DATA_DIR") {
        return Ok(PathBuf::from(d));
    }
    app.path().app_data_dir().map(|d| d.join("factory")).map_err(|e| e.to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Doctor {
    missing: Vec<String>,
    data_dir: String,
}

/// What the factory needs on this computer and could not find.
#[tauri::command]
async fn doctor(app: tauri::AppHandle) -> Result<Doctor, String> {
    let dir = data_dir(&app)?;
    blocking(move || {
        let missing = ["claude", "agent-run", "git"].iter().filter(|b| work::find_bin(b).is_none()).map(|b| b.to_string()).collect();
        Ok(Doctor { missing, data_dir: dir.to_string_lossy().to_string() })
    })
    .await
}

#[tauri::command]
async fn scan_folder(path: String) -> Result<import::FolderScan, String> {
    blocking(move || import::scan(&path)).await
}

#[tauri::command]
async fn state_load(app: tauri::AppHandle) -> Result<store::Loaded, String> {
    let dir = data_dir(&app)?;
    blocking(move || store::load(&dir)).await
}

#[tauri::command]
async fn state_save(app: tauri::AppHandle, json: String) -> Result<(), String> {
    let dir = data_dir(&app)?;
    blocking(move || store::save(&dir, &json)).await
}

#[tauri::command]
async fn context_write(app: tauri::AppHandle, files: Vec<(String, String)>) -> Result<String, String> {
    let dir = data_dir(&app)?;
    blocking(move || store::write_context(&dir, &files)).await
}

#[tauri::command]
async fn ask(spec: work::AskSpec) -> Result<work::Answer, String> {
    blocking(move || work::ask(&spec)).await
}

#[tauri::command]
async fn work_run(app: tauri::AppHandle, spec: work::WorkSpec) -> Result<work::WorkResult, String> {
    let dir = data_dir(&app)?;
    blocking(move || work::work(&spec, &dir)).await
}

#[tauri::command]
async fn work_cancel(id: String) -> Result<(), String> {
    blocking(move || {
        work::cancel(&id);
        Ok(())
    })
    .await
}

#[tauri::command]
async fn read_sources(folders: Vec<String>, sources: Vec<String>) -> Result<std::collections::BTreeMap<String, String>, String> {
    blocking(move || Ok(work::read_sources(&folders, &sources))).await
}

#[tauri::command]
async fn site_info(root: String) -> Result<publish::SiteInfo, String> {
    blocking(move || Ok(publish::site_info(&root))).await
}

#[tauri::command]
async fn publish_article(root: String, slug: String, files: Vec<publish::ArticleFile>, message: String) -> Result<publish::Published, String> {
    blocking(move || publish::publish(&root, &slug, &files, &message)).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    // Two windows writing one state file would lose data. The tests use their own data folder, so they may run beside it.
    if std::env::var_os("AIF_DATA_DIR").is_none() {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }));
    }
    builder
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            doctor, scan_folder, state_load, state_save, context_write, ask, work_run, work_cancel, read_sources, site_info, publish_article
        ])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(tauri_plugin_log::Builder::default().level(log::LevelFilter::Info).build())?;
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|_, event| {
            if let tauri::RunEvent::Exit = event {
                work::cancel_all();
            }
        });
}
