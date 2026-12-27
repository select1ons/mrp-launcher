(async()=>{
const {core,event}=window.__TAURI__, text=document.getElementById("text"), fill=document.querySelector(".load");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// анимация прицела должна успеть проиграться
const shown=wait(2400);
try{
  await event.listen("update-progress",({payload:p})=>{text.textContent="Скачиваем обновление: "+p+"%";fill.style.setProperty("--p",p+"%");fill.classList.add("real")});
}catch(e){console.error(e)}
try{
  // true: обновление установлено, лаунчер перезапускается
  if(await core.invoke("check_update")) return;
  await shown;
  text.textContent="Запускаем лаунчер"; await wait(300);
}catch(e){
  console.error(e); text.textContent="Не удалось обновиться: "+e;
  await wait(15000);
}
document.body.classList.add("go"); await wait(350);
await core.invoke("close_splash");
})();
