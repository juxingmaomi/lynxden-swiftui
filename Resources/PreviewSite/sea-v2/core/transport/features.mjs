import {sameTarget,requiresJobId} from '../feature-identity.mjs';
import {voiceInput} from './voice.mjs';
import {fullRestoreTransport} from './full-restore.mjs';
import {illustrationReads} from './illustration.mjs';
const extra=new Set(['engawa','co-reading','theater','illustration','night-ferry','sound','music','call','devices','requests','storage','backup','restore','diagnostics','licenses','more']);
const scopes=new Set([...extra,'notes','favorites','attachments','chat-files','appearance','connection','worldbook','usage','prompt','cleanup','memory','summary','photos','thought','wake','presence','watch','body','scene','memory-aux','calendar','now']);
export function createFeatures({fetcher=fetch,notify=()=>{},onExpired,chatId,voiceEnabled=false,connectionEnabled=false,storage=sessionStorage}){
 const fullRestore=fullRestoreTransport({fetcher,storage});
 const base='/api/sea/features/';
 const key=scope=>'sea:feature:'+chatId+':'+scope;
 function encode(file,limit=5){
  if(!file||file.size>limit*1024*1024)throw Error('文件过大');
  return new Promise((ok,fail)=>{
   const r=new FileReader();r.onload=()=>ok(r.result);r.onabort=r.onerror=()=>fail(r.error);r.readAsDataURL(file);
  });
 }
 async function request(path,{signal,body}={}){
  const res=await fetcher(base+path,{signal:signal??AbortSignal.timeout(30000),credentials:'same-origin',redirect:'error',mode:'same-origin',cache:'no-store',
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(res.status===401){onExpired();throw Object.assign(Error('expired'),{status:401});}
  if(!res.ok){const detail=await res.json().catch(()=>({}));throw Object.assign(Error(detail.error??'功能请求失败'),{status:res.status,code:detail.code});}
  return res.json();
 }
 function matched(c,r){
  if(r.requestId!==c.requestId)return false;
  if(!extra.has(c.scope))return true;
  if(r.scope!==c.scope||r.expectedVersion!==c.expectedVersion||!sameTarget(c.target,r.target))return false;
  if(r.outcome!=='confirmed')return true;
  if(requiresJobId.has(c.kind)||c.kind==='backup-create-intent')return !!r.jobId?.trim();
  if(c.kind==='engawa-upload')return !!r.imageId?.trim();
  if(c.kind==='service-restart-preview')return r.httpOk===true&&!!r.bootId?.trim();
  if(c.kind==='restore-intent')return r.restored===true;
  if(c.kind==='diagnostics-send')return Array.isArray(r.acknowledgedIds)&&new Set(r.acknowledgedIds).size===r.acknowledgedIds.length&&r.acknowledgedIds.every(id=>c.payload.ids.includes(id));
  return true;
 }
 async function check(command){
  const {scope,requestId}=command;
  if(scope==='restore'&&(command.payload?.backupFormat==='xkb'||fullRestore.recover()?.requestId===requestId))return fullRestore.check(command);
  if(!scopes.has(scope))throw Error('尚未接入');
  const result=await request(scope+'/'+encodeURIComponent(requestId),{body:{reconcile:true,...(extra.has(scope)?{target:command.target,expectedVersion:command.expectedVersion}:{})}});
  if((command.target&&!matched(command,result))||result.requestId!==requestId||!['confirmed','closed','review'].includes(result.outcome))return {outcome:'unknown'};
  if(result.outcome!=='confirmed'){
   result.reason='内容已变化，请重新读取。';
   result.outcome='closed';
  }
  if(storage.getItem(key(scope))===requestId){storage.removeItem(key(scope));storage.removeItem(key(scope)+':command');}
  return result;
 }
 function recover(scope){const value=storage.getItem(key(scope)+':command');return value?JSON.parse(value):null;}
 return {check,recover,fullRestore,images:illustrationReads(fetcher,onExpired),supports:id=>extra.has(id.split(':')[0]),voice:voiceEnabled?voiceInput(fetcher,onExpired):undefined,
  async musicLyrics(track){const res=await fetcher('/api/sound/music/lyrics',{method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(track),signal:AbortSignal.timeout(30000)});if(res.status===401){onExpired();throw Error('expired');}if(!res.ok)throw Error('歌词读取失败');return res.json();},
  async musicPrompt(){const res=await fetcher('/sound-music-prompt',{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});if(res.status===401){onExpired();throw Error('expired');}if(!res.ok)throw Error('点歌提示词读取失败');return res.text();},
  async wakePrompts(mode){const res=await fetcher('/api/autonomy/prompts?'+new URLSearchParams({mode}),{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});if(res.status===401){onExpired();throw Error('expired');}if(!res.ok)throw Error('唤醒提示词读取失败');return res.json();},
  async worldbookTry(text,{signal}={}){const res=await fetcher('/api/worldbook/try',{method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({text}),signal:signal??AbortSignal.timeout(30000)});if(res.status===401){onExpired();throw Object.assign(Error('expired'),{status:401});}if(!res.ok){const detail=await res.json().catch(()=>({}));throw Error(detail.error??'世界书试句失败');}return res.json();},
  material:(body,signal)=>request('thought/material',{body,signal}),
  chunk:body=>request('co-reading/preview',{body}),
  failure:id=>request('wake/failure',{body:{id}}),
  async preview(query,{signal}={}){
   if(query.scope==='restore'){
    if(/\.(?:xkb|xkbackup|backup)$/i.test(query.file.name))return fullRestore.preview(query,{signal});
    const {file,...body}=query;
    return request('restore/preview',{body:{...body,dataUrl:await encode(file,128)},signal});
   }
   return request('memory/preview',{body:query,signal});
  },
  async catalog(query,{signal}={}){
   if(query.scope==='memory')return request('memory/catalog',{body:query,signal});
   if(query.scope==='memory-aux')return request('memory-aux/catalog',{body:query,signal});
   if(query.scope==='connection'&&connectionEnabled)return request('connection/catalog',{body:query,signal});
   if(query.scope!=='usage')throw Error('目录未接入');
   return request('usage/catalog?version='+encodeURIComponent(query.routeVersion),{signal});
  },
  async read(scope,{signal,...query}={}){
   if(!scopes.has(scope)||scope==='connection'&&!connectionEnabled)throw Object.assign(Error('尚未接入'),{status:404});
   const requestId=storage.getItem(key(scope));
   if(requestId&&(await check(recover(scope)??{scope,requestId})).outcome==='unknown')throw Error('上次操作待核对');
   const search=new URLSearchParams(Object.entries(query).filter(([,value])=>value!==undefined&&value!==null));
   return request(scope+(search.size?'?'+search:''),{signal});
  },
  async perform(command){
   if(command.scope==='restore'&&command.payload.backupFormat==='xkb')return fullRestore.perform(command);
   const {scope,requestId,target,expectedVersion}=command;
   if(scope==='chat-files')command={...command,target:{...target,chatId}};
   const identity=extra.has(scope)?{scope,requestId,target,expectedVersion}:{};
   if(!scopes.has(scope)||scope==='connection'&&!connectionEnabled||storage.getItem(key(scope)))return {...identity,outcome:'rejected',reason:'请先重新读取'};
   if(scope==='illustration'&&command.kind==='illustration-vibe-import'){
    const file=command.payload.file;
    if(!file||file.size>20*1024*1024)return {...identity,outcome:'rejected',reason:'参考文件上限为 20 MB。'};
    let payload;
    try{
     if(/\.naiv4vibe$/i.test(file.name))payload={format:'naiv4vibe',text:await file.text()};
     else if(/^image\/(png|jpeg|webp)$/.test(file.type))payload={format:'image',name:file.name,image:await encode(file,20)};
     else return {...identity,outcome:'rejected',reason:'请选择 PNG、JPG、WebP 或 .naiv4vibe 文件。'};
    }catch{return {...identity,outcome:'rejected',reason:'参考文件读取失败，所选文件已保留。'};}
    if(storage.getItem(key(scope)))return {...identity,outcome:'rejected',reason:'请先重新读取'};
    command={...command,payload};
   }
   if(command.payload.file){
    const file=command.payload.file;
    const limit=scope==='co-reading'?(command.payload.kind==='book'?24:8):['chat-files','sound'].includes(scope)?16:scope==='restore'?128:5;
    if(['attachments','engawa'].includes(scope)&&!/^image\/(png|jpeg|webp|gif)$/.test(file.type))return {...identity,outcome:'rejected',reason:'请选择支持的图片格式'};
    let dataUrl;
    try{dataUrl=await encode(file,limit);}catch{return {...identity,outcome:'rejected',reason:'无法读取文件，请确认格式和大小（上限 '+limit+' MB）。'};}
    if(storage.getItem(key(scope)))return {...identity,outcome:'rejected',reason:'请先重新读取'};
    const {file:_,...metadata}=command.payload;
    command={...command,payload:['attachments','chat-files'].includes(scope)?{name:file.name,dataUrl}:{...metadata,dataUrl}};
   }
   // Receipt recovery needs identity, never the submitted settings, secrets or file bytes.
   const recoveryPayload={...(command.kind==='diagnostics-send'?{ids:command.payload.ids}:{}),...(scope==='restore'?{backupFormat:command.payload.backupFormat}:{})};
   storage.setItem(key(scope)+':command',JSON.stringify({...command,payload:recoveryPayload}));
   storage.setItem(key(scope),requestId);
   try{
    const result=await request(scope,{body:command});
    if(!matched(command,result)||!['confirmed','rejected','closed'].includes(result.outcome))return {outcome:'unknown'};
    storage.removeItem(key(scope));storage.removeItem(key(scope)+':command');return result;
   }catch(e){
    if(![400,401,403,404,409,413,422,423,428].includes(e.status)&&e.code!=='unavailable')return {...identity,outcome:'unknown',reason:'操作结果未确认。'};
    storage.removeItem(key(scope));storage.removeItem(key(scope)+':command');return {...identity,outcome:'rejected',retired:true,status:e.status,code:e.code,reason:e.message==='功能请求失败'?(e.status===409?'内容已变化，请重新读取。':'操作失败，请重试。'):e.message};
   }
  }
 };
}
