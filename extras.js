/* ViajApp: extras comunes a todos los viajes.
   - Botón SOS: ubicación lista para enviar (también por SMS, sin datos), teléfonos del país y del viaje,
     y urgencias más cercanas.
   - Chuleta de conducir por la izquierda (solo si el país del viaje conduce por la izquierda).
   Datos: viajes/paises/<código>.json (país) y "emergencia" en viaje.json (hospitales, consulado, asistencia). */
window.ViajesExtras=(function(){
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const $=id=>document.getElementById(id);
const hav=(a,b)=>{const R=6371e3,r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r;const x=Math.sin(dl/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
const km=d=>d<1000?Math.round(d/10)*10+" m":(d<10000?(Math.round(d/100)/10).toString().replace(".",","):Math.round(d/1000))+" km";
const telHref=t=>"tel:"+String(t).replace(/[^\d+]/g,"");
let C=null,pos=null,watching=false,err="",open=null;

function init(cfg){C=cfg;C.E=Object.assign({},(cfg.pais&&cfg.pais.emergencia)||{},cfg.V.emergencia||{});
  C.tels=[...(((cfg.pais||{}).emergencia||{}).telefonos||[]),...((cfg.V.emergencia||{}).telefonos||[])];
  C.akey=cfg.KEY+"-asistencia";
  const b=$("sosbtn");if(b){b.hidden=false;b.onclick=()=>show("sos")}
  const sh=$("sheet");sh.addEventListener("click",onClick);sh.addEventListener("input",e=>{if(e.target.id=="asist"){try{localStorage.setItem(C.akey,e.target.value)}catch(x){}}});
  addEventListener("keydown",e=>{if(e.key=="Escape"&&open)hide()});
  addEventListener("popstate",()=>{if(open)hide(true)})}

/* ===== hoja (panel a pantalla completa) ===== */
function show(kind,o){open=kind;if(kind=="sos"&&window.ViajesHistorias)ViajesHistorias.pause();const sh=$("sheet");sh.hidden=false;document.body.style.overflow="hidden";
  if(!(history.state&&history.state.sheet))try{history.pushState({sheet:kind},"")}catch(e){}
  if(kind=="ficha"){$("sheetbody").innerHTML=o.html}else if(kind=="sos"){render();locate()}else if(kind=="pub"){$("sheetbody").innerHTML=pubHTML()}else{$("sheetbody").innerHTML=chuletaHTML(true)}
  $("sheetttl").textContent=kind=="ficha"?o.titulo:kind=="sos"?"Emergencia":kind=="pub"?(pubData().titulo||"En el pub"):"Conducir por la izquierda";sh.dataset.kind=kind;sh.querySelector(".sheetin").scrollTop=0}
function hide(fromPop){stopWatch();watching=false;open=null;$("sheet").hidden=true;document.body.style.overflow="";if(!fromPop&&history.state&&history.state.sheet)history.back()}

/* ===== ubicación ===== */
let wid=null,wT=0,t0=0,slowT=0,lastErr="";
function stopWatch(){if(wid!=null)try{navigator.geolocation.clearWatch(wid)}catch(e){}wid=null;clearTimeout(wT);clearTimeout(slowT)}
function setPos(p){const n={lat:p.coords.latitude,lon:p.coords.longitude,acc:p.coords.accuracy,t:Date.now()};
  if(!pos||n.acc<=pos.acc*1.5||Date.now()-pos.t>60e3)pos=n;err="";if(pos.acc<=25)stopWatch();if(open=="sos")render()}
function locate(){const g=C.getPos&&C.getPos();if(g&&Date.now()-g.t<120e3){pos=g;render()}
  if(!navigator.geolocation){err="Este navegador no da la ubicación.";render();return}
  stopWatch();err="";t0=Date.now();watching=true;
  const fail=e=>{lastErr=`Código ${e.code}${e.message?": "+e.message:""}`;if(e.code==1){stopWatch();watching=false;err="Sin permiso de ubicación. Actívalo en Ajustes del móvil > Aplicaciones > (ViajApp o Chrome) > Permisos > Ubicación, y vuelve a intentarlo."}
    if(!pos){const g=C.getPos&&C.getPos();if(g)pos=g}if(open=="sos")render()};
  // 1) posición rápida (wifi o antenas, o la última conocida), 2) GPS preciso que se va afinando
  navigator.geolocation.getCurrentPosition(setPos,fail,{enableHighAccuracy:false,maximumAge:600000,timeout:10000});
  wid=navigator.geolocation.watchPosition(setPos,fail,{enableHighAccuracy:true,maximumAge:0,timeout:60000});
  slowT=setTimeout(()=>{if(!pos&&open=="sos"){err="Está tardando: comprueba que la ubicación del móvil está activada (el icono de ubicación en los ajustes rápidos) y, si estás en un interior, acércate a una ventana o sal fuera.";render()}},15000);
  wT=setTimeout(()=>{stopWatch();watching=false;if(!pos&&!err)err="No se ha podido encontrar la posición. Activa la ubicación del móvil y pulsa Reintentar.";if(open=="sos")render()},90000)}
const f5=x=>x.toFixed(5);
function hora(t){try{return new Intl.DateTimeFormat("es-ES",{timeZone:C.V.zonaHoraria||undefined,hour:"2-digit",minute:"2-digit"}).format(new Date(t))}catch(e){return""}}
function msg(){if(!pos)return"";const u=`https://maps.google.com/?q=${f5(pos.lat)},${f5(pos.lon)}`;
  return `Emergencia. Estoy aquí: ${f5(pos.lat)}, ${f5(pos.lon)} (±${Math.round(pos.acc)} m, ${hora(pos.t)}). ${u}`}
function dms(v,p,n){const a=Math.abs(v),d=Math.floor(a),m=(a-d)*60;return `${d}° ${m.toFixed(3).replace(".",",")}′ ${v>=0?p:n}`}

/* ===== contenido del SOS ===== */
function render(){if(open!="sos")return;const E=C.E,el=$("sheetbody");
  const main=C.tels[0];
  let h=main?`<a class="sosmain" href="${telHref(main.tel)}"><b>${esc(main.tel)}</b><span>${esc(main.n)}</span></a>${main.nota?`<p class="mute sosnote">${esc(main.nota)}</p>`:""}`:"";
  h+=`<section class="panel"><h3>Mi ubicación</h3>`;
  if(pos){const m=msg();h+=`<div class="coords">${f5(pos.lat)}, ${f5(pos.lon)}</div>
    <p class="mute" style="margin:2px 0 8px">${esc(dms(pos.lat,"N","S"))} · ${esc(dms(pos.lon,"E","O"))}<br>Precisión ±${Math.round(pos.acc)} m · ${hora(pos.t)}${wid!=null?" · afinando con el GPS…":""}</p>
    <div class="acts"><a class="btn pri" href="sms:?&body=${encodeURIComponent(m)}">Enviar por SMS</a>${navigator.share?`<button class="btn" data-sos="share">Compartir</button>`:""}<button class="btn" data-sos="copy">Copiar</button><button class="btn" data-sos="loc">Actualizar</button></div>
    <p class="small" style="margin-top:6px">El SMS no necesita datos, solo algo de cobertura. Si no hay red de vuestra compañía, llamad al ${esc(main?main.tel:"112")}: entra por cualquier red.</p>`}
  else h+=`<p class="mute" style="margin:4px 0">${esc(err||"Buscando tu posición… (funciona sin datos)")}</p>${lastErr?`<p class="small">Detalle: ${esc(lastErr)}</p>`:""}<div class="acts"><button class="btn" data-sos="loc">Reintentar</button></div>`;
  h+=`</section>`;
  // urgencias más cercanas
  const H=(E.hospitales||[]).slice();if(H.length){const ref=pos?[pos.lat,pos.lon]:C.refPoint&&C.refPoint();
    if(ref)H.forEach(x=>x.dist=hav(ref,[x.lat,x.lon]));if(ref)H.sort((a,b)=>a.dist-b.dist);
    h+=`<section class="panel"><h3>Urgencias más cercanas</h3>${!pos&&ref?`<p class="mute" style="margin:0 0 6px">Distancias desde la siguiente parada (sin GPS).</p>`:""}<ul class="plist">${H.slice(0,4).map(x=>`<li><div class="pn"><b>${esc(x.n)}</b>${x.dist!=null?`<span class="mute">${km(x.dist)} en línea recta</span>`:""}</div><div class="pv mute">${esc(x.nota||"")}</div>
      <div class="acts" style="margin-top:6px"><a class="btn pri" href="${C.nav(x.q||x.n)}" target="_blank" rel="noopener">Navegar</a>${x.tel?`<a class="btn" href="${telHref(x.tel)}">Llamar</a>`:""}</div></li>`).join("")}</ul></section>`}
  // otros teléfonos
  const rest=C.tels.slice(1);
  const A=E.asistencia;let av="";try{av=localStorage.getItem(C.akey)||""}catch(e){}
  h+=`<section class="panel"><h3>Otros teléfonos</h3><ul class="plist">${rest.map(t=>`<li class="pn"><span style="flex:1"><b>${esc(t.n)}</b>${t.nota?`<br><span class="mute">${esc(t.nota)}</span>`:""}</span><a class="btn" href="${telHref(t.tel)}">${esc(t.tel)}</a></li>`).join("")}
    ${A?`<li><div class="pn"><b>${esc(A.n)}</b></div><div class="pv mute">${esc(A.nota||"")}</div><div class="acts" style="margin-top:6px;align-items:center"><input id="asist" class="sosin" inputmode="tel" autocomplete="off" placeholder="Número del contrato" value="${esc(A.tel||av)}"${A.tel?" readonly":""}>${(A.tel||av)?`<a class="btn" href="${telHref(A.tel||av)}">Llamar</a>`:""}</div></li>`:""}
    ${E.consulado?`<li><div class="pn" style="align-items:flex-start"><span style="flex:1"><b>${esc(E.consulado.n)}</b><br><span class="mute">${esc(E.consulado.nota||"")}</span></span><a class="btn" href="${telHref(E.consulado.tel)}">${esc(E.consulado.tel)}</a></div></li>`:""}</ul></section>`;
  if((E.consejos||[]).length)h+=`<section class="panel"><h3>Si pasa algo</h3><ul class="sosl">${E.consejos.map(c=>`<li>${esc(c)}</li>`).join("")}</ul></section>`;
  el.innerHTML=h}

function onClick(e){if(e.target.closest("[data-close]")){hide();return}
  const b=e.target.closest("[data-sos]");if(!b)return;const a=b.dataset.sos;
  if(a=="loc"){locate();render()}
  else if(a=="copy"){try{navigator.clipboard.writeText(msg()).then(()=>{b.textContent="¡Copiado!"})}catch(x){}}
  else if(a=="share"){navigator.share({text:msg()}).catch(()=>{})}}

/* ===== chuleta de conducir por la izquierda ===== */
const SIG={
 nsl:`<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" fill="#fff" stroke="#111" stroke-width="3"/><path d="M14 40 L40 14 L46 20 L20 46Z" fill="#111"/></svg>`,
 pp:`<svg viewBox="0 0 90 50" aria-hidden="true"><rect x="2" y="2" width="86" height="46" rx="4" fill="#fff" stroke="#111" stroke-width="3"/><text x="45" y="22" font-size="13" font-family="Arial,sans-serif" font-weight="700" text-anchor="middle" fill="#111">Passing</text><text x="45" y="38" font-size="13" font-family="Arial,sans-serif" font-weight="700" text-anchor="middle" fill="#111">Place</text></svg>`,
 gw:`<svg viewBox="0 0 60 56" aria-hidden="true"><path d="M4 6 H56 L30 52Z" fill="#fff" stroke="#d1121b" stroke-width="6" stroke-linejoin="round"/><text x="30" y="24" font-size="8.5" font-family="Arial,sans-serif" font-weight="700" text-anchor="middle" fill="#111">GIVE</text><text x="30" y="33" font-size="8.5" font-family="Arial,sans-serif" font-weight="700" text-anchor="middle" fill="#111">WAY</text></svg>`,
 ne:`<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" fill="#d1121b"/><rect x="12" y="25" width="36" height="10" fill="#fff"/></svg>`,
 rb:`<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" fill="#1d5fbf"/><g fill="none" stroke="#fff" stroke-width="5"><path d="M30 13 A17 17 0 0 1 45 37"/><path d="M41 42 A17 17 0 0 1 16 37"/><path d="M14 31 A17 17 0 0 1 24 14"/></g><g fill="#fff"><path d="M38 34 L50 34 L44 44Z"/><path d="M20 46 L14 35 L25 37Z"/><path d="M27 8 L32 19 L20 18Z"/></g></svg>`,
 sp:`<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" fill="#fff" stroke="#d1121b" stroke-width="6"/><text x="30" y="38" font-size="22" font-family="Arial,sans-serif" font-weight="700" text-anchor="middle" fill="#111">30</text></svg>`,
 deer:`<svg viewBox="0 0 60 56" aria-hidden="true"><path d="M30 4 L56 50 H4Z" fill="#fff" stroke="#d1121b" stroke-width="6" stroke-linejoin="round"/><path d="M22 42 l2-8 c-3-1-4-4-3-6 l6 1 4-5 c-2-2-3-5-2-7 l2 4 1-5 1 5 2-3 c0 3-1 5-3 6 l2 3 c2 0 4 2 4 4 v6 l-2 5 h-2 l1-5 -6 0 -2 5z" fill="#111"/></svg>`};
function chuletaHTML(inSheet){const P=C&&C.pais&&C.pais.conduccion;if(!P||!P.izquierda)return"";
  const card=(sig,t,txt)=>`<div class="sigcard">${sig?`<div class="sig">${SIG[sig]||""}</div>`:""}<div><b>${esc(t)}</b><p>${esc(txt)}</p></div></div>`;
  return `<section class="panel chuleta" id="izq">${inSheet?"":`<h3>Conducir por la izquierda</h3>`}
  ${(P.claves||[]).map(c=>card(c.s,c.t,c.d)).join("")}
  ${(P.secciones||[]).map(s=>`<h4>${esc(s.t)}</h4><ul class="sosl">${s.l.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`).join("")}
  ${P.fuente?`<p class="small">${esc(P.fuente)}</p>`:""}</section>`}
/* ===== chuleta de pub (datos del país: "pub" en viajes/paises/<código>.json) ===== */
const pubData=()=>(C&&C.pais&&C.pais.pub)||{};
function tienePub(){return !!(pubData().secciones||[]).length}
function pubHTML(){const P=pubData();return `<section class="panel chuleta">${(P.secciones||[]).map(s=>`<h4>${esc(s.t)}</h4><ul class="sosl">${s.l.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`).join("")}${P.fuente?`<p class="small">${esc(P.fuente)}</p>`:""}</section>`}
const sig=k=>SIG[k]||"";
function izquierda(){return !!(C&&C.pais&&C.pais.conduccion&&C.pais.conduccion.izquierda)}

return {init,show,hide,chuletaHTML,izquierda,tienePub,pubHTML,sig}})();
