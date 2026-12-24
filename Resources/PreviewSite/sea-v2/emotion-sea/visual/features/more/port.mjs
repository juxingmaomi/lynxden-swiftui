import {strictFeaturePort} from '../engawa/port.mjs';
const adapters=new WeakMap();
export function maintenanceFeaturePort(port){
 const strict=strictFeaturePort(port);if(!strict)return undefined;if(adapters.has(strict))return adapters.get(strict);
 const adapter={};if(strict.read)adapter.read=(...args)=>strict.read(...args);
 for(const method of ['perform','check'])if(strict[method])adapter[method]=async command=>{
  const receipt=await strict[method](command);
  if(command.kind==='service-restart-preview'&&receipt.outcome==='confirmed'&&(receipt.httpOk!==true||typeof receipt.bootId!=='string'||!receipt.bootId.trim()))return {outcome:'unknown',reason:'尚未核对 HTTP 可用与启动编号，只核对原重启请求'};
  return receipt;
 };
 adapters.set(strict,adapter);return adapter;
}
export function moreActionAllowed(snapshot,kind,intent=null){
 const v=snapshot.value??{};
 if(snapshot.status!=='ready'||!v.moreId||snapshot.capabilities[kind]!==true||snapshot.pending||snapshot.issue==='saved-refresh')return false;
 if(kind==='notifications-set')return v.notifications?.available===true&&typeof intent==='boolean';
 if(kind==='notifications-sync')return v.notifications?.available===true&&v.notifications.hasSubscription===true&&!!v.notifications.currentId;
 if(kind==='notifications-cleanup')return v.notifications?.cleanupStatus==='failed'&&v.notifications.cleanupIds?.length>0;
 if(kind==='install-preview')return v.install?.available===true&&v.install.standalone!==true&&v.install.status!=='installing';
 if(kind==='serein-sync-preview')return v.memory?.available===true&&v.memory.readStatus==='ready'&&v.memory.working!==true;
 if(kind==='serein-archive-preview')return v.memory?.available===true&&v.memory.archiveReady===true&&v.memory.working!==true;
 if(kind==='service-restart-preview')return v.service?.available===true&&!!v.service.id&&v.service.httpOk===true&&typeof v.service.bootId==='string'&&!!v.service.bootId.trim()&&v.service.working===false&&v.service.cooldownMs===0;
 if(kind==='chat-backup-preview')return v.backup?.available===true;
 return false;
}
