const endpointId=async endpoint=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(endpoint))),x=>x.toString(16).padStart(2,'0')).join('');
const vapid=key=>Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=')),c=>c.charCodeAt(0));
// Browser permissions and installation only run after an explicit button action.
// Reading this port never registers a worker or creates a push subscription.
export function browserMaintenance(features,{workerUrl='/sea-v2/sea-worker.mjs',workerScope='/sea-v2/',fetcher=fetch,storage=sessionStorage,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),now=Date.now,reload=()=>location.reload()}={}){
 let installEvent,installState='idle';const listeners=new AbortController();
 const key='sea:browser-maintenance';let cleanup=null,storageStatus='ready';
 try{cleanup=JSON.parse(storage.getItem(key)||'null');}catch{storageStatus='failed';}
 const restartKey=key+':restart';let restartRecord=null,restarted=false,moreId;
 try{const saved=JSON.parse(storage.getItem(restartKey)||'null');if(saved?.scope==='more'&&saved.kind==='service-restart-preview'&&saved.requestId&&saved.target?.bootId)restartRecord=saved;}catch{storageStatus='failed';}
 function retainRestart(command){restartRecord=command;try{if(command)storage.setItem(restartKey,JSON.stringify(command));else storage.removeItem(restartKey);}catch{storageStatus='failed';}}
 function retainCleanup(value){cleanup=value;try{if(value)storage.setItem(key,JSON.stringify(value));else storage.removeItem(key);}catch{storageStatus='failed';}}
 addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event;installState='ready';},{signal:listeners.signal});
 addEventListener('appinstalled',()=>{installState='installed';installEvent=null;},{signal:listeners.signal});
 async function push(path,body){
  const response=await fetcher('/api/push/'+path,{method:body?'POST':'GET',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(!response.ok)throw Object.assign(Error(response.status===401?'登录已过期，请重新登录。':'通知操作未确认。'),{status:response.status});return response.json();
 }
 async function local(){
  const supported=isSecureContext&&'Notification'in globalThis&&'PushManager'in globalThis&&!!navigator.serviceWorker;
  const registration=supported?await navigator.serviceWorker.getRegistration(workerScope):null,subscription=await registration?.pushManager.getSubscription();
  return {registration,subscription,supported,id:subscription?await endpointId(subscription.endpoint):null};
 }
 function receipt(command,fields={}){return {outcome:'confirmed',scope:'more',requestId:command.requestId,target:command.target,expectedVersion:command.expectedVersion,...fields};}
 async function restartProbe(body){
  const response=await fetcher('/api/system/restart',{method:body?'POST':'GET',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json','x-xk-client':'2',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const value=await response.json();if(!response.ok)throw Object.assign(Error(value.error||(response.status===401?'登录已过期，请重新登录。':'暂时读不到服务状态。')),{status:response.status});return value;
 }
 const sameRestart=command=>restartRecord?.requestId===command.requestId&&restartRecord.expectedVersion===command.expectedVersion&&sameTarget(restartRecord.target,command.target);
 function restartResult(command,status){
  if(typeof status.bootId!=='string'||!status.bootId.trim()||status.bootId===command.target.bootId||status.restarting===true)return {...receipt(command),outcome:'unknown',reason:'原重启请求尚未确认，只核对服务，不再次重启。'};
  if(sameRestart(command))retainRestart(null);restarted=true;return receipt(command,{httpOk:true,bootId:status.bootId});
 }
 async function checkRestart(command){
  if(!sameRestart(command))return {...receipt(command),outcome:'unknown',reason:'没有匹配的原重启请求，请重新读取服务状态。'};
  try{return restartResult(command,await restartProbe());}catch(error){return {...receipt(command),outcome:'unknown',reason:error.message};}
 }
 async function restart(command){
  if(restartRecord)return sameRestart(command)?checkRestart(command):{...receipt(command),outcome:'rejected',reason:'上次重启结果待核对，请先核对原请求。'};
  let submitted=false;
  try{
   const status=await restartProbe();if(command.target.moreId!==moreId||command.target.serviceId!=='chat'||command.target.bootId!==status.bootId)return {...receipt(command),outcome:'rejected',reason:'服务或启动编号已变化，请重新读取。'};
   if(!status.available||status.working||status.restarting)return {...receipt(command),outcome:'rejected',reason:restartReason(status)};
   retainRestart(structuredClone(command));submitted=true;const accepted=await restartProbe({});
   if(accepted.bootId!==command.target.bootId)return {...receipt(command),outcome:'unknown',reason:'启动编号尚未核对，只核对原重启请求。'};
   const deadline=now()+90_000;while(now()<deadline){await wait(2000);const result=await checkRestart(command);if(result.outcome==='confirmed')return result;}
   return {...receipt(command),outcome:'unknown',reason:'一分半钟还没恢复，请核对原重启请求或打开故障记录。'};
  }catch(error){if(!submitted||[400,401,403,404,405,409].includes(error.status)){if(sameRestart(command))retainRestart(null);return {...receipt(command),outcome:'rejected',reason:error.message};}return {...receipt(command),outcome:'unknown',reason:error.message};}
 }
 function restartReason(status){return status.working?'小克正在回复、后台唤醒、工作或通话中，结束后再重启。':status.restarting?'服务正在重启，请核对原请求。':status.reason==='cooldown'?`距离上次重启不到 10 分钟，请 ${status.waitMinutes} 分钟后再试。`:!status.available?'当前服务不是由服务管理器启动的，无法从这里重启。':'';}
 return {...features,
  async read(scope,options){if(scope!=='more')return features.read(scope,options);const browser=await local(),result=await features.read(scope,{...options,subscriptionId:browser.id});if(!result.value)return result;
   const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;moreId=result.value.moreId;let service;
   try{const status=await restartProbe();if(restartRecord)restartResult(restartRecord,status);service={id:'chat',available:status.available===true,httpOk:typeof status.bootId==='string'&&!!status.bootId.trim(),bootId:status.bootId,working:status.working===true||status.restarting===true,cooldownMs:status.reason==='cooldown'?status.waitMinutes*60000:status.available?0:null,status:restarted?'已重启，聊天服务已恢复。':'聊天服务已响应',reason:restartReason(status),restartRequest:restartRecord,restarted};}
   catch(error){service={id:'chat',available:false,httpOk:false,status:'暂时读不到服务状态。',reason:error.message,restartRequest:restartRecord};}
   return {...result,capabilities:{...result.capabilities,'service-restart-preview':service.httpOk===true&&!restartRecord},value:{...result.value,service,notifications:{...result.value.notifications,available:result.value.notifications?.available===true&&browser.supported,hasSubscription:!!browser.subscription,currentId:browser.id,preference:!cleanup&&!!browser.subscription,permission:globalThis.Notification?.permission??'unavailable',cleanupStatus:cleanup?'failed':'complete',cleanupIds:cleanup?[cleanup.id]:[],storageStatus},install:{...result.value.install,available:!!installEvent,standalone,status:installState,instructions:standalone?'已在桌面窗口打开。':'手机 Safari：分享 → 添加到主屏幕。电脑：浏览器菜单 → 安装此页面。'}}};
  },
  async perform(command){
   if(command.scope==='more'&&command.kind==='service-restart-preview')return restart(command);
   if(command.scope!=='more'||!['notifications-set','notifications-sync','notifications-cleanup','install-preview'].includes(command.kind))return features.perform(command);
   let submitted=false;
   const perform=async value=>{submitted=true;return features.perform(value);};
   try{
    if(command.kind==='install-preview'){
     if(!installEvent)throw Error('当前浏览器没有可用安装入口。');installState='installing';await installEvent.prompt();const choice=await installEvent.userChoice;installState=choice.outcome==='accepted'?'installing':'idle';installEvent=null;return choice.outcome==='accepted'?receipt(command,{installation:choice.outcome}):{outcome:'rejected',reason:'已取消安装。'};
    }
    const browser=await local();if(!browser.supported)throw Error('当前环境不支持回复通知。');
    if(command.kind==='notifications-set'){
     if(command.payload.intent!==true||typeof command.payload.preference!=='boolean')throw Error('请先明确选择通知意愿。');
     if(command.payload.preference){
      const config=await push('config');if(!config.available||!config.publicKey)throw Error('通知服务尚未准备好。');
      const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('通知许可没有开启。');
      const registration=browser.registration??await navigator.serviceWorker.register(workerUrl,{scope:workerScope,type:'module'}),subscription=await registration.pushManager.getSubscription()??await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:vapid(config.publicKey)});
      return await perform({...command,payload:{...command.payload,subscription:subscription.toJSON()}});
     }
     const result=await perform(command);if(result.outcome==='confirmed'&&browser.subscription){retainCleanup({id:browser.id});try{if(await browser.subscription.unsubscribe()!==true)throw Error('旧订阅尚未清理。');retainCleanup(null);}catch{}}return result;
    }
    if(command.kind==='notifications-sync'){
     if(!browser.subscription||browser.id!==command.target.subscriptionId)throw Error('原通知订阅已变化，请重新读取。');
     return await perform({...command,payload:{...command.payload,subscription:browser.subscription.toJSON()}});
    }
    if(!cleanup||!command.payload.ids?.includes(cleanup.id))throw Error('没有需要清理的原订阅。');const result=await perform(command);if(result.outcome==='confirmed'){try{if(browser.id===cleanup.id&&browser.subscription&&await browser.subscription.unsubscribe()!==true)throw Error('旧订阅尚未清理。');retainCleanup(null);}catch{}}return result;
   }catch(error){return {outcome:submitted?'unknown':'rejected',reason:error.message};}
  },
  check:command=>command.scope==='more'&&command.kind==='service-restart-preview'?checkRestart(command):features.check(command),
  restartReload:reload,
  dispose(){listeners.abort();}
 };
}
import {sameTarget} from '../engawa/port.mjs';
