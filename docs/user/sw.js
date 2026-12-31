const CACHE="zion-user-app-v2";
const SHELL=["./","./index.html","./manifest.webmanifest","./icon.svg","../js/config.js"];
const PUSH_API="https://church-management-platform-api.zion-church-admin.workers.dev";

// Handle notification taps before loading Firebase Messaging so our deep link wins.
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 event.stopImmediatePropagation();
 const data=event.notification&&event.notification.data||{};
 const fcm=data.FCM_MSG||{};
 const fcmData=fcm.data||{};
 const target=data.link||data.targetUrl||fcmData.link||fcmData.targetUrl||fcm.fcmOptions?.link||"https://ziontechnyp.github.io/church-management-platform/user/";
 let url;
 try{url=new URL(target,self.location.origin);if(url.origin!==self.location.origin)url=new URL("https://ziontechnyp.github.io/church-management-platform/user/");}
 catch{url=new URL("https://ziontechnyp.github.io/church-management-platform/user/");}
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  const userRoot="/church-management-platform/user/";
  for(const client of windows){
   const clientUrl=new URL(client.url);
   if(clientUrl.origin===url.origin&&clientUrl.pathname.startsWith(userRoot)){
    try{await client.navigate(url.href);}catch{}
    return client.focus();
   }
  }
  return self.clients.openWindow(url.href);
 })());
});

// Firebase Messaging uses the same service worker as the installable Zion PWA.
importScripts("https://www.gstatic.com/firebasejs/13.0.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/13.0.0/firebase-messaging-compat.js");
let firebaseMessagingReady=false;
async function initFirebaseMessaging(){
 if(firebaseMessagingReady&&self.firebase?.apps?.length)return true;
 const response=await fetch(PUSH_API+"/api/public/push-config",{cache:"no-store"});
 const config=await response.json().catch(()=>({}));
 if(!response.ok||!config.clientConfigured)return false;
 if(!firebase.apps.length)firebase.initializeApp(config.firebase);
 const messaging=firebase.messaging();
 if(!self.__zionBackgroundMessageHandler){
  messaging.onBackgroundMessage(payload=>{
   if(payload.notification)return;
   const data=payload.data||{};
   const title=data.title||"Zion Church";
   const options={body:data.body||"",icon:"icon.svg",data:{link:data.link||"https://ziontechnyp.github.io/church-management-platform/user/"}};
   return self.registration.showNotification(title,options);
  });
  self.__zionBackgroundMessageHandler=true;
 }
 firebaseMessagingReady=true;
 return true;
}
self.addEventListener("install",event=>{
 event.waitUntil(Promise.all([
  caches.open(CACHE).then(cache=>cache.addAll(SHELL)),
  initFirebaseMessaging().catch(()=>false)
 ]).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener("message",event=>{
 if(event.data?.type==="ZION_INIT_FCM"){
  const port=event.ports&&event.ports[0];
  event.waitUntil(initFirebaseMessaging().then(ready=>{if(port)port.postMessage({ok:true,ready});}).catch(error=>{if(port)port.postMessage({ok:false,error:error.message});}));
 }
});
self.addEventListener("fetch",event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=="GET"||url.pathname.includes("/api/"))return;
 event.respondWith(fetch(event.request).then(response=>{
  if(response.ok&&url.origin===location.origin){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy))}
  return response;
 }).catch(()=>caches.match(event.request).then(hit=>hit||caches.match("./index.html"))));
});
