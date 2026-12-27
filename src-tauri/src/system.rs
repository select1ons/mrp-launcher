//! Сведения о системе и открытие папок.
use crate::launch::{game_dir, launcher_dir};

#[repr(C)]
#[cfg(windows)]
struct MemoryStatus {
    length: u32,
    load: u32,
    total_phys: u64,
    rest: [u64; 6],
}

#[cfg(windows)]
#[link(name = "kernel32")]
extern "system" {
    fn GlobalMemoryStatusEx(status: *mut MemoryStatus) -> i32;
}

/// Объём ОЗУ в МБ.
#[tauri::command]
pub fn system_memory() -> Result<u64, String> {
    #[cfg(windows)]
    {
        let mut s = MemoryStatus {
            length: std::mem::size_of::<MemoryStatus>() as u32,
            load: 0,
            total_phys: 0,
            rest: [0; 6],
        };
        if unsafe { GlobalMemoryStatusEx(&mut s) } != 0 {
            return Ok(s.total_phys / 1024 / 1024);
        }
    }
    Err("Не удалось определить объём памяти".into())
}

#[tauri::command]
pub fn open_logs() -> Result<(), String> {
    open::that(launcher_dir().join("game.log")).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_game_dir() -> Result<(), String> {
    open::that(game_dir()).map_err(|e| e.to_string())
}
