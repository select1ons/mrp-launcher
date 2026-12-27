# MMP Launcher (Rust + Tauri v2)

1. Сохраните код вашего сайта как `ui/index.html` (без изменений).
2. При желании замените `ui/mmp-icon.png` и иконки (`npm run tauri icon ui/mmp-icon.png`).
3. Укажите адрес сервера в `src-tauri/src/main.rs` (константа SERVER).
4. Нужны Rust, Node.js, Java 17 (на Windows ещё MSVC Build Tools и WebView2).

    npm install
    npm run tauri dev     # запуск
    npm run tauri build   # установщик

Перед игрой один раз запустите Forge 1.20.1 из официального лаунчера:
MMP Launcher использует эти файлы из .minecraft и сам ничего не скачивает.
Моды берутся из .minecraft/mods.
