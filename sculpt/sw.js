const CACHE='case-sculpt-shell-v4';
const FILES=['./','./index.html','./style.css?v=4','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./src/main.js?v=4','./src/core/renderer.js?v=4','./src/core/software.js?v=4','./src/mesh/topology.js?v=4','./src/mesh/primitives.js?v=4','./src/mesh/bvh.js?v=4','./src/mesh/mesh.js?v=4','./src/mesh/history.js?v=4','./src/mesh/resample.js?v=4','./src/brushes/brush.js?v=4','./src/camera/orbit.js?v=4','./src/input/pointers.js?v=4','./src/storage/project.js?v=4','./src/ui/controls.js?v=4','./src/performance/metrics.js?v=4'];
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
