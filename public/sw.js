self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>new Response('<meta name="viewport" content="width=device-width"><body style="background:#10283f;color:white;font:18px system-ui;padding:10%"><h1>DarkChat</h1>Internetga ulaning. <a style="color:skyblue" href="/">Qayta urinish</a>',{headers:{'Content-Type':'text/html; charset=UTF-8'}})));
});
