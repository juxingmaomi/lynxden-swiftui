import {requestId as freshId} from '../request-id.mjs';
import {readReplyStream,approvalMessage} from './reply-stream.mjs';
import {textRequest,reconcileGeneration} from './generation.mjs';

export function createGenerationPort(fetcher,onExpired){
 async function call(path,body,headers={}){
  const response=await fetcher(path,{method:body?'POST':'GET',credentials:'same-origin',mode:'same-origin',
   redirect:'error',cache:'no-store',signal:AbortSignal.timeout(body?90000:12000),
   ...(body?{headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(response.status===401){onExpired();throw Object.assign(Error('expired'),{status:401});}
  return response;
 }
 return {
  async reviewRetry(){
   const response=await call('/api/turns/latest/retry-review');
   const value=await response.json();if(!response.ok)throw Error(value.error??'操作记录暂未读到');return value;
  },
  async continueFailed(head){
   if(!head?.failed||head.busy||!head.turnId||!/^[a-f0-9]{64}$/.test(head.version))throw Error('本轮状态已变化，请重新读取。');
   const response=await call('/api/turns/latest/continue-after-failure',{},{'X-Sea-Entry':'2','X-Sea-Turn':head.turnId,'If-Match':head.version}),value=await response.json();if(!response.ok)throw Error(value.error??'保留状态未能确认，请重新读取。');
   return value.continued===true?{outcome:'confirmed',candidateId:value.candidateId}:{outcome:'unknown'};
  },
  async listApprovals(){
   const response=await call('/api/tool-approvals');
   if(!response.ok)throw Error('工具审批读取失败');
   const result=await response.json();
   if(!Array.isArray(result.pending))throw Error('工具审批读取失败');
   return result.pending.map(approvalMessage);
  },
  async decideApproval(id,behavior){
   if(typeof id!=='string'||!id||!['allow','deny'].includes(behavior))throw Error('工具审批决定无效');
   const response=await call('/api/tool-approvals/'+encodeURIComponent(id),{behavior});
   if(response.status===404)return {outcome:'closed'};
   if(!response.ok)return {outcome:'unknown'};
   return {outcome:(await response.json()).decided===true?'confirmed':'closed'};
  },
  prepare(head,text,choice,images,files,call,soundStreamId){
   if(!head||head.busy)throw Error('聊天状态尚未就绪');
   const baseVersion=head.version;
   if(choice==='generate'){
    if(!head.awaiting||head.failed||!head.turnId||!/^[a-f0-9]{64}$/.test(baseVersion))throw Error('本轮状态已变化，请重新读取。');
    return {path:'/api/turns/latest/generate',turnId:head.turnId,body:{requestId:freshId(),baseVersion}};
   }
   if(choice){
    const ordinary=choice==='resume',reviewed=choice?.kind==='reviewed';
    const allowed=reviewed?head.failed&&head.reviewedRetry&&head.reviewRetry&&!head.recall&&choice.turnId===head.turnId&&choice.generationVersion===baseVersion&&typeof choice.reviewToken==='string'&&choice.reviewToken.length>0:ordinary?head.failed&&head.retry&&!head.recall:['retry','send'].includes(choice)&&head.recall;
    if(!allowed||!head.turnId||!/^[a-f0-9]{64}$/.test(baseVersion))throw Error('召回状态已变化');
    return {path:'/api/turns/latest/retry',turnId:head.turnId,body:{requestId:freshId(),baseVersion,...(reviewed?{reviewToken:choice.reviewToken,confirmReexecution:true}:ordinary?{}:{recallDecision:choice})}};
   }
   const resumesCall=call?.id&&call.kind==='speech'&&head.stopped&&head.phoneSessionId===call.id;
   if(head.recall||head.awaiting||head.failed&&!resumesCall)throw Error('请先处理上轮回复');
   const body=textRequest({text,generationVersion:baseVersion,requestId:freshId()});
    return {path:'/api/turns',body:{...body,...(images?{images:structuredClone(images)}:{}),...(files?{files:structuredClone(files)}:{}),...(call?{call:structuredClone(call)}:{}),...(soundStreamId?{soundStreamId}:{})}};
  },
  async stop({requestId,turnId}){
   const response=await call('/api/turns/latest/stop',{requestId,turnId},{'X-Request-Id':requestId,'X-Sea-Entry':'2'});
   if(!response.ok)return false;
   const result=await response.json();
   return result.stopped===true&&result.turnId===turnId;
  },
  async send(command,onEvent=()=>{}){
   const response=await call(command.path,command.body,{'X-Sea-Entry':'2'});
   if(!response.ok&&[400,403,404,409,413,422,423,428].includes(response.status)){
    const detail=await response.json().catch(()=>({}));
    return {outcome:'rejected',status:response.status,code:detail.code,reason:detail.error};
   }
   if(response.ok&&response.body&&response.headers.get('content-type')?.includes('text/event-stream')){
    const guardedStop=response.headers.get('X-Sea-Stop')==='request-id-v1';
    await readReplyStream(response.body,command.body.requestId,event=>{
     onEvent(event.type==='started'?{...event,guardedStop}:event);
    });
   }
   return 'check';
  },
  async check({requestId,turnId}){
   if(!/^[a-zA-Z0-9_-]{16,100}$/.test(requestId))throw Error('无效回执');
   const response=await call('/api/generations/'+requestId);
   if(!response.ok)return {outcome:'unknown'};
   const receipt=await response.json();
   if(turnId&&receipt.turnId!==turnId)return {outcome:'unknown'};
   return reconcileGeneration({requestId},receipt);
  }
 };
}
