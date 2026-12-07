// ViajApp: guarda la app y los viajes en el móvil para usarlos sin conexión.
// Estrategia: responde con lo guardado al instante y lo actualiza en segundo plano.
// Al instalarse guarda la app, la lista de viajes y los viajes próximos o en curso.
const C="viajes-4";
const SHELL=["./","./app.js","./fuentes.css","./manifest.webmanifest","./icon.svg","./icon-180.png","./icon-192.png","./icon-512.png",
  "./vendor/firebase-app-compat.js","./vendor/firebase-auth-compat.js","./vendor/firebase-firestore-compat.js","./viajes/index.json","./extras.js"];
const TRIP=["viaje.json","mapa.json","pois.json","relieve-lo.jpg","relieve.jpg"];
const put=(c,u)=>fetch(u,{cache:"no-cache"}).then(r=>r.ok?c.put(u,r):null).catch(()=>null);
async function precache(){const c=await caches.open(C);await Promise.all(SHELL.map(u=>put(c,u)));
  try{const r=await c.match("./viajes/index.json");const idx=r&&await r.json();const hoy=new Date(Date.now()-864e5).toISOString().slice(0,10);
    const ids=(idx&&idx.viajes||[]).filter(t=>t.fin>=hoy||t.id==idx.directo).map(t=>t.id);
    await Promise.all(ids.flatMap(id=>(TRIP).map(f=>put(c,`./viajes/${id}/${f}`))));
    // teselas de detalle del relieve (para acercar sin conexión)
    for(const id of ids){try{const v=await(await c.match(`./viajes/${id}/viaje.json`)).json();const t=v.mapa&&v.mapa.relieve&&v.mapa.relieve.teselas;if(!t)continue;
      const fs=[];for(let f=0;f<t.n[1];f++)for(let k=0;k<t.n[0];k++)if(!t.mar.includes(""+f+k))fs.push(`./viajes/${id}/`+t.f.replace("{f}",f).replace("{c}",k));
      for(let i=0;i<fs.length;i+=4)await Promise.all(fs.slice(i,i+4).map(u=>put(c,u)))}catch(e){}}
    await Promise.all([...new Set((idx.viajes||[]).map(t=>t.pais).filter(Boolean))].map(p=>put(c,`./viajes/paises/${p}.json`)))}catch(e){}}
self.addEventListener("install",e=>{e.waitUntil(precache());self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!=C).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!="GET")return;const u=new URL(r.url);if(u.origin!=location.origin)return;
  const scope=new URL("./",self.registration.scope);if(!u.pathname.startsWith(scope.pathname))return;
  const nav=u.pathname==scope.pathname||u.pathname==scope.pathname+"index.html";
  const rel=u.pathname.slice(scope.pathname.length);
  if(!nav&&!rel.startsWith("viajes/")&&!SHELL.includes("./"+rel))return; // otras webs del mismo dominio (p. ej. /highlands-app/)
  if(r.mode=="navigate"&&!nav)return;
  const key=nav?"./":u.pathname;
  e.respondWith(caches.open(C).then(async c=>{
    const hit=await c.match(key,{ignoreSearch:true});
    const net=fetch(nav?scope.href:r,{cache:"no-cache"}).then(res=>{if(res.ok&&res.type!="opaque")c.put(key,res.clone());return res});
    if(hit){e.waitUntil(net.catch(()=>{}));return hit}
    return net.catch(()=>nav?c.match("./"):Response.error())}))});
