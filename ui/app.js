


(()=>{
const $=id=>document.getElementById(id), all=s=>document.querySelectorAll(s);
const nick=$("nickInput"), play=$("playBtn"), core=window.__TAURI__&&window.__TAURI__.core;
all("[data-tab]").forEach(b=>b.onclick=()=>{
  const t=b.dataset.tab;
  all(".menu button").forEach(x=>x.classList.toggle("active",x.dataset.tab===t));
  all(".pane").forEach(p=>p.classList.toggle("active",p.dataset.pane===t));
});
const ram=$("ram");
// ползунок ходит плавно, а память считается шагами по 512 МБ
const snap=v=>Math.round(v/512)*512;
const showRam=()=>{
  $("ramOut").textContent=snap(ram.value)/1024+" ГБ";
  ram.parentNode.style.setProperty("--p",(ram.value-ram.min)/(ram.max-ram.min)*100+"%");
  try{localStorage.setItem("mrp_ram",snap(ram.value))}catch(e){}
};
try{ram.value=localStorage.getItem("mrp_ram")||4096}catch(e){}
let glide=0;
ram.oninput=()=>{cancelAnimationFrame(glide);showRam()};
// после отпускания мягко доводим бегунок до ближайшего деления
ram.onchange=()=>{
  const from=+ram.value, to=snap(from), start=performance.now();
  const step=now=>{
    const k=Math.min(1,(now-start)/180);
    ram.value=from+(to-from)*(1-(1-k)**3); showRam();
    if(k<1) glide=requestAnimationFrame(step);
  };
  glide=requestAnimationFrame(step);
};
ram.onkeydown=e=>{
  const d={ArrowRight:512,ArrowUp:512,ArrowLeft:-512,ArrowDown:-512}[e.key];
  if(!d) return;
  e.preventDefault(); cancelAnimationFrame(glide); ram.value=snap(ram.value)+d; showRam();
};
showRam();
all(".seg button").forEach(b=>b.onclick=()=>[...b.parentNode.children].forEach(x=>x.classList.toggle("on",x===b)));

const setNick=v=>{if(v){nick.value=v;nick.className="ok"}};
try{setNick(localStorage.getItem("mrp_nick"))}catch(e){}
if(core) core.invoke("load_nick").then(setNick).catch(()=>{});
nick.oninput=()=>nick.className="";
nick.onkeydown=e=>{if(e.key==="Enter")play.click()};

const progress=p=>{$("fill").style.width=p+"%";$("pct").textContent=p+"%"};
const log=(tag,text)=>console.log(tag,text);
const fail=e=>{
  $("errText").textContent="Игра не запустилась. Откройте логи или отправьте текст ошибки в поддержку.";
  $("errBox").dataset.raw=String(e); $("errBox").hidden=false;
};
const idle=()=>{window.mrpGame=false;play.disabled=false;play.textContent="Начать играть";progress(0)};
// держим кнопку заблокированной, пока жив процесс игры
const watch=async()=>{
  let running;
  try{running=await core.invoke("is_game_running")}
  catch(e){idle();fail(e);$("status").textContent="Игра завершилась с ошибкой";return}
  if(running) setTimeout(watch,3000); else idle();
};
const events=window.__TAURI__&&window.__TAURI__.event;
if(events) events.listen("launch-progress",({payload:p})=>{progress(p.percent);$("status").textContent=p.stage});
play.onclick=async()=>{
  if(play.disabled) return;
  const name=nick.value.trim();
  if(!/^[A-Za-z0-9_]{3,16}$/.test(name)){
    nick.className="err"; nick.focus();
    $("status").textContent="Ник: 3–16 символов, латиница, цифры и _";
    return;
  }
  $("errBox").hidden=true;
  if(!core){fail("Запуск работает только в лаунчере");return}
  play.disabled=true; play.textContent="Запуск…"; nick.className="ok";
  $("status").textContent="Запускаем игру"; progress(10);
  try{localStorage.setItem("mrp_nick",name)}catch(e){}
  try{await core.invoke("save_nick",{nick:name})}catch(e){}
  try{
    await core.invoke("launch_game",{nick:name,ram:snap(ram.value),server:window.mrpServer||null});
    progress(100); $("status").textContent="Игра запущена"; play.textContent="Игра запущена";
    window.mrpGame=true; watch();
  }catch(e){
    console.error(e); $("status").textContent="Ошибка запуска"; idle(); fail(e);
  }
};
$("logsBtn").onclick=()=>core?core.invoke("open_logs").catch(()=>{$("errText").textContent="Открытие логов ещё не добавлено в лаунчер."}):0;
$("copyBtn").onclick=()=>navigator.clipboard.writeText($("errBox").dataset.raw).then(()=>$("copyBtn").textContent="Скопировано");

if(matchMedia("(prefers-reduced-motion: reduce)").matches) return;
const c=$("snow"), x=c.getContext("2d");
const STEP=3, MAX=4, SURF=".play,#nickInput,h1,.sub,h2,.deploy label,.brand img,.brand b,.menu button.active,.news article,.row,.row .btn,.seg,.notice,.ver,footer.open", TEXT="h1,h2,.sub,.deploy label,.brand b";
const piles=new WeakMap(), main=document.querySelector("main");
let W,H,flakes=[],loose=[],surfaces=[],last=performance.now(),mx=null,my=null;
const flake=(y)=>({x:Math.random()*W,y:y??-5,r:.7+Math.random()*1.3,v:18+Math.random()*30,a:Math.random()*7});
const resize=()=>{
  const d=devicePixelRatio||1; W=innerWidth; H=innerHeight;
  c.width=W*d; c.height=H*d; c.style.width=W+"px"; c.style.height=H+"px"; x.setTransform(d,0,0,d,0,0);
  flakes=Array.from({length:45},()=>flake(Math.random()*H));
};
// контур надписи: для каждой колонки высота верхнего пикселя буквы, -1 там, где пусто
const shapes=new WeakMap(), pen=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
const shape=(e,r,n)=>{
  if(!e.matches(TEXT)) return new Array(n).fill(0);
  const st=getComputedStyle(e), font=st.fontWeight+" "+st.fontSize+" "+st.fontFamily;
  const key=[e.textContent,font,n,document.fonts.status].join("|"), old=shapes.get(e);
  if(old&&old.key===key) return old.off;
  const w=Math.max(1,Math.ceil(r.width)), h=Math.max(1,Math.ceil(r.height));
  pen.canvas.width=w; pen.canvas.height=h; pen.font=font; pen.fillStyle="#000";
  const t=e.textContent.trim(), m=pen.measureText(t);
  pen.fillText(t,0,(h+m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2,w);
  const d=pen.getImageData(0,0,w,h).data;
  const off=Array.from({length:n},(_,i)=>{
    const col=Math.min(w-1,i*STEP+1);
    for(let y=0;y<h;y++) if(d[(y*w+col)*4+3]>100) return y;
    return -1;
  });
  shapes.set(e,{key,off});
  return off;
};
const box=e=>{
  if(!e.matches(TEXT)) return e.getBoundingClientRect();
  const range=document.createRange(); range.selectNodeContents(e);
  return range.getBoundingClientRect();
};
const measure=()=>{
  const m=main.getBoundingClientRect();
  surfaces=[...all(SURF)].filter(e=>e.getClientRects().length).map(e=>{
    const r=box(e), n=Math.max(1,Math.ceil(r.width/STEP));
    let h=piles.get(e);
    if(!h||h.length!==n){h=new Float32Array(n);piles.set(e,h)}
    return {e,r,h,show:!main.contains(e)||(r.top>=m.top+MAX&&r.top<=m.bottom)};
  }).filter(s=>s.show);
  for(const f of surfaces) f.off=shape(f.e,f.r,f.h.length);
};
const add=(h,i,v)=>{if(i>=0&&i<h.length)h[i]=Math.min(MAX*Math.min(1,(Math.min(i,h.length-1-i)+1)/5),h[i]+v)};
addEventListener("pointermove",e=>{
  const px=mx??e.clientX, py=my??e.clientY; mx=e.clientX; my=e.clientY;
  const steps=Math.max(1,Math.ceil(Math.hypot(mx-px,my-py)/8));
  for(let k=1;k<=steps;k++){
    const cx=px+(mx-px)*k/steps, cy=py+(my-py)*k/steps;
    for(const {r,h,off} of surfaces){
      if(cy<r.top-24||cy>r.bottom+4||cx<r.left-18||cx>r.right+18) continue;
      for(let i=0;i<h.length;i++){
        const sx=r.left+i*STEP;
        if(Math.abs(sx-cx)>18||h[i]<.5||off[i]<0) continue;
        if(loose.length<250) loose.push({x:sx,y:r.top+off[i]-h[i],vx:(mx-px)*3+(Math.random()-.5)*60,vy:-30-Math.random()*40,r:1.4});
        h[i]=0;
      }
    }
  }
});
document.addEventListener("pointerleave",()=>mx=my=null);
const dot=(a,b,r)=>{x.beginPath();x.arc(a,b,r,0,7);x.fill()};
const draw=now=>{
  const dt=Math.min(.05,(now-last)/1000); last=now;
  if(c.hidden||window.mrpGame||document.hidden){x.clearRect(0,0,W,H);requestAnimationFrame(draw);return}
  measure(); x.clearRect(0,0,W,H); x.fillStyle="rgba(238,242,246,.4)";
  for(const f of flakes){
    const old=f.y; f.y+=f.v*dt; f.a+=dt; f.x=(f.x+Math.sin(f.a)*8*dt+W)%W;
    for(const {r,h,off} of surfaces){
      const i=Math.floor((f.x-r.left)/STEP);
      if(i<0||i>=h.length||off[i]<0) continue;
      const top=r.top+off[i]-h[i];
      if(old<top&&f.y>=top&&h[i]<MAX-.5&&Math.random()<.4){
        add(h,i,f.r); add(h,i-1,f.r*.6); add(h,i+1,f.r*.6);
        Object.assign(f,flake()); break;
      }
    }
    if(f.y>H+5) Object.assign(f,flake());
    dot(f.x,f.y,f.r);
  }
  loose=loose.filter(p=>p.y<H);
  for(const p of loose){p.vy+=420*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;dot(p.x,p.y,p.r)}
  x.fillStyle="rgba(228,233,236,.6)";
  for(const {r,h,off} of surfaces){
    h.forEach((v,i)=>{
      if(v>.3&&off[i]>=0) x.fillRect(r.left+i*STEP,r.top+off[i]-v,STEP,v+.5);
    });
  }
  requestAnimationFrame(draw);
};
addEventListener("resize",resize); resize(); requestAnimationFrame(draw);
})();


(()=>{
const menu=document.querySelector(".menu"), mark=menu.appendChild(document.createElement("i"));
const move=()=>{
  const a=menu.querySelector("button.active");
  if(!a) return;
  mark.style.width=a.offsetWidth+"px"; mark.style.height=a.offsetHeight+"px";
  mark.style.transform=`translate(${a.offsetLeft}px,${a.offsetTop}px)`;
};
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",move));
addEventListener("resize",move); document.fonts.ready.then(move); move();
})();


/* внешние ссылки открываются в браузере */
(()=>{
const open=url=>{
  const o=window.__TAURI__&&window.__TAURI__.opener;
  if(o) o.openUrl(url).catch(e=>console.error(e)); else window.open(url,"_blank","noopener");
};
document.getElementById("linksBtn").onclick=()=>open("https://taplink.cc/rpmilitary");
document.getElementById("helpBtn").onclick=()=>open("https://t.me/rpmilitary?direct");
document.querySelectorAll('a[href^="https"]').forEach(a=>a.onclick=e=>{e.preventDefault();open(a.href)});
})();


(()=>{
// впиши адрес JSON вида {"servers":[{name,addresses:[]}],"news":[{date,title,text}]}
const REMOTE_URL="";
const host=p=>"reserv1-"+p+".rpmilitary.";
const alt="mg-never-gonna-give-you-up-never-gonna-let-you-down";
let SERVERS=[
  {name:"MineGuard .com",addresses:[host("mg-gsd1g5as")+"com",host(alt)+"com"]},
  {name:"MineGuard .ru",addresses:[host("mg-gsd1g5as")+"ru",host(alt)+"ru"]},
  {name:"Infinity .com",addresses:[host("inf-gsd1g5as")+"com"]}
];
const core=window.__TAURI__&&window.__TAURI__.core, $=id=>document.getElementById(id), box=$("servers"), net=$("net");
let items=[], chosen=null, timer;
try{chosen=localStorage.getItem("mrp_server")}catch(e){}
const color=ms=>ms<100?"ok":ms<200?"warn":"err";
const showMain=()=>{
  const it=items.find(i=>i.name===chosen)||items[0];
  if(!it) return;
  window.mrpServer=it.res?it.address:it.addresses[0];
  $("mainName").textContent=it.name;
  $("mainInfo").textContent=it.res?"Игроков: "+it.res.online+" из "+it.res.max:core?"Нет ответа":"Пинг работает только в лаунчере";
  $("mainPing").textContent=it.res?it.res.ping+" мс":"—";
  $("mainPing").className=it.res?color(it.res.ping):"";
  items.forEach(i=>{i.btn.textContent=i===it?"Выбран":"Выбрать";i.btn.setAttribute("aria-pressed",i===it)});
};
const build=()=>{
  box.textContent="";
  items=SERVERS.map(srv=>{
    const row=document.createElement("div"), name=document.createElement("div"), info=document.createElement("small"), ping=document.createElement("b"), btn=document.createElement("button");
    row.className="row"; btn.className="btn"; btn.type="button";
    name.textContent=srv.name; name.append(info); row.append(name,ping,btn); box.append(row);
    const it={...srv,info,ping,btn};
    btn.onclick=()=>{chosen=srv.name;try{localStorage.setItem("mrp_server",chosen)}catch(e){}showMain()};
    return it;
  });
};
// адреса пробуются по очереди: основной, затем запасной
const check=async it=>{
  let res=null;
  if(core) for(const address of it.addresses){
    try{res=await core.invoke("ping_server",{address});it.address=address;break}
    catch(e){console.error(address,e)}
  }
  it.res=res;
  it.info.textContent=res?"Игроков: "+res.online+" из "+res.max:core?"Нет ответа":"Пинг работает только в лаунчере";
  it.ping.textContent=res?res.ping+" мс":"—";
  it.ping.className=res?color(res.ping):"";
};
const refresh=async()=>{
  clearTimeout(timer);
  await Promise.all(items.map(check));
  showMain();
  const up=items.some(i=>i.res);
  net.textContent=!core?"● —":up?"● Online":"● Offline";
  net.style.color=core&&!up?"var(--danger)":"";
  $("notice").hidden=!core||up;
  timer=setTimeout(refresh,30000);
};
const showNews=list=>{
  const n=$("news"); n.querySelectorAll("article").forEach(a=>a.remove());
  const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e};
  list.forEach(i=>{const a=el("article",""),d=el("div","");d.append(el("h3",i.title),el("p",i.text));a.append(el("time",i.date),d);n.append(a)});
};
build(); showMain();
(async()=>{
  if(REMOTE_URL) try{
    const data=await (await fetch(REMOTE_URL,{cache:"no-store"})).json();
    if(data.servers?.length){SERVERS=data.servers;build()}
    if(data.news) showNews(data.news);
  }catch(e){console.error(e)}
  refresh();
})();
})();


(()=>{
const footer=document.querySelector("footer"), status=document.getElementById("status"), play=document.getElementById("playBtn");
let timer;
const close=()=>{
  if(play.disabled){timer=setTimeout(close,1000);return}
  footer.classList.remove("open");
};
new MutationObserver(()=>{
  footer.classList.add("open"); clearTimeout(timer); timer=setTimeout(close,5000);
}).observe(status,{childList:true});
})();


(()=>{
const canvas=document.getElementById("snow"), btn=document.getElementById("snowBtn");
const set=on=>{
  canvas.hidden=!on;
  btn.textContent=on?"Выключить":"Включить";
  try{localStorage.setItem("mrp_snow",on?"1":"0")}catch(e){}
};
let saved=null;
try{saved=localStorage.getItem("mrp_snow")}catch(e){}
set(saved!=="0");
btn.onclick=()=>set(canvas.hidden);
})();


(()=>{
const app=document.querySelector(".app"), btn=document.getElementById("sideBtn"), menu=document.querySelector(".menu");
const set=mini=>{
  app.classList.toggle("mini",mini);
  btn.setAttribute("aria-expanded",!mini);
  btn.title=mini?"Развернуть панель":"Свернуть панель";
  try{localStorage.setItem("mrp_mini",mini?"1":"0")}catch(e){}
};
let saved=null;
try{saved=localStorage.getItem("mrp_mini")}catch(e){}
set(saved==="1");
btn.onclick=()=>set(!app.classList.contains("mini"));
// подсветка активного пункта подстраивается под новую ширину
new ResizeObserver(()=>{
  const a=menu.querySelector("button.active"), mark=menu.querySelector("i");
  if(a&&mark){mark.style.width=a.offsetWidth+"px";mark.style.height=a.offsetHeight+"px"}
}).observe(menu);
})();

(async()=>{
const T=window.__TAURI__, core=T&&T.core, $=id=>document.getElementById(id);
document.querySelectorAll("[data-cmd]").forEach(b=>{
  const label=b.textContent;
  b.onclick=async()=>{
    // переустановка требует второго нажатия
    if(b.dataset.cmd==="reinstall_pack"&&!b.dataset.sure){
      b.dataset.sure=1; b.textContent="Нажмите ещё раз";
      setTimeout(()=>{delete b.dataset.sure;b.textContent=label},4000); return;
    }
    delete b.dataset.sure; b.textContent=label;
    if(!core){$("toolMsg").textContent="Работает только в лаунчере";return}
    if(window.mrpGame){$("toolMsg").textContent="Сначала закройте игру";return}
    b.disabled=true; $("toolMsg").textContent="Выполняется…";
    try{await core.invoke(b.dataset.cmd);$("toolMsg").textContent="Готово"}
    catch(e){console.error(e);$("toolMsg").textContent="Не получилось: "+e}
    b.disabled=false;
  };
});
if(!T) return;
try{$("ver").textContent=await T.app.getVersion()}catch(e){}
// память: оставляем системе минимум 2 ГБ
try{
  const total=await core.invoke("system_memory"), ram=$("ram");
  const max=Math.max(2048,Math.min(12288,Math.floor((total-2048)/512)*512));
  ram.max=max; ram.value=Math.min(ram.value,max); ram.onchange();
  document.querySelector(".scale span:last-child").textContent=max/1024+" ГБ";
}catch(e){}
try{
  const u=await T.updater.check();
  if(u){
    $("updInfo").textContent="Доступна версия "+u.version; $("updBtn").hidden=false; $("updRow").hidden=false;
    $("updBtn").onclick=async()=>{
      if(window.mrpGame) return;
      $("updBtn").disabled=true;
      try{await u.downloadAndInstall();await T.process.relaunch()}
      catch(e){$("updInfo").textContent="Ошибка обновления: "+e;$("updBtn").disabled=false}
    };
  }
}catch(e){}
})();
