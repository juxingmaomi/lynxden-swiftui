// Read the original archive only after the user asks to locate a saved reply.
export function historicalReplies({fetcher=fetch,onExpired=()=>{},signal}={}){
 async function page({before=null,limit=100}={}){
   const query=new URLSearchParams({limit:String(limit)});if(before!==null)query.set('before',String(before));
   const response=await fetcher('/api/history?'+query,{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
   if(response.status===401){onExpired();throw Error('登录已过期。');}
   if(!response.ok)throw Error('历史原文暂时无法读取。');
   const value=await response.json();
   if(!Array.isArray(value.items)||value.hasMore&&(!Number.isSafeInteger(value.nextBefore)||before!==null&&value.nextBefore>=before))throw Error('历史分页已变化。');
   return value;
 }
 return {page,async locate(versionId){
  let before=null;
  do{
   const value=await page({before});
   const row=value.items.find(item=>item.id===versionId&&item.role==='assistant');
   if(row)return row;
   before=value.hasMore?value.nextBefore:null;
  }while(before!==null);
  return null;
 }};
}
