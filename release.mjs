// npm run release            -> 1.0.13 -> 1.0.14
// npm run release -- 1.2.0   -> задать версию вручную
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Папка в синхронизируемом Dropbox, где лежат MRP-Launcher.exe и version.json.
// Пример: "C:/Users/Имя/Dropbox/MRP". Пусто: файлы останутся только в release/.
const DROPBOX_DIR = "";

process.chdir(dirname(fileURLToPath(import.meta.url)));
const CONF = "src-tauri/tauri.conf.json";
const CARGO = "src-tauri/Cargo.toml";
const stop = (msg) => { console.error("\nОшибка: " + msg); process.exit(1); };

const confText = readFileSync(CONF, "utf8");
const cargoText = readFileSync(CARGO, "utf8");
const old = JSON.parse(confText).version;
const [a, b, c] = old.split(".").map(Number);
const version = process.argv[2] ?? `${a}.${b}.${c + 1}`;
if (!/^\d+\.\d+\.\d+$/.test(version)) stop("версия должна быть вида 1.2.3");
const manifest = JSON.parse(readFileSync("version.json", "utf8"));
if (DROPBOX_DIR && !existsSync(DROPBOX_DIR)) stop("нет папки " + DROPBOX_DIR);
if (/const MANIFEST_URL: &str = "";/.test(readFileSync("src-tauri/src/update.rs", "utf8")))
  stop("впишите MANIFEST_URL в src-tauri/src/update.rs, иначе обновления не будут работать");

console.log(`Версия ${old} -> ${version}`);
writeFileSync(CONF, confText.replace(/("version"\s*:\s*")[^"]+/, `$1${version}`));
writeFileSync(CARGO, cargoText.replace(/^(version\s*=\s*")[^"]+/m, `$1${version}`));

try {
  execSync("npm run tauri build -- --no-bundle", { stdio: "inherit" });
} catch {
  // сборка не удалась: возвращаем прежнюю версию
  writeFileSync(CONF, confText);
  writeFileSync(CARGO, cargoText);
  stop("сборка не удалась, версия не изменена");
}

mkdirSync("release", { recursive: true });
const exe = "release/MRP-Launcher.exe";
copyFileSync("src-tauri/target/release/mmp-launcher.exe", exe);
manifest.version = version;
manifest.sha256 = createHash("sha256").update(readFileSync(exe)).digest("hex");
const json = JSON.stringify(manifest, null, 2);
writeFileSync("version.json", json);
writeFileSync("release/version.json", json);

if (DROPBOX_DIR) {
  // сначала exe, потом version.json
  copyFileSync(exe, join(DROPBOX_DIR, "MRP-Launcher.exe"));
  writeFileSync(join(DROPBOX_DIR, "version.json"), json);
  console.log("\nГотово: файлы скопированы в Dropbox, дождитесь синхронизации.");
} else {
  console.log("\nГотово: загрузите в Dropbox файлы из папки release (сначала exe).");
}
