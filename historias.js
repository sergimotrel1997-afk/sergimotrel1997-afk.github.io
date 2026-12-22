/* ViajApp: historias de cada parada.
   - Ficha «Saber más»: la historia por escenas, cine y series rodados allí y qué buscar al llegar.
   - Audio de la historia, con un reproductor pequeño abajo (también en modo conductor; nunca empieza solo).
   Datos: viajes/<id>/historias.json. Los audios los genera herramientas/generar_audio.py. */
window.ViajesHistorias=(function(){
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const $=id=>document.getElementById(id);
const dur=s=>Math.floor(s/60)+":"+String(Math.round(s)%60).padStart(2,"0");
const I={
 play:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>`,
 pause:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>`,
 x:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`,
 cine:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h18v11H3zM3 9l2-5 17 0-1.6 5M9 4 7.5 9M15 4l-1.5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
 ear:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`};
let L={},BASE="",KEY="",nombre=k=>k,open=null,tab="historia",visto={};

function init(cfg){L=(cfg.datos&&cfg.datos.lugares)||{};BASE=cfg.base;KEY=cfg.KEY+"-buscado";nombre=cfg.nombre;
  try{visto=JSON.parse(localStorage.getItem(KEY)||"{}")||{}}catch(e){visto={}}
  $("sheet").addEventListener("click",onClick);
  $("sheet").addEventListener("change",e=>{const b=e.target.dataset.busca;if(!b)return;if(e.target.checked)visto[b]=1;else delete visto[b];try{localStorage.setItem(KEY,JSON.stringify(visto))}catch(x){}});
  $("player").addEventListener("click",e=>{const b=e.target.closest("[data-pl]");if(!b)return;
    if(b.dataset.pl=="x")stop();else if(b.dataset.pl=="t")toggle(P.k);else if(b.dataset.pl=="f")ficha(P.k)})}
const tiene=k=>!!(L[k]&&(L[k].escenas||[]).length);
const cine=k=>(L[k]&&L[k].cine)||[];

/* ===== en la tarjeta de la parada ===== */
function enParada(k){const h=L[k];const C=cine(k);
  return `<div class="hist"><button class="hopen" data-ficha="${k}"><span class="hk">Saber más</span><b>${esc(h.escenas[0].t)}</b></button>
    <div class="hchips">${h.audio?`<button class="hchip" data-oir="${k}">${I.ear}Escuchar · ${dur(h.seg)}</button>`:""}${C.length?`<button class="hchip" data-ficha="${k}" data-tab="cine">${I.cine}${esc(C[0].t)}${C.length>1?` y ${C.length-1} más`:""}</button>`:""}</div></div>`}
/* modo conductor: un solo botón discreto, en la parada a la que vais */
function enConductor(k){const h=L[k];return h&&h.audio?`<button class="hdrive" data-oir="${k}">${I.ear}<span>Escuchar la historia <small>${dur(h.seg)}</small></span></button>`:""}

/* ===== ficha ===== */
function ficha(k,t){if(!tiene(k)||!window.ViajesExtras)return;open=k;tab=t||"historia";
  ViajesExtras.show("ficha",{titulo:nombre(k),html:html()});marca()}
function html(){const k=open,h=L[k],C=cine(k),B=h.busca||[];
  const T=[["historia","Historia"]].concat(C.length?[["cine",`Cine y series`]]:[],B.length?[["busca","Buscad esto"]]:[]);
  const tabs=T.length>1?`<div class="ftabs" role="tablist">${T.map(([i,n])=>`<button role="tab" data-ft="${i}" aria-selected="${i==tab}">${n}</button>`).join("")}</div>`:"";
  return tabs+(tab=="cine"?cineHTML(h,C):tab=="busca"?buscaHTML(k,B):histHTML(k,h))}
function histHTML(k,h){return `${h.audio?`<button class="foir" data-oir="${k}" id="foir"></button>`:""}
  <ol class="esc">${h.escenas.map((e,i)=>`<li data-esc="${i}"><div class="ef">${esc(e.f)}</div><h3>${esc(e.t)}</h3><p>${esc(e.d)}</p>${h.audio&&e.s!=null&&i?`<button class="edesde" data-oir="${k}" data-s="${e.s}">${I.play}Escuchar desde aquí</button>`:""}</li>`).join("")}</ol>
  ${h.c?`<div class="ecur"><b>Y además</b><p>${esc(h.c)}</p></div>`:""}
  ${(h.fuentes||[]).length?`<details class="efu"><summary>De dónde sale</summary><ul>${h.fuentes.map(([n,u])=>`<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a></li>`).join("")}</ul></details>`:""}`}
function buscaHTML(k,B){return `<p class="mute fint">Cosas que se ven sobre el terreno. Marcad las que encontréis.</p><ul class="bus">${B.map((b,i)=>`<li><label class="chk"><input type="checkbox" data-busca="${k}-${i}"${visto[k+"-"+i]?" checked":""}> <span>${esc(b)}</span></label></li>`).join("")}</ul>`}
function cineHTML(h,C){return `${h.cineNota?`<p class="fint">${esc(h.cineNota)}</p>`:""}${C.map(r=>`<article class="film"><div class="fk">${esc(r.k)}</div><h3>${esc(r.t)}</h3><div class="mute fo">${esc(r.o)}</div>
  <p>${esc(r.s)}</p>${r.d?`<p><b>Dónde:</b> ${esc(r.d)}</p>`:""}
  ${(r.v||[]).map(([id,n])=>`<a class="fvid" href="https://www.youtube.com/watch?v=${esc(id)}" target="_blank" rel="noopener"><img src="https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg" alt="" loading="lazy" onerror="this.remove()"><span>${I.play}${esc(n)}</span></a>`).join("")}
  ${(r.f||[]).length||r.m?`<div class="flk">${(r.f||[]).concat(r.m?[r.m]:[]).map(([n,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div>`:""}</article>`).join("")}
  <p class="small">Los vídeos se abren en YouTube y necesitan cobertura.</p>`}
function onClick(e){
  const t=e.target.closest("[data-ft]");if(t){tab=t.dataset.ft;$("sheetbody").innerHTML=html();$("sheet").querySelector(".sheetin").scrollTop=0;marca();return}
  const o=e.target.closest("[data-oir]");if(o)oir(o)}

/* ===== reproductor ===== */
const P={k:null,a:null,err:false};
function oir(b){const k=b.dataset.oir,s=b.dataset.s;if(s!=null)play(k,+s);else toggle(k)}
function audio(){if(P.a)return P.a;const a=P.a=new Audio();a.preload="none";
  ["play","pause","timeupdate"].forEach(ev=>a.addEventListener(ev,pinta));
  a.addEventListener("ended",stop);
  a.addEventListener("error",()=>{if(!P.k)return;P.err=true;pinta()});
  return a}
function play(k,s){const a=audio();P.err=false;
  if(P.k!=k){P.k=k;a.src=BASE+L[k].audio;media(k)}
  if(s!=null){const ir=()=>{a.currentTime=s};if(a.readyState>=1)ir();else a.addEventListener("loadedmetadata",ir,{once:true})}
  const p=a.play();if(p)p.catch(e=>{if(e.name!="AbortError"&&P.k==k){P.err=true;pinta()}});pinta()}
function toggle(k){const a=audio();if(P.k==k&&!P.err&&!a.paused){a.pause();return}if(P.err)P.k=null;play(k)}
function pause(){if(P.a&&!P.a.paused)P.a.pause()}
function stop(){if(!P.a)return;P.k=null;P.err=false;P.a.pause();P.a.removeAttribute("src");P.a.load();pinta()}
function media(k){const m=navigator.mediaSession;if(!m||!window.MediaMetadata)return;
  try{m.metadata=new MediaMetadata({title:nombre(k),artist:"ViajApp",artwork:[{src:"icon-512.png",sizes:"512x512",type:"image/png"}]});
    m.setActionHandler("play",()=>P.k&&play(P.k));m.setActionHandler("pause",pause);
    m.setActionHandler("seekbackward",()=>{P.a.currentTime=Math.max(0,P.a.currentTime-10)});m.setActionHandler("seekforward",()=>{P.a.currentTime+=10})}catch(e){}}
function escena(){const E=L[P.k].escenas;let i=0;E.forEach((e,j)=>{if(e.s!=null&&P.a.currentTime>=e.s-.05)i=j});return i}
let ult="";
function pinta(){const el=$("player"),k=P.k;document.body.classList.toggle("conaudio",!!k);
  if(!k){el.hidden=true;el.innerHTML="";ult="";marca();return}
  const a=P.a,i=escena(),son=!a.paused,firma=[k,i,son,P.err].join();
  if(firma!=ult){ult=firma;el.hidden=false;
    el.innerHTML=`<button class="pb" data-pl="t" aria-label="${son?"Pausar":"Seguir"}">${son?I.pause:I.play}</button><button class="pt" data-pl="f"><b>${esc(nombre(k))}</b><span>${P.err?(navigator.onLine===false?"Sin cobertura: este audio aún no está guardado":"No se ha podido cargar el audio"):esc(L[k].escenas[i].t)}</span></button><button class="px" data-pl="x" aria-label="Cerrar el audio">${I.x}</button><i id="plbar"></i>`;
    marca()}
  const b=$("plbar");if(b)b.style.width=Math.min(100,a.currentTime/(L[k].seg||1)*100)+"%"}
/* resalta en la ficha la escena que suena */
function marca(){const f=$("foir"),sh=$("sheet");if(sh.hidden||sh.dataset.kind!="ficha"||!open)return;const mio=P.k==open,son=mio&&P.a&&!P.a.paused;
  if(f)f.innerHTML=son?`${I.pause}<span>Pausar</span>`:`${I.play}<span>${mio?"Seguir escuchando":"Escuchar la historia"} · ${dur(L[open].seg)}</span>`;
  const n=mio?escena():-1;sh.querySelectorAll("[data-esc]").forEach(li=>{const on=+li.dataset.esc==n;if(on&&son&&!li.classList.contains("on")){const r=li.getBoundingClientRect();if(r.top<70||r.bottom>innerHeight-90)li.scrollIntoView({behavior:"smooth",block:"center"})}li.classList.toggle("on",on)})}

return {init,tiene,cine,enParada,enConductor,ficha,oir,pause}})();
