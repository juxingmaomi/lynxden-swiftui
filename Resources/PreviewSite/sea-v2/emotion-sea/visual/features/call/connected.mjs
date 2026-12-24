import {begin,loadStyle,el,button,field,toggle,select,confirmation} from '../../shared/controls.mjs';
import {createMediaSession} from '../sound/media-session.mjs';
import {requestId as freshId} from '../../../../core/request-id.mjs';
import {canCaptureCall,captureCall} from './microphone.mjs';
import {phonePlayback} from './phone-playback.mjs';
import {observation,silenceDue,userSaidGoodbye} from './call-language.mjs';
import {dictationControls} from './dictation-controls.mjs';

export function mountConnectedCall(ctx){
 const root=begin(ctx.host,'call');loadStyle(new URL('./page.css',import.meta.url));
 const footer=el('div',{class:'ca-footer'});let disposed=false,session,saveButton,connectButton,actions=[];
 session=createMediaSession(ctx,'call','callId',render);const state=session.state,form=state.form;let recorder,recordController,automatic,playbackEpoch=0,activeSend,ending=false,checking=false;
 const liveCall=ctx.features?.call,playback=liveCall?.speech?phonePlayback(liveCall,report):null,lifecycle=new AbortController();let lastActivity=Date.now(),reminderUsed=false,detectedSpeech=false,transcribing=false,pendingHangup=null;
 const dictation=liveCall?.dictation?dictationControls(liveCall,text=>{if(text)state.notice=text;render();}):null;
 const inCall=()=>['ready','connected'].includes(form.phase)&&!ending;
 const saved=()=>value().settings??{};
 function report(text){state.notice=text;render();}
 function interrupt(){++playbackEpoch;pendingHangup=null;playback?.stop();}
 root.dataset.pageTitle='电话';root.dataset.featureDepth=ctx.device==='phone'?'4':'2';
 const group=(title,...children)=>el('section',{class:'ca-group'},el('h3',{},title),...children),value=()=>session.snapshot().value??{},draft=()=>state.draft??{};
 const canConnect=()=>!!liveCall?.send&&!form.unknown||session.can('call-connect');
 function update(){if(saveButton)saveButton.disabled=!session.canSave('call-settings');if(connectButton)connectButton.disabled=!canConnect()||session.dirty()||!draft().model||!draft().voice||!!form.sending;for(const action of actions)action.node.disabled=action.blocked();}
 function action(label,kind,payload=()=>({}),{target=()=>({}),disabled=()=>false,clear=null,...attrs}={}){
  const local=liveCall&&(['call-hangup','call-mute','call-transcript'].includes(kind)||kind==='call-interrupt'&&playback),blocked=()=>!local&&!session.can(kind)||ending||kind==='call-transcript'&&(!!form.sending||!!form.unknown)||disabled(),node=button(label,()=>{if(blocked())return;if(local){if(kind==='call-hangup')void endCall();if(kind==='call-mute'){form.muted=!form.muted;if(form.muted)cancelRecording();render();}if(kind==='call-transcript')void sendTranscript();if(kind==='call-interrupt'){interrupt();report('已停止播放这通电话的回复。');}return;}void session.submit(kind,payload(),{target:target(),clear:typeof clear==='function'?clear():clear});},{'data-media-action':kind,...attrs});actions.push({node,blocked});node.disabled=blocked();return node;
 }
 function input(label,key,type='text',object=draft(),settings=true){if(settings&&session.snapshot().status==='ready'&&!Object.hasOwn(object,key))return null;const f=field(label,object[key]??'',type);f.input.disabled=settings&&(state.draft===null||!Object.hasOwn(object,key))||!settings&&!liveCall?.send&&session.snapshot().capabilities['call-transcript']!==true;f.input.oninput=()=>{if(!settings&&!liveCall?.send&&session.snapshot().capabilities['call-transcript']!==true)return;object[key]=type==='number'?Number(f.input.value):f.input.value;if(!settings)form.transcriptEdit=(form.transcriptEdit??0)+1;update();};return f.root;}
 function check(label,key){if(session.snapshot().status==='ready'&&!Object.hasOwn(draft(),key))return null;const control=toggle(label,draft()[key]===true,value=>{draft()[key]=value;update();});control.querySelector('input').disabled=typeof draft()[key]!=='boolean';return control;}
 function choice(label,key,items){if(session.snapshot().status==='ready'&&!Object.hasOwn(draft(),key))return null;const allowed=()=>session.snapshot().capabilities['call-settings']===true&&Object.hasOwn(draft(),key);const f=select(label,[['','请选择'],...items.map(item=>[item.id,item.label??item.id])],draft()[key]??'',value=>{if(!allowed())return;draft()[key]=value;update();});f.input.disabled=!allowed()||state.draft===null||!items.length;return f.root;}
 function status(){const s=session.snapshot(),box=el('div',{class:'ca-status',role:'status','data-media-status':'call'},session.message()||state.notice);
  if(s.pending)box.append(button('核对原请求',()=>session.check(),{'data-media-action':'check',disabled:s.working}),button('取消本页接通意图',()=>{form.cancelRequested=true;state.notice='已取消本页接通意图；原请求仍需核对，没有执行挂断。';render();},{'data-media-action':'cancel-intent',hidden:s.pending.kind!=='call-connect'}));
  else if(['failed','expired','unavailable'].includes(s.status)||s.issue)box.append(button(s.issue==='saved-refresh'?'只重读':'重新读取',()=>session.load(),{'data-media-action':'read'}));
  if(form.cancelRequested)box.append(el('p',{},'接通意图已取消，原通话仍以读回状态为准；核对后可明确挂断。'));
  if(session.conflict())box.append(el('p',{},'通话设置或对象已变化，请核对最新内容。'),el('details',{},el('summary',{},'最新设置'),el('pre',{},JSON.stringify(value().settings,null,2))),button('核对好了，保留我的设置',()=>session.rebase(),{disabled:session.locked()}));return box;
 }
 function render(){
  const folds=[...root.querySelectorAll(':scope > details')].map(node=>node.open);
  if(disposed||!session)return;session.sync();actions=[];const v=value(),call=form.sessionId?{sessionId:form.sessionId,status:form.phase??'ready',muted:form.muted}:v.call??{},connected=['connected','ready'].includes(call.status),target=()=>({sessionId:call.sessionId}),live=['call-connect','call-hangup','call-mute','call-interrupt','call-transcript'].some(kind=>session.snapshot().capabilities[kind]===true)||!!liveCall?.send;
  const labels={disconnected:'等待接通',connecting:'正在接通',connected:'已接通',ready:'可以说话，发送第一句话后建立通话记录',ended:'已挂断',failed:'接通失败'};
  const stateText=ending?'正在挂断…':session.snapshot().status!=='ready'?session.message():!live&&(!call.status||call.status==='disconnected')?'实时通话尚未接入':labels[call.status]??'尚未读到通话状态';
  root.replaceChildren(el('h2',{},'和小克通话'),el('div',{class:'ca-orb','aria-hidden':true},'☎'),el('div',{class:'ca-state',role:'status'},stateText));
  connectButton=connected?null:button('接通',()=>{
   if(!canConnect()||session.dirty()||!draft().model||!draft().voice)return;if(!liveCall?.send){void session.submit('call-connect',{voiceId:draft().voice,modelId:draft().model,headphones:draft().headphones,spatial:draft().spatial});return;}interrupt();form.sessionId=freshId();form.phase='ready';form.record=null;form.muted=false;form.unknown=null;form.cancelRequested=false;lastActivity=Date.now();reminderUsed=false;const spatial=playback?.setSpatial(draft().headphones===true&&draft().spatial===true);void spatial?.catch(()=>{if(form.phase==='ready')report('空间声音暂不可用，本通话使用普通播放。');});state.notice='已进入本页通话，录音或文字只在明确发送后提交。';render();
  },{'data-media-action':'call-connect',class:'ca-primary',disabled:!canConnect()||session.dirty()||!draft().model||!draft().voice||!!form.sending});
  if(live)root.append(el('div',{class:'ca-actions'},connected?action('挂断','call-hangup',()=>({}),{target,disabled:()=>!call.sessionId,class:'ca-primary'}):connectButton,
   action(call.muted?'取消静音':'静音','call-mute',()=>({muted:!call.muted}),{target,disabled:()=>!connected||!call.sessionId,'aria-pressed':String(call.muted===true)}),action('打断播放','call-interrupt',()=>({}),{target,disabled:()=>!connected||!call.sessionId||!!playback&&!playback.active()&&!form.sending}),playback?.ready()?button('播放回复',()=>void resumePlayback()):null));
  if(live)root.append(group('我刚说的话',input('我刚说的话','transcript','textarea',form,false),action('发送这句话','call-transcript',()=>({text:form.transcript}),{target,disabled:()=>!connected||!call.sessionId||!form.transcript?.trim()&&!(form.eventOnly&&form.observation),clear:()=>({key:'transcript',value:form.transcript})}),button(recorder?'停止并转写':'录音',()=>recorder?void finishRecording():void startRecording(),{disabled:!connected||ending||!!automatic||form.muted||!!form.sending||!ctx.features?.voice,'data-call-record':''}),button(automatic?'停止自动通话':'开始自动通话',()=>automatic?(stopAutomatic(),report('已停止自动收音与听写。')):void startAutomatic(),{disabled:!connected||ending||form.muted||!automatic&&(!!recordController||!!form.sending||!!form.unknown||!canCaptureCall()||!liveCall?.transcribe),'data-call-auto':automatic?'running':'idle'}),recorder?button('取消录音',()=>{cancelRecording();render();},{'data-call-record-cancel':''}):null,button('读取通话记录',()=>void readCall(),{disabled:!form.sessionId||!!form.sending}),form.unknown?(liveCall?.check&&form.unknown.requestId?button('核对电话发送',()=>void checkTranscript(),{disabled:checking||ending}):button('回主聊天核对',()=>ctx.navigate?.('chat'))):null));
  if(form.observation)root.append(group('听写服务反馈',el('p',{class:'ca-note','data-call-observation':''},form.observation)));
  if(form.record&&form.record.id===form.sessionId)root.append(group('通话记录',form.record.entries.length?el('ol',{class:'ca-transcripts'},form.record.entries.map(({role,text})=>el('li',{},el('strong',{},role==='user'?'我':'小克'),el('p',{},text)))):el('p',{class:'ca-note'},'这次通话没有可读的文字记录。')));
  root.append(group('通话设置',choice('通话音色','voice',v.catalog?.voices??[]),choice('通话模型','model',v.catalog?.models??[]),liveCall&&el('p',{class:'ca-note'},'开始自动通话会请求麦克风；停顿后使用电话听写，按当前设置发送。静音、挂断或离开会停止收音与未完成听写。'),check('停顿后自动发送','pauseSend'),check('我开口时打断小克','interrupt'),input('停顿多久发送 ms','pause','number'),input('收音阈值','threshold','number'),input('单句最长秒数','maxSeconds','number')),
   group('电话体验',check('我戴着耳机','headphones'),check('空间声音','spatial'),check('道别后自动挂断','goodbye'),check('沉默时轻轻接一句','continueSilence'),input('等待秒数','waitSeconds','number'),check('识别笑声等声音','recognizeSounds'),check('本机分析情绪与声音','localAnalysis')),
   el('details',{class:'ca-fold'},el('summary',{},'更快开始说话'),check('文字写好一段就开始合成','segment'),check('首段优先出声','first'),input('首段最多字数','firstChars','number')),
   el('details',{class:'ca-fold'},el('summary',{},'听写设置'),choice('听写服务','service',v.catalog?.services??[]),choice('听写模型','dictationModel',v.catalog?.dictationModels??[]),input('语言','language'),input('本机听写地址','endpoint'),el('p',{class:'ca-note'},v.dictation?.status??(session.snapshot().status==='ready'?'录音仅在点击录音后申请麦克风；停止后转写，发送前可修改。':'尚未读到听写状态。')),dictation?dictation.controls(saved(),session.dirty()):el('div',{class:'ca-actions'},session.snapshot().capabilities['call-dictation-start']===true?action('启动本机听写','call-dictation-start',()=>({service:draft().service,modelId:draft().dictationModel,language:draft().language,endpoint:draft().endpoint}),{disabled:()=>session.dirty()||!draft().service||!draft().dictationModel}):null,session.snapshot().capabilities['call-dictation-stop']===true?action('停止本机听写','call-dictation-stop',()=>({}),{target:()=>({dictationId:v.dictation?.id}),disabled:()=>!v.dictation?.id}):null)),
   el('details',{class:'ca-fold'},el('summary',{},'名字与常用词'),input('名字与常用词','words','textarea')));
  root.querySelectorAll(':scope > details').forEach((node,index)=>{node.open=folds[index]===true;});
  saveButton=button('保存设置',()=>session.save('call-settings'),{class:'sf-primary','data-media-action':'call-settings',disabled:!session.canSave('call-settings')});footer.replaceChildren(status(),saveButton);root.append(footer);ctx.onSlots?.({footer});
 }
 function acceptSend(result,entry){
   if(['confirmed','reply-incomplete'].includes(result.outcome)){
   if(entry.clearTranscript&&form.transcript===entry.text&&form.transcriptEdit===entry.edit)form.transcript='';
   if(form.phase!=='ended')form.phase='connected';
   form.unknown=null;
   if(entry.eventOnly)form.eventOnly=false;
   return result.outcome==='reply-incomplete'?'这句话已保存，回复未完成。':'这句话已确认发送。';
  }
  if(['unknown','pending'].includes(result.outcome)){
   form.unknown={...entry,requestId:result.requestId??entry.requestId};
   return '这句话结果待核对，原文保留。';
  }
  return result.reason??'这句话没有发送，原文保留。';
 }
 async function sendTranscript(){
  if(!form.transcript?.trim()){
   if(form.eventOnly&&form.observation)return sendLine('〔电话状态：听到了声音，没有清楚的文字〕','sound',{text:'',edit:form.transcriptEdit,clearTranscript:false,eventOnly:true});
   return;
  }
  return sendLine(form.transcript,'speech',{text:form.transcript,edit:form.transcriptEdit,clearTranscript:true});
 }
 async function sendLine(text,kind,entry){
  if(!liveCall?.send||!inCall()||form.sending||form.unknown||!text?.trim())return;
  interrupt();const epoch=playbackEpoch,id=form.sessionId,settings=saved();
  form.sending=true;report('正在发送这句话…');
  let admit,finish;
  const ticket={admitted:new Promise(resolve=>{admit=resolve;}),finished:new Promise(resolve=>{finish=resolve;})};activeSend=ticket;
  let streamJob,streamedPlayback,playbackJob;
  const onJob=job=>{playbackJob=job;};
  try{
   if(settings.segment===true&&playback&&liveCall.startStream){
    try{
     streamJob=await liveCall.startStream();
   if(id!==form.sessionId||ending||epoch!==playbackEpoch||!inCall()){admit(false);void liveCall.cancelStream?.(streamJob.id);return;}
     streamedPlayback=playback.speakStream(streamJob.id,{onJob});void streamedPlayback.catch(()=>{});
    }catch{if(id===form.sessionId&&!ending){state.notice='边生成边播暂不可用，本句会在回复完成后播放。';render();}streamJob=null;}
   }
   if(id!==form.sessionId||ending||epoch!==playbackEpoch||!inCall()){admit(false);if(streamJob)void liveCall.cancelStream?.(streamJob.id);return;}
   const result=await liveCall.send({text,call:{id,kind,headphones:settings.headphones===true,spatial:settings.headphones===true&&settings.spatial===true,...(kind==='silence'?{silenceSeconds:Math.min(86400,Math.floor((Date.now()-lastActivity)/1000))}:{}),...(form.observation?{observation:form.observation.slice(0,1200)}:{})},...(streamJob?{soundStreamId:streamJob.id}:{}),onStarted:()=>admit(true)});
   admit(result.outcome!=='rejected');
   if(id!==form.sessionId)return;
   const status=acceptSend(result,entry);
   if(!ending&&epoch===playbackEpoch&&inCall()){report(status);
    if(['confirmed','reply-incomplete'].includes(result.outcome)&&(!result.messageId||result.outcome!=='confirmed'))playback?.stop();
    if(!['confirmed'].includes(result.outcome))playback?.stop();
    if(!disposed&&epoch===playbackEpoch&&inCall()&&result.messageId){
     const job=streamedPlayback?await streamedPlayback:await playback?.speak(result.messageId,{onJob});
     if(!streamedPlayback&&streamJob)void liveCall.cancelStream?.(streamJob.id);
     if(job){lastActivity=Date.now();if(kind==='speech')reminderUsed=false;}
     const goodbye=settings.goodbye===true&&kind==='speech'&&userSaidGoodbye(text)&&playbackJob?.messageId===result.messageId&&playbackJob.hangupRequested===true&&playbackJob.status==='completed'&&playbackJob.silent!==true;
     if(goodbye&&id===form.sessionId&&epoch===playbackEpoch&&inCall()){
      if(playback?.ready())pendingHangup={sessionId:id,epoch,messageId:result.messageId};
      else if(job)void endCall();
     }
    }
   }
  }catch{admit(true);playback?.stop();if(id===form.sessionId){form.unknown=entry;if(!ending)report('发送结果待核对，原文保留。');}}
  finally{finish();if(activeSend===ticket){activeSend=null;form.sending=false;render();}}
 }
 async function checkTranscript(){
  const entry=form.unknown;if(!entry?.requestId||checking)return;
  checking=true;render();
  try{const result=await liveCall.check(entry.requestId);if(form.unknown===entry)report(acceptSend(result,entry));}
  catch{if(form.unknown===entry)report('这句话结果仍待核对，原文保留。');}
  finally{checking=false;render();}
 }
 async function resumePlayback(){
  const intent=pendingHangup,job=await playback?.resume();
  if(intent&&intent===pendingHangup&&intent.sessionId===form.sessionId&&intent.epoch===playbackEpoch&&inCall()&&job?.messageId===intent.messageId&&job.status==='completed'&&job.hangupRequested===true&&job.silent!==true&&!playback.ready()){pendingHangup=null;await endCall();}
 }
 async function readCall(){
  if(!liveCall?.read||!form.sessionId||ending)return;
  const id=form.sessionId;
  try{
   const data=await liveCall.read(id);if(disposed||form.sessionId!==id||ending)return;
   if(data.id!==id||!Array.isArray(data.entries))throw Error('通话记录不符');
   form.record=data;
   if(data.status==='ended'){form.phase='ended';cancelRecording();interrupt();void playback?.release();}
   report(data.status==='active'?'已读到通话记录。':'已读到结束记录。');
  }catch{if(!disposed&&form.sessionId===id&&!ending)report('通话记录未能读取，原文保留。');}
 }
 async function endCall(){
  if(!inCall())return;
  const id=form.sessionId;ending=true;cancelRecording();interrupt();render();
  try{
   const flowed=await activeSend?.admitted;
   if(form.phase==='ready'&&!form.unknown&&!flowed){form.phase='ended';report('已取消本页通话，尚未发送消息。');return;}
   const result=await liveCall.end(id);
   if(result.outcome==='confirmed'){form.phase='ended';if(form.record)form.record={...form.record,status:'ended'};report('通话结束已确认。');}
   else report('结束结果尚未确认，请读取通话记录核对。');
  }catch{report('结束结果尚未确认，请读取通话记录核对。');}
  finally{await playback?.release().catch(()=>{});ending=false;render();}
 }
 async function startAutomatic(){
  if(automatic||recordController||form.muted||!inCall()||!canCaptureCall()||!liveCall?.transcribe)return;
  void playback?.setSpatial(saved().headphones===true&&saved().spatial===true).catch(()=>{report('空间声音暂不可用，本通话使用普通播放。');});
  const controller=new AbortController(),{signal}=controller;let speechSequence=0;
  const settings={...saved()};let queue=Promise.resolve();automatic=controller;lastActivity=Date.now();reminderUsed=false;detectedSpeech=false;transcribing=false;
  report('正在打开电话麦克风…');
  function current(){return !signal.aborted&&!disposed&&inCall();}
  try{
   await captureCall({settings,signal,onAudio,onSpeech:()=>{
    lastActivity=Date.now();reminderUsed=false;detectedSpeech=true;speechSequence++;
    if(current()&&settings.interrupt===true&&(playback?.active()||form.sending)){
     interrupt();if(form.sending)void liveCall.interrupt?.(form.sessionId);report('在听你说…');
    }
   },onEnded:()=>{stopAutomatic();report('麦克风已断开。');}});
   if(current())report('正在听你说；停顿后处理。');
  }catch(error){if(current()){stopAutomatic();report('自动通话未开始：'+error.message);}}
  function onAudio(blob){
   const utterance=speechSequence;
   queue=queue.then(async()=>{
   if(!current())return;
    report('正在听写这一句…');
    transcribing=true;
    const result=await liveCall.transcribe(blob,{signal});
    if(settings.interrupt===true&&settings.pauseSend===true&&activeSend)await activeSend.finished;
   if(!current())return;
    if(utterance===speechSequence)detectedSpeech=false;transcribing=true;
    const text=result.text.trim(),events=result.events?.length||result.analysis?.events?.length;
    if(!text&&!events){form.eventOnly=false;report('这句没有识别到文字，继续听。');return;}
    form.eventOnly=!text;
    form.observation=observation(result);
    const original=form.transcript?.trim(),shouldSend=settings.pauseSend===true&&!original&&!form.sending&&!form.unknown;
    if(text)form.transcript=original?form.transcript+'\n'+text:text;
    if(shouldSend)await sendTranscript();else report('已听写，可检查后手动发送。');
   }).catch(error=>{if(current()){if(utterance===speechSequence)detectedSpeech=false;report('电话听写未完成，继续听：'+error.message);}}).finally(()=>{transcribing=false;});
  }
  const silenceTimer=setInterval(()=>{
   if(!current())return;
   const now=Date.now();
   if(silenceDue({enabled:settings.continueSilence===true,active:inCall(),muted:form.muted,busy:form.sending||!!form.unknown||transcribing,speaking:detectedSpeech||!!playback?.active(),pending:!!form.transcript?.trim(),used:reminderUsed,lastActivity,now,seconds:Number(settings.waitSeconds)||45})){
    reminderUsed=true;void sendLine('〔电话状态：她暂时没有说话〕','silence',{text:'〔电话状态：她暂时没有说话〕',edit:0,clearTranscript:false});
   }
  },500);
  controller.signal.addEventListener('abort',()=>clearInterval(silenceTimer),{once:true});
 }
 function stopAutomatic(){automatic?.abort();automatic=null;}
 async function startRecording(){if(!ctx.features?.voice||recordController||form.sending)return;void playback?.setSpatial(saved().headphones===true&&saved().spatial===true).catch(()=>{state.notice='空间声音暂不可用，本次录音使用普通播放。';});const controller=new AbortController();recordController=controller;state.notice='正在打开录音…';render();try{const active=await ctx.features.voice.start({signal:controller.signal,call:true});if(controller.signal.aborted||disposed){active.cancel();return;}recorder=active;state.notice='正在录音；可停止转写或取消。';}catch(error){if(!controller.signal.aborted){state.notice='录音未开始：'+error.message;recordController=null;}}if(!disposed)render();}
 async function finishRecording(){
  if(!recorder)return;
  const active=recorder,controller=recordController,previous=form.transcript;recorder=null;state.notice='正在转写录音…';render();
  try{
   const result=await active.stop();if(controller.signal.aborted||disposed||!inCall())return;
   form.observation=observation(result);form.eventOnly=!result.text.trim()&&!!(result.events?.length||result.analysis?.events?.length);
   if(form.transcript===previous){form.transcript=result.text;state.notice=result.text?'转写已完成，发送前可修改。':'这次录音没有识别到文字。';}
   else state.notice='转写已完成，后来输入保留；本次转写：'+result.text;
  }catch(error){if(!controller.signal.aborted&&!disposed)state.notice='转写未完成，原文字保留：'+error.message;}
  finally{if(recordController===controller)recordController=null;if(!disposed)render();}
 }
 function cancelRecording(){stopAutomatic();recordController?.abort();recorder?.cancel();recordController=null;recorder=null;}
 const suspend=()=>{cancelRecording();interrupt();void playback?.release().catch(()=>{});if(!disposed)report('已暂停电话收音与播放。');};
 window.addEventListener('pagehide',suspend,{signal:lifecycle.signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();},{signal:lifecycle.signal});
 render();void session.load();return {footer,resource:session.resource,async beforeClose(){return !session.dirty()&&!form.transcript?.trim()||await confirmation(root,'通话设置或转录尚未保存，确定离开吗？本页草稿会保留，不会自动挂断。');},dispose(){disposed=true;lifecycle.abort();suspend();dictation?.dispose();void playback?.dispose();session.dispose();root.querySelectorAll('dialog').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));root.remove();}};
}
