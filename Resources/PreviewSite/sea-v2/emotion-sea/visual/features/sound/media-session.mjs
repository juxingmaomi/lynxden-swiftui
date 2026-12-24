import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {strictFeaturePort,resourceMessage} from '../engawa/port.mjs';


// Shared only by the three media panels. It owns drafts, never audio or device resources.
export function createMediaSession(ctx,scope,idKey,onChange=()=>{}){
 const cache=ctx.state??new Map(),key='connected-'+scope;
 const state=cache.get(key)??{draft:null,base:null,baseVersion:null,baseTarget:null,held:null,notice:'',form:{}};cache.set(key,state);
 let disposed=false,working=false,reading=false,resource;
 const snapshot=()=>resource.snapshot(),dirty=()=>state.draft!==null&&JSON.stringify(state.draft)!==state.base;
 function sync(){
  const s=snapshot(),settings=s.value?.settings,id=s.value?.[idKey];
  if(s.status!=='ready'||!settings||!id||state.held)return;
  if(state.draft===null||!dirty()){state.draft=structuredClone(settings);state.base=JSON.stringify(settings);state.baseVersion=s.version;state.baseTarget=id;}
  else if(state.baseTarget===id&&state.base===JSON.stringify(settings))state.baseVersion=s.version;
 }
 function accepted(result){
  if(disposed||!state.held)return;
  const s=snapshot(),held=state.held;
  if(result.outcome==='confirmed'){
   if(s.status!=='ready'){state.notice='操作已确认，页面尚未读回；只重新读取。';return;}
   if(held.settings&&held.target[idKey]===s.value?.[idKey]){state.base=JSON.stringify(held.settings);state.baseVersion=s.version;state.baseTarget=held.target[idKey];}
   for(const clear of (held.clear?Array.isArray(held.clear)?held.clear:[held.clear]:[])){const object=clear.object??state.form;if(object[clear.key]===clear.value)object[clear.key]='';}
   state.notice=held.target[idKey]===s.value?.[idKey]?'操作已确认。':'原对象操作已确认，当前对象已变更，请核对设置。';state.held=null;
  }else if(['rejected','closed'].includes(result.outcome)){
   state.notice=result.reason||(result.outcome==='closed'?'原请求已封存，输入保留。':'操作未完成，输入保留，可重试。');state.held=null;
  }else state.notice='结果未知，原输入与请求保留；先核对原请求。';
 }
 function changed(){if(!resource||disposed)return;const s=snapshot();if(state.held&&s.result?.outcome==='confirmed'&&s.status==='loading')state.held.rereading=true;if(!working&&!reading&&state.held&&!s.pending&&s.result&&(s.result.outcome!=='confirmed'||state.held.rereading&&s.status==='ready'))accepted(s.result);sync();onChange();}
 resource=createFeatureResource({scope,port:strictFeaturePort(ctx.features),onChange:changed});
 const locked=()=>working||!!snapshot().pending||!!state.held||snapshot().issue==='saved-refresh';
 function can(kind){const s=snapshot();return !disposed&&s.status==='ready'&&!!s.value?.[idKey]&&s.capabilities[kind]===true&&!locked();}
 function canSave(kind){const s=snapshot();return can(kind)&&dirty()&&state.baseTarget===s.value[idKey]&&state.baseVersion===s.version;}
 async function load(){if(disposed||working||reading||snapshot().pending)return false;reading=true;state.notice='';try{const ok=await resource.load();if(!disposed&&ok&&state.held&&snapshot().result)accepted(snapshot().result);sync();return ok;}finally{reading=false;if(!disposed)onChange();}}
 async function submit(kind,payload,{target={},settings=null,clear=null}={}){
  if(!can(kind))return {outcome:'rejected',reason:'接口或操作权限尚未就绪'};
  const s=snapshot();state.held={kind,target:{[idKey]:s.value[idKey],...target},payload:structuredClone(payload),settings:settings?structuredClone(settings):null,clear};working=true;state.notice='正在处理…';onChange();
  try{const result=await resource.submit({kind,target:state.held.target,payload:state.held.payload});accepted(result);return result;}finally{working=false;if(!disposed){sync();onChange();}}
 }
 async function save(kind){if(!canSave(kind))return;const settings=structuredClone(state.draft);return submit(kind,{settings},{settings});}
 async function check(){if(disposed||working||!snapshot().pending||snapshot().working)return;working=true;onChange();try{const result=await resource.check();accepted(result);return result;}finally{working=false;if(!disposed){sync();onChange();}}}
 function rebase(){const s=snapshot();if(s.status!=='ready'||locked()||!s.value?.settings)return;state.base=JSON.stringify(s.value.settings);state.baseVersion=s.version;state.baseTarget=s.value[idKey];state.notice='已核对最新设置，保留本页修改。';onChange();}
 return {state,resource,snapshot,dirty,locked,can,canSave,load,submit,save,check,rebase,sync,
  message(){const s=snapshot();return resourceMessage(s)||state.notice||(s.status==='ready'&&!s.value?.[idKey]?'尚未读到操作对象。':'');},
  conflict(){const s=snapshot();return dirty()&&(state.baseVersion!==s.version||state.baseTarget!==s.value?.[idKey]);},
  dispose(){disposed=true;resource.dispose();}};
}
