const C='forma-v1.5.17',API='forma-api',OFF=['/api/workouts','/api/exercises','/api/settings','/api/me','/api/progress','/api/notices'],SHELL=['/','/app.js','/style.css','/manifest.webmanifest','/icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&k!==API).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!SHELL.includes(u.pathname))return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)))}return r}).catch(()=>caches.match(e.request)))});

self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!OFF.includes(u.pathname))return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(API).then(c=>c.put(e.request,k)))}return r}).catch(()=>caches.match(e.request).then(m=>m||new Response('{"error":"Offline"}',{status:503,headers:{'content-type':'application/json'}}))))});
self.addEventListener('message',e=>{if(e.data==='clear')e.waitUntil(caches.delete(API))});

self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}e.waitUntil(self.registration.showNotification(String(d.t||'Forma').slice(0,60),{body:String(d.b||'').slice(0,160),icon:'/icon-192.png',badge:'/icon-192.png',data:{u:'/'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(l=>l[0]?l[0].focus():clients.openWindow('/')))});
