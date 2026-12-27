//! Проверка и установка обновления (для portable-версии .exe).
use sha2::{Digest, Sha256};
use std::{fs, io::{Read, Write}, process::Command, time::Duration};
use tauri::{AppHandle, Emitter, Manager};

/// Прямая ссылка на version.json (в Dropbox в конце должно быть dl=1).
const MANIFEST_URL: &str = "https://www.dropbox.com/scl/fi/b29w3xcf6o8d1gf0l6oa8/version.json?rlkey=dl4v6y7dlfbwqqs6zqpk7tnju&st=7ilwvk2e&dl=0";

#[derive(serde::Deserialize)]
struct Manifest {
    version: String,
    url: String,
    sha256: String,
}

fn numbers(v: &str) -> Vec<u32> {
    v.split('.').map(|p| p.trim().parse().unwrap_or(0)).collect()
}

fn update(app: &AppHandle) -> Result<bool, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let old = exe.with_extension("old");
    let new = exe.with_extension("new");
    let _ = fs::remove_file(&old);
    if MANIFEST_URL.is_empty() || cfg!(debug_assertions) {
        return Ok(false);
    }
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(5))
        .timeout_read(Duration::from_secs(15))
        .build();
    let text = agent.get(MANIFEST_URL).call().map_err(|e| e.to_string())?
        .into_string().map_err(|e| e.to_string())?;
    let m: Manifest = serde_json::from_str(text.trim_start_matches('\u{feff}'))
    .map_err(|e| format!("version.json: {e}"))?;
    if numbers(&m.version) <= numbers(&app.package_info().version.to_string()) {
        return Ok(false);
    }
    if !m.url.starts_with("https://") {
        return Err("Ссылка на обновление должна быть https".into());
    }

    let response = agent.get(&m.url.replace("dl=0", "dl=1")).call().map_err(|e| e.to_string())?;
    let total: u64 = response.header("Content-Length").and_then(|v| v.parse().ok()).unwrap_or(0);
    let mut reader = response.into_reader();
    let mut file = fs::File::create(&new).map_err(|e| e.to_string())?;
    let mut hash = Sha256::new();
    let mut buf = vec![0u8; 65536];
    let (mut done, mut shown) = (0u64, 0u64);
    loop {
        let n = reader.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        file.write_all(&buf[..n]).map_err(|e| e.to_string())?;
        hash.update(&buf[..n]);
        done += n as u64;
        if total > 0 && done * 100 / total != shown {
            shown = done * 100 / total;
            let _ = app.emit("update-progress", shown);
        }
    }
    drop(file);

    // без совпадения контрольной суммы файл не запускаем
    let actual: String = hash.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if !actual.eq_ignore_ascii_case(m.sha256.trim()) {
        let _ = fs::remove_file(&new);
        return Err("Контрольная сумма не совпала".into());
    }

    // Windows разрешает переименовать запущенный exe, но не перезаписать его
    fs::rename(&exe, &old).map_err(|e| e.to_string())?;
    if let Err(e) = fs::rename(&new, &exe) {
        let _ = fs::rename(&old, &exe);
        return Err(e.to_string());
    }
    Command::new(&exe).spawn().map_err(|e| e.to_string())?;
    app.exit(0);
    Ok(true)
}

#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || update(&app))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn close_splash(app: AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.set_focus();
    }
    if let Some(splash) = app.get_webview_window("splash") {
        let _ = splash.close();
    }
}
