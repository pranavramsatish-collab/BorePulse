// BorePulse offline cache (used only when self-hosted, e.g. on GitHub Pages)
const C='borepulse-v25';
const FILES=['./','index.html','manifest.json','icons/icon.svg','icons/icon-192.png','icons/icon-512.png','lib/leaflet.js','lib/leaflet.css','lib/leaflet.markercluster.js','lib/MarkerCluster.css','lib/districts.json','lib/cgwb.json','lib/gwl.json','lib/qrcode.js','img/hero_TDM.jpg','img/hero_ALD.jpg','img/hero_SLR.jpg','lib/supabase.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok&&new URL(e.request.url).origin===location.origin){const cp=res.clone();caches.open(C).then(c=>c.put(e.request,cp))}return res}).catch(()=>caches.match('index.html'))))});
