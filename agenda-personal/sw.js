const base = new URL('./', self.registration.scope);
const cacheName = 'agenda-agenda-personal-v1:' + base.pathname;
const files = ['index.html','app.js','estilos.css','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(file=>new Request(new URL(file,base),{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('agenda-agenda-personal-') && key!==cacheName).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event=>{
  if(event.request.method!=='GET') return;
  const url=new URL(event.request.url);
  if(url.origin!==location.origin || !url.pathname.startsWith(base.pathname)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    try{
      const response=await fetch(event.request);
      if(response.ok) await cache.put(event.request,response.clone());
      return response;
    }catch{
      const cached=await cache.match(event.request);
      if(cached) return cached;
      if(event.request.mode==='navigate'){
        const home=await cache.match(new URL('index.html',base));
        if(home) return home;
      }
      return Response.error();
    }
  })());
});
