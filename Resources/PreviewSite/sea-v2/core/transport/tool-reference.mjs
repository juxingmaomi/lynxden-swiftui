// The original context endpoint keeps a selected historical tool by its turn/call ID.
export function createToolReferencePort({fetcher=fetch,current,onExpired=()=>{},signal}={}){
 let active=false;
 const permits=()=>!active&&!!current()&&!current().busy&&/^[a-f0-9]{64}$/.test(current().version);
 async function set({turnId,callId,keep,version}){
  if(!permits()||version!==current().version)throw Error('聊天已经变化，请重新打开工具记录。');
  active=true;
  try{
   const response=await fetcher('/api/context/tool-reference',{method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000),headers:{'Content-Type':'application/json','X-XK-Client':'2'},body:JSON.stringify({turnId,callId,keep,version})});
   if(response.status===401)onExpired();
   const value=await response.json();if(!response.ok)throw Error(value.error??'工具引用未能更新，请刷新工具记录核对。');
   if(value.kept!==keep)throw Error('工具引用结果尚未确认，请刷新工具记录核对。');
   return value;
  }finally{active=false;}
 }
 return {permits,set};
}
