import {requestId} from '../request-id.mjs';

export function createSharedDraftPort({chatId,storage=sessionStorage,fetcher=fetch,onExpired=()=>{}}){
 const key='sea:shared-draft-operation:'+chatId;
 let pending=JSON.parse(storage.getItem(key)||'null');
 async function request(path,body){
  const response=await fetcher('/api/sea/draft'+path,{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(response.status===401){onExpired();throw Error('登录已过期。');}
  if(!response.ok)throw Error('共用草稿暂时无法读取或保存。');
  const result=await response.json();if(result.value&&result.value.chatId!==chatId||!body&&!path&&result.chatId!==chatId)throw Error('草稿会话已变化。');return result;
 }
 async function accept(result){if(['confirmed','conflict','rejected'].includes(result.outcome)){if(result.operationId!==pending?.operationId)throw Error('草稿操作编号不符。');storage.removeItem(key);pending=null;}return result;}
 return {read:()=>request(''),pending:()=>pending,
  async check(){if(!pending)return {outcome:'closed'};try{return await accept(await request('/'+pending.operationId));}catch{return {outcome:'unknown'};}},
  async retry(){if(!pending)return {outcome:'closed'};try{return await accept(await request('',pending));}catch{return {outcome:'unknown'};}},
  async change(command){if(pending)return {outcome:'unknown'};pending={...command,operationId:requestId()};
   try{storage.setItem(key,JSON.stringify(pending));}catch{pending=null;return {outcome:'rejected',reason:'无法保留草稿操作编号，尚未保存。'};}
   try{return await accept(await request('',pending));}catch{return {outcome:'unknown'};}
  }
 };
}
