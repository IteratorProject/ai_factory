mod import;

#[tauri::command]
async fn scan_folder(path: String) -> Result<import::FolderScan, String> {
    tauri::async_runtime::spawn_blocking(move || import::scan(&path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn run_dispatcher(
    prompt: String,
    system: String,
    schema: String,
    model: String,
    effort: String,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || import::dispatch(&prompt, &system, &schema, &model, &effort))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![scan_folder, run_dispatcher])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
