const CACHE="zion-user-app-v3";
const SHELL=["./","./index.html","./manifest.webmanifest","./icon.svg","../js/config.js"];
const DEFAULT_USER_URL="https://ziontechnyp.github.io/church-management-platform/user/";
const USER_PATH="/church-management-platform/user/";

// FCM sends data-only payloads. This native push handler runs whenever the browser
// wakes this service worker, including when the app page is not open.
self.addEventListener("push",event=>{
 if(!event.data)return;
 event.waitUntil((async()=>{
  let payload={};
  try{payload=event.data.json()||{};}catch{try{payload={body:event.data.text()};}catch{}}
  const data=payload.data||payload;
  const title=data.title||payload.notification?.title||"Zion Church";
  const body=data.body||payload.notification?.body||"";
  const link=data.link||payload.fcmOptions?.link||DEFAULT_USER_URL;
  await self.registration.showNotification(title,{
   body,
   icon:"icon.svg",
   badge:"icon.svg",
   data:{link},
   tag:data.notification_id||("zion-"+Date.now()),
   renotify:false
  });
 })());
});

// Handle notification taps before any Firebase libraries so this custom route wins.
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 event.stopImmediatePropagation();
 const data=event.notification&&event.notification.data||{};
 let url;
 try{
  url=new URL(data.link||data.targetUrl||DEFAULT_USER_URL,self.location.origin);
  if(url.origin!==self.location.origin||!url.pathname.startsWith(USER_PATH))url=new URL(DEFAULT_USER_URL);
 }catch{url=new URL(DEFAULT_USER_URL);}
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  for(const client of windows){
   const clientUrl=new URL(client.url);
   if(clientUrl.origin===url.origin&&clientUrl.pathname.startsWith(USER_PATH)){
    try{await client.navigate(url.href);}catch{}
    return client.focus();
   }
  }
  return self.clients.openWindow(url.href);
 })());
});

self.addEventListener("install",event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=="GET"||url.pathname.includes("/api/"))return;
 event.respondWith(fetch(event.request).then(response=>{
  if(response.ok&&url.origin===location.origin){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
  return response;
 }).catch(()=>caches.match(event.request).then(hit=>hit||caches.match("./index.html"))));
});
