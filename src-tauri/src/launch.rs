use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

static GAME: Mutex<Option<Child>> = Mutex::new(None);

/// true, пока игра работает. Ошибка означает, что она завершилась с ненулевым кодом.
#[tauri::command]
pub fn is_game_running() -> Result<bool, String> {
    let mut game = GAME.lock().map_err(|e| e.to_string())?;
    let Some(child) = game.as_mut() else {
        return Ok(false);
    };
    match child.try_wait().map_err(|e| e.to_string())? {
        None => Ok(true),
        Some(status) => {
            *game = None;
            if status.success() {
                Ok(false)
            } else {
                Err(format!("Код завершения: {:?}", status.code()))
            }
        }
    }
}

/// Корень данных лаунчера: %APPDATA%\MRP
pub fn launcher_dir() -> PathBuf {
    PathBuf::from(env::var("APPDATA").unwrap_or_default()).join("MRP")
}

/// Папка игры: %APPDATA%\MRP\game
pub fn game_dir() -> PathBuf {
    launcher_dir().join("game")
}

/// Офлайн-UUID как в Minecraft: md5("OfflinePlayer:<ник>") с выставленными версионными битами.
fn offline_uuid(nick: &str) -> String {
    let mut h = md5::compute(format!("OfflinePlayer:{nick}")).0;
    h[6] = (h[6] & 0x0f) | 0x30;
    h[8] = (h[8] & 0x3f) | 0x80;
    h.iter().map(|b| format!("{b:02x}")).collect()
}

/// Заменяет значение в паре `"<key>" "<value>"` в строке bat-файла.
fn replace_quoted_arg(line: &str, key: &str, new_value: &str) -> String {
    let needle = format!("\"{key}\"");
    let Some(pos) = line.find(&needle) else {
        return line.to_string();
    };

    let after_key = pos + needle.len();
    let rest = &line[after_key..];

    let Some(open_rel) = rest.find('"') else {
        return line.to_string();
    };
    let open = after_key + open_rel;

    let Some(close_rel) = line[open + 1..].find('"') else {
        return line.to_string();
    };
    let close = open + 1 + close_rel;

    format!("{}{}{}", &line[..open + 1], new_value, &line[close..])
}

/// Заменяет `-Xmx<что угодно>M` на `-Xmx<ram>M`.
/// Работает и в кавычках (`"-Xmx8064M"`), и без них.
fn replace_xmx(line: &str, ram: u32) -> String {
    let Some(pos) = line.find("-Xmx") else {
        return line.to_string();
    };
    let after = pos + "-Xmx".len();
    let rest = &line[after..];

    // ищем конец значения: 'M' или 'm'
    let Some(end_rel) = rest.find(|c: char| c == 'M' || c == 'm') else {
        return line.to_string();
    };
    let end = after + end_rel + 1;

    format!("{}-Xmx{}M{}", &line[..pos], ram, &line[end..])
}

/// Запуск через run.bat с подменой --username, --uuid и -Xmx.
/// Окно CMD не открывается: используем /B и CREATE_NO_WINDOW.
pub fn launch(nick: &str, ram: u32, server: Option<&str>) -> Result<String, String> {
    if matches!(is_game_running(), Ok(true)) {
        return Err("Игра уже запущена".into());
    }
    // адрес попадает в bat-файл, поэтому пропускаем только безопасные символы
    let server = server.filter(|s| {
        !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || ".-:".contains(c))
    });
    let nick = nick.trim();
    if nick.len() < 3
        || nick.len() > 16
        || !nick.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    {
        return Err("Некорректный ник".into());
    }

    let ram = ram.clamp(512, 65536);

    let dir = game_dir();
    let bat = dir.join("run.bat");
    if !bat.exists() {
        return Err(format!("Не найден {}", bat.display()));
    }

    let text = fs::read_to_string(&bat).map_err(|e| format!("Не читается run.bat: {e}"))?;
    let uuid = offline_uuid(nick);

    let mut out_lines = Vec::with_capacity(text.lines().count());
    for line in text.lines() {
        let mut new_line = line.to_string();
        if new_line.contains("\"--username\"") {
            new_line = replace_quoted_arg(&new_line, "--username", nick);
        }
        if new_line.contains("\"--uuid\"") {
            new_line = replace_quoted_arg(&new_line, "--uuid", &uuid);
        }
        if let Some(addr) = server {
            // автоподключение, Minecraft 1.20 и новее
            new_line = new_line.replacen(
                "\"--username\"",
                &format!("\"--quickPlayMultiplayer\" \"{addr}\" \"--username\""),
                1,
            );
        }
        if new_line.contains("-Xmx") {
            new_line = replace_xmx(&new_line, ram);
        }
        out_lines.push(new_line);
    }
    let updated = out_lines.join("\r\n");

    let tmp = dir.join("run_mmp.bat");
    fs::write(&tmp, updated).map_err(|e| format!("Не записать run_mmp.bat: {e}"))?;

    // Запуск без окна консоли
    #[allow(unused_mut)]
    let mut cmd = Command::new("cmd");
    let log = fs::File::create(launcher_dir().join("game.log"))
        .map_err(|e| format!("Не создать game.log: {e}"))?;
    let log_err = log.try_clone().map_err(|e| e.to_string())?;
    // без "start": так процесс живёт, пока работает игра
    cmd.args(["/C", "run_mmp.bat"])
        .current_dir(&dir)
        .stdin(Stdio::null())
        .stdout(log)
        .stderr(log_err);

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }

    let child = cmd
        .spawn()
        .map_err(|e| format!("Не удалось запустить run.bat: {e}"))?;
    *GAME.lock().map_err(|e| e.to_string())? = Some(child);

    Ok(format!("Запуск Minecraft с ником {nick} ({} МБ ОЗУ)", ram))
}