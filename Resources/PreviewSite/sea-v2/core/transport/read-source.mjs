import {createChatTransport} from './chat.mjs';
import {historicalReplies} from './history.mjs';
import {createToolReferencePort} from './tool-reference.mjs';

// Only the filtered chat view is requested. A failed login is never interpreted as an empty chat.
export async function openChatReadSource({fetcher=fetch,limit=50,edits,onExpired=()=>{}}={}){
  const controller=new AbortController();
  let featureApi=false,voiceEnabled=false,sharedDraftEnabled=false,connectionEnabled=false,draftScope;
  async function get(path){
    const response=await fetcher(path,{credentials:'same-origin',mode:'same-origin',redirect:'error',
      cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),headers:{Accept:'application/json'}});
    if(response.status===401){
      controller.abort();
      onExpired();
      throw Error('expired');
    }
    if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Object.assign(Error(response.status===403?'没有查看权限。':'读取聊天失败，请重试。'),{status:response.status});
    const scope=response.headers.get('X-Sea-Draft-Scope');
    if(draftScope!==undefined&&draftScope!==scope){
      controller.abort();onExpired();throw Error('expired');
    }
    draftScope=scope;
    voiceEnabled=response.headers.get('X-Sea-Transcribe')==='1';
    featureApi=response.headers.get('X-Sea-Features')==='1';
    sharedDraftEnabled=response.headers.get('X-Sea-Shared-Draft')==='1';
    connectionEnabled=response.headers.get('X-Sea-Connection')==='1';
    return response.json();
  }
  if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('分页大小无效');
  const firstPath='/api/ui-state?view=chat&limit='+limit+'&sync=1';
  let first=await get(firstPath);
  const chatId=first.chat?.id;
  if(!chatId||first.sync?.base!=null)throw Error('缺少会话标识');
  const transport=createChatTransport(async path=>{
    if(!first)return get(path);
    const value=first;
    first=null;
    if(path!==firstPath)throw Error('首次读取必须从最新一页开始');
    return value;
  },limit);
  return {...transport,featureApi,voiceEnabled,sharedDraftEnabled,connectionEnabled,draftScope,chatId,readOnly:true,edits,history:historicalReplies({fetcher,onExpired,signal:controller.signal}),toolReferences:createToolReferencePort({fetcher,current:transport.generation,onExpired,signal:controller.signal}),getRuntime:()=>({generation:null}),
    subscribe:()=>()=>{},dispose:()=>controller.abort()};
}
