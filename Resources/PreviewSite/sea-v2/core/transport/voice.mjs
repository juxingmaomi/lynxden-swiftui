export function voiceInput(fetcher,onExpired){
 return {async start({signal,call=false}){
  signal.throwIfAborted();
  const mime=['audio/webm;codecs=opus','audio/webm'].find(t=>globalThis.MediaRecorder?.isTypeSupported(t));
  if(!mime||!navigator.mediaDevices?.getUserMedia)throw Error('当前浏览器不支持此录音格式。');
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});
  const release=()=>stream.getTracks().forEach(track=>track.stop());
  let recorder;
  try{signal.throwIfAborted();recorder=new MediaRecorder(stream,{mimeType:mime});recorder.start(1000);}
  catch(e){release();throw e;}
  const abort=new AbortController(),chunks=[];
  let size=0,error,finished=false;
  const done=new Promise(resolve=>{recorder.onstop=()=>{release();resolve();};});
  function cancel(){
   abort.abort();chunks.length=0;
   if(recorder.state!=='inactive')recorder.stop();
   release();
  }
  signal.addEventListener('abort',cancel,{once:true});
  recorder.onerror=()=>{error=Error('录音失败。');cancel();};
  recorder.ondataavailable=({data})=>{
   if(abort.signal.aborted)return;
   if((size+=data.size)>16*1024*1024){error=Error('录音过长，请缩短后重试。');cancel();return;}
   chunks.push(data);
  };
  return {cancel,async stop(){
   if(finished)throw Error('本次录音已结束。');
   finished=true;
   if(recorder.state!=='inactive')recorder.stop();
   await done;
   if(error)throw error;
   abort.signal.throwIfAborted();
   if(!size)return {text:''};
   const response=await fetcher('/api/sound/transcribe'+(call?'?call=1':''),{method:'POST',body:new Blob(chunks,{type:mime}),
    credentials:'same-origin',mode:'same-origin',redirect:'error',signal:AbortSignal.any([abort.signal,AbortSignal.timeout(90000)])});
   if(response.status===401)onExpired();
   if(!response.ok)throw Error('转写失败。');
   const result=await response.json();
   if(typeof result.text!=='string')throw Error('未收到转写结果。');
   return call?result:{text:result.text};
  }};
 }};
}
