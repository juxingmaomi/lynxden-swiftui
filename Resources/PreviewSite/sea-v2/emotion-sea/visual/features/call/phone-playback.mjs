import {SpatialPlayback} from './spatial-playback.mjs';

export function phonePlayback(port,show){
 const audio=new Audio();let current;
 const spatial=new SpatialPlayback(audio);
 const active=()=>!!current;
 const ready=()=>!!current?.retry;
 function stop(){
  if(!current)return;
  const item=current;current=null;item.controller.abort();
  audio.pause();audio.removeAttribute("src");audio.load();
  if(item.streamId)void port.cancelStream?.(item.streamId);
 }
 async function play(item,url){
  if(item!==current||item.controller.signal.aborted)return false;
  item.retry=false;
  try{
   await new Promise((resolve,reject)=>{
    const {signal}=item.controller;
    const cleanup=()=>{audio.removeEventListener("ended",ended);audio.removeEventListener("error",failed);signal.removeEventListener("abort",aborted);};
    const ended=()=>{cleanup();resolve(true);};
    const failed=()=>{cleanup();reject(Error("语音播放失败"));};
    const aborted=()=>{cleanup();resolve(false);};
    audio.addEventListener("ended",ended,{once:true});audio.addEventListener("error",failed,{once:true});signal.addEventListener("abort",aborted,{once:true});
    audio.src=url;audio.load();
    void audio.play().then(()=>{if(item===current)show("小克正在说…");},error=>{cleanup();reject(error);});
   });
   return item===current&&!item.controller.signal.aborted;
  }catch{
   if(item===current&&!item.controller.signal.aborted){item.retry=true;show("点击「播放回复」继续听。");}
   return false;
  }
 }
 async function runStream(item){
  if(item.running)return item.runner;
  item.running=true;
  item.runner=(async()=>{
   try{
    while(item===current&&!item.controller.signal.aborted){
     const job=await port.streamJob(item.streamId,{signal:item.controller.signal});item.lastJob=job;
     if(job.status==='completed'&&item.jobReported!==job.id){item.jobReported=job.id;item.onJob?.(job);}
     if(!["queued","running","completed"].includes(job.status))throw Error("电话声音流未完成。");
     while(item.nextPart<job.parts.length){
      const index=item.nextPart,part=job.parts[index],expected="/api/sound/audio/"+item.streamId+"/parts/"+index;
      if(part?.url!==expected)throw Error("电话声音分段已变化。");
      if(part.spatial&&spatial.enabled)spatial.move(part.spatial);
      if(!await play(item,part.url)){if(item.retry)return null;return null;}
      item.nextPart++;
     }
     if(job.status==="completed"){
      port.releaseStream?.(item.streamId);
      if(item===current){current=null;item.controller.abort();audio.pause();audio.removeAttribute("src");audio.load();}
      show(job.silent?"这段回复没有语音。":"回复播放完了。");return job;
     }
     await wait(item.controller.signal,350);
    }
    return null;
   }catch(error){
    if(item===current&&!item.controller.signal.aborted){stop();show("电话语音未完成，回复文字已保存。");}
    return null;
   }finally{item.running=false;}
  })();
  return item.runner;
 }
 async function speak(messageId,{onJob}={}){
  stop();const item={controller:new AbortController(),retry:false,onJob};current=item;show("正在准备小克的语音…");
  try{
   const result=await port.speech(messageId,{signal:item.controller.signal});
   if(item!==current)return null;
   if(!result){stop();show("这段回复没有语音。");return null;}
   const job=typeof result==="string"?{url:result}:result;
   item.onJob?.(job);
   if(job.parts?.length){
     item.job=job;item.parts=job.parts;
     for(const [index,part] of job.parts.entries()){
      if(part?.url!=="/api/sound/audio/"+job.id+"/parts/"+index){stop();show("电话语音分段已变化。");return null;}
      item.nextPart=index;
      if(part.spatial&&spatial.enabled)spatial.move(part.spatial);if(!await play(item,part.url))return null;
      item.nextPart=index+1;
    }
    if(item===current){stop();show("回复播放完了。");}return job;
   }
   if(!job.url){stop();show("这段回复没有语音。");return job;}
   if(job.url!=="/api/sound/audio/"+job.id){stop();show("电话语音地址已变化。");return null;}
   item.url=job.url;item.job=job;
   if(await play(item,job.url)){stop();show("回复播放完了。");return job;}
   return null;
  }catch{if(item===current){stop();show("语音未完成，回复文字已保存。");}return null;}
 }
 async function speakStream(streamId,{onJob}={}){
  stop();const item={controller:new AbortController(),streamId,nextPart:0,retry:false,onJob};current=item;show("正在等待小克的第一段语音…");
  return await runStream(item);
 }
 async function resume(){
  const item=current;if(!item)return null;
  if(item.streamId){if(!item.retry)return item.runner;item.retry=false;return await runStream(item);}
  if(item.retry&&item.parts){
   item.retry=false;
   while(item===current&&item.nextPart<item.parts.length){
    const part=item.parts[item.nextPart];if(part.spatial&&spatial.enabled)spatial.move(part.spatial);
    if(!await play(item,part.url))return null;item.nextPart++;
   }
   if(item===current){const job=item.job;stop();show("回复播放完了。");return job;}
  }
  if(item.retry&&item.url){item.retry=false;if(await play(item,item.url)){const job=item.job;stop();show("回复播放完了。");return job;}}
  return null;
 }
 return {active,ready,stop,speak,speakStream,resume,
  setSpatial:enabled=>spatial.enable(enabled),release:async()=>{stop();await spatial.suspend();},dispose:async()=>{stop();await spatial.close();},
  async waitForUser(){if(spatial.context)await spatial.resumeFromGesture();}};
}

function wait(signal,ms){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve();},ms);
  function abort(){clearTimeout(timer);reject(signal.reason);}
  signal.addEventListener("abort",abort,{once:true});
 });
}
