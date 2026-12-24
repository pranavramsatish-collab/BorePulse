// BorePulse offline cache (used only when self-hosted, e.g. on Vercel)
const C='borepulse-v31';
const FILES=['./','index.html','manifest.json','icons/icon.svg','icons/icon-192.png','icons/icon-512.png','lib/leaflet.js','lib/leaflet.css','lib/leaflet.markercluster.js','lib/MarkerCluster.css','lib/districts.json','lib/cgwb.json','lib/gwl.json','lib/qrcode.js','img/hero_TDM.jpg','img/hero_ALD.jpg','img/hero_SLR.jpg','img/farmer_field.jpg','img/farmer_seed.jpg','img/farm_pump.jpg','lib/supabase.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));self.skipWaiting()});
// 'bp-meta' holds the weekly reminder settings, so it is kept across updates
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!=='bp-meta').map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(e.request,cp))}return res}).catch(()=>caches.match('index.html'))))});

// Weekly reading reminder (Chrome on Android, when BorePulse is installed)
async function remindIfDue(){const c=await caches.open('bp-meta'),r=await c.match('bp-remind.json');if(!r)return;const R=await r.json();if(!R.on)return;
 const now=new Date(),d=new Date(now);const [h,m]=(R.at||'07:00').split(':').map(Number);d.setHours(h,m,0,0);d.setDate(d.getDate()-((d.getDay()-R.day+7)%7));if(d>now)d.setDate(d.getDate()-7);
 if((R.last||0)>=d.getTime())return;R.last=Date.now();await c.put('bp-remind.json',new Response(JSON.stringify(R),{headers:{'Content-Type':'application/json'}}));
 await self.registration.showNotification("Time for this week's reading",{body:"Measure your well and add this week's reading in BorePulse.",icon:'icons/icon-192.png',badge:'icons/icon-192.png',tag:'bp-remind',data:{url:'./#add'}})}
self.addEventListener('periodicsync',e=>{if(e.tag==='bp-remind')e.waitUntil(remindIfDue())});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=new URL(e.notification.data?.url||'./',self.registration.scope).href;
 e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(ws=>{for(const w of ws){if('focus' in w){w.navigate(url).catch(()=>{});return w.focus()}}return clients.openWindow(url)}))});
