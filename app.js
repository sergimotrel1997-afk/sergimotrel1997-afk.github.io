/* ViajApp: un solo motor para todos los viajes.
   Cada viaje vive en viajes/<id>/ (viaje.json, mapa.json, pois.json y el relieve).
   La lista de viajes está en viajes/index.json. Ver README.md. */
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const ONWEB=/github\.io$/.test(location.hostname)||location.hostname=="localhost"||location.hostname=="127.0.0.1";
const MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const MESL=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const fechaTxt=iso=>{const[y,m,d]=iso.split("-").map(Number);return d+" de "+MESL[m-1]};
const rango=(a,b)=>{const[y1,m1,d1]=a.split("-").map(Number),[y2,m2,d2]=b.split("-").map(Number);
  return y1!=y2?`${d1} ${MES[m1-1]} ${y1} – ${d2} ${MES[m2-1]} ${y2}`:m1!=m2?`${d1} ${MES[m1-1]} – ${d2} ${MES[m2-1]} ${y2}`:d1==d2?`${d1} ${MES[m1-1]} ${y1}`:`${d1}–${d2} ${MES[m1-1]} ${y1}`};
const hoyISO=()=>{const n=new Date();return n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2,"0")+"-"+String(n.getDate()).padStart(2,"0")};
const dias=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
const getJSON=u=>fetch(u).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()});

/* guardar para usar sin conexión */
const OFF={state:"none",msg:"En este enlace la app no se puede guardar para abrirla sin red: abridla con cobertura y dejad la pestaña abierta."};
function setOff(state,msg){OFF.state=state;OFF.msg=msg;const el=$("offst");if(el){el.textContent=msg;el.classList.toggle("ok",state=="ok")}}
try{if("serviceWorker" in navigator&&(location.protocol=="https:"||ONWEB)&&!/claude|anthropic|usercontent/.test(location.hostname)){
  setOff("wait","Guardando la app en este móvil…");
  navigator.serviceWorker.register("sw.js").then(()=>navigator.serviceWorker.ready).then(()=>setOff("ok","✓ Guardada en este móvil: funciona sin cobertura.")).catch(()=>setOff("no","No se ha podido guardar para usar sin conexión. Dejad la pestaña abierta."))}}catch(e){}

function fail(msg){document.title="ViajApp";$("trip").hidden=true;$("home").hidden=false;$("hlist").innerHTML=`<div class="hempty">${msg}</div><p class="hfoot"><a href="./?inicio">Ver todos los viajes</a></p>`}

/* ===== portada ===== */
function estado(t,hoy){if(hoy<t.ini){const n=dias(hoy,t.ini);return{c:"fut",txt:n==1?"Mañana":n<=60?`Faltan ${n} días`:"Próximo"}}
  if(hoy<=t.fin)return{c:"now",txt:"En curso · día "+(dias(t.ini,hoy)+1)};
  const n=dias(t.fin,hoy);return{c:"past",txt:n<30?`Hace ${n} días`:n<365?`Hace ${Math.round(n/30)} meses`:"Hace "+Math.round(n/365)+(n<730?" año":" años")}}
function progreso(V){let done={};try{done=JSON.parse(localStorage.getItem(V.clave||("viaje-"+V.id))||"{}")||{}}catch(e){}
  const all=[];V.dias.filter(d=>!d.alternativo).forEach(d=>d.stops.forEach((s,i)=>all.push(d.id+"-"+(i+1))));
  const n=all.filter(k=>done[k]&&done[k]!=="skip").length;return{n,tot:all.length}}
function renderHome(IDX){
  document.title=IDX.titulo||"ViajApp";$("trip").hidden=true;$("home").hidden=false;
  const hoy=hoyISO();const T=(IDX.viajes||[]).filter(t=>!t.oculto);
  const fut=T.filter(t=>t.fin>=hoy).sort((a,b)=>a.ini<b.ini?-1:1),pas=T.filter(t=>t.fin<hoy).sort((a,b)=>a.ini<b.ini?1:-1);
  const card=t=>{const e=estado(t,hoy);return `<li><a class="trip" href="./?v=${encodeURIComponent(t.id)}" style="--tc:${esc(t.color||"#1b2a5c")}"><div class="band"></div><div class="tb">
    <span class="st ${e.c}">${esc(e.txt)}</span><h2>${esc(t.nombre)}</h2><div class="dt">${esc(rango(t.ini,t.fin))}${t.destino?" · "+esc(t.destino):""}</div>
    ${t.resumen?`<p>${esc(t.resumen)}</p>`:""}<div class="pg" id="pg-${esc(t.id)}" hidden></div></div><span class="go" aria-hidden="true">›</span></a></li>`};
  $("hlist").innerHTML=(fut.length?`<h2 class="hsec">Próximos</h2><ul class="trips">${fut.map(card).join("")}</ul>`:"")+
    (pas.length?`<h2 class="hsec">Pasados</h2><ul class="trips">${pas.map(card).join("")}</ul>`:"")+
    (T.length?"":`<div class="hempty">Aún no hay viajes.</div>`)+
    `<p class="hfoot" id="offst">${esc(OFF.msg)}</p>`;
  T.forEach(t=>getJSON(`viajes/${t.id}/viaje.json`).then(V=>{const p=progreso(V);const el=$("pg-"+t.id);if(!el||!p.n)return;
    el.hidden=false;el.innerHTML=`<i><b style="width:${Math.round(p.n/p.tot*100)}%"></b></i><span>${p.n} de ${p.tot} paradas</span>`}).catch(()=>{}))}

/* ===== arranque ===== */
(async()=>{
  let IDX;try{IDX=await getJSON("viajes/index.json")}catch(e){fail("No se ha podido cargar la lista de viajes. Abrid la app una vez con cobertura.");return}
  const q=new URLSearchParams(location.search);
  let id=q.get("v");if(!id&&!q.has("inicio"))id=q.get("g")&&IDX.legado||IDX.directo||null;
  const T=id&&(IDX.viajes||[]).find(t=>t.id==id);
  if(!T){renderHome(IDX);return}
  const BASE=`viajes/${T.id}/`;let V,GEO,POIS,HIS;
  try{[V,GEO,POIS,HIS]=await Promise.all([getJSON(BASE+"viaje.json"),getJSON(BASE+"mapa.json"),getJSON(BASE+"pois.json").catch(()=>[]),getJSON(BASE+"historias.json").catch(()=>null)])}
  catch(e){fail(navigator.onLine===false?"Este viaje todavía no está guardado en el móvil: abridlo una vez con cobertura.":"No se ha podido cargar el viaje.");return}
  V.id=T.id;V.fin=T.fin;V.titulo=T.nombre;
  V.paisDatos=V.pais?await getJSON(`viajes/paises/${V.pais}.json`).catch(()=>null):null;
  document.title=V.nombre;$("ttl").textContent=V.nombre;$("zhint").textContent=V.mapa.aviso||"Acercad para ver gasolineras y baños";
  if(V.color){document.documentElement.style.setProperty("--band",V.color);document.querySelector('meta[name="theme-color"]').content=V.color}
  $("home").hidden=true;$("trip").hidden=false;
  startTrip(V,GEO,POIS,IDX,BASE,HIS);
})();

/* ===== un viaje: ruta, mapa, tiempo, GPS y grupo ===== */
function startTrip(V,GEO,POIS,IDX,BASE,HIS){
  const GRP=V.grupo||{};
  const RELIEF={lo:BASE+V.mapa.relieve.lo,hi:BASE+V.mapa.relieve.hi,box:V.mapa.relieve.box};
  /* nombre exacto del sitio en Google Maps, o coordenadas en paradas genéricas */
  const Q2C=V.nombresMaps||{};
  const fx=q=>Q2C[q]||q;
  const PHN=V.nombresFotos||{};
  const ph=s=>"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(PHN[s.pt]||fx(s.q));
  const gm=q=>"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(fx(q));
  const nav=q=>"https://www.google.com/maps/dir/?api=1&travelmode=driving&destination="+encodeURIComponent(fx(q));
  const dir=l=>"https://www.google.com/maps/dir/?api=1&travelmode=driving&origin="+encodeURIComponent(fx(l.o))+"&destination="+encodeURIComponent(fx(l.d))+(l.w&&l.w.length?"&waypoints="+encodeURIComponent(l.w.map(fx).join("|")):"");
  const DAYS=V.dias;
  const TIPS=V.consejos||{};TIPS.lista=TIPS.lista||[];TIPS.antes=TIPS.antes||[];
  DAYS.forEach(d=>d.stops.forEach((s,i)=>s.k=d.id+"-"+(i+1)));
  const PUBS=V.pubs||[],FAUNA=V.fauna||[],SM=V.saberMas||{};
  const faunaLeg=leg=>leg&&FAUNA.find(f=>(f.legs||[]).includes(leg));

  /* state */
  const KEY=V.clave||("viaje-"+V.id);let done={};
  try{done=JSON.parse(localStorage.getItem(KEY)||"{}")||{}}catch(e){done={}}
  try{if(V.claveAntigua&&!localStorage.getItem(KEY)){const o=localStorage.getItem(V.claveAntigua);if(o){done=JSON.parse(o)||{};localStorage.setItem(KEY,o)}}}catch(e){}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(done))}catch(e){}};
  let cur=null,sel=null,confirmReset=false;
  const col={dawn:"var(--dawn)",day:"var(--day)",dusk:"var(--dusk)",night:"var(--night)"};
  const lname={dawn:"Amanecer",day:"Con luz",dusk:"Atardecer",night:"De noche"};
  const mins=t=>{const[a,b]=t.split(":").map(Number);return a*60+b};
  let LUZ,T0,T1,SUN;
  function setLuz(l){LUZ={...V.luz,...(l||{})};T0=mins(LUZ.inicio||"7:00");T1=mins(LUZ.fin||"23:30");SUN=[mins(LUZ.amanece),mins(LUZ.ocaso),mins(LUZ.noche),mins(LUZ.alba)]}
  setLuz();
  const pct=m=>((m-T0)/(T1-T0)*100).toFixed(2)+"%";

  /* viaje terminado: modo recuerdo (sin GPS, tiempo ni avisos). Con ?hora=AAAA-MM-DDTHH:MM se ve como durante el viaje */
  const PAST=!!V.fin&&((new URLSearchParams(location.search).get("hora")||"").slice(0,10)||hoyISO())>V.fin;
  /* si un día tenía plan B, cuál se hizo: lo elegido o, si no, el que tenga más paradas marcadas */
  const altDe=d=>DAYS.find(x=>x.alternativo&&x.fecha==d.fecha);
  let HECHO={};try{HECHO=JSON.parse(localStorage.getItem(KEY+"-hecho")||"{}")||{}}catch(e){}
  const nHechas=d=>d.stops.filter(s=>done[s.k]&&done[s.k]!=="skip").length;
  const diasHechos=()=>DAYS.filter(d=>!d.alternativo).map(d=>{const a=altDe(d);if(!a)return d;const e=HECHO[d.fecha];return e?(e==a.id?a:d):nHechas(a)>nHechas(d)?a:d});

  /* tabs */
  const TABS=PAST?[{id:"recuerdo",a:"Recuerdo",b:"El viaje entero"},...DAYS.map(d=>({id:d.id,a:d.tab,b:d.sub})),{id:"grupo",a:"Grupo",b:"Paradas compartidas"}]:[...DAYS.map(d=>({id:d.id,a:d.tab,b:d.sub})),{id:"grupo",a:"Grupo",b:GRP.conductores?"Quién conduce · paradas":"Paradas compartidas"},{id:"consejos",a:"Consejos",b:TIPS.pestana||"Antes de salir"}];
  $("tabs").innerHTML=TABS.map(t=>`<button role="tab" id="tab-${t.id}" data-id="${t.id}" aria-selected="false">${esc(t.a)}<small>${esc(t.b)}</small></button>`).join("");
  $("tabs").addEventListener("click",e=>{const b=e.target.closest("button");if(b)go(b.dataset.id)});
  function tabsPast(){if(!PAST)return;const H=diasHechos();DAYS.forEach(d=>$("tab-"+d.id).hidden=!H.includes(d))}
  tabsPast();

  /* map */
  const svg=$("map"),NS="http://www.w3.org/2000/svg";
  $("g-base").innerHTML=`<defs><clipPath id="lclip"><path d="${GEO.land}"/></clipPath></defs><path class="land" vector-effect="non-scaling-stroke" d="${GEO.land}"/><g id="g-rel" clip-path="url(#lclip)"><image class="relief" id="rel-lo" href="${RELIEF.lo}" x="${RELIEF.box[0]}" y="${RELIEF.box[1]}" width="${RELIEF.box[2]}" height="${RELIEF.box[3]}" preserveAspectRatio="none"/></g><path class="lake" d="${GEO.lakes}"/><g id="g-sat"></g>`;
  /* tipo de mapa: plano, relieve (propio, sin conexión) o satélite (Esri, con cobertura) */
  let MAPM="relieve";try{MAPM=localStorage.getItem(KEY+"-mapa")||"relieve"}catch(e){}
  let relHi=false,relHiW=3000;
  function relImg(href,b){const e=document.createElementNS(NS,"image");[b[0],b[1],b[2],b[3]].forEach((v,i)=>e.setAttribute(["x","y","width","height"][i],v));e.setAttribute("preserveAspectRatio","none");e.setAttribute("class","relief");e.setAttribute("href",href);return e}
  function loadRelHi(){if(relHi)return;relHi=true;const im=new Image();im.onload=()=>{relHiW=im.naturalWidth||relHiW;$("g-rel").insertBefore(relImg(RELIEF.hi,RELIEF.box),$("g-rel").children[1]||null);relTiles()};im.src=RELIEF.hi}
  /* teselas de detalle: se cargan solo las que se ven cuando el relieve general ya se queda corto */
  const TS=V.mapa.relieve.teselas,relT=new Map();
  function relTiles(){if(!TS||!relHi||MAPM!="relieve")return;const b=RELIEF.box,[nc,nf]=TS.n;
    const dpr=Math.min(devicePixelRatio||1,2),need=pxPerUnit()*dpr>1.3*relHiW/b[2];const want=new Set();
    if(need)for(let f=0;f<nf;f++)for(let c=0;c<nc;c++){const x=b[0]+b[2]*c/nc,y=b[1]+b[3]*f/nf,w=b[2]/nc,h=b[3]/nf;
      if(x>view.x+view.w||x+w<view.x||y>view.y+view.h||y+h<view.y||TS.mar.includes(""+f+c))continue;
      const k=""+f+c;want.add(k);if(!relT.has(k)){const src=BASE+TS.f.replace("{f}",f).replace("{c}",c);const e=relImg(src,[x,y,w+.05,h+.05]);relT.set(k,e);
        const im=new Image();im.onload=()=>{if(relT.get(k)==e)$("g-rel").appendChild(e)};im.src=src}}
    if(relT.size>6)relT.forEach((e,k)=>{if(!want.has(k)){e.remove();relT.delete(k)}})}
  function mapMode(m){MAPM=m;try{localStorage.setItem(KEY+"-mapa",m)}catch(e){}
    $("g-rel").style.display=m=="relieve"?"":"none";if(m=="relieve")setTimeout(()=>{loadRelHi();relTiles()},400);
    const a=$("attr");a.hidden=m=="plano";a.textContent=m=="sat"?"Imágenes © Esri, Maxar, Earthstar Geographics":(V.mapa.relieve.atribucion||"Relieve: Copernicus DEM © DLR, Airbus (UE/ESA)");
    if(m!="sat"){satT.forEach(e=>e.remove());satT.clear();$("satko").hidden=true}
    $("mmenu").innerHTML=[["plano","Plano"],["relieve","Relieve"],["sat","Satélite"]].map(([k,n])=>`<button data-m="${k}" aria-pressed="${k==m}"><i class="mi-${k}"></i>${n}</button>`).join("");
    drawSat()}
  const satT=new Map();let satKo=0;
  const LAT0=V.proyeccion.lat0,LON0=V.proyeccion.lon0,KXm=Math.cos(LAT0*Math.PI/180)*111.32;
  function drawSat(){if(MAPM!="sat")return;
    const lon0=view.x/KXm+LON0,lon1=(view.x+view.w)/KXm+LON0,lat0=LAT0-(view.y+view.h)/111.32,lat1=LAT0-view.y/111.32;
    const dpr=Math.min(devicePixelRatio||1,2);let z=Math.ceil(Math.log2(40075*Math.cos(LAT0*Math.PI/180)*pxPerUnit()*dpr/256));z=Math.max(5,Math.min(17,z));
    const tx=(lon,z)=>Math.floor((lon+180)/360*2**z),ty=(lat,z)=>{const r=lat*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z)};
    let x0,x1,y0,y1;for(;;){x0=tx(lon0,z);x1=tx(lon1,z);y0=ty(lat1,z);y1=ty(lat0,z);if((x1-x0+1)*(y1-y0+1)<=90||z<=5)break;z--}
    const tlon=(x,z)=>x/2**z*360-180,tlat=(y,z)=>{const n=Math.PI-2*Math.PI*y/2**z;return 180/Math.PI*Math.atan(Math.sinh(n))};
    const want=new Set(),g=$("g-sat");
    const add=(z,x,y)=>{const k=z+"/"+y+"/"+x;want.add(k);if(satT.has(k))return;const a=proj(tlat(y,z),tlon(x,z)),b=proj(tlat(y+1,z),tlon(x+1,z));
      const e=document.createElementNS(NS,"image");e.setAttribute("x",a[0]);e.setAttribute("y",a[1]);e.setAttribute("width",b[0]-a[0]+.002*(b[0]-a[0]));e.setAttribute("height",b[1]-a[1]+.002*(b[1]-a[1]));e.setAttribute("preserveAspectRatio","none");
      e.onerror=()=>{if(++satKo>3)$("satko").hidden=false};e.onload=()=>{satKo=0;$("satko").hidden=true};
      e.setAttribute("href","https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/"+k);e.dataset.z=z;
      if(z<=7)g.prepend(e);else g.appendChild(e);satT.set(k,e)};
    const SZ=V.mapa.zonaSatelite;if(SZ)for(let x=tx(SZ[0],7);x<=tx(SZ[2],7);x++)for(let y=ty(SZ[3],7);y<=ty(SZ[1],7);y++)add(7,x,y);
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)add(z,x,y);
    satT.forEach((e,k)=>{if(!want.has(k)){e.remove();satT.delete(k)}})}
  let satRaf=0,relRaf=0;
  let view={x:0,y:0,w:200,h:200};
  const pxPerUnit=()=>svg.clientWidth/view.w;
  function setVB(){svg.setAttribute("viewBox",`${view.x} ${view.y} ${view.w} ${view.h}`);drawOverlay();clearTimeout(relRaf);relRaf=setTimeout(relTiles,150);if(MAPM=="sat"){clearTimeout(satRaf);satRaf=setTimeout(drawSat,120)}}
  function fitTo(pts){
    const W=svg.clientWidth||400,H=svg.clientHeight||300;if(!pts.length)return;
    const x0=Math.min(...pts.map(p=>p[0])),x1=Math.max(...pts.map(p=>p[0])),y0=Math.min(...pts.map(p=>p[1])),y1=Math.max(...pts.map(p=>p[1]));
    const L=26,R=62,T=62,B=74,w=Math.max(x1-x0,20),h=Math.max(y1-y0,20);
    const k=Math.max(w/(W-L-R),h/(H-T-B));
    view={x:x0-L*k-((W-L-R)*k-w)/2,y:y0-T*k-((H-T-B)*k-h)/2,w:W*k,h:H*k};setVB()}
  function legPts(d){return d.slice(1).split(" ").map(s=>s.split(",").map(Number))}
  function dayPts(day){let p=[];day.stops.forEach(s=>{p.push(GEO.pts[s.pt]);if(s.leg)p=p.concat(legPts(GEO.legs[s.leg].d).filter((_,i)=>i%6==0))});return p}
  function zoom(f,cx,cy){
    const nw=Math.min(Math.max(view.w*f,6),420);const k=nw/view.w;
    cx??=view.x+view.w/2;cy??=view.y+view.h/2;
    view={x:cx-(cx-view.x)*k,y:cy-(cy-view.y)*k,w:nw,h:view.h*k};setVB()}
  function phaseAt(m){return m<SUN[3]||m>=SUN[2]?"night":m<SUN[0]?"dawn":m>=SUN[1]?"dusk":"day"}
  const RC=["var(--day)","var(--night)","var(--dusk)","var(--ok)"];
  function drawRoute(){
    const g=$("g-legs");const day=DAYS.find(d=>d.id==cur);if(!day&&cur!="recuerdo"){g.innerHTML="";return}
    let h="",c="";
    (day?[day]:diasHechos()).forEach((day,n)=>day.stops.forEach((s,i)=>{
      const add=(k,color,dash)=>{const d=GEO.legs[k].d;c+=`<path class="leg casing" data-w="7" d="${d}"/>`;h+=`<path class="leg" data-w="4" ${dash?'data-dash="1"':''} style="stroke:${color}" d="${d}"/>`};
      if(s.leg){const prev=day.stops[i-1];const mid=prev?(mins(prev.t)+mins(s.t))/2:mins(s.t);add(s.leg,cur=="recuerdo"?RC[n%4]:col[i==day.stops.length-1?"night":phaseAt(mid)])}
      if(s.alt&&cur!="recuerdo")s.alt.forEach(k=>add(k,col.night,1))}));
    g.innerHTML=c+h}
  /* los números que se taparían se separan un poco, con una línea hasta su sitio exacto */
  let sepK="",sepV=[];
  function separa(day,u){const k=[cur,u.toFixed(5),sel].join();if(k==sepK)return sepV;
    const seen={},N=[];day.stops.forEach((s,i)=>{const p=GEO.pts[s.pt];if(seen[s.pt]!=null&&i==day.stops.length-1&&seen[s.pt]==0)return;seen[s.pt]=i;
      N.push({s,i,ax:p[0]/u,ay:p[1]/u,x:p[0]/u,y:p[1]/u,r:sel==s.k?19:12})});
    for(let t=0;t<60;t++){let mov=false;
      for(let a=0;a<N.length;a++)for(let b=a+1;b<N.length;b++){const A=N[a],B=N[b];let dx=B.x-A.x,dy=B.y-A.y,d=Math.hypot(dx,dy);const min=A.r+B.r+1;if(d>=min)continue;
        if(d<.5){const g=b*2.4;dx=Math.cos(g);dy=Math.sin(g);d=1}
        const e=(min-d)/2+.1;dx*=e/d;dy*=e/d;A.x-=dx;A.y-=dy;B.x+=dx;B.y+=dy;mov=true}
      if(!mov)break;if(t<40)N.forEach(o=>{o.x+=(o.ax-o.x)*.04;o.y+=(o.ay-o.y)*.04})}
    sepK=k;return sepV=N}
  function drawOverlay(){
    const u=1/pxPerUnit();
    document.querySelectorAll("#g-legs path").forEach(p=>{p.setAttribute("stroke-width",p.dataset.w*u);if(p.dataset.dash)p.setAttribute("stroke-dasharray",`${6*u} ${6*u}`)});
    const day=DAYS.find(d=>d.id==cur);let lab="";
    const fs=13*u;let mk="",ld="";const ocu=[],rot=[];
    if(day){separa(day,u).forEach(o=>{const s=o.s,x=o.x*u,y=o.y*u;ocu.push([o.x,o.y,o.r]);
        const d=isDone(s.k),sk=isSkip(s.k),isSel=sel==s.k;
        if(Math.hypot(o.x-o.ax,o.y-o.ay)>4)ld+=`<line class="ld" x1="${o.ax*u}" y1="${o.ay*u}" x2="${x}" y2="${y}" stroke-width="${1.5*u}"/><circle class="ldp" cx="${o.ax*u}" cy="${o.ay*u}" r="${2.5*u}"/>`;
        mk+=`<g class="mk${isSel?" sel":""}" data-k="${s.k}"><circle cx="${x}" cy="${y}" r="${(isSel?14:11)*u}" fill="${d?"var(--ok)":sk?"var(--mute)":col[s.l]}" stroke-width="${2*u}"/>${isSel?`<circle class="ring" cx="${x}" cy="${y}" r="${18*u}" stroke-width="${2.5*u}"/>`:""}<text x="${x}" y="${y}" font-size="${(isSel?14:12)*u}">${d&&!PAST?"✓":sk?"–":o.i+1}</text></g>`});
      const ab=day.stops.find(s=>s.altPt);if(ab){const p=GEO.pts[ab.altPt];mk+=`<g class="mk" data-k="${ab.k}"><circle cx="${p[0]}" cy="${p[1]}" r="${9*u}" fill="var(--night)" stroke-width="${2*u}" opacity=".8"/><text x="${p[0]}" y="${p[1]}" font-size="${11*u}">A</text></g><text class="town" x="${p[0]+12*u}" y="${p[1]+16*u}" font-size="${fs}" stroke-width="${3*u}">opción A</text>`}}
    else if(cur=="recuerdo")diasHechos().forEach((d,n)=>d.stops.forEach(s=>{const p=GEO.pts[s.pt];ocu.push([p[0]/u,p[1]/u,7]);mk+=`<g class="mk" data-k="${s.k}"><circle cx="${p[0]}" cy="${p[1]}" r="${7*u}" fill="${RC[n%4]}" stroke-width="${2*u}"/></g>`}));
    Object.entries(GEO.areas).forEach(([n,p])=>lab+=`<text class="area" x="${p[0]}" y="${p[1]}" font-size="${fs}" text-anchor="middle" stroke-width="${3*u}">${esc(n)}</text>`);
    /* nombre de cada ciudad donde no lo tape un número; si no cabe, no se pone */
    Object.entries(GEO.towns).forEach(([n,p])=>{const X=p[0]/u,Y=p[1]/u,w=n.length*6.6;const libre=(x,y)=>!rot.some(r=>x<r[0]+r[2]&&x+w>r[0]&&y-11<r[1]+3&&y+3>r[1]-11);
      const c=[[5,-4],[5,14],[-5-w,-4],[-5-w,14],[-w/2,-14],[-w/2,24]].find(([dx,dy])=>libre(X+dx,Y+dy)&&!ocu.some(([ox,oy,r])=>{const qx=Math.max(X+dx,Math.min(ox,X+dx+w)),qy=Math.max(Y+dy-10,Math.min(oy,Y+dy+2));return Math.hypot(ox-qx,oy-qy)<r}));
      if(c)rot.push([X+c[0],Y+c[1],w]);
      lab+=`<circle cx="${p[0]}" cy="${p[1]}" r="${2.5*u}" fill="var(--mute)"/>`+(c?`<text class="town" x="${p[0]+c[0]*u}" y="${p[1]+c[1]*u}" font-size="${fs}" stroke-width="${3*u}">${esc(n)}</text>`:"")});
    $("g-lab").innerHTML=lab;mk=ld+mk;
    const pm=poiMarks(u);const cut=pm.indexOf('<path class="star"');let me="";if(GPS.on&&GPS.pos){const q=proj(...GPS.pos);me=`<circle cx="${q[0]}" cy="${q[1]}" r="${Math.max(GPS.acc/1000,0.001)}" class="acc"/><circle cx="${q[0]}" cy="${q[1]}" r="${8*u}" class="me" stroke-width="${3*u}"/>`}
    $("zme").hidden=!(GPS.on&&GPS.pos);
    $("g-mk").innerHTML=(cut<0?pm:pm.slice(0,cut))+mk+(cut<0?"":pm.slice(cut))+me}
  /* pan & pinch */
  const ptr=new Map();let last=null,moved=0;
  const toUnits=(cx,cy)=>{const r=svg.getBoundingClientRect();return[view.x+(cx-r.left)/r.width*view.w,view.y+(cy-r.top)/r.height*view.h]};
  let downT=null;svg.addEventListener("pointerdown",e=>{downT=e.target;GPS.follow=false;svg.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);moved=0;svg.classList.add("drag");last=null});
  svg.addEventListener("pointermove",e=>{if(!ptr.has(e.pointerId))return;const prev=ptr.get(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);
    if(ptr.size==1){const k=view.w/svg.clientWidth;const dx=e.clientX-prev[0],dy=e.clientY-prev[1];moved+=Math.abs(dx)+Math.abs(dy);view.x-=dx*k;view.y-=dy*k;setVB()}
    else if(ptr.size==2){const[a,b]=[...ptr.values()];const dist=Math.hypot(a[0]-b[0],a[1]-b[1]);const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      if(last){const c=toUnits(...mid);zoom(last.dist/dist,c[0],c[1]);const k=view.w/svg.clientWidth;view.x-=(mid[0]-last.mid[0])*k;view.y-=(mid[1]-last.mid[1])*k;setVB()}
      last={dist,mid};moved+=10}});
  const up=e=>{ptr.delete(e.pointerId);if(ptr.size<2)last=null;if(!ptr.size)svg.classList.remove("drag")};
  svg.addEventListener("pointerup",e=>{if(moved<6&&downT){const g=downT.closest(".mk");const pp=downT.closest(".poi");if(pp){poiSel=+pp.dataset.p;poiBox();drawOverlay()}else if(g)pick(g.dataset.k,true,false);else if(poiSel!=null){poiSel=null;poiBox();drawOverlay()}}up(e)});
  $("layers").addEventListener("click",e=>{const b=e.target.closest("[data-l]");if(!b)return;LAY[b.dataset.l]=!LAY[b.dataset.l];try{localStorage.setItem(KEY+"-lay",JSON.stringify(LAY))}catch(x){}if(poiSel!=null&&!LAY[POIS[poiSel][0]]){poiSel=null;poiBox()}layersUI();drawOverlay()});
  $("poibox").addEventListener("click",e=>{if(e.target.id=="poix"){poiSel=null;poiBox();drawOverlay()}});
  svg.addEventListener("pointercancel",up);
  svg.addEventListener("wheel",e=>{e.preventDefault();const c=toUnits(e.clientX,e.clientY);zoom(e.deltaY>0?1.2:1/1.2,c[0],c[1])},{passive:false});
  /* fuera de la zona del mapa (p. ej. probando desde casa): avisar en vez de centrar en un mapa vacío */
  const ZB=V.mapa.zonaSatelite;
  const fueraZona=p=>!!(ZB&&p&&(p[1]<ZB[0]-.3||p[1]>ZB[2]+.3||p[0]<ZB[1]-.3||p[0]>ZB[3]+.3));
  const distRuta=p=>Math.min(...Object.values(LL).map(q=>hav(p,q)));
  let avisoT=0;function aviso(t){const z=$("zhint");z.textContent=t;z.hidden=false;z.classList.add("on");clearTimeout(avisoT);avisoT=setTimeout(()=>{z.classList.remove("on");z.textContent=V.mapa.aviso||"Acercad para ver gasolineras y baños";drawOverlay()},6000)}
  $("zme").onclick=()=>{if(!GPS.pos)return;
    if(fueraZona(GPS.pos)){GPS.follow=false;aviso(`Estás fuera del mapa del viaje, a ${kmTxt(distRuta(GPS.pos))} de la ruta. Tu posición sí se ha encontrado.`);const d=DAYS.find(d=>d.id==cur);fitTo(d?dayPts(d):Object.values(GEO.pts));return}
    GPS.follow=true;const q=proj(...GPS.pos);const w=Math.min(view.w,40);const h=w*svg.clientHeight/svg.clientWidth;view={x:q[0]-w/2,y:q[1]-h/2,w,h};setVB()};
  $("zin").onclick=()=>zoom(1/1.5);$("zout").onclick=()=>zoom(1.5);
  $("zfit").onclick=()=>{fitTo(ptsVista())};
  const ro=new ResizeObserver(()=>{if(svg.clientWidth){fitTo(ptsVista())}});ro.observe($("mapwrap"));

  /* reloj del viaje: hora local del destino */
  const SIMQ=new URLSearchParams(location.search).get("hora"),SIM0=Date.now(),SIMT=SIMQ?Date.parse(SIMQ+"Z"):NaN;
  const TZF=new Intl.DateTimeFormat("en-CA",{timeZone:V.zonaHoraria||"UTC",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  function nowInfo(){if(!isNaN(SIMT)){const n=new Date(SIMT+(Date.now()-SIM0));return{date:n.toISOString().slice(0,10),m:n.getUTCHours()*60+n.getUTCMinutes()}}
    const p={};TZF.formatToParts(new Date()).forEach(x=>p[x.type]=x.value);return{date:`${p.year}-${p.month}-${p.day}`,m:(+p.hour%24)*60+ +p.minute}}

  /* ===== datos fijos extra ===== */
  const LL=V.lugares;
  $("zmode").onclick=()=>{const m=$("mmenu");m.hidden=!m.hidden;$("zmode").setAttribute("aria-expanded",!m.hidden)};
  $("mmenu").addEventListener("click",e=>{const b=e.target.closest("[data-m]");if(!b)return;mapMode(b.dataset.m);$("mmenu").hidden=true;$("zmode").setAttribute("aria-expanded","false")});
  const proj=(lat,lon)=>[(lon-LON0)*KXm,-(lat-LAT0)*111.32];
  mapMode(MAPM);
  Object.keys(LL).forEach(k=>{if(!GEO.pts[k])GEO.pts[k]=proj(...LL[k])});
  const PASSES=d=>d.puertos||[],DARK=d=>d.oscuro||[];
  const ALLDARK=(()=>{const s={};DAYS.forEach(d=>DARK(d).forEach(x=>s[x.pt]=x));return Object.values(s)})();
  const WMO=c=>c==0?"Despejado":c==1?"Casi despejado":c==2?"Intervalos nubosos":c==3?"Cubierto":c<=48?"Niebla":c<=55?"Llovizna":c<=57?"Llovizna helada":c<=65?"Lluvia":c<=67?"Lluvia helada":c<=77?"Nieve":c<=82?"Chubascos":c<=86?"Chubascos de nieve":"Tormenta";
  const TW=V.tiempo||{};const LINKS=(TW.enlaces||[]).length?`<div class="acts">${TW.enlaces.map(([n,u])=>`<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div>`:"";
  const WEB=(IDX.web||"")+"?v="+V.id;
  /* ===== datos en vivo con caché ===== */
  const LKEY=V.claveDatos||KEY+"-live";let LIVE={};
  try{LIVE=JSON.parse(localStorage.getItem(LKEY)||"{}")||{}}catch(e){LIVE={}}
  const saveLive=()=>{try{localStorage.setItem(LKEY,JSON.stringify(LIVE))}catch(e){}};
  let liveErr="",loading=false;
  const WXD=DAYS.map(d=>d.fecha).filter(Boolean).sort(),WX0=WXD[0],WX1=WXD[WXD.length-1];
  const AUR=V.auroras||null;
  function wxPts(){const s=new Set();DAYS.forEach(d=>d.stops.forEach(x=>s.add(x.pt)));DAYS.forEach(d=>{PASSES(d).forEach(x=>s.add(x.pt));DARK(d).forEach(x=>s.add(x.pt))});return[...s].filter(k=>LL[k])}
  async function fetchLive(force){
    if(PAST||loading||navigator.onLine===false)return;const age=Date.now()-(LIVE.t||0);if(!force&&age<30*60e3)return;
    loading=true;liveErr="";refreshLive();
    const pts=wxPts();const url="https://api.open-meteo.com/v1/forecast?latitude="+pts.map(k=>LL[k][0]).join(",")+"&longitude="+pts.map(k=>LL[k][1]).join(",")+"&hourly=temperature_2m,precipitation,snowfall,weather_code,wind_gusts_10m,cloud_cover&timezone="+encodeURIComponent(V.zonaHoraria||"auto")+"&start_date="+WX0+"&end_date="+WX1+"&wind_speed_unit=kmh";
    const jobs=[fetch(url).then(r=>r.ok?r.json():r.json().then(j=>Promise.reject(j.reason||"sin previsión"))).then(j=>{const arr=Array.isArray(j)?j:[j];const wx={};pts.forEach((k,i)=>{const h=arr[i].hourly;wx[k]={T:h.temperature_2m,P:h.precipitation,S:h.snowfall,C:h.weather_code,G:h.wind_gusts_10m,N:h.cloud_cover}});LIVE.wx=wx;LIVE.wxT=Date.now()}),
     AUR&&fetch("https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json").then(r=>r.json()).then(j=>{LIVE.kp=(Array.isArray(j[0])?j.slice(1).map(r=>[r[0],+r[1]]):j.map(r=>[r.time_tag,+r.kp]));LIVE.kpT=Date.now()}),
     AUR&&AUR.auroraWatchUK&&fetch("https://aurorawatch-api.lancs.ac.uk/0.2/status/current-status.xml").then(r=>r.text()).then(x=>{const m=x.match(/status_id="(\w+)"/);if(m){LIVE.aw=m[1];LIVE.awT=Date.now()}})];
    const res=await Promise.allSettled(jobs);
    if(res[0].status=="rejected"){const r=res[0].reason;liveErr=(typeof r=="string"&&r.indexOf("out of allowed range")>=0)?"La previsión del tiempo sale unos 15 días antes del viaje.":String(r).indexOf("limit")>=0?"Límite de descargas de la previsión alcanzado: probad más tarde.":"No se ha podido descargar la previsión."}
    if(res.some(r=>r.status=="fulfilled"))LIVE.t=Date.now();
    saveLive();loading=false;refreshLive()}
  function wxAt(pt,date,t){const w=LIVE.wx&&LIVE.wx[pt];if(!w||!date)return null;const i=Math.round((Date.parse(date)-Date.parse(WX0))/864e5)*24+Math.min(23,Math.floor(mins(t)/60));if(!(i>=0&&i<w.T.length))return null;
    return{T:w.T[i],P:w.P[i],S:w.S[i],C:w.C[i],G:w.G[i],N:w.N[i]}}
  function road(w){if(!w)return null;if(w.S>=0.3||(w.C>=71&&w.C<=77)||w.C==85||w.C==86)return["red","Nieve prevista"];
    if(w.C==56||w.C==57||w.C==66||w.C==67)return["red","Lluvia helada"];
    if(w.T<=1&&(w.P>0||w.C==45||w.C==48))return["amb","Posible hielo"];if(w.T<=0)return["amb","Bajo cero: ojo con placas de hielo"];return["ok","Sin nieve ni hielo previstos"]}
  const f0=x=>Math.round(x);const f1=x=>(Math.round(x*10)/10).toString().replace(".",",");
  function wxLine(w){if(!w)return"";const bits=[`${f0(w.T)} °C`,WMO(w.C)];if(w.S>0)bits.push(`nieve ${f1(w.S)} cm/h`);else if(w.P>=0.1)bits.push(`${f1(w.P)} mm/h`);if(w.G>=50)bits.push(`rachas ${f0(w.G)} km/h`);return bits.join(" · ")}
  function ago(t){if(!t)return"";const m=Math.round((Date.now()-t)/60e3);return m<2?"ahora mismo":m<60?`hace ${m} min`:m<1440?`hace ${Math.round(m/60)} h`:`hace ${Math.round(m/1440)} días`}
  function moon(date){const jd=Date.parse(date+"T21:00:00Z")/864e5+2440587.5;const ph=(((jd-2451550.1)/29.530588853)%1+1)%1;const il=Math.round((1-Math.cos(2*Math.PI*ph))/2*100);
    return{il,txt:il<8?"Luna nueva: cielo muy oscuro":ph<.5?`Luna creciente (${il} % iluminada)`:`Luna menguante (${il} % iluminada)`}}
  function kpFor(date){if(!LIVE.kp)return null;const v=LIVE.kp.filter(([t])=>{const d=t.replace(" ","T");return d.slice(0,10)==date&&+d.slice(11,13)>=15}).map(r=>r[1]);return v.length?Math.max(...v):null}
  function statusLine(){if(loading)return"Descargando datos…";if(!LIVE.t)return navigator.onLine===false?"Sin datos guardados todavía: abrid la app con cobertura.":liveErr||"Aún no hay datos.";return`Actualizado ${ago(LIVE.t)}${navigator.onLine===false?" (sin cobertura: últimos datos guardados)":""}${liveErr?". "+liveErr:""}`}
  function weatherPanel(day){
    if(!PASSES(day).length&&!LINKS)return"";
    const date=day.fecha;const rows=PASSES(day).map(p=>{const w=wxAt(p.pt,date,p.t);const r=road(w);
      return `<li><div class="pn"><b>${esc(p.n)}</b><span class="mute"> · ${p.t}</span></div><div class="pv">${w?`<span class="rd ${r[0]}">${r[1]}</span> <span class="mute">${esc(wxLine(w))}</span>`:`<span class="mute">Sin previsión todavía</span>`}</div></li>`}).join("");
    let rec="";if(false&&day.nieve){const bad=PASSES(day).map(p=>road(wxAt(p.pt,date,p.t))).filter(r=>r&&r[0]=="red").length;if(bad)rec=`<div class="note snow"><b>${esc(day.nieve.texto)}</b> ${esc(day.nieve.consejo||"")} <a href="#${esc(day.nieve.alternativa)}">Ver plan B</a>.</div>`}
    const VW=TW.viento;const dn=VW&&day.stops.find(s=>s.pt==VW.pt);let wind="";if(dn){const w=wxAt(VW.pt,date,dn.t);if(w&&w.G>=(VW.rachas||60))wind=`<p class="mute" style="margin:6px 0 0">Rachas de ${f0(w.G)} km/h en ${esc(VW.parada)}: ${esc(VW.texto)}</p>`}
    return `<section class="panel"><h3>Tiempo y carreteras</h3>${rows?`<ul class="plist">${rows}</ul>`:""}${rec}${wind}${LINKS}</section>`}
  function skyPanel(day){if(!AUR||!DARK(day).length&&!AUR.siempre)return"";
    const date=day.fecha;const kp=kpFor(date);const m=moon(date);
    let verdict;if(kp==null)verdict=`La previsión de auroras (índice Kp) sale 3 días antes: desde el ${fechaTxt(new Date(Date.parse(WX0)-3*864e5).toISOString().slice(0,10))}.`;else verdict=kp>=6?"Muy buenas opciones de aurora si está despejado.":kp>=5?"Buenas opciones mirando al norte si está despejado.":kp>=4?"Posible en los puntos más oscuros, mirando al norte y con la cámara del móvil.":"Poco probable esa noche.";
    const awc={green:["ok","Verde: sin actividad"],yellow:["amb","Amarillo: actividad menor, posible por cámara"],amber:["red","Ámbar: posible aurora a simple vista"],red:["red","Rojo: aurora probable"]}[LIVE.aw];
    const awNow=AUR.auroraWatchUK&&day.fecha==nowInfo().date&&awc?`<li><div class="pn"><b>AuroraWatch UK ahora</b></div><div class="pv"><span class="rd ${awc[0]}">${awc[1]}</span></div></li>`:"";
    const spots=DARK(day).map(s=>{const w=wxAt(s.pt,date,s.t);return `<li><div class="pn"><b>${esc(s.n)}</b><span class="mute"> · hacia las ${s.t}</span></div><div class="pv">${w?`<span class="rd ${w.N<=30?"ok":w.N<=70?"amb":"red"}">Nubes ${f0(w.N)} %</span> `:""}<span class="mute">${esc(s.d)}</span></div></li>`}).join("");
    return `<section class="panel"><h3>Auroras y cielo nocturno</h3><ul class="plist"><li><div class="pn"><b>Índice Kp previsto</b>${kp!=null?`<span class="kp">${f1(kp)}</span>`:""}</div><div class="pv mute">${verdict}</div></li>${awNow}<li><div class="pn"><b>Luna</b></div><div class="pv mute">${m.txt}</div></li>${spots}</ul>
    <div class="acts">${AUR.enlace?`<a class="btn" href="${esc(AUR.enlace[1])}" target="_blank" rel="noopener">${esc(AUR.enlace[0])}</a>`:""}<button class="btn" data-dark="1">${LAY.s?"Ocultar puntos oscuros del mapa":"Ver puntos oscuros en el mapa"}</button></div></section>`}
  function liveBar(){return `<div class="livebar"><span id="livest">${esc(statusLine())}</span><button class="btn" id="liverf" ${navigator.onLine===false||loading?"disabled":""}>Actualizar</button></div>${!ONWEB&&!LIVE.t?`<p class="small" style="margin-top:4px">El tiempo y las auroras en vivo funcionan en la versión web: <a href="${WEB}" target="_blank" rel="noopener">abrir la app</a>.</p>`:""}`}
  function refreshLive(){const day=DAYS.find(d=>d.id==cur);tabsPast();if(!day&&cur!="recuerdo")return;const y=$("list").scrollTop;render();$("list").scrollTop=y}
  /* ===== capas del mapa ===== */
  PUBS.forEach((p,i)=>{if(p.ll)POIS.push(["p",p.ll[0],p.ll[1],p.n,p.tipo,i])});
  let LAY={f:true,w:false,s:false,p:true};try{Object.assign(LAY,JSON.parse(localStorage.getItem(KEY+"-lay")||"{}"))}catch(e){}
  let poiSel=null;
  function poiMarks(u){let h="";const vis=[view.x-5,view.y-5,view.x+view.w+5,view.y+view.h+5];const far=view.w>150;if(!$("zhint").classList.contains("on"))$("zhint").hidden=!(far&&(LAY.f||LAY.w));
    POIS.forEach((p,i)=>{if(!LAY[p[0]]||far)return;const q=proj(p[1],p[2]);if(q[0]<vis[0]||q[0]>vis[2]||q[1]<vis[1]||q[1]>vis[3])return;const s=(poiSel==i?9:6.5)*u;
      h+=`<g class="poi" data-p="${i}"><rect x="${q[0]-s}" y="${q[1]-s}" width="${2*s}" height="${2*s}" rx="${2*u}" fill="${p[0]=="f"?"var(--fuel)":p[0]=="p"?"var(--pub)":"var(--wc)"}" stroke="var(--land)" stroke-width="${1.5*u}"/><text x="${q[0]}" y="${q[1]}" font-size="${(p[0]=="w"?6.5:8)*u}">${p[0]=="f"?"G":p[0]=="p"?(p[4]=="café"?"C":"P"):"WC"}</text></g>`});
    if(LAY.s){const day=DAYS.find(d=>d.id==cur);(day?DARK(day):ALLDARK).forEach(s=>{const q=GEO.pts[s.pt];const r=9*u;
      h+=`<path class="star" d="${starPath(q[0]+10*u,q[1]-10*u,r)}" stroke-width="${1.5*u}"/>`})}
    return h}
  function starPath(x,y,r){let d="";for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.45:r;d+=(i?"L":"M")+(x+rr*Math.cos(a)).toFixed(2)+","+(y+rr*Math.sin(a)).toFixed(2)}return d+"Z"}
  function poiBox(){const b=$("poibox");if(poiSel==null){b.hidden=true;return}const p=POIS[poiSel];
    if(p[0]=="p"){const pb=PUBS[p[5]];const day=DAYS.find(d=>d.id==cur);const hit=day&&pubsDia(day,plan(day)).find(o=>o.p==pb);const e=hit&&pubEstado(pb,day.fecha,hit.m);
      b.hidden=false;b.innerHTML=`<div><b>${esc(pb.n)}</b><div class="mute">${pb.tipo=="café"?"Café":"Pub"}${hit?` · hacia las ${fmtM(hit.m)} `:""}${e?`<span class="rd ${e[0]}">${esc(e[1])}</span>`:""}</div></div><div class="acts" style="margin-top:6px"><a class="btn pri" href="${gm(pb.q)}" target="_blank" rel="noopener">Ficha en Maps</a><a class="btn" href="${nav(pb.q)}" target="_blank" rel="noopener">Navegar</a><button class="btn" id="poix">Cerrar</button></div>`;return}
    b.hidden=false;b.innerHTML=`<div><b>${esc(p[3]|| (p[0]=="f"?"Gasolinera":"Baños públicos"))}</b><div class="mute">${p[0]=="f"?"Gasolinera":"Baños públicos"}${p[4]?" · "+esc(p[4]):""}</div></div><div class="acts" style="margin-top:6px"><a class="btn pri" href="https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${p[1]},${p[2]}" target="_blank" rel="noopener">Navegar</a><button class="btn" id="poix">Cerrar</button></div>`}
  function layersUI(){if(PAST){$("layers").hidden=true;LAY={};return}$("layers").innerHTML=[["f","Gasolineras"],["w","Baños"]].concat(PUBS.length?[["p","Pubs y cafés"]]:[]).map(([k,n])=>`<button class="lay${LAY[k]?" on":""}" data-l="${k}" aria-pressed="${LAY[k]}"><i class="li-${k}"></i>${n}</button>`).join("")}

  let syncPush=null;
  /* ===== modo en ruta (GPS) ===== */
  const RAD=V.radios||{};
  const SKIPC=d=>d.recortes||[];
  const GPS={on:false,pos:null,acc:0,t:0,err:"",arr:null,banner:null,follow:false};let watchId=null,wake=null;
  const hav=(a,b)=>{const R=6371e3,r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r;const x=Math.sin(dl/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
  const isSkip=k=>done[k]==="skip";
  function nextIdx(day){let last=-1;day.stops.forEach((s,i)=>{if(isDone(s.k))last=i});let i=day.stops.findIndex((s,j)=>j>last&&!done[s.k]);if(i<0)i=day.stops.findIndex(s=>!done[s.k]);return i}const isDone=k=>done[k]&&done[k]!=="skip";
  const fmtM=m=>{m=Math.round(m);return Math.floor(m/60)+":"+String(((m%60)+60)%60).padStart(2,"0")};
  const kmTxt=d=>d<1000?Math.round(d/10)*10+" m":f1(d/1000)+" km";
  function geoErr(e){const m=e&&e.message?` (${e.message})`:"";
    return e.code==1?"No consigo tu ubicación. Comprueba que la ubicación del móvil está activada; si lo está, revisa el permiso. En la APK: Ajustes > Aplicaciones > ViajApp > Permisos > Ubicación. En Chrome: candado junto a la dirección > Permisos > Ubicación."+m
      :e.code==2?"El móvil no da la posición: comprueba que la ubicación está activada en los ajustes rápidos"+m+"."
      :"Buscando señal GPS… tarda más de lo normal (error 3"+m+")."}
  /* Mientras no hay posición se reintenta cada pocos segundos (por si activas la ubicación después);
     el aviso detallado solo sale si pasan 15 s sin posición desde que activas el modo o vuelves a la app. */
  const GPS_ESPERA=15000;let gpsRetry=null;
  function gpsMsg(){if(GPS.pos||!GPS.lastErr)return"";
    return Date.now()-GPS.t0<GPS_ESPERA?"Buscando ubicación… Si la tienes desactivada, actívala en los ajustes rápidos del móvil: te localizo en cuanto esté.":geoErr(GPS.lastErr)}
  function gpsShow(){const m=gpsMsg();if(m===GPS.err)return;GPS.err=m;refreshLive()}
  function gpsWatch(){if(watchId!=null)navigator.geolocation.clearWatch(watchId);
    navigator.geolocation.getCurrentPosition(p=>{if(!GPS.pos)onPos(p)},e=>{if(!GPS.pos){GPS.lastErr=e;gpsShow()}},{enableHighAccuracy:false,maximumAge:600000,timeout:10000});
    watchId=navigator.geolocation.watchPosition(onPos,e=>{if(GPS.pos)return;GPS.lastErr=e;gpsShow()},{enableHighAccuracy:true,maximumAge:10000,timeout:30000})}
  function gpsStart(){if(!navigator.geolocation){GPS.err="Este navegador no da la ubicación.";refreshLive();return}
    GPS.on=true;GPS.err="";GPS.lastErr=null;GPS.t0=Date.now();try{localStorage.setItem(KEY+"-gps","1")}catch(e){}
    gpsWatch();clearInterval(gpsRetry);
    gpsRetry=setInterval(()=>{if(!GPS.on||GPS.pos){clearInterval(gpsRetry);gpsRetry=null;return}if(GPS.lastErr)gpsWatch();gpsShow()},4000);
    try{navigator.wakeLock&&navigator.wakeLock.request("screen").then(w=>wake=w).catch(()=>{})}catch(e){}
    refreshLive()}
  function gpsStop(){GPS.on=false;GPS.pos=null;GPS.lastErr=null;clearInterval(gpsRetry);gpsRetry=null;GPS.banner=null;if(watchId!=null)navigator.geolocation.clearWatch(watchId);watchId=null;try{wake&&wake.release();localStorage.removeItem(KEY+"-gps")}catch(e){}refreshLive();drawOverlay();gpsBar()}
  document.addEventListener("visibilitychange",()=>{if(!GPS.on||document.visibilityState!="visible")return;if(navigator.wakeLock)navigator.wakeLock.request("screen").then(w=>wake=w).catch(()=>{});
    if(!GPS.pos){GPS.t0=Date.now();GPS.lastErr=null;gpsShow();gpsWatch()}});
  function onPos(p){const first=!GPS.pos;GPS.pos=[p.coords.latitude,p.coords.longitude];GPS.acc=p.coords.accuracy;GPS.t=Date.now();GPS.err="";checkArrival();drawOverlay();if(first)refreshLive();else{const st=document.querySelector(".gpsst span:nth-child(2)");if(st)st.textContent=fueraZona(GPS.pos)?`Ubicación encontrada, pero estás a ${kmTxt(distRuta(GPS.pos))} de la ruta: el modo en ruta funcionará al llegar`:`Modo en ruta activo · precisión ${Math.round(GPS.acc)} m`}
    if(GPS.follow&&!fueraZona(GPS.pos)){const q=proj(...GPS.pos);view.x=q[0]-view.w/2;view.y=q[1]-view.h/2;setVB()}}
  function checkArrival(){const day=DAYS.find(d=>d.id==cur);if(!day||!GPS.pos)return;
    const open=day.stops.filter(s=>!done[s.k]);if(!open.length){GPS.banner=null;gpsBar();return}
    let best=null;open.forEach(s=>{const d=hav(GPS.pos,LL[s.pt]);if(!best||d<best.d)best={s,d}});
    const nx=day.stops[nextIdx(day)];const r=Math.max(RAD[best.s.pt]||500,Math.min(GPS.acc,300));
    if(best.d<=r){const s=best.s;
      if(!GPS.arr||GPS.arr.k!=s.k){GPS.arr={k:s.k,since:Date.now()};try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}}
      if(Date.now()-GPS.arr.since>=60e3&&!done[s.k]){done[s.k]=Date.now();save();syncPush&&syncPush(s.k);GPS.banner={t:"done",s};refreshLive();try{navigator.vibrate&&navigator.vibrate(150)}catch(e){}}
      else if(!done[s.k])GPS.banner={t:"here",s}}
    else{GPS.arr=null;const dn=hav(GPS.pos,LL[nx.pt]);GPS.banner=dn<=4000?{t:"near",s:nx,d:dn}:{t:"far",s:nx,d:dn}}
    gpsBar()}
  function gpsBar(){const b=$("gpsbar");const g=GPS.banner;if(!GPS.on||!g){b.hidden=true;return}b.hidden=false;
    const s=g.s;const mk=t=>`<button class="btn" data-gk="${s.k}" data-ga="${t}">${t=="undo"?"Deshacer":"Marcar ya"}</button>`;
    b.innerHTML=g.t=="done"?`<div><b>✓ ${esc(s.n)}</b><div class="mute">Marcada como visitada al llegar</div></div>${mk("undo")}`
     :g.t=="here"?`<div><b>Habéis llegado: ${esc(s.n)}</b><div class="mute">Se marcará sola en un minuto</div></div>${mk("mark")}`
     :g.t=="near"?`<div><b>Llegando a ${esc(s.n)}</b><div class="mute">A ${kmTxt(g.d)} en línea recta</div></div><a class="btn pri" href="${nav(s.q)}" target="_blank" rel="noopener">Navegar</a>`
     :`<div><b>Siguiente: ${esc(s.n)}</b><div class="mute">A ${kmTxt(g.d)} en línea recta</div></div><a class="btn pri" href="${nav(s.q)}" target="_blank" rel="noopener">Navegar</a>`}
  function plan(day){/* retraso y sugerencias */
    const now=nowInfo();if(now.date!=day.fecha||now.m<T0)return null;
    const idx=nextIdx(day);if(idx<0)return null;const nx=day.stops[idx];
    const delay=idx==0?Math.max(0,now.m-mins(nx.t)):now.m-mins(nx.t);
    const key=day.clave?day.stops.find(s=>s.k==day.clave):null;const ki=key?day.stops.indexOf(key):-1;
    const out={delay,nx};
    if(key&&!done[key.k]&&idx<=ki){const proj=mins(key.t)+Math.max(0,delay),need=proj-SUN[1];
      out.key=key;out.keyEta=proj;
      if(need>0){let got=0;out.cut=[];for(const[k,sv] of SKIPC(day)){const i=day.stops.findIndex(s=>s.k==k);if(i<idx||i>=ki||done[k])continue;if(got>=need)break;out.cut.push([day.stops[i],sv]);got+=sv}
        out.short=got<need}}
    if(day.regreso){const last=day.stops[day.stops.length-1];out.ret=mins(last.t)+Math.max(0,delay);out.retMax=mins(day.regreso.limite)}
    return out}
  function planHTML(day){const p=plan(day);if(!p)return"";
    const late=p.delay>=10?`Vais <b>${p.delay} min tarde</b> respecto al plan`:p.delay<=-10?`Vais <b>${-p.delay} min adelantados</b>`:"Vais a tiempo";
    let h=`<div class="panel plan"><div class="pn"><b>${late}</b></div>`;
    if(p.key)h+=`<p class="mute" style="margin:4px 0 0">Llegada estimada a ${esc(p.key.n)}: <b>${fmtM(p.keyEta)}</b> (se pone el sol a las ${LUZ.ocaso}).</p>`;
    if(p.cut&&p.cut.length)h+=`<p style="margin:8px 0 4px">Para llegar con luz, saltad:</p><ul class="plist">${p.cut.map(([s,sv])=>`<li class="pn"><span style="flex:1">${esc(s.n)} <span class="mute">(ganáis unos ${sv} min)</span></span><button class="btn" data-skip="${s.k}">Saltar</button></li>`).join("")}</ul>`;
    if(p.short)h+=`<p class="mute" style="margin:6px 0 0">Ni así llegaréis con sol: id directos a ${esc(p.key.n)} y vedlo en la hora azul.</p>`;
    if(p.ret)h+=`<p class="mute" style="margin:6px 0 0">${esc(day.regreso.texto||"Llegada estimada")}: <b>${fmtM(p.ret)}</b> (límite ${esc(day.regreso.limite)})${p.ret>p.retMax-30?". Recortad la parada de la noche.":""}</p>`;
    return h+"</div>"}
  function gpsToggleHTML(){if(!ONWEB)return"";
    return GPS.on?`<div class="gpsst"><span class="dot"></span><span style="flex:1">${GPS.err?esc(GPS.err):GPS.pos?(fueraZona(GPS.pos)?`Ubicación encontrada, pero estás a ${kmTxt(distRuta(GPS.pos))} de la ruta: el modo en ruta funcionará al llegar`:`Modo en ruta activo · precisión ${Math.round(GPS.acc)} m`):"Modo en ruta: buscando ubicación…"}</span><button class="btn" id="gpsoff">Desactivar</button></div>`
    :`<button class="btn pri gpson" id="gpson">Activar modo en ruta (GPS)</button>`}

  /* ===== grupo sincronizado (Firebase) ===== */
  const FBCONF=IDX.firebase||null;
  const GKEY=KEY+"-grupo";let NP=GRP.personas||4;
  const GR={id:null,me:"",names:[],driver:null,status:"off",pending:false,err:""};
  try{const q=new URLSearchParams(location.search).get("g");const st=JSON.parse(localStorage.getItem(GKEY)||"{}");GR.id=q||st.id||null;GR.me=st.me||"";if(q&&q!=st.id)GR.me=""}catch(e){}
  const saveGR=()=>{try{localStorage.setItem(GKEY,JSON.stringify({id:GR.id,me:GR.me}))}catch(e){}};
  let fdb=null,gref=null,unsub=[];
  const loadJS=src=>new Promise((ok,ko)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=ko;document.head.appendChild(s)});
  async function fbInit(){if(fdb||!FBCONF)return fdb;
    await loadJS("vendor/firebase-app-compat.js");await loadJS("vendor/firebase-auth-compat.js");await loadJS("vendor/firebase-firestore-compat.js");
    firebase.initializeApp(FBCONF);fdb=firebase.firestore();
    try{await fdb.enablePersistence({synchronizeTabs:true})}catch(e){}
    return fdb}
  async function fbAuth(){const a=firebase.auth();if(a.currentUser)return a.currentUser;
    return new Promise((ok,ko)=>{const off=a.onAuthStateChanged(u=>{if(u){off();ok(u)}});if(navigator.onLine!==false)a.signInAnonymously().catch(e=>{off();ko(e)})})}
  async function joinGroup(){if(!GR.id||!FBCONF)return;GR.status="connecting";grRender();
    try{await fbInit();await fbAuth();}catch(e){GR.status="error";GR.err=navigator.onLine===false?"Sin cobertura: el grupo se conectará al volver la red.":"No se ha podido conectar con Firebase.";grRender();return}
    gref=fdb.collection("grupos").doc(GR.id);unsub.forEach(f=>f());unsub=[];
    unsub.push(gref.onSnapshot({includeMetadataChanges:true},d=>{const x=d.data()||{};GR.names=x.names||[];GR.driver=x.driver||null;GR.status="ok";GR.pending=d.metadata.hasPendingWrites;GR.fromCache=d.metadata.fromCache;grRender()},e=>{GR.status="error";GR.err="Sin acceso al grupo.";grRender()}));
    unsub.push(gref.collection("estado").doc("paradas").onSnapshot({includeMetadataChanges:true},d=>{const x=d.data()||{};
      Object.keys(done).forEach(k=>{if(!k.startsWith("tip-")&&!(k in x))delete done[k]});Object.assign(done,x);save();GR.pending=d.metadata.hasPendingWrites;refreshLive()}));
    syncPush=k=>{if(k.startsWith("tip-"))return;const v=done[k];gref.collection("estado").doc("paradas").set({[k]:v==null?firebase.firestore.FieldValue.delete():v},{merge:true})}}
  async function createGroup(names){const id=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,"0")).join("");
    GR.id=id;GR.me=names[0];saveGR();history.replaceState(null,"","?v="+V.id+"&g="+id+location.hash);await joinGroup();
    if(gref){await gref.set({names,created:Date.now(),driver:null},{merge:true});const init={};Object.entries(done).forEach(([k,v])=>{if(!k.startsWith("tip-"))init[k]=v});if(Object.keys(init).length)gref.collection("estado").doc("paradas").set(init,{merge:true})}}
  const shareURL=()=>location.origin+location.pathname+"?v="+V.id+"&g="+GR.id;
  function syncLine(){if(!FBCONF)return"El grupo aún no está conectado.";if(GR.status=="connecting")return"Conectando con el grupo…";if(GR.status=="error")return GR.err;
    if(navigator.onLine===false)return GR.pending?"Sin cobertura: los cambios se subirán al volver la red.":"Sin cobertura: mostrando lo último guardado.";return GR.pending?"Subiendo cambios…":"✓ Sincronizado con el grupo"}
  function renderGroup(){
    if(!FBCONF)return `<div class="dayhead"><h2>Grupo</h2><p>${GRP.conductores?"Paradas y quién conduce":"Paradas marcadas"}, compartidos entre todos.</p></div><div class="note">Falta conectar el servicio del grupo (Firebase). Mientras tanto, todo lo demás funciona en cada móvil por separado.</div>`;
    if(!GR.id)return `<div class="dayhead"><h2>Crear el grupo</h2><p>Escribid los nombres de ${NP>2?"los "+NP:"todos"}. Luego se comparte el enlace por WhatsApp y cada uno elige quién es.</p></div>
     <form id="gform" class="panel">${[...Array(NP).keys()].map(i=>`<label class="fl">Persona ${i+1}<input id="gn${i}" maxlength="20" autocomplete="off" ${i==0&&GRP.primero?`value="${esc(GRP.primero)}"`:""}></label>`).join("")}<button type="button" class="btn ghost" id="gmore" style="margin-top:8px">Añadir otra persona</button><button class="btn pri" style="width:100%;margin-top:8px">Crear grupo</button></form>`;
    const st=`<div class="livebar" style="margin-top:0"><span>${esc(syncLine())}</span></div>`;
    if(!GR.names.length)return `<div class="dayhead"><h2>Grupo</h2></div>${st}`;
    if(!GR.me||!GR.names.includes(GR.me))return `<div class="dayhead"><h2>¿Quién eres?</h2><p>Así sabremos quién conduce y quién marca cada parada.</p></div>${st}<div class="who">${GR.names.map(n=>`<button class="btn" data-me="${esc(n)}">${esc(n)}</button>`).join("")}</div>`;
    const dr=GR.driver;
    const wa="https://wa.me/?text="+encodeURIComponent((GRP.mensaje||"Nuestra app del viaje: ")+shareURL());
    return `<div class="dayhead"><h2>Grupo</h2><p>Eres <b>${esc(GR.me)}</b> · <a href="#" id="notme">cambiar</a></p></div>${st}
    ${GRP.conductores&&!PAST?`<section class="panel"><h3>Al volante</h3><p class="mute" style="margin:2px 0 8px">${dr?`Conduce <b style="color:var(--ink)">${esc(dr.name)}</b> desde las ${fmtM(new Date(dr.t).getUTCHours()*60+new Date(dr.t).getUTCMinutes())}`:"Nadie marcado todavía"}</p>
     <div class="who">${GR.names.map(n=>`<button class="btn${dr&&dr.name==n?" pri":""}" data-drv="${esc(n)}">${esc(n)}</button>`).join("")}</div></section>`:""}
    <section class="panel"><h3>Invitar al grupo</h3><p class="mute" style="margin:2px 0 8px">Mandad este enlace por WhatsApp. Al abrirlo, cada uno elige su nombre.</p><p style="overflow-wrap:anywhere;font-size:14px">${esc(shareURL())}</p>
     <div class="acts"><a class="btn pri" href="${wa}" target="_blank" rel="noopener">Compartir por WhatsApp</a><button class="btn" id="gcopy">Copiar enlace</button></div></section>`}
  function grRender(){driverChip();if(cur=="grupo"){const y=$("list").scrollTop;$("content").innerHTML=renderGroup();$("list").scrollTop=y}}
  function driverChip(){const el=$("drv");if(!el||PAST)return;el.textContent=GR.driver?"Conduce: "+GR.driver.name:"";el.hidden=!GR.driver}
  function groupClick(e){
    const me=e.target.closest("[data-me]");if(me){GR.me=me.dataset.me;saveGR();grRender();return true}
    if(e.target.id=="notme"){e.preventDefault();GR.me="";saveGR();grRender();return true}
    const dv=e.target.closest("[data-drv]");if(dv&&gref){gref.set({driver:{name:dv.dataset.drv,t:nowMs()}},{merge:true});return true}
    if(e.target.id=="gmore"){const v=[...Array(NP).keys()].map(i=>$("gn"+i).value);NP++;grRender();v.forEach((x,i)=>$("gn"+i).value=x);return true}
    if(e.target.id=="gcopy"){try{navigator.clipboard.writeText(shareURL()).then(()=>{e.target.textContent="¡Copiado!"})}catch(x){}return true}
    return false}
  function groupSubmit(e){if(e.target.id=="gform"){e.preventDefault();const n=[...Array(NP).keys()].map(i=>$("gn"+i).value.trim()).filter(Boolean);if(n.length<2)return;createGroup([...new Set(n)]);return}}
  function nowMs(){const n=nowInfo();return Date.parse(n.date+"T00:00:00Z")+n.m*60e3}

  /* render */
  function progress(){
    const day=DAYS.find(d=>d.id==cur);const off=navigator.onLine===false?'<span class="net">Sin cobertura</span>':"";
    if(cur=="recuerdo"||PAST&&!day){$("prog").innerHTML=off;return}
    if(!day){const n=TIPS.antes.filter((_,i)=>done["tip-"+i]).length;$("prog").innerHTML=TIPS.antes.length?`<b>${n}</b> de ${TIPS.antes.length} preparativos${off}`:off;return}
    const n=day.stops.filter(s=>isDone(s.k)).length;$("prog").innerHTML=`<b>${n}</b> de ${day.stops.length} paradas${off}`}
  function sunbar(day){
    const now=nowInfo();const live=day.fecha==now.date&&now.m>=T0&&now.m<=T1;
    const seg=(a,b,c)=>`<span style="left:${pct(a)};width:calc(${pct(b)} - ${pct(a)});background:${c}"></span>`;
    const ticks=day.stops.map(s=>`<span class="tk${sel==s.k?" sel":""}" style="left:${pct(mins(s.t))}"></span>`).join("");
    let left="";if(live){const r=SUN[1]-now.m;left=r>0?`Quedan <b>${Math.floor(r/60)} h ${r%60} min</b> de sol`:now.m<SUN[2]?"Hora azul: últimos minutos de luz":"Ya es de noche"}
    return `<div class="sun" aria-label="Horas de luz del día"><div class="sunbar">${seg(SUN[3],SUN[0],"var(--dawn)")}${seg(SUN[0],SUN[1],"var(--day)")}${seg(SUN[1],SUN[2],"var(--dusk)")}${ticks}${live?`<span class="now" style="left:${pct(now.m)}" title="Ahora"></span>`:""}</div>
    <div class="sunlab"><span class="edge">${LUZ.inicio}</span><span>alba <b>${LUZ.alba}</b></span><span>amanece <b>${LUZ.amanece}</b></span><span>ocaso <b>${LUZ.ocaso}</b></span><span>noche <b>${LUZ.noche}</b></span><span class="edge">${LUZ.fin}</span></div>${left?`<div class="sunlab" style="justify-content:flex-start"><span>${left}</span></div>`:""}</div>`}
  function nextBox(day){return `<div id="nb">${nextBox0(day)}${gpsToggleHTML()}${planHTML(day)}</div>`}
  function nextBox0(day){
    const nx=day.stops[nextIdx(day)];
    if(!nx)return `<div class="nextbox"><div><div class="k">Día completado</div><div class="v">Todas las paradas marcadas</div></div></div>`;
    return `<div class="nextbox"><div><div class="k">Siguiente parada sin marcar</div><div class="v">${esc(nx.t)} · ${esc(nx.n)}</div></div><a class="btn pri" href="${nav(nx.q)}" target="_blank" rel="noopener">Navegar ahí</a></div>`}

  /* ===== luz del día calculada: salida y puesta del sol en cada sitio ===== */
  const TZM=new Intl.DateTimeFormat("en-GB",{timeZone:V.zonaHoraria||"UTC",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const locMin=ms=>{const p={};TZM.formatToParts(new Date(ms)).forEach(x=>p[x.type]=x.value);return(+p.hour%24)*60+ +p.minute};
  const SOLC={};
  function sol(ll,date){if(!ll||!date)return null;const k=ll+"|"+date;if(k in SOLC)return SOLC[k];
    const r=Math.PI/180,lat=ll[0],lon=ll[1];const n=Math.round(Date.parse(date+"T12:00:00Z")/864e5+2440587.5-2451545+0.0008);
    const J=n-lon/360,M=((357.5291+0.98560028*J)%360+360)%360,C=1.9148*Math.sin(M*r)+0.02*Math.sin(2*M*r)+0.0003*Math.sin(3*M*r);
    const L=(M+C+282.9372)%360,Jt=2451545+J+0.0053*Math.sin(M*r)-0.0069*Math.sin(2*L*r);
    const sd=Math.sin(L*r)*Math.sin(23.4397*r),cd=Math.cos(Math.asin(sd));
    const at=h=>{const c=(Math.sin(h*r)-Math.sin(lat*r)*sd)/(Math.cos(lat*r)*cd);if(c<-1||c>1)return null;const w=Math.acos(c)/r/360;return[locMin((Jt-w-2440587.5)*864e5),locMin((Jt+w-2440587.5)*864e5)]};
    const a=at(-0.833),c6=at(-6);return SOLC[k]=a&&c6?{alba:c6[0],sale:a[0],pone:a[1],noche:c6[1]}:null}
  function luzDia(day){if(V.luzAuto===false||!day.fecha)return null;const st=(day.clave&&day.stops.find(s=>s.k==day.clave))||day.stops[Math.floor(day.stops.length/2)];
    const so=st&&sol(LL[st.pt],day.fecha);return so?{alba:fmtM(so.alba),amanece:fmtM(so.sale),ocaso:fmtM(so.pone),noche:fmtM(so.noche)}:null}
  function eta(day,i,P){const m=mins(day.stops[i].t);if(!P||P.delay<=0)return m;return i>=nextIdx(day)?m+P.delay:m}
  function luzParada(s,day,m){if(s.l=="night")return null;const so=sol(LL[s.pt],day.fecha);if(!so)return null;
    if(m>=so.noche)return["red",`Ya de noche: oscurece a las ${fmtM(so.noche)}`];
    if(m>=so.pone)return["amb",`Sol ya puesto (${fmtM(so.pone)}): hora azul`];
    if(m<so.alba)return["red",`Aún de noche: amanece a las ${fmtM(so.sale)}`];
    if(m<so.sale)return["amb",`Amaneciendo: sale el sol a las ${fmtM(so.sale)}`];
    const q=so.pone-m;return q<=60?["amb",`Quedan ${q} min de sol (se pone a las ${fmtM(so.pone)})`]:["ok",`Con luz · sol hasta las ${fmtM(so.pone)}`]}
  function luzResumen(day,P){const bad=[];day.stops.forEach((s,i)=>{const r=luzParada(s,day,eta(day,i,P));if(r&&r[0]=="red")bad.push(s)});
    const first=day.stops.find(s=>LL[s.pt]),last=day.stops.slice().reverse().find(s=>LL[s.pt]);const a=first&&sol(LL[first.pt],day.fecha),b=last&&sol(LL[last.pt],day.fecha);
    let h=`<p class="luzres">Sale el sol a las <b>${LUZ.amanece}</b> y se pone a las <b>${LUZ.ocaso}</b>; noche cerrada a las <b>${LUZ.noche}</b>.</p>`;
    if(bad.length)h+=`<div class="note luzw"><b>Con ${P&&P.delay>=10?"el retraso actual":"este horario"} llegaréis de noche a:</b> ${bad.map(s=>`${esc(s.n)} (${fmtM(eta(day,day.stops.indexOf(s),P))})`).join(", ")}.</div>`;
    return h}

  /* ===== pubs y cafés: horario de invierno y estado a la hora de paso ===== */
  const DOW=["dom","lun","mar","mie","jue","vie","sab"],DOWL={dom:"el domingo",lun:"el lunes",mar:"el martes",mie:"el miércoles",jue:"el jueves",vie:"el viernes",sab:"el sábado"};
  const dowK=date=>DOW[new Date(date+"T12:00:00Z").getUTCDay()];
  function pubHoras(p,date){if(!p.h)return null;const h=p.h[dowK(date)]??p.h["*"];if(h==null)return null;if(!h||h=="cerrado")return[];
    return h.split(",").map(x=>{let[a,b]=x.trim().split("-").map(mins);if(b<=a)b+=1440;return[a,b]})}
  function pubEstado(p,date,m){const R=pubHoras(p,date);if(R==null)return["amb","Horario sin confirmar"];if(!R.length)return["red","Cerrado ese día"];
    const o=R.find(([a,b])=>m>=a&&m<b);if(o){const q=o[1]-m;return q<=60?["amb",`Cierra pronto (${fmtM(o[1]%1440)})`]:["ok",`Abierto hasta las ${fmtM(o[1]%1440)}`]}
    const nx=R.find(([a])=>a>m);if(nx)return nx[0]-m<=30?["amb",`Abre a las ${fmtM(nx[0])}`]:["red",`Cerrado: abre a las ${fmtM(nx[0])}`];
    return["red",`Cerrado: cierra a las ${fmtM(R[R.length-1][1]%1440)}`]}
  function pubsDia(day,P){const out=[];day.stops.forEach((s,i)=>PUBS.forEach(p=>{if((p.cerca==s.pt||p.cerca==s.altPt)&&!out.some(o=>o.p==p))out.push({p,s,i,m:eta(day,i,P)})}));return out}
  const horTxt=(p,date)=>{const R=pubHoras(p,date);return R==null?"sin confirmar":!R.length?"cerrado":R.map(([a,b])=>fmtM(a)+" a "+fmtM(b%1440)).join(" y ")};
  function pubPanel(day,P){const L=pubsDia(day,P);if(!L.length)return"";const dk=DOWL[dowK(day.fecha)]||"ese día";
    return `<section class="panel" id="pubs-${day.id}"><h3>Pubs y cafés de camino</h3><p class="mute" style="margin:2px 0 6px">Estado a la hora a la que pasáis${P&&P.delay>=10?", con el retraso actual":""}. Horarios de invierno orientativos: si pone «Llamad antes», confirmadlo.</p><ul class="plist">${L.map(({p,s,m},j)=>{const e=pubEstado(p,day.fecha,m);
      return `<li id="pub-${day.id}-${j}"><div class="pn"><b>${esc(p.n)}</b><span class="mute">${p.tipo=="café"?"Café":"Pub"} · en ${esc(s.n)} hacia las ${fmtM(m)}</span></div>
      <div class="pv"><span class="rd ${e[0]}">${esc(e[1])}</span>${p.confirmar?` <span class="rd amb">Llamad antes</span>`:""}</div>
      <div class="pv mute">Horario ${dk}: ${horTxt(p,day.fecha)}${p.comida?` · cocina: ${esc(p.comida)}`:""}</div>${p.d?`<div class="pv">${esc(p.d)}</div>`:""}
      <div class="acts"><a class="btn" href="${gm(p.q)}" target="_blank" rel="noopener">Ficha en Maps</a><a class="btn" href="${nav(p.q)}" target="_blank" rel="noopener">Navegar</a>${p.tel?`<a class="btn" href="tel:${p.tel.replace(/[^\d+]/g,"")}">Llamar</a>`:""}</div></li>`}).join("")}</ul>
      ${window.ViajesExtras&&ViajesExtras.tienePub()?`<div class="acts"><button class="btn pri" data-pubchu="1">Chuleta de pub: qué pedir y propinas</button></div>`:""}</section>`}
  function pubLine(day,s,i,P){const L=pubsDia(day,P).filter(o=>o.s==s);if(!L.length)return"";
    return `<div class="publn">${L.map(o=>{const e=pubEstado(o.p,day.fecha,o.m);const j=pubsDia(day,P).indexOf(o);return `<button class="pubchip" data-pubgo="pub-${day.id}-${j}"><i class="pk">${o.p.tipo=="café"?"C":"P"}</i>${esc(o.p.n)} <span class="rd ${e[0]}">${esc(e[1])}</span></button>`}).join("")}</div>`}

  /* ===== fauna en la carretera ===== */
  function faunaDia(day,P){const out=[];day.stops.forEach((s,i)=>{const f=faunaLeg(s.leg);if(!f)return;const a=i?eta(day,i-1,P):eta(day,i,P),b=eta(day,i,P);const o=out.find(x=>x.f==f);if(o)o.b=b;else out.push({f,a,b,s})});return out}
  function faunaRiesgo(day,x){const so=sol(LL[x.s.pt],day.fecha);if(!so)return null;if(x.a<so.sale+30)return["red","Noche o amanecer: riesgo alto"];if(x.b>=so.pone-30)return["red","Anochecer o noche: riesgo alto"];
    return["amb","Con luz: atentos igualmente"]}
  function faunaPanel(day,P){const L=faunaDia(day,P);if(!L.length)return"";const sig=window.ViajesExtras&&ViajesExtras.sig?ViajesExtras.sig("deer"):"";
    return `<section class="panel fauna"><h3>${sig?`<span class="fsig">${sig}</span>`:""}Animales en la carretera</h3><ul class="plist">${L.map(x=>{const r=faunaRiesgo(day,x);
      return `<li><div class="pn"><b>${esc(x.f.n)}</b><span class="mute">${fmtM(x.a)}–${fmtM(x.b)}</span></div><div class="pv">${r?`<span class="rd ${r[0]}">${r[1]}</span> `:""}<span class="mute">${esc(x.f.animales)}</span></div><div class="pv">${esc(x.f.d)}</div></li>`}).join("")}</ul>
      <p class="small" style="margin-top:6px">Si se cruza un animal, frenad recto y sin volantazos: un volantazo es más peligroso que el golpe. Si hay un accidente con un ciervo, llamad al 101 (policía).</p></section>`}
  function faunaNext(day,i,P){const nx=day.stops[i+1];const f=nx&&faunaLeg(nx.leg);if(!f)return"";const so=sol(LL[nx.pt],day.fecha);const late=so&&eta(day,i+1,P)>=so.pone-30;
    return fwDet(f,day.id+"-n"+i,`Ojo: ${esc(f.animales.toLowerCase())}${late?" al anochecer":""}`,late)}
  /* chip de fauna que se despliega con la explicación completa del tramo */
  const fwOpen=new Set();
  const fwDet=(f,k,lab,late)=>`<details class="fwd" data-fw="${k}"${fwOpen.has(k)?" open":""}><summary class="fw${late?" late":""}">${lab} <i class="fwi">${fwOpen.has(k)?"−":"+"}</i></summary><p><b>${esc(f.n)}.</b> ${esc(f.d)}</p><p class="small">Si se cruza un animal, frenad recto y sin volantazos. Accidente con un ciervo: llamad al 101.</p></details>`;

  /* ===== carreteras: hielo, nieve o puerto cortado ===== */
  function roadAlert(day){const date=day.fecha;const ct=day.cortes;
    const ps=PASSES(day).map(p=>({p,r:road(wxAt(p.pt,date,p.t))})).filter(x=>x.r&&x.r[0]!="ok");
    const alt=(ct&&ct.alternativa)||(day.nieve&&day.nieve.alternativa);const ad=alt&&DAYS.find(d=>d.id==alt);
    const altBtn=pri=>ad?`<a class="btn${pri?" pri":""}" href="#${esc(alt)}">Pasar al ${esc(ad.tab)}</a>`:"";
    if(!ps.length)return ct?`<details class="roadchk"><summary>¿Puerto cortado o con hielo? Qué hacer</summary><p>${esc(ct.texto)}</p><div class="acts">${altBtn(false)}${(TW.enlaces||[]).map(([n,u])=>`<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div></details>`:"";
    const red=ps.some(x=>x.r[0]=="red");
    return `<section class="alert ${red?"red":"amb"}"><h3>${red?"Aviso de carretera":"Ojo con el hielo"}</h3><ul>${ps.map(x=>`<li><b>${esc(x.p.n)}</b> hacia las ${esc(x.p.t)}: ${esc(x.r[1])}</li>`).join("")}</ul>
      ${ct?`<p>${esc(ct.texto)}</p>`:day.nieve?`<p>${esc(day.nieve.consejo||"")}</p>`:""}<div class="acts">${altBtn(red)}${(TW.enlaces||[]).map(([n,u])=>`<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div></section>`}

  /* ===== saber más: ficha con historia, cine y audio (historias.js); sin historias.json, el texto corto de siempre ===== */
  const VH=HIS&&window.ViajesHistorias;
  const nomPt=k=>{const s=(DAYS.find(d=>d.id==cur)||{stops:[]}).stops.find(s=>s.pt==k)||DAYS.flatMap(d=>d.stops).find(s=>s.pt==k);return (HIS&&HIS.lugares[k]&&HIS.lugares[k].n)||(s?s.n:PHN[k]||k)};
  const masOpen=new Set();
  function masHTML(s){if(VH&&VH.tiene(s.pt))return VH.enParada(s.pt);const m=SM[s.pt];if(!m)return"";const k=s.k;
    return `<details class="mas" data-mas="${k}"${masOpen.has(k)?" open":""}><summary>Saber más</summary>${m.h?`<p><b>Historia.</b> ${esc(m.h)}</p>`:""}${m.c?`<p><b>Curiosidad.</b> ${esc(m.c)}</p>`:""}${m.n?`<p><b>No os perdáis:</b> ${esc(m.n)}</p>`:""}</details>`}

  /* ===== modo conductor ===== */
  let DRV=false;try{DRV=!PAST&&localStorage.getItem(KEY+"-conductor")=="1"}catch(e){}
  const drvSwitch=()=>`<label class="swt"><input type="checkbox" id="drvmode" ${DRV?"checked":""}><span class="sl"></span><span><b>Modo conductor</b><br><small>Botones grandes y sin mapa</small></span></label>`;
  function setDrv(on){DRV=on;try{on?localStorage.setItem(KEY+"-conductor","1"):localStorage.removeItem(KEY+"-conductor")}catch(e){}document.body.classList.toggle("drive",on);render();
    if(on){const day=DAYS.find(d=>d.id==cur);const s=day&&day.stops[nextIdx(day)];const el=s&&$("d-"+s.k);el&&el.scrollIntoView({block:"center"})}else $("list").scrollTop=0}
  const tramo=t=>{if(!t)return"";const m=/(\d+\s*h(?:\s*\d+)?|\d+\s*min)\s*$/.exec(t);return m?m[1]:t.length<16?t:""};
  function renderDrive(day){const P=plan(day);const ni=nextIdx(day);
    return `<div class="dayhead"><h2>${esc(day.tab)} · ${esc(day.sub)}</h2></div>${drvSwitch()}${roadAlert(day)}${gpsToggleHTML()}${previoHTML(day,true)}
    <ol class="dstops">${day.stops.map((s,i)=>{const d=isDone(s.k),sk=isSkip(s.k);const nx=day.stops[i+1];const t=nx?tramo(s.next):"";const f=nx&&faunaLeg(nx.leg);const lz=luzParada(s,day,eta(day,i,P));
      const navs=s.opciones?s.opciones.map(o=>`<a class="btn pri big" href="${nav(o.q)}" target="_blank" rel="noopener">${esc(o.n)}</a>`).join(""):`<a class="btn pri big" href="${nav(s.q)}" target="_blank" rel="noopener">Navegar</a>`;
      return `<li class="dstop${d||sk?" done":""}${i==ni?" cur":""}" id="d-${s.k}" style="--c:${col[s.l]}"><div class="dtop"><span class="dnum">${d?"✓":sk?"–":i+1}</span><div class="dn"><b>${esc(s.n)}</b><span>${esc(s.t)}${(m=>m!=mins(s.t)&&!d?` (llegada ~${fmtM(m)})`:"")(eta(day,i,P))}${lz&&lz[0]!="ok"?` · <span class="rd ${lz[0]}">${esc(lz[1])}</span>`:""}</span></div></div>
      <div class="dacts">${navs}<a class="btn big" href="${ph(s)}" target="_blank" rel="noopener">Ficha en Maps</a><button class="btn big" data-dk="${s.k}">${d?"Desmarcar":"Hecho ✓"}</button></div>${i==ni&&VH?VH.enConductor(s.pt):""}</li>
      ${nx?`<li class="dleg"><span>${t?`<b>${esc(t)}</b> hasta la siguiente`:"Siguiente parada"}</span></li>${f?`<li class="dleg dfw">${fwDet(f,day.id+"-d"+i,`${esc(f.animales)} en la carretera`)}</li>`:""}`:""}`}).join("")}</ol>`}
  /* ===== antes de la primera parada (p. ej. taxi a la recogida del coche): sin número ni marca ===== */
  function previoHTML(day,big){const L=day.previo||[];if(!L.length)return"";
    return L.map(p=>`<section class="previo"><div class="pvt"><span class="pvh">${esc(p.t||"")}</span><div><b>${esc(p.n)}</b>${p.sub?`<span>${esc(p.sub)}</span>`:""}</div></div>${p.d&&!big?`<p>${esc(p.d)}</p>`:""}
      <div class="acts">${p.q?`<a class="btn${big?" big":""}" href="${"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(fx(p.q))}" target="_blank" rel="noopener">${esc(p.mapa||"Ficha en Maps")}</a>`:""}${(p.llamar||[]).map(([n,t])=>`<a class="btn${big?" big":""}" href="tel:${esc(t.replace(/[^\d+]/g,""))}">Llamar a ${esc(n)}</a>`).join("")}</div></section>`).join("")}
  function stopHTML(s,i,day,P){
    const d=isDone(s.k),sk=isSkip(s.k);const navs=s.opciones?s.opciones.map(o=>`<a class="btn pri" href="${nav(o.q)}" target="_blank" rel="noopener">${esc(o.n)}</a>`).join(""):`<a class="btn pri" href="${nav(s.q)}" target="_blank" rel="noopener">Navegar</a>`;
    return `<li class="stop${d||sk?" done":""}${sk?" skipped":""}${sel==s.k?" sel":""}" id="s-${s.k}" style="--c:${col[s.l]}">
    <div class="time">${esc(s.t)}</div>
    <div class="body"><div class="row1"><span class="num">${i+1}</span><h3>${esc(s.n)}</h3></div>
    <div class="tags">${sk?`<span class="tag">Saltada</span>`:""}<span class="tag l">${lname[s.l]}</span>${s.price?`<span class="tag">${esc(s.price)}</span>`:""}</div>
    <p>${esc(s.d)}</p>${(r=>r&&r[0]!="ok"?`<div class="luzst"><span class="rd ${r[0]}">${esc(r[1])}</span></div>`:"")(luzParada(s,day,eta(day,i,P)))}${pubLine(day,s,i,P)}${masHTML(s)}${(w=>w?`<div class="wx">Previsión a las ${esc(s.t)}: <b>${esc(wxLine(w))}</b></div>`:"")(wxAt(s.pt,day.fecha,s.t))}
    <div class="acts">${navs}<button class="btn" data-show="${s.k}">Ver en el mapa</button><a class="btn" href="${ph(s)}" target="_blank" rel="noopener">Fotos y ficha</a></div>
    <div class="acts" style="margin-top:4px;align-items:center"><label class="chk" style="flex:1"><input type="checkbox" data-k="${s.k}" ${d?"checked":""}> Visitado</label>${sk?`<button class="btn" data-unskip="${s.k}">Recuperar</button>`:`<button class="btn ghost" data-skip="${s.k}">Saltar</button>`}</div></div>
    ${s.next&&i<day.stops.length-1?`<div class="next">Siguiente tramo: ${esc(s.next)}${faunaNext(day,i,P)}</div>`:""}</li>`}
  /* ===== modo recuerdo ===== */
  const horaReal=(k,fecha)=>{const t=done[k];if(!(t>1e6))return"";const p={};TZF.formatToParts(new Date(t)).forEach(x=>p[x.type]=x.value);return`${p.year}-${p.month}-${p.day}`==fecha?`${+p.hour%24}:${p.minute}`:""};
  const kmDia=d=>Math.round(d.stops.reduce((a,s)=>a+(s.leg?GEO.legs[s.leg].km:0),0));
  const diaLargo=f=>{const t=new Date(f+"T12:00:00Z");return["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"][t.getUTCDay()]+" "+t.getUTCDate()};
  function recStop(s,i,day){const d=isDone(s.k),h=horaReal(s.k,day.fecha),e=VH&&VH.tiene(s.pt)&&!(i&&day.stops[0].pt==s.pt)&&HIS.lugares[s.pt].escenas[0].t;
    return `<li><button class="rst${d?"":" no"}" data-rec="${s.k}"><span class="h">${h||(d?`<span class="ok">✓</span>`:"")}</span><span class="n">${esc(s.n)}${e?`<small>${esc(e)}</small>`:""}</span><span class="mute" aria-hidden="true">›</span></button></li>`}
  function renderRecuerdo(){const H=diasHechos(),all=H.flatMap(d=>d.stops),n=all.filter(s=>isDone(s.k)).length,km=H.reduce((a,d)=>a+kmDia(d),0);
    const C=[],vis=new Set();if(VH)H.forEach(d=>d.stops.forEach(s=>{if(!vis.has(s.pt)){vis.add(s.pt);VH.cine(s.pt).filter(r=>r.k!="Curiosidad").forEach(r=>C.push([r,s]))}}));
    const alt=H.map(d=>{const p=DAYS.find(x=>!x.alternativo&&x.fecha==d.fecha),a=p&&altDe(p);return a?`<section class="panel"><h3>¿Qué hicisteis el ${diaLargo(d.fecha).toLowerCase()}?</h3><div class="who" style="margin-top:8px">${[p,a].map(x=>`<button class="btn${x==d?" pri":""}" data-hecho="${x.id}" aria-pressed="${x==d}">${esc(x.title)}</button>`).join("")}</div></section>`:""}).join("");
    return `<div class="dayhead"><h2>${esc(V.titulo||V.nombre)}</h2><p>${esc(rango(H[0].fecha,H[H.length-1].fecha))} en la carretera</p></div>
    <div class="rnum"><div><b>${String(km).replace(/(\d)(?=\d{3}$)/,"$1.")}</b><span>km de ruta</span></div><div><b>${n||all.length}</b><span>${n?`de ${all.length} paradas`:"paradas"}</span></div><div><b>${H.length}</b><span>${H.length==1?"día":"días"}</span></div>${C.length?`<div><b>${C.length}</b><span>rodajes</span></div>`:""}</div>
    ${n<all.length?`<div class="note">${n?`Faltan ${all.length-n} paradas por marcar.`:"En este móvil no hay paradas marcadas."} ${GR.id?"":"Si las marcasteis con el grupo, abrid aquí vuestro enlace del grupo. "}También podéis marcarlas ahora.<div class="acts"><button class="btn" data-todas="1">Marcar todas como visitadas</button></div></div>`:""}
    ${alt}${H.map((d,j)=>`<section class="rday" style="--c:${RC[j%4]}"><h3><i></i>${esc(diaLargo(d.fecha))}: ${esc(d.title)}</h3><p>${kmDia(d)} km</p><ul class="rlist">${d.stops.map((s,i)=>recStop(s,i,d)).join("")}</ul></section>`).join("")}
    ${C.length?`<section class="rcine"><h3>De cine por el camino</h3><ul class="rlist">${C.map(([r,s])=>`<li><button class="rst" data-ficha="${s.pt}" data-tab="cine"><span class="n">${esc(r.k=="Varios"?r.o:r.t)}<small>${esc(s.n)}</small></span><span class="mute" aria-hidden="true">›</span></button></li>`).join("")}</ul></section>`:""}`}
  function renderPasado(day){return `<div class="dayhead"><h2>${esc(day.title)}</h2><p>${esc(diaLargo(day.fecha))} · ${kmDia(day)} km</p></div>
    <ol class="stops">${day.stops.map((s,i)=>{const d=isDone(s.k),h=horaReal(s.k,day.fecha);return `<li class="stop${sel==s.k?" sel":""}" id="s-${s.k}" style="--c:${col[s.l]}"><div class="time">${esc(h||s.t)}</div>
      <div class="body"><div class="row1"><span class="num">${i+1}</span><h3>${esc(s.n)}</h3></div><p>${esc(s.d)}</p>${masHTML(s)}
      <div class="acts"><button class="btn" data-show="${s.k}">Ver en el mapa</button><a class="btn" href="${ph(s)}" target="_blank" rel="noopener">Fotos y ficha</a></div>
      <label class="chk" style="margin-top:4px"><input type="checkbox" data-k="${s.k}" ${d?"checked":""}> Visitado</label></div></li>`}).join("")}</ol>
    <p class="small">${day.stops.some(s=>horaReal(s.k,day.fecha))?"La hora es la real en las paradas que marcasteis en el momento; en las demás, la del plan.":"Las horas son las del plan."}</p>`}
  function renderDay(day){if(PAST)return renderPasado(day);if(DRV)return renderDrive(day);const P=plan(day);
    return `<div class="dayhead"><h2>${esc(day.title)}</h2><p>${esc(day.meta)}</p></div>${roadAlert(day)}${sunbar(day)}${luzResumen(day,P)}${drvSwitch()}${nextBox(day)}${liveBar()}${weatherPanel(day)}
    ${day.snow?`<div class="note snow">${esc(day.snow)}${day.nieve?` <a href="#${esc(day.nieve.alternativa)}">Ver plan B</a>`:""}</div>`:""}
    ${previoHTML(day)}<ol class="stops">${day.stops.map((s,i)=>stopHTML(s,i,day,P)).join("")}</ol>
    ${pubPanel(day,P)}${faunaPanel(day,P)}${skyPanel(day)}
    ${day.note?`<div class="note">${esc(day.note)}</div>`:""}
    ${(day.legs||[]).length?`<h3 style="font:700 20px/1.1 'Barlow Condensed',sans-serif;margin:22px 0 0">Navegación por tramos</h3>
    <div class="navlegs">${day.legs.map(l=>`<a class="btn" href="${dir(l)}" target="_blank" rel="noopener">${esc(l.n)}</a>`).join("")}</div>`:""}
    ${window.ViajesExtras&&ViajesExtras.izquierda()?`<div class="acts" style="margin-top:14px"><button class="btn" data-izq="1">Chuleta: conducir por la izquierda</button></div>`:""}
    <p class="small">Los botones abren Google Maps con la ruta en coche. Horarios aproximados.</p>`}
  function renderTips(){
    return `<div class="tips"><div class="dayhead"><h2>${esc(TIPS.titulo||"Consejos")}</h2>${TIPS.subtitulo?`<p>${esc(TIPS.subtitulo)}</p>`:""}</div>
    <ul>${TIPS.lista.map(([a,b])=>`<li><b>${esc(a)}</b> ${esc(b)}</li>`).join("")}</ul>
    ${window.ViajesExtras?ViajesExtras.chuletaHTML(false):""}
    ${TIPS.antes.length?"<h3>Antes de salir</h3>":""}<ul>${TIPS.antes.map((t,i)=>`<li><label class="chk"><input type="checkbox" data-k="tip-${i}" ${done["tip-"+i]?"checked":""}> <span>${esc(t)}</span></label></li>`).join("")}</ul>
    <h3>Sin cobertura</h3><div class="offst${OFF.state=="ok"?" ok":""}" id="offst">${esc(OFF.msg)}</div><ul>${OFF.state=="ok"||OFF.state=="wait"?`<li><b>iPhone:</b> abrid el enlace en Safari, botón Compartir y «Añadir a pantalla de inicio». Abridla una vez desde el icono con cobertura.</li><li><b>Android:</b> en Chrome, menú ⋮ e «Instalar aplicación» (o «Añadir a pantalla de inicio»).</li>`:""}<li>La app entera, mapa incluido, va dentro de la página. Las marcas de «Visitado» se guardan en cada móvil.</li>${TIPS.sinCobertura?`<li>${esc(TIPS.sinCobertura)}</li>`:""}</ul>
    <h3>Empezar de cero</h3><div id="resetbox">${confirmReset?`<p style="margin:0">¿Borrar todas las marcas de este móvil?</p><div class="confirm"><button class="btn pri" id="rs-yes">Sí, borrar</button><button class="btn" id="rs-no">Cancelar</button></div>`:`<button class="btn" id="rs">Borrar todas las marcas</button>`}</div>
    ${TIPS.fuentes?`<p class="small">${esc(TIPS.fuentes)}</p>`:""}</div>`}
  function render(){
    const day=DAYS.find(d=>d.id==cur);
    document.body.classList.toggle("drive",DRV&&!!day);document.body.classList.toggle("nomap",!day&&cur!="recuerdo");
    $("content").innerHTML=day?renderDay(day):cur=="recuerdo"?renderRecuerdo():cur=="grupo"?renderGroup():renderTips();
    progress();drawOverlay()}
  const LEY0=$("legend").innerHTML;
  const leyenda=()=>{$("legend").innerHTML=cur=="recuerdo"?diasHechos().map((d,n)=>`<span><i style="background:${RC[n%4]}"></i>${esc(diaLargo(d.fecha))}</span>`).join(""):LEY0};
  const ptsVista=()=>{const d=DAYS.find(d=>d.id==cur);return d?dayPts(d):cur=="recuerdo"?diasHechos().flatMap(dayPts):Object.values(GEO.pts)};
  function go(id,keepScroll){
    if(!TABS.some(t=>t.id==id)||PAST&&DAYS.some(d=>d.id==id)&&!diasHechos().some(d=>d.id==id))id=PAST?"recuerdo":DAYS[0].id;
    const changed=cur!=id;cur=id;{const dd=DAYS.find(d=>d.id==id);setLuz(dd&&(dd.luz||luzDia(dd)))}sel=null;confirmReset=false;
    TABS.forEach(t=>$("tab-"+t.id).setAttribute("aria-selected",t.id==id));
    try{localStorage.setItem(KEY+"-tab",id)}catch(e){}
    if(location.hash.slice(1)!=id)history.replaceState(null,"","#"+id);
    leyenda();drawRoute();render();
    if(changed){$("list").scrollTop=0;fitTo(ptsVista())}}
  function pick(k,scrollList,center){
    if(cur=="recuerdo"){abrirRec(k);return}
    sel=sel==k&&!center?null:k;render();
    const day=DAYS.find(d=>d.id==cur);const s=day&&day.stops.find(s=>s.k==k);
    if(sel&&scrollList){const el=$("s-"+k);el&&el.querySelector(".body").scrollIntoView({behavior:"smooth",block:"nearest"})}
    if(sel&&center&&s){const p=GEO.pts[s.pt];const w=Math.min(view.w,60);const h=w*svg.clientHeight/svg.clientWidth;view={x:p[0]-w/2,y:p[1]-h/2,w,h};setVB();
      const el=$("s-"+k);el&&el.scrollIntoView({behavior:"smooth",block:"start"})}}
  /* desde el recuerdo: abre la ficha de la parada o, si no tiene, su día */
  function abrirRec(k){const day=DAYS.find(d=>d.stops.some(s=>s.k==k)),s=day.stops.find(s=>s.k==k);if(VH&&VH.tiene(s.pt)){VH.ficha(s.pt);return}go(day.id);const el=$("s-"+k);el&&el.scrollIntoView({block:"start"})}
  $("content").addEventListener("toggle",e=>{const d=e.target;if(d.dataset&&d.dataset.mas){d.open?masOpen.add(d.dataset.mas):masOpen.delete(d.dataset.mas)}
    if(d.dataset&&d.dataset.fw){d.open?fwOpen.add(d.dataset.fw):fwOpen.delete(d.dataset.fw);const i=d.querySelector(".fwi");if(i)i.textContent=d.open?"−":"+"}},true);
  $("content").addEventListener("change",e=>{if(e.target.id=="drvmode"){setDrv(e.target.checked);return}const k=e.target.dataset.k;if(!k)return;if(e.target.checked)done[k]=Date.now();else delete done[k];save();syncPush&&syncPush(k);
    const li=e.target.closest(".stop");if(li){li.classList.toggle("done",e.target.checked);const day=DAYS.find(d=>d.id==cur);const nb=$("content").querySelector(".nextbox");if(nb)$("nb").outerHTML=nextBox(day)}
    progress();drawOverlay()});
  $("content").addEventListener("submit",e=>groupSubmit(e));
  $("content").addEventListener("click",e=>{if(groupClick(e))return;
    const fi=e.target.closest("[data-ficha]");if(fi&&VH){VH.ficha(fi.dataset.ficha,fi.dataset.tab);return}
    const oi=e.target.closest("[data-oir]");if(oi&&VH){VH.oir(oi);return}
    const rc=e.target.closest("[data-rec]");if(rc){abrirRec(rc.dataset.rec);return}
    const he=e.target.closest("[data-hecho]");if(he){const d=DAYS.find(d=>d.id==he.dataset.hecho);HECHO[d.fecha]=d.id;try{localStorage.setItem(KEY+"-hecho",JSON.stringify(HECHO))}catch(x){}tabsPast();const y=$("list").scrollTop;leyenda();drawRoute();render();$("list").scrollTop=y;fitTo(ptsVista());return}
    if(e.target.closest("[data-todas]")){diasHechos().forEach(d=>d.stops.forEach(s=>{if(!isDone(s.k)){done[s.k]=1;syncPush&&syncPush(s.k)}}));save();render();return}
    if(e.target.closest("[data-izq]")){ViajesExtras.show("izq");return}
    if(e.target.closest("[data-pubchu]")){ViajesExtras.show("pub");return}
    const pg=e.target.closest("[data-pubgo]");if(pg){const el=$(pg.dataset.pubgo);if(el){el.scrollIntoView({behavior:"smooth",block:"center"});el.classList.add("flash");setTimeout(()=>el.classList.remove("flash"),1600)}return}
    const dk=e.target.closest("[data-dk]");if(dk){const k=dk.dataset.dk;if(isDone(k))delete done[k];else done[k]=Date.now();save();syncPush&&syncPush(k);const y=$("list").scrollTop;render();$("list").scrollTop=y;return}
    const b=e.target.closest("[data-show]");if(b){pick(b.dataset.show,false,true);return}
    const sk=e.target.closest("[data-skip]");if(sk){done[sk.dataset.skip]="skip";save();syncPush&&syncPush(sk.dataset.skip);refreshLive();return}
    const us=e.target.closest("[data-unskip]");if(us){delete done[us.dataset.unskip];save();syncPush&&syncPush(us.dataset.unskip);refreshLive();return}
    if(e.target.id=="gpson"){gpsStart();return}if(e.target.id=="gpsoff"){gpsStop();return}
    if(e.target.id=="liverf"){fetchLive(true);return}
    if(e.target.closest("[data-dark]")){LAY.s=!LAY.s;if(!LAY.s){try{localStorage.setItem(KEY+"-lay",JSON.stringify(LAY))}catch(x){}refreshLive();return}try{localStorage.setItem(KEY+"-lay",JSON.stringify(LAY))}catch(x){}layersUI();refreshLive();const d=DAYS.find(d=>d.id==cur);fitTo(DARK(d).map(s=>GEO.pts[s.pt]).concat(dayPts(d)));$("mapwrap").scrollIntoView({behavior:"smooth",block:"nearest"});return}
    if(e.target.id=="rs"){confirmReset=true;render()}
    else if(e.target.id=="rs-no"){confirmReset=false;render()}
    else if(e.target.id=="rs-yes"){const ks=Object.keys(done);done={};save();ks.forEach(k=>syncPush&&syncPush(k));confirmReset=false;render()}
    const a=e.target.closest('a[href^="#"]');if(a){e.preventDefault();go(a.getAttribute("href").slice(1))}});
  addEventListener("hashchange",()=>go(location.hash.slice(1)));
  let start=location.hash.slice(1);if(!start&&PAST)start="recuerdo";if(!start){try{start=localStorage.getItem(KEY+"-tab")}catch(e){}}
  if(!start){const n=nowInfo();start=(DAYS.find(d=>d.fecha==n.date)||DAYS[0]).id}
  if(window.ViajesExtras)ViajesExtras.init({V,pais:V.paisDatos,KEY,nav,getPos:()=>GPS.pos&&{lat:GPS.pos[0],lon:GPS.pos[1],acc:GPS.acc,t:GPS.t},refPoint:()=>{const d=DAYS.find(d=>d.id==cur)||DAYS[0];const s=d.stops[Math.max(0,nextIdx(d))];return s&&LL[s.pt]}});
  if(PAST)$("sosbtn").hidden=true;
  if(VH)VH.init({datos:HIS,base:BASE,KEY,nombre:nomPt});
  document.body.classList.toggle("drive",DRV);layersUI();go(start);driverChip();if(GR.id)joinGroup();addEventListener("online",()=>{if(GR.id&&GR.status!="ok")joinGroup();grRender()});addEventListener("offline",grRender);try{if(!PAST&&localStorage.getItem(KEY+"-gps"))gpsStart()}catch(e){}
  $("gpsbar").addEventListener("click",e=>{const b=e.target.closest("[data-gk]");if(!b)return;const k=b.dataset.gk;if(b.dataset.ga=="undo"){delete done[k];GPS.arr={k,since:Date.now()+36e5}}else done[k]=Date.now();save();syncPush&&syncPush(k);GPS.banner=null;gpsBar();refreshLive()});fetchLive();addEventListener("online",()=>fetchLive());
  setInterval(()=>{const day=DAYS.find(d=>d.id==cur);if(day){const sb=$("content").querySelector(".sun");if(sb)sb.outerHTML=sunbar(day);const st=$("livest");if(st)st.textContent=statusLine()}fetchLive()},60000);
  const net=()=>{progress();refreshLive()};
  addEventListener("online",net);addEventListener("offline",net);
}
})();
