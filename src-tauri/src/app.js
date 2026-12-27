(() => {
  const { invoke } = window.__TAURI__.core;
  const { listen } = window.__TAURI__.event;
  const $ = s => document.querySelector(s);
  const get = (k, d) => localStorage.getItem("mmp_" + k) ?? d;
  const set = (k, v) => localStorage.setItem("mmp_" + k, v);

  function log(text, cls = "ok") {
    const d = document.createElement("div");
    d.className = cls; d.textContent = text;
    $("#fullLog").append(d);
    $("#fullLog").scrollTop = 1e9;
  }
  function status(text, pct) {
    $("#statusText").textContent = text;
    $("#progressFill").style.width = pct + "%";
    $("#progressPct").textContent = pct + "%";
  }
  function idle() { $("#playBtn").disabled = false; $("#playLabel").textContent = "НАЧАТЬ ИГРАТЬ"; }
  function fail(e) { log("[ERR] " + e, "err"); status(String(e), 0); idle(); }
  function showPane(name) {
    document.querySelectorAll(".pane").forEach(p => p.classList.toggle("active", p.dataset.pane === name));
  }

  $("#fullLog").replaceChildren(); // убираем демо-строки

  // окно
  $("#btnMin").onclick = () => invoke("minimize");
  $("#btnMax").onclick = () => invoke("toggle_maximize");
  $("#btnClose").onclick = $(".menu-btn.exit").onclick = () => invoke("quit");

  // настройки
  $("#ram").value = get("ram", 4096);
  $("#ramOut").textContent = $("#ram").value + " MB";
  $("#ram").addEventListener("change", e => set("ram", e.target.value));
  for (const [id, key] of [["#fpsSeg", "fps"], ["#winSeg", "win"]]) {
    const btns = document.querySelectorAll(id + " button");
    btns.forEach(b => {
      if (get(key)) b.classList.toggle("on", b.dataset.v === get(key));
      b.addEventListener("click", () => set(key, b.dataset.v));
    });
  }
  const [javaBtn, logBtn, crashBtn, pingBtn] = document.querySelectorAll('[data-pane="settings"] .btn-sm, [data-pane="help"] .btn-sm');
  const javaHint = javaBtn.parentElement.querySelector("small");
  if (get("java")) javaHint.textContent = get("java");
  javaBtn.onclick = async () => {
    const p = await invoke("pick_java");
    if (p) { set("java", p); javaHint.textContent = p; }
  };
  logBtn.onclick = () => { showPane("logs"); invoke("open_folder", { kind: "log" }).catch(fail); };
  crashBtn.onclick = () => invoke("open_folder", { kind: "crashes" }).catch(e => log("[ERR] " + e, "err"));
  pingBtn.onclick = async () => {
    pingBtn.textContent = "…";
    pingBtn.textContent = (await invoke("check_server")) ? "Доступен" : "Недоступен";
  };
  document.querySelectorAll("a[href^=http]").forEach(a => a.onclick = e => {
    e.preventDefault(); invoke("open_url", { url: a.href });
  });

  // запуск
  $("#playBtn").onclick = async () => {
    const nick = $("#nickInput").value.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(nick)) {
      $("#nickInput").classList.add("err"); $("#nickInput").focus();
      $("#accSub").textContent = "Сначала укажи ник";
      return;
    }
    $("#playBtn").disabled = true;
    $("#playLabel").textContent = "ЗАПУСК…";
    try {
      await invoke("play", { opts: {
        nick, ram: Number($("#ram").value),
        fullscreen: get("win") === "full", java: get("java", "")
      }});
    } catch (e) { fail(e); }
  };
  listen("progress", ({ payload: [pct, text] }) => { status(text, pct); log("[..] " + text, "warn"); });
  listen("exit", ({ payload: code }) => {
    idle();
    if (code === 0) status("Игра закрыта", 0);
    else fail("Игра завершилась с кодом " + code + ". Открой лог");
  });
  log("[OK] Лаунчер запущен");
})();
