import {createOperationStore} from '../chat/operation-store.mjs';

// A port is supplied by the host. No HTTP routes or persistent data are inferred here.
const ports=new WeakMap();
export function createFeatureResource({scope,port,onChange=()=>{}}){
 if(!port||typeof port!=='object')port=unavailablePort;
 let scopes=ports.get(port);if(!scopes){scopes=new Map();ports.set(port,scopes);}
 let state=scopes.get(scope);
 if(!state){
  state={status:'unread',value:null,version:null,capabilities:{},pending:null,result:null,issue:null,listeners:new Set(),serial:0};
  state.store=createOperationStore({
   async perform(command){try{return await port.perform(publicCommand(command));}catch(error){return {outcome:'unknown',reason:error.message};}},
   async checkReceipt({requestId}){const record=[...state.store.records.values()].find(r=>r.command.requestId===requestId);return port.check(publicCommand(record.command));}
  });scopes.set(scope,state);
 }
 let disposed=false,controller;
 const listener=()=>{if(!disposed)onChange();};state.listeners.add(listener);
 const emit=()=>state.listeners.forEach(fn=>fn());
 const snapshot=()=>({status:state.status,value:state.value,version:state.version,capabilities:state.capabilities,pending:state.pending?publicCommand(state.pending.command):null,working:!!state.pending?.pending,result:state.result,issue:state.issue});
 async function load(){
  if(disposed||state.pending)return false;
  if(typeof port.read!=='function'){state.status='unavailable';emit();return false;}
  controller?.abort();controller=new AbortController();const token=++state.serial;
  state.status='loading';state.issue=null;emit();
  try{
   const response=await port.read(scope,{signal:controller.signal});
   if(disposed||token!==state.serial)return false;
   if(!response||!Object.hasOwn(response,'value')||response.version==null)throw Error('读取结果缺少 value 或 version');
   state.value=response.value;state.version=response.version;state.capabilities=response.capabilities??{};state.status='ready';return true;
  }catch(error){
   if(!disposed&&token===state.serial){state.status=error.message==='expired'?'expired':error.status===404?'unavailable':'failed';state.issue=error.status===403?'denied':error.message;}
   return false;
  }finally{if(!disposed&&token===state.serial)emit();}
 }
 async function accept(record){
  state.result=['confirmed','rejected','closed','unknown','pending'].includes(record.result?.outcome)?record.result:{outcome:record.pending?'pending':'unknown',reason:'回执尚未确认'};
  record.result=state.result;
  state.pending=record.pending||['unknown','pending'].includes(state.result.outcome)?record:null;
  emit();
  if(state.result.outcome==='closed'){await load();}
  if(state.result.outcome==='confirmed'){
   if(Object.hasOwn(state.result,'value')){state.value=state.result.value;state.version=state.result.version??state.version;}
   if(!await load()&&!disposed){state.status='failed';state.issue='saved-refresh';emit();}
  }
  return {...state.result,command:publicCommand(record.command)};
 }
 async function submit({kind,target={},payload={}}){
  if(disposed)return {outcome:'rejected',reason:'面板已关闭'};
  if(state.pending)return {...(state.pending.result??{outcome:'pending'}),command:publicCommand(state.pending.command)};
  if(state.status!=='ready'||typeof port.perform!=='function')return {outcome:'rejected',reason:'接口未就绪'};
  const command=structuredClone({scope,kind,target,payload,expectedVersion:state.version});
  // Use the existing operation store, with a scope/version identity for feature targets.
  command.target.draftId=JSON.stringify([scope,target,state.version]);
  const work=state.store.attempt(command,{newCommand:true});
  state.pending=state.store.get(command);emit();
  const record=await work;
  if(kind==='presence-token'&&record.result?.oneTimeToken){
   const {oneTimeToken,...receipt}=record.result;
   record.result=receipt;
   return {...await accept(record),oneTimeToken};
  }
  return accept(record);
 }
 async function check(){
  const record=state.pending;if(disposed||!record)return {outcome:'rejected',reason:'没有待核对操作'};
  if(record.pending)return {outcome:'pending',command:publicCommand(record.command)};
  if(typeof port.check!=='function')return {outcome:'unknown',reason:'回执接口尚未接入',command:publicCommand(record.command)};
  record.pending=true;emit();
  try{await state.store.check(record);}catch(error){record.result={outcome:'unknown',reason:error.message};}
  finally{record.pending=false;}
  return accept(record);
 }
 return {snapshot,load,submit,check,dispose(){disposed=true;controller?.abort();state.listeners.delete(listener);}};
}
function publicCommand(command){const {draftId,...target}=command.target;return {...command,target};}
const unavailablePort={};
