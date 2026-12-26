// BorePulse offline copy (used only when self-hosted, e.g. on Vercel).
// Bump V here AND in index.html (const V) for every release.
const V='35',C='borepulse-v'+V;
const FILES=['index.html','manifest.json','icons/icon.svg','icons/icon-192.png','icons/icon-512.png','lib/leaflet.js','lib/leaflet.css','lib/leaflet.markercluster.js','lib/MarkerCluster.css','lib/districts.json?v='+V,'lib/cgwb.json?v='+V,'lib/gwl.json?v='+V,'lib/places.json?v='+V,'lib/qrcode.js','img/hero_TDM.jpg','img/hero_ALD.jpg','img/hero_SLR.jpg','img/farmer_field.jpg','img/farmer_seed.jpg','img/farm_pump.jpg','img/ground.jpg','img/well.webp','img/well_dry.webp','img/pump.webp','img/pipe.webp','img/bore.jpg','fonts/manrope.woff2','fonts/tamil.woff2','lib/supabase.js'];
const WAIT=4000; // how long a slow connection may take before the saved page is shown

self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))));self.skipWaiting()});
// 'bp-meta' holds the weekly reminder settings, so it is kept across updates
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
 const old=(await caches.keys()).filter(k=>k!==C&&k!=='bp-meta');await Promise.all(old.map(k=>caches.delete(k)));await self.clients.claim();
 // Version 31 and earlier showed their saved copy first, so a page they opened is out of date: reload it once.
 if(old.some(k=>/^borepulse-v(\d+)$/.test(k)&&+k.slice(11)<=31))for(const w of await self.clients.matchAll({type:'window'})){const u=new URL(w.url);u.search='';if(w.navigate)w.navigate(u.href).catch(()=>{})}
})())});
self.addEventListener('message',e=>{if(e.data==='ver'&&e.source)e.source.postMessage({ver:V})});

// The page itself: newest version from the internet, saved copy only when offline or very slow.
async function page(e){const c=await caches.open(C),saved=await c.match('index.html');
 const net=fetch('./',{cache:'no-cache'}).then(async r=>{if(!r.ok||r.redirected)throw new Error('no page');await c.put('index.html',r.clone()).catch(()=>{});return r});
 e.waitUntil(net.then(()=>{},()=>{}));
 if(!saved)return net.catch(()=>fetch(e.request));
 return Promise.race([net.catch(()=>saved),new Promise(ok=>setTimeout(()=>ok(saved),WAIT))])}
// Everything else (map, pictures, data): saved copy first, it is replaced with each new version.
async function asset(e){const c=await caches.open(C),hit=await c.match(e.request);if(hit)return hit;
 try{const r=await fetch(e.request);if(r.status===200)e.waitUntil(c.put(e.request,r.clone()).catch(()=>{}));return r}
 catch(x){const h=await c.match(e.request,{ignoreSearch:true});if(h)return h;throw x}}
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),root=new URL(self.registration.scope).pathname;
 if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
 if(u.pathname===root||u.pathname===root+'index.html')e.respondWith(page(e));else if(e.request.mode!=='navigate')e.respondWith(asset(e))});

// Weekly reading reminder (Chrome on Android, when BorePulse is installed)
async function remindIfDue(){const c=await caches.open('bp-meta'),r=await c.match('bp-remind.json');if(!r)return;const R=await r.json();if(!R.on)return;
 const now=new Date(),d=new Date(now);const [h,m]=(R.at||'07:00').split(':').map(Number);d.setHours(h,m,0,0);d.setDate(d.getDate()-((d.getDay()-R.day+7)%7));if(d>now)d.setDate(d.getDate()-7);
 if((R.last||0)>=d.getTime())return;R.last=Date.now();await c.put('bp-remind.json',new Response(JSON.stringify(R),{headers:{'Content-Type':'application/json'}}));
 await self.registration.showNotification("Time for this week's reading",{body:"Measure your well and add this week's reading in BorePulse.",icon:'icons/icon-192.png',badge:'icons/icon-192.png',tag:'bp-remind',data:{url:'./#add'}})}
self.addEventListener('periodicsync',e=>{if(e.tag==='bp-remind')e.waitUntil(remindIfDue())});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=new URL(e.notification.data?.url||'./',self.registration.scope).href;
 e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(ws=>{for(const w of ws){if('focus' in w){w.navigate(url).catch(()=>{});return w.focus()}}return clients.openWindow(url)}))});
