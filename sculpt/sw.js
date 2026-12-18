const CACHE='case-sculpt-shell-v2';
const FILES=['./','./index.html','./style.css','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./src/main.js','./src/core/renderer.js','./src/core/software.js','./src/mesh/topology.js','./src/mesh/bvh.js','./src/mesh/mesh.js','./src/mesh/history.js','./src/mesh/resample.js','./src/brushes/brush.js','./src/camera/orbit.js','./src/input/pointers.js','./src/storage/project.js','./src/ui/controls.js','./src/performance/metrics.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('case-sculpt-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url),scope=new URL(self.registration.scope);
  if(e.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
  e.respondWith(caches.open(CACHE).then(async c=>{
    if(e.request.mode==='navigate'){
      try{const r=await fetch(e.request);if(r.ok)await c.put(e.request,r.clone());return r;}catch{return (await c.match(e.request))||(await c.match('./index.html'));}
    }
    const cached=await c.match(e.request);if(cached)return cached;
    const r=await fetch(e.request);if(r.ok)await c.put(e.request,r.clone());return r;
  }));
});
