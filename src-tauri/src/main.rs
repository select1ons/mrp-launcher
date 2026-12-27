#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod launch;
mod system;
mod update;
mod ping;

use std::fs;
use std::path::PathBuf;
use tauri::{Emitter, Manager};

#[tauri::command]
fn window_minimize(window: tauri::Window) {
    let _ = window.minimize();
}

#[tauri::command]
fn window_toggle_maximize(window: tauri::Window) {
    if let Ok(max) = window.is_maximized() {
        if max {
            let _ = window.unmaximize();
        } else {
            let _ = window.maximize();
        }
    }
}

#[tauri::command]
fn window_close(window: tauri::Window) {
    let _ = window.close();
}

fn config_path(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|d| d.join("mmp_config.json"))
}

#[tauri::command]
fn save_nick(app: tauri::AppHandle, nick: String) -> Result<(), String> {
    let valid = nick.len() >= 3
        && nick.len() <= 16
        && nick.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    if !valid {
        return Err("Некорректный ник".into());
    }
    let path = config_path(&app).ok_or("Нет пути конфигурации")?;
    if let Some(dir) = path.parent() {
        let _ = fs::create_dir_all(dir);
    }
    let cfg = serde_json::json!({ "nick": nick });
    fs::write(&path, cfg.to_string()).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn load_nick(app: tauri::AppHandle) -> Option<String> {
    let path = config_path(&app)?;
    let text = fs::read_to_string(path).ok()?;
    let v: serde_json::Value = serde_json::from_str(&text).ok()?;
    v.get("nick")
        .and_then(|n| n.as_str())
        .map(|s| s.to_string())
}

#[tauri::command]
fn launch_game(
    app: tauri::AppHandle,
    nick: String,
    ram: u32,
    server: Option<String>,
) -> Result<String, String> {
    let step = |percent: u8, stage: &str| {
        let _ = app.emit(
            "launch-progress",
            serde_json::json!({ "percent": percent, "stage": stage }),
        );
    };
    step(30, "Готовим запуск");
    let msg = launch::launch(&nick, ram, server.as_deref())?;
    step(90, "Запускаем Java");
    Ok(msg)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            window_minimize,
            window_toggle_maximize,
            window_close,
            save_nick,
            load_nick,
            launch_game,
            ping::ping_server,
            launch::is_game_running,
            system::system_memory,
            system::open_logs,
            system::open_game_dir,
            update::check_update,
            update::close_splash
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
