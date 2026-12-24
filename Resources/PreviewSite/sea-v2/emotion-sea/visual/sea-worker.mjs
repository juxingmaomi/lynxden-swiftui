import {pushDestination} from './shared/push-destination.mjs';
// Optional 2.0 scope only. No chat, login, model or private response cache.
self.addEventListener('install',()=>{});
self.addEventListener('message',event=>{if(event.data?.type==='activate-sea-update')void self.skipWaiting();});
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let payload;try{payload=event.data?.json();}catch{payload={body:event.data?.text()};}
 event.waitUntil(self.registration.showNotification(payload?.title??'小克',{body:payload?.body??'有一条新回复。',tag:payload?.tag??'sea-reply',data:{url:pushDestination(payload?.url,self.location.origin)}}));
});
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{const url=new URL(pushDestination(event.notification.data?.url,self.location.origin));const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});const current=clients.find(client=>{const open=new URL(client.url);return open.origin===url.origin&&open.pathname===url.pathname;});if(current){if(current.url!==url.href)await current.navigate(url.href);return current.focus();}return self.clients.openWindow(url.href);})());});
