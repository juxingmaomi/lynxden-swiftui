import {createOperationStore} from '../chat/operation-store.mjs';

const cacheKey='visual-work-resources',unavailablePort={};
const outcomes=new Set(['confirmed','rejected','closed','unknown','pending']);
const identityFields=['sessionId','taskId','approvalId'];
const sessionKinds=new Set(['work-create-task','work-select-model','work-select-reasoning','work-rename-session','work-archive-session','work-background','work-upload','work-select-permission']);
const taskKinds=new Set(['work-submit','interjection','work-resume','work-stop','work-approval','work-rewrite-reply','work-select-reply']);
const textKinds=new Set(['work-submit','interjection','work-create-task']);
const targetKey=target=>JSON.stringify([target.sessionId??null,target.taskId??null]);
const draftKey=(sessionId,taskId)=>JSON.stringify([sessionId,taskId??null]);
const publicCommand=command=>{const {draftId,...target}=command.target;return structuredClone({...command,target});};
const publicResult=record=>structuredClone({...record.result,command:publicCommand(record.command),refreshRequired:!!record.refreshRequired});
const unknown=(command,reason)=>({outcome:'unknown',requestId:command.requestId,target:publicCommand(command).target,reason});

function receipt(command,result){
 if(!result||!outcomes.has(result.outcome)||result.requestId!==command.requestId||!result.target||
  identityFields.some(field=>result.target[field]!==command.target[field]))return unknown(command,'回执身份未匹配，先核对原请求');
 return result;
}

function validSnapshot(response){
 if(!response||response.version==null||!Array.isArray(response.value?.sessions)||!Array.isArray(response.value?.models))return false;
 const unique=items=>items.every(item=>typeof item?.id==='string'&&item.id.length)&&new Set(items.map(item=>item.id)).size===items.length;
 return unique(response.value.sessions)&&unique(response.value.models)&&response.value.sessions.every(session=>Array.isArray(session.tasks)&&unique(session.tasks));
}

// The caller owns this Map for one work window. It contains no persistent or shared chat state.
export function createWorkResource({port=unavailablePort,state=new Map(),onChange=()=>{}}={}){
 if(!port||typeof port!=='object')port=unavailablePort;
 let ports=state.get(cacheKey);if(!ports){ports=new WeakMap();state.set(cacheKey,ports);}
 let cache=ports.get(port);
 if(!cache){
  cache={status:'unread',value:null,version:null,capabilities:{},issue:null,readIssue:null,serial:0,drafts:new Map(),records:new Map(),instances:new Set(),listeners:new Set(),owner:null};
  cache.store=createOperationStore({
   async perform(command){try{return receipt(command,await port.perform(publicCommand(command)));}catch(error){return unknown(command,error.message);}},
   async checkReceipt({requestId}){const record=cache.records.get(requestId);return receipt(record.command,await port.check(publicCommand(record.command)));}
  });
  for(const command of port.recover?.()??[]){
   const record={command,pending:false,result:unknown(command,'上次提交尚未确认，请核对原请求')};
   cache.records.set(command.requestId,record);
  }
  for(const [key,entry]of port.restoreDrafts?.()??[])cache.drafts.set(key,entry);
  ports.set(port,cache);
 }
 let disposed=false,controller;
 const emit=()=>cache.listeners.forEach(listener=>listener());
 const listener=()=>{if(!disposed)onChange();};cache.listeners.add(listener);
 const session=id=>cache.value?.sessions.find(item=>item.id===id);
 const task=target=>session(target.sessionId)?.tasks.find(item=>item.id===target.taskId);
 const draftEntry=(sessionId,taskId)=>cache.drafts.get(draftKey(sessionId,taskId))??{text:'',revision:0};
 const publicRecord=record=>structuredClone({command:publicCommand(record.command),pending:record.pending,result:record.result,refreshRequired:!!record.refreshRequired,reviewed:!!record.reviewed,transferRequestId:record.transferRequestId??null});
 function snapshot(){return {status:cache.status,value:cache.value,version:cache.version,capabilities:cache.capabilities,issue:cache.issue,readIssue:cache.readIssue,draftIssue:cache.draftIssue,records:[...cache.records.values()].map(publicRecord)};}
 function pending(sessionId,taskId){return [...cache.records.values()].find(record=>targetKey(record.command.target)===targetKey({sessionId,taskId})&&(record.pending||['pending','unknown'].includes(record.result?.outcome)||record.refreshRequired));}
 function saveDraft(key,entry){cache.drafts.set(key,entry);cache.draftIssue=port.saveDraft?.(key,entry)===false?'工作草稿暂时只保留在这个页面，刷新前请先复制。':null;}
 function editDraft(sessionId,taskId,text){if(disposed)return;const previous=draftEntry(sessionId,taskId);saveDraft(draftKey(sessionId,taskId),{text,revision:previous.revision+1});}
 function draft(sessionId,taskId){return draftEntry(sessionId,taskId).text;}
 async function load({quiet=false}={}){
  if(disposed)return false;
  if(typeof port.read!=='function'){cache.status='unavailable';cache.issue='工作接口尚未接入';emit();return false;}
  let tokenUnchanged=false;
  controller?.abort();controller=new AbortController();const token=++cache.serial;
  if(!quiet){cache.status='loading';cache.issue=null;cache.readIssue=null;emit();}
  try{
   const response=await port.read('work',{signal:controller.signal});
   if(disposed||token!==cache.serial)return false;
   if(!validSnapshot(response))throw Error('工作读取结果缺少完整会话、模型或版本');
   if(quiet&&cache.status==='ready'&&cache.version===response.version&&
    JSON.stringify(cache.value)===JSON.stringify(response.value)&&JSON.stringify(cache.capabilities)===JSON.stringify(response.capabilities)){
    tokenUnchanged=true;return true;
   }
   cache.issue=null;cache.readIssue=null;cache.value=response.value;cache.version=response.version;cache.capabilities=response.capabilities??{};cache.status='ready';
   for(const record of cache.records.values())record.refreshRequired=false;
   return true;
  }catch(error){
   if(!disposed&&token===cache.serial){
    cache.status=error.message==='expired'?'expired':error.status===404?'unavailable':'failed';cache.issue=error.message;cache.readIssue=error.message;
    if([...cache.records.values()].some(record=>record.refreshRequired&&record.result?.outcome==='confirmed'))cache.issue='saved-refresh';
   }
   return false;
  }finally{if(!disposed&&token===cache.serial&&!tokenUnchanged)emit();}
 }
 function targetIssue(kind,target){
  if(kind==='work-create-session'||kind==='work-default-permission'){
   if(identityFields.some(field=>target[field]!=null))return '新会话不能绑定已有任务';
  }else if(sessionKinds.has(kind)){
   if(!session(target.sessionId)||target.taskId!=null||target.approvalId!=null)return '会话身份未匹配';
  }else if(taskKinds.has(kind)){
   if(!task(target))return '会话或任务身份未匹配';
   if(kind!=='work-approval'&&target.approvalId!=null)return '此操作不能绑定审批';
  }else return '工作操作尚未接入';
  return null;
 }
 function invalid(kind,target,payload){
  if(cache.status!=='ready'||typeof port.perform!=='function')return '工作接口未就绪';
  if(cache.capabilities[kind]!==true)return '当前工作接口未开放此操作';
  const issue=targetIssue(kind,target);if(issue)return issue;
  if(textKinds.has(kind)&&!payload.text?.trim())return '请先填写工作内容';
  if(['work-submit','work-create-task','work-select-model','work-create-session'].includes(kind)&&!cache.value.models.some(model=>model.id===payload.modelId))return '请先选择已提供的工作模型';
  if(kind==='work-select-reasoning'&&!cache.value.models.find(model=>model.id===session(target.sessionId).modelId)?.reasoningOptions?.some(option=>option.id===payload.reasoning))return '此模型未提供该推理档位';
  if(kind==='work-approval'){
   const approval=task(target).approvals?.find(item=>item.id===target.approvalId);
   if(!approval||approval.status!=='pending'||!approval.decisions?.includes(payload.decision))return '审批身份或允许的决定未匹配';
  }
  return null;
 }
 function can(kind,target={}){
  if(disposed||cache.status!=='ready'||typeof port.perform!=='function'||cache.capabilities[kind]!==true||pending(target.sessionId,target.taskId))return false;
  return targetIssue(kind,target)===null;
 }
 async function accept(record){
  if(record.result?.outcome==='confirmed'&&!record.confirmedApplied){
   record.confirmedApplied=true;
   const ownership=record.draftOwnership;
   if(ownership){const current=cache.drafts.get(ownership.key);if(current?.revision===ownership.revision&&current.text===ownership.text)saveDraft(ownership.key,{text:'',revision:current.revision+1});}
  }
  if(['confirmed','closed'].includes(record.result?.outcome))record.refreshRequired=true;
  emit();
  if(record.refreshRequired&&cache.owner)await cache.owner.load();
  return publicResult(record);
 }
 async function submitCommand({kind,target={},payload={}},ownership,origin){
  if(disposed)return {outcome:'rejected',reason:'工作窗已关闭'};
  const blocked=pending(target.sessionId,target.taskId);
  if(blocked)return {...publicResult(blocked),outcome:blocked.pending?'pending':blocked.result.outcome};
  const reason=invalid(kind,target,payload);if(reason)return {outcome:'rejected',reason};
  const command=structuredClone({scope:'work',kind,target,payload,expectedVersion:cache.version});
  command.target.draftId=JSON.stringify([command.target,cache.version]);
  const completion=cache.store.attempt(command,{newCommand:true}),record=cache.store.get(command);
  if(ownership)record.draftOwnership=ownership;
  else if(textKinds.has(kind)){
   const entry=draftEntry(target.sessionId,target.taskId);
   if(entry.text===payload.text)record.draftOwnership={key:draftKey(target.sessionId,target.taskId),revision:entry.revision,text:entry.text};
  }
  cache.records.set(record.command.requestId,record);
  if(origin)origin.transferRequestId=record.command.requestId;
  emit();await completion;return accept(record);
 }
 async function check(requestId){
  const record=cache.records.get(requestId);
  if(disposed||!record)return {outcome:'rejected',reason:'没有对应的工作请求'};
  if(record.pending||!['unknown','pending'].includes(record.result?.outcome))return {...publicResult(record),outcome:record.pending?'pending':record.result.outcome};
  if(typeof port.check!=='function')return {...unknown(record.command,'回执接口尚未接入'),command:publicCommand(record.command)};
  record.pending=true;emit();
  try{await cache.store.check(record);}catch(error){record.result=unknown(record.command,error.message);}
  finally{record.pending=false;}
  return accept(record);
 }
 function canTransfer(requestId){
  const record=cache.records.get(requestId),transfer=cache.records.get(record?.transferRequestId);
  return !disposed&&!!record&&!record.pending&&record.command.kind==='interjection'&&record.result?.outcome==='unknown'&&task(record.command.target)?.status==='ended'&&(!transfer||transfer.result?.outcome==='rejected');
 }
 function reviewTransfer(requestId){if(disposed||!canTransfer(requestId))return false;cache.records.get(requestId).reviewed=true;emit();return true;}
 async function transfer(requestId,{modelId}={}){
  const record=cache.records.get(requestId);
  if(disposed||!canTransfer(requestId)||!record.reviewed)return {outcome:'rejected',reason:'请先核对已结束的原任务和未确认的插话'};
  return submitCommand({kind:'work-create-task',target:{sessionId:record.command.target.sessionId},payload:{text:record.command.payload.text,modelId,sourceRequestId:requestId,sourceTaskId:record.command.target.taskId}},record.draftOwnership,record);
 }
 const api={snapshot,load,can,draft,editDraft,pending:(sessionId,taskId)=>{const record=pending(sessionId,taskId);return record?publicRecord(record):null;},submit:command=>submitCommand(command),check,canTransfer,reviewTransfer,transfer,
  dispose(){if(disposed)return;disposed=true;controller?.abort();cache.listeners.delete(listener);cache.instances.delete(api);if(cache.owner===api)cache.owner=[...cache.instances].at(-1)??null;}};
 cache.instances.add(api);cache.owner=api;return api;
}
