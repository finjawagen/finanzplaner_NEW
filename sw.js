// Immer zuerst die neueste Version aus dem Netz, ohne Internet die zuletzt geladene.
const C='finanzplaner-app',F=['./','manifest.webmanifest','figtree.woff2','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith((async()=>{const c=await caches.open(C);
    const hit=()=>c.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?c.match('./'):undefined));
    try{const r=await Promise.race([fetch(e.request.url,{cache:'no-cache'}),new Promise((_,x)=>setTimeout(x,4000,Error('langsam')))]);if(r.ok){await c.put(e.request.url,r.clone());return r}return(await hit())||r}
    catch(x){return(await hit())||Response.error()}})());
});
