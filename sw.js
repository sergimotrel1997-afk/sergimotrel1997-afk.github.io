// ViajApp: guarda la app y los viajes en el móvil para usarlos sin conexión.
// Estrategia: responde con lo guardado al instante y lo actualiza en segundo plano.
// Al instalarse guarda la app, la lista de viajes y los viajes próximos o en curso.
const C="viajes-8";
const SHELL=["./","./app.js","./fuentes.css","./manifest.webmanifest","./icon.svg","./icon-180.png","./icon-192.png","./icon-512.png",
  "./vendor/firebase-app-compat.js","./vendor/firebase-auth-compat.js","./vendor/firebase-firestore-compat.js","./viajes/index.json","./extras.js","./historias.js"];
const TRIP=["viaje.json","mapa.json","pois.json","historias.json","relieve-lo.jpg","relieve.jpg"];
const put=(c,u)=>fetch(u,{cache:"no-cache"}).then(r=>r.ok?c.put(u,r):null).catch(()=>null);
// Los audios se guardan enteros: el reproductor pide trozos (Range) y se los damos recortados de la copia guardada.
async function audio(r){const c=await caches.open(C),k=new URL(r.url).pathname;let hit=await c.match(k);
  if(!hit){const res=await fetch(k,{cache:"no-cache"}).catch(()=>null);if(!res||!res.ok)return res||Response.error();await c.put(k,res.clone()).catch(()=>{});hit=res}
  const m=/^bytes=(\d+)-(\d*)$/.exec(r.headers.get("range")||"");if(!m)return hit;
  const b=await hit.blob(),a=+m[1],z=m[2]?Math.min(+m[2],b.size-1):b.size-1;if(a>z)return new Response(null,{status:416,headers:{"Content-Range":`bytes */${b.size}`}});
  return new Response(b.slice(a,z+1),{status:206,headers:{"Content-Type":"audio/mp4","Accept-Ranges":"bytes","Content-Length":String(z-a+1),"Content-Range":`bytes ${a}-${z}/${b.size}`}})}
async function precache(){const c=await caches.open(C);await Promise.all(SHELL.map(u=>put(c,u)));
  try{const r=await c.match("./viajes/index.json");const idx=r&&await r.json();const hoy=new Date(Date.now()-864e5).toISOString().slice(0,10);
    // próximos o en curso, y los pasados que ya estaban guardados en este móvil
    const ids=[],vivos=[];for(const t of(idx&&idx.viajes||[])){const v=t.fin>=hoy||t.id==idx.directo;if(v)vivos.push(t.id);if(v||await caches.match(`./viajes/${t.id}/viaje.json`))ids.push(t.id)}
    await Promise.all(ids.flatMap(id=>(TRIP).map(f=>put(c,`./viajes/${id}/${f}`))));
    // teselas de detalle del relieve (para acercar sin conexión)
    for(const id of ids){try{const v=await(await c.match(`./viajes/${id}/viaje.json`)).json();const t=v.mapa&&v.mapa.relieve&&v.mapa.relieve.teselas;if(!t)continue;
      const fs=[];for(let f=0;f<t.n[1];f++)for(let k=0;k<t.n[0];k++)if(!t.mar.includes(""+f+k))fs.push(`./viajes/${id}/`+t.f.replace("{f}",f).replace("{c}",k));
      for(let i=0;i<fs.length;i+=4)await Promise.all(fs.slice(i,i+4).map(u=>put(c,u)))}catch(e){}}
    // audios de las historias: por adelantado en los viajes por hacer; en los pasados, al escucharlos
    for(const id of vivos){try{const h=await(await c.match(`./viajes/${id}/historias.json`)).json();const fs=Object.values(h.lugares).map(x=>x.audio).filter(Boolean).map(a=>`./viajes/${id}/${a}`);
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
  if(rel.endsWith(".m4a")){e.respondWith(audio(r));return}
  const key=nav?"./":u.pathname;
  e.respondWith(caches.open(C).then(async c=>{
    const hit=await c.match(key,{ignoreSearch:true});
    const net=fetch(nav?scope.href:r,{cache:"no-cache"}).then(res=>{if(res.ok&&res.type!="opaque")c.put(key,res.clone());return res});
    if(hit){e.waitUntil(net.catch(()=>{}));return hit}
    return net.catch(()=>nav?c.match("./"):Response.error())}))});
