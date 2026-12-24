import {requestId} from '../request-id.mjs';

const running=job=>['queued','running'].includes(job?.status);

export function createPhonePort({fetcher=fetch,onExpired,composer,voiceEnabled}){
 const streams=new Map();
 async function request(path,{body,signal,timeout=15000,keepalive=false}={}){
  const deadline=AbortSignal.timeout(timeout);
  const response=await fetcher('/api/'+path,{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',
   signal:signal?AbortSignal.any([signal,deadline]):deadline,keepalive,
   ...(body instanceof Blob?{method:'POST',body}:body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(response.status===401)onExpired();
  if(!response.ok)throw Error('电话服务未完成这项操作。');
  return response.json();
 }
 const record=id=>'phone-sessions/'+encodeURIComponent(id);
 return {
  send:command=>composer.sendCall(command),check:id=>composer.checkCall(id),interrupt:id=>composer.stopCall(id),read:id=>request(record(id)),
  async end(id){
   try{
    if((await request(record(id)+'/end',{body:{},keepalive:true})).ended!==true)return {outcome:'unknown'};
    await composer.sync();
    return {outcome:'confirmed'};
   }
   catch{return {outcome:'unknown'};}
  },
  ...voiceEnabled&&{
   dictation:(action='read',{signal}={})=>request('sound/local-asr'+(action==='read'?'':'/'+action),{signal,...(action==='read'?{}:{body:{}}),timeout:action==='start'?75000:15000}),
   async startStream({signal}={}){
    const id=requestId();
    signal?.throwIfAborted();
    const job=await request('sound/streams',{body:{requestId:id}});
    if(signal?.aborted){if(job?.requestId===id&&/^[a-f0-9-]{36}$/.test(job?.id))void request('sound/jobs/'+job.id+'/cancel',{body:{},keepalive:true}).catch(()=>{});signal.throwIfAborted();}
    if(!/^[a-f0-9-]{36}$/.test(job?.id)||job.requestId!==id||job.messageId!==`stream:${job.id}`||job.call!==true||job.streaming!==true||!running(job))throw Error('没能确认这通电话的声音流。');
    streams.set(job.id,id);
    return job;
   },
   async streamJob(id,{signal}={}){
    if(!/^[a-f0-9-]{36}$/.test(id))throw Error('电话声音流编号无效。');
    const job=await request('sound/jobs/'+id,{signal});
    if(job?.id!==id||job.requestId!==streams.get(id)||job.call!==true||job.streaming!==true||!Array.isArray(job.parts)||
     !(job.messageId===`stream:${id}`||/^[a-zA-Z0-9_-]{16,100}$/.test(job.messageId)))throw Error('电话声音流已变化。');
    return job;
   },
   async cancelStream(id){
    if(/^[a-f0-9-]{36}$/.test(id))await request('sound/jobs/'+id+'/cancel',{body:{},keepalive:true}).catch(()=>{}).finally(()=>streams.delete(id));
   },
   releaseStream:id=>streams.delete(id),
   async transcribe(audio,{signal}={}){
    const result=await request('sound/transcribe?call=1',{body:audio,signal,timeout:90000});
    if(typeof result.text!=='string')throw Error('未收到电话听写文字。');
    return result;
   },
   async speech(messageId,{signal}){
    const id=requestId();
    const matches=job=>/^[a-f0-9-]{36}$/.test(job?.id)&&job.messageId===messageId&&job.call===true&&job.requestId===id;
    let job;
    const cancel=()=>{if(running(job))void request('sound/jobs/'+job.id+'/cancel',{body:{},keepalive:true}).catch(()=>{});};
    signal.throwIfAborted();
    // Keep the create response readable after interrupt so we can cancel only the job it actually created.
    const created=await request('sound/speak',{body:{messageId,requestId:id,call:true}});
    if(!matches(created))throw Error('没能确认这通电话的语音任务。');
    job=created;
    try{
     signal.throwIfAborted();
     while(running(job)){
      await pause(signal);
      const next=await request('sound/jobs/'+job.id,{signal});
      if(!matches(next)||next.id!==job.id)throw Error('电话语音任务已变化。');
      job=next;
     }
     if(job.status!=='completed')throw Error('这段电话语音未生成。');
     if(job.silent)return null;
     const url='/api/sound/audio/'+job.id;
     if(job.url!==url)throw Error('这段电话语音不能播放。');
     return job;
    }finally{cancel();}
   }
  }
 };
}

function pause(signal){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},500);
  function abort(){clearTimeout(timer);reject(signal.reason);}
  signal.addEventListener('abort',abort,{once:true});
 });
}
