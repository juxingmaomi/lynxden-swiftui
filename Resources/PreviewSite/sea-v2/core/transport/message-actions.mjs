import {visible} from '../reading.mjs';
import {createGenerationPort} from './generation-port.mjs';

// Message mutations share the accepted head and the original generation receipts.
export function messageActionSnapshot(raw,page){
 const turn=page.chat.turns.at(-1),selection=turn&&visible(turn);
 return raw.healthy&&!raw.busy&&turn?{chatId:page.chat.id,turnId:turn.id,
  conversation:raw.resourceVersions.conversation,generationVersion:raw.generationVersion,
  candidateId:selection.candidate?.id??null,userId:selection.user?.id,replyId:selection.reply?.id??null,
  regenerate:raw.actions?.regeneration?.allowed===true,deleteUser:!turn.phoneSessionId,
  deleteAssistant:['completed','failed'].includes(turn.status)&&(raw.actions?.regeneration?.allowed===true||/^\[上游错误\]\s*\S[^\r\n]*$/u.test(selection.reply?.text??'')),status:turn.status}:null;
}
export function createMessageActionPort(fetcher=fetch,onExpired=()=>{},{storage=sessionStorage,chatId}={}){
 let head,active=false;
 const key='sea:message-action:'+chatId,uncertain=new Map(),generation=createGenerationPort(fetcher,onExpired);
 const saved=JSON.parse(storage.getItem(key)||'null');
 if(saved?.command?.target?.chatId===chatId)uncertain.set(saved.command.requestId,saved);
 function persist(){const record=[...uncertain.values()][0];if(record)storage.setItem(key,JSON.stringify(record));else storage.removeItem(key);}
 function update(value){head=value;}
 function permits(kind,target){
  if(active||uncertain.size)return false;
  const s=head;
  if(!s||target.chatId!==s.chatId||target.turnId!==s.turnId||target.conversation!==s.conversation||
   target.candidateId!==s.candidateId||target.versionId!==(target.side==='user'?s.userId:s.replyId))return false;
  return kind==='delete-user'?s.regenerate&&s.deleteUser:kind==='delete-assistant'?s.deleteAssistant:
   ['regenerate','select-candidate'].includes(kind)&&s.regenerate;
 }
 async function call(path,command){
  const response=await fetcher(path,{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',
   signal:AbortSignal.timeout(command?30000:12000),...(command?{method:'POST',headers:{'Content-Type':'application/json','If-Match':command.target.conversation,'X-XK-Client':'2'},body:JSON.stringify(command)}:{})});
  if(response.status===401){onExpired();throw Error('expired');}
  if(!response.ok){
   if([400,403,409,413,428].includes(response.status))return {outcome:'rejected',reason:'消息、权限或版本已变化，请重新读取后核对。'};
   return {outcome:'unknown'};
  }
  return response.json();
 }
 async function checkReceipt({requestId}){
  const record=uncertain.get(requestId);if(!record)return {outcome:'unknown'};
  try{
   const result=record.generation?await generation.check({requestId,turnId:record.command.target.turnId}):await call('/api/sea/chat/actions/'+encodeURIComponent(requestId));
   if(!record.generation&&(result.requestId!==requestId||['chatId','turnId','side','candidateId','versionId','conversation'].some(k=>result.target?.[k]!==record.command.target[k])))return {outcome:'unknown'};
   if(['confirmed','reply-incomplete','rejected'].includes(result.outcome)){uncertain.delete(requestId);persist();}
   return result;
  }catch{return {outcome:'unknown'};}
 }
 async function perform(command){
  if(active||uncertain.size)return {outcome:'unknown'};
  if(!command.requestId||!permits(command.kind,command.target))return {outcome:'rejected',reason:'当前消息已变化，请重新读取。'};
  const record={command:structuredClone(command),generation:command.kind==='regenerate'};
  uncertain.set(command.requestId,record);
  try{persist();}catch{uncertain.delete(command.requestId);return {outcome:'rejected',reason:'无法保留操作编号，尚未提交。请检查浏览器存储。'};}
  active=true;
  try{
   if(record.generation){
    const result=await generation.send({path:'/api/turns/latest/reroll',body:{requestId:command.requestId,baseVersion:head.generationVersion}});
    if(result==='rejected'){uncertain.delete(command.requestId);persist();return {outcome:'rejected',reason:'本次重生成没有提交，请重新读取后核对。'};}
    return await checkReceipt(command);
   }
   const result=await call('/api/sea/chat/actions',command);
   if(result.outcome==='rejected'){uncertain.delete(command.requestId);persist();return result;}
   if(result.requestId!==command.requestId||['chatId','turnId','side','candidateId','versionId','conversation'].some(k=>result.target?.[k]!==command.target[k]))return {outcome:'unknown'};
   if(result.outcome==='confirmed'){uncertain.delete(command.requestId);persist();}
   return result;
  }catch{return {outcome:'unknown'};}finally{active=false;}
 }
 return {update,permits,perform,checkReceipt,pending:()=>[...uncertain.values()],stop:record=>generation.stop({requestId:record.command.requestId,turnId:record.command.target.turnId})};
}
