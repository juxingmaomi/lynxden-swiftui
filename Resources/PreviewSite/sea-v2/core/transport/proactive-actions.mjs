export function proactiveEditSnapshot(raw,page){
 const entryId=raw.actions?.editAutonomousMessageId,entry=page.chat.autonomousEntries?.find(e=>e.action==='message'&&e.id===entryId);
 return raw.healthy&&!raw.busy&&entry?{chatId:page.chat.id,entryId,side:'assistant',candidateId:null,versionId:entry.selectedTextVersionId||entry.id,conversation:raw.resourceVersions.conversation}:null;
}
export function createProactiveEditPort(fetcher=fetch,onExpired=()=>{}){
 let head,active=false;const uncertain=new Map();
 const keys=['chatId','entryId','side','candidateId','versionId','conversation'];
 const matches=(a,b)=>keys.every(k=>a?.[k]===b?.[k]);
 const permits=target=>!!head&&!active&&!uncertain.size&&matches(target,head);
 async function checkReceipt({requestId}){
  const target=uncertain.get(requestId);if(!target)return {outcome:'unknown'};
  try{const response=await fetcher('/api/sea/outreach/receipts/'+encodeURIComponent(requestId),{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
   if(response.status===401)onExpired();if(!response.ok)return {outcome:'unknown'};
   const result=await response.json();if(result.requestId!==requestId||!result.versionId||!matches(result.target,target))return {outcome:'unknown'};
   uncertain.delete(requestId);if(matches(head,target))head=null;return {outcome:'confirmed',versionId:result.versionId};
  }catch{return {outcome:'unknown'};}
 }
 async function perform(command){
  const {requestId,target,kind,payload,expectedVersion}=command;
  if(active||uncertain.size)return {outcome:'unknown'};
  if(kind!=='edit-assistant'||!permits(target)||expectedVersion!==target.versionId||!requestId||!payload?.text?.trim())return {outcome:'rejected',reason:'主动消息、版本或编辑权限已变化，请重新读取。'};
  active=true;
  try{
   const response=await fetcher('/api/sea/outreach/'+encodeURIComponent(target.entryId),{method:'PATCH',credentials:'same-origin',mode:'same-origin',redirect:'error',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json','X-XK-Client':'2','If-Match':target.conversation,'X-Sea-Edit-Id':requestId,'X-Sea-Target':encodeURIComponent(JSON.stringify(target))},body:JSON.stringify({text:payload.text})});
   if(response.status===401)onExpired();
   if([400,401,403,409,413,428].includes(response.status))return {outcome:'rejected',reason:'主动消息已变化或进入归档，修改尚未保存，请重读核对。'};
   if(response.ok){const result=await response.json();if(result.requestId===requestId&&result.versionId&&matches(result.target,target)){head=null;return {outcome:'confirmed',versionId:result.versionId};}}
  }catch{}finally{active=false;}
  uncertain.set(requestId,{...target});return {outcome:'unknown'};
 }
 return {update:value=>{head=value;},permits,perform,checkReceipt};
}
