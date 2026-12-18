const CACHE='case-sculptgl-shell-v6';
const ASSETS=["./", "./index.html", "./style.css?v=6", "./manifest.webmanifest", "./css/yagui.css", "./engine/case-engine-v6.js", "./icons/icon-192.png", "./icons/icon-512.png", "./resources/alpha/skin.jpg", "./resources/alpha/square.jpg", "./resources/dropper.png", "./resources/environments/moonless_golf_1k.png", "./resources/environments/mpumalanga_veld_1k.png", "./resources/environments/studio_small_01_1k.png", "./resources/environments/venetian_crossroads_1k.png", "./resources/environments/winter_river_1k.png", "./resources/matcaps/clay.jpg", "./resources/matcaps/green.jpg", "./resources/matcaps/matcapFV.jpg", "./resources/matcaps/pearl.jpg", "./resources/matcaps/redClay.jpg", "./resources/matcaps/skin.jpg", "./resources/matcaps/skinHazardousarts.jpg", "./resources/matcaps/skinHazardousarts2.jpg", "./resources/matcaps/white.jpg", "./resources/uv.png", "./worker/deflate.js", "./worker/z-worker.js"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('case-sculptgl-shell-')||k.startsWith('case-sculpt-shell-'))&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(e.request.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 e.respondWith(caches.open(CACHE).then(async c=>{
  if(e.request.mode==='navigate'){try{const r=await fetch(e.request);if(r.ok)await c.put(e.request,r.clone());return r;}catch{return await c.match(e.request)||await c.match('./index.html');}}
  const hit=await c.match(e.request);if(hit)return hit;
  const r=await fetch(e.request);if(r.ok)await c.put(e.request,r.clone());return r;
 }));
});
