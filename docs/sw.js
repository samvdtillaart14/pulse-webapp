const name='pulse-webapp-pages-v3',assets=['./','./?v=3','./index.html','./style.css','./app.js?v=3','./frames.js','./band.js?v=3','./core.js','./scores.js','./view.js','./storage.js','./pulse.png','./word.png','./line.png','./manifest.webmanifest']
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(name)
  for(const path of assets){
    const res=await fetch(path,{cache:'reload'})
    if(!res.ok||res.redirected)throw Error('Niet beschikbaar')
    await cache.put(path,res)
  }
  await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.delete('pulse-webapp-pages-v1'),caches.delete('pulse-webapp-pages-v2')])))
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!assets.some(a=>new URL(a,self.registration.scope).href===e.request.url))return
  e.respondWith(fetch(e.request).catch(async()=>await (await caches.open(name)).match(e.request)||Response.error()))
})

