import {createGenerationPort} from '../../../core/transport/generation-port.mjs';
import {createComposerView} from './composer-view.mjs';
import {createReplyView} from './reply-view.mjs';
import {mountToolApprovals} from './tool-approvals.mjs';
import {mountComposerDraft} from './composer-draft.mjs';
import {button} from '../shared/dom.mjs';
import {mountSharedDraft} from './shared-draft.mjs';
import {mountRetryReview} from './retry-review.mjs';
import {errorMessage,failureSummary} from '../shared/notice.mjs';

export function mountSendComposer({app,source,refresh,onExpired=()=>{},device=document.documentElement.dataset.device,scroll=app.querySelector('.sea-scroll'),port,storage=sessionStorage,onAuxiliary,beforeSend,folio}){
 let expired=false,disposed=false,busy=false,stale=false,reading=false,revision=0,submitted,timer,stopControl,shared;
 const scope=source.draftScope==null?'':String(source.draftScope),legacyKey='sea:receipt:'+source.chatId,key=scope?'sea:receipt:'+source.chatId+':'+encodeURIComponent(scope):legacyKey;
 function readPending(){
  const current=JSON.parse(storage.getItem(key)||'null');
  if(current&&(!scope||current.draftScope===scope))return {value:current,key};
  if(!scope)return {value:JSON.parse(storage.getItem(legacyKey)||'null'),key:legacyKey};
  const legacy=JSON.parse(storage.getItem(legacyKey)||'null');
  return legacy?.draftScope===source.draftScope?{value:legacy,key:legacyKey}:{value:null,key};
 }
 const restored=readPending();
 let pending=restored.value,pendingKey=restored.key,notice='',readState={loaded:false},activePhone;
  const expire=()=>{if(disposed||expired)return;expired=true;draft.release();paint('登录已过期，请重新登录。');onExpired();};
 port??=createGenerationPort(fetch,expire);
 const view=createComposerView({host:app,device,onSend:()=>run(null),onDraft:()=>{revision++;draft.input();shared?.input();},onAttach:()=>auxiliary('attachments'),onVoice:()=>auxiliary('voice')});
 const {status,message:statusText,actions,original,field,send}=view,reply=scroll?createReplyView(scroll,{source,folio}):null;
 const approvals=typeof port.listApprovals==='function'&&typeof port.decideApproval==='function'?mountToolApprovals({host:status,port,onChange:()=>paint()}):null;
 const listeners=new AbortController();
 const retryReview=typeof port.reviewRetry==='function'?mountRetryReview({host:app,port,canReview:()=>!disposed&&!expired&&!busy&&!reading&&!pending&&!stale&&!readState.pending&&!readState.issue&&source.generation()?.reviewedRetry&&source.generation()?.reviewRetry,current:()=>source.generation(),refresh,retry:(choice,head)=>run(choice,false,head)}):null;
 const draft=mountComposerDraft({field,chatId:source.chatId,scope:source.draftScope,storage,pendingRequestId:pending?.requestId,onIssue:text=>paint(text)});
 if(pending?.input&&(pending.call||draft.ownsPending(pending.requestId))){if(!pending.call)field.value='';if(pending.turnId)reply?.submitted({...pending,...pending.input});}
 if(source.sharedDraftEnabled){source.sharedDraftGeneration=port;shared=mountSharedDraft({app,field,source,storage,onExpired:expire,onIssue:text=>paint(text),pendingRequestId:pending?.requestId});source.sharedDraft=shared;}
 view.resize();
 let initialCheck=false;
 function auxiliary(kind){
  if(kind==='usage'){app.dispatchEvent(new Event('sea-usage-toggle'));return;}
  if(onAuxiliary)onAuxiliary(kind,{field});
  else paint(({attachments:'附件与更多',voice:'语音输入',usage:'用量与模型',model:'连接与模型',think:'推理设置'})[kind]+'尚未接入。');
 }
 function tools(){view.paintTools({onUsage:()=>auxiliary('usage'),onModel:()=>auxiliary('model'),onThink:()=>auxiliary('think')});}
 function schedule(){
  clearTimeout(timer);
  if(disposed||expired||pending||busy||stale||reading||readState.pending||document.hidden)return;
  timer=setTimeout(poll,source.generation()?.busy?1500:8000);
 }
 async function poll(){
  if(disposed||expired||pending||busy||stale||document.hidden)return;
  try{if(!reading&&await source.changed())await sync(true);if(source.generation()?.busy)await approvals?.read();}
   catch(error){stale=true;paint(errorMessage(error,'读取失败，请重试。'));}
  finally{schedule();}
 }
 async function sync(changed=false){
  if(disposed||expired||reading||readState.pending||busy||pending||stale||document.hidden)return false;
  reading=true;paint('');
  let ok=false;
  try{ok=await refresh();if(!ok)stale=true;}
  catch{stale=true;}
   finally{reading=false;paint(stale?'刷新失败，请重试。':'');}
  return ok;
 }
 function visible(){
  if(document.hidden){clearTimeout(timer);return;}
  if(disposed||expired||busy||reading||readState.pending)return;
  if(pending||stale)void run(null,true);else void sync();
 }
 document.addEventListener('visibilitychange',visible,{signal:listeners.signal});
 window.addEventListener('pagehide',()=>{draft.release();shared?.release();},{signal:listeners.signal});
 window.addEventListener('pageshow',e=>{if(e.persisted)visible();},{signal:listeners.signal});
 window.addEventListener('online',visible,{signal:listeners.signal});
 function phase(){return expired||readState.issue==='expired'?'expired':busy?'sending':pending?'unknown':stale?'refresh-failed':source.generation()?.recall?'recall-choice':source.generation()?.failed?'failed':'idle';}
 function paint(text){
  if(disposed)return;
  if(text!==undefined)notice=text;
  schedule();
  const head=source.generation();
  let label=notice;
  if(expired||readState.issue==='expired')label='登录已过期，请重新登录。';
   else if(!busy&&readState.issue)label=errorMessage(readState.issue,'读取失败，请重试。');
   else if(!busy&&pending&&!label)label='发送结果未确认。';
   else if(!busy&&!pending&&!stale&&head?.busy)label='另一端正在回复，请稍后发送。';
   else if(!head&&!label)label='正在读取聊天…';
  const canStop=busy&&!!stopControl&&stopControl.ticket===pending;
  if(canStop){
   view.setStop(stopControl.run,{disabled:stopControl.stopping,label:stopControl.label||'停止'});
  }else{
   view.setStop(null);
   send.disabled=expired||!!readState.issue||!!readState.pending||busy||reading||!!pending||stale||!head||head.busy||head.failed||head.awaiting;
  }
  actions.replaceChildren();
  function action(label,fn,attr){actions.append(button(label,fn,{...(attr?{[attr]:''}:{}),disabled:busy||reading||!!readState.pending}));}
  statusText.textContent=label;
  original.hidden=busy||!pending||!(submitted?.text??pending?.input?.text);original.textContent=pending?submitted?.text??pending.input?.text??'':'';
  if(!busy&&!reading){
   if(expired||readState.issue==='expired')action('重新登录',()=>onExpired());
    else if(pending)action('查看发送结果',()=>run(null,true),'data-send-check');
    else if(stale)action('重新读取',()=>run(null,true),'data-send-reread');
   else if(head?.recall){
     statusText.textContent='';
     action('重新读取记忆',()=>run('retry',false,head),'data-recall-retry');
     action('直接回复',()=>run('send',false,head),'data-send-direct');
   }else if(head?.failed){
     statusText.textContent='';
    if(head.retry)action('重新生成回复',()=>run('resume',false,head),'data-generation-recover');
    else if(head.reviewedRetry&&head.reviewRetry&&retryReview)action('查看操作并重试',()=>retryReview.open(),'data-generation-review');
     else statusText.textContent='请先查看本轮操作。';
     if(typeof port.continueFailed==='function'&&!head.busy)action('继续聊天',continueAfterFailure,'data-generation-continue');
   }else if(head?.awaiting&&!head.busy){
    action('生成回复',()=>run('generate',false,head),'data-generation-awaiting');actions.lastElementChild.classList.add('sea-regen-btn');
   }
  }
  status.hidden=!statusText.textContent&&!actions.children.length&&!stale&&!head?.failed&&!approvals?.visible;
  status.classList.toggle('is-streaming',busy&&!statusText.textContent&&!approvals?.visible);
  app.dispatchEvent(new Event('sea-chat-activity'));
 }
 async function continueAfterFailure(){
  if(disposed||expired||busy||reading||pending||stale||readState.pending||readState.issue)return;
  const before=source.generation();if(!before?.failed||before.busy)return;
  busy=true;paint('');let message='';
  try{
   const read=await refresh(),head=source.generation();if(!read||!head?.failed||head.busy||head.turnId!==before.turnId||head.version!==before.version){message='聊天已经变化，请重新核对本轮记录。';return;}
   const result=await port.continueFailed(head);if(disposed)return;
   const updated=await refresh();if(!updated){stale=true;message='保留结果还未读到，请重新读取聊天。';}
   else if(result.outcome!=='confirmed')message='保留结果尚未确认，已读取最新状态，请核对本轮记录。';
  }catch(error){if(error.message==='expired')expire();else{message=error.message??'保留结果尚未确认，请重新读取。';if(!disposed&&!await refresh())stale=true;}}
  finally{busy=false;paint(message);}
 }
 function stream(ticket,event){
  if(disposed||ticket!==pending||!busy)return;
  if(event.type==='started'){
   if(ticket.turnId&&ticket.turnId!==event.turnId)throw Error('轮次不符');
   ticket.turnId=event.turnId;storage.setItem(pendingKey,JSON.stringify(ticket));reply?.start();
   if(!event.guardedStop)return;
   stopControl={ticket,stopping:false,label:'停止',async run(){
    if(disposed||ticket!==pending||stopControl?.ticket!==ticket||stopControl.stopping)return;
    stopControl.stopping=true;stopControl.label='停止中';paint('');
    const stopped=await port.stop(ticket).catch(()=>false);
    if(!disposed&&ticket===pending&&stopControl?.ticket===ticket){stopControl.stopping=stopped;stopControl.label=stopped?'停止中':'停止';reply?.status(stopped?'正在停止…':'停止未确认，请等待回执。');paint('');}
   }};paint('');
  }else if(event.type==='text_delta'){
   statusText.textContent='';reply?.append(event.text);
  }else if(event.type==='phase'){
   reply?.phase(event.phase,event.label);
  }else if(event.type==='serein_recall_retry'){
   statusText.textContent='';reply?.phase('recall',`正在重新召回记忆 · 第 ${event.attempt} 次`);
  }else if(event.type==='tool_approval_required'){approvals?.accept(event.approval);statusText.textContent='工具等待确认，原消息和请求保留。';status.hidden=false;reply?.status('工具等待确认…');}
   else if(['done','failed'].includes(event.type)){stopControl=null;view.setStop(null);actions.replaceChildren();reply?.status(event.type==='failed'?failureSummary(event.failureNotice,event.code).title:'');void approvals?.read();}
 }
 async function run(choice,checkOnly=false,head=source.generation(),callRequest){
  if(disposed||expired||readState.issue==='expired'||readState.pending||busy||reading||(!checkOnly&&(pending||stale)))return {outcome:'rejected',reason:'聊天尚未就绪，请核对原请求或等当前回复结束。'};
  const text=callRequest?.text??field.value,clickedRevision=revision;
  busy=true;stopControl=null;paint(checkOnly?'正在核对…':'');
  let message='',resultForCaller={outcome:'rejected',reason:'聊天尚未就绪，这句话没有发送。'};
  try{
   const media=!checkOnly&&!callRequest?await beforeSend?.({choice,head,text}):null;
   if(media===false)return resultForCaller;
   if(!checkOnly&&!choice&&!callRequest&&(clickedRevision!==revision||field.value!==text)){message='文字已有变化，尚未发送，请核对后手动发送。';return resultForCaller;}
   if(!checkOnly){
    const cmd=port.prepare(head,text,choice,media?.images,media?.files,callRequest?.call,callRequest?.soundStreamId),ticket={requestId:cmd.body.requestId,turnId:cmd.turnId,draftScope:source.draftScope};
    if(callRequest)ticket.call=callRequest.call.id;
    if(!choice&&!callRequest&&!draft.sent(ticket.requestId)){message=draft.requiresEdit?'返回的旧页面尚未发送。请刷新页面，或重新编辑文字后再发送。':'草稿未能安全保留，尚未发送。请核对当前内容后手动发送。';return;}
    if(!choice&&!callRequest&&shared){
     const submittedText=field.value;
     ticket.sharedDraft=await shared.beforeSend(ticket.requestId);
     if(!ticket.sharedDraft||field.value!==submittedText){draft.rejected(ticket.requestId);if(ticket.sharedDraft)await shared.rejected(ticket.sharedDraft);message='共用草稿未确认或文字已有变化，尚未发送，请核对后手动发送。';return;}
    }
    if(!choice)ticket.input={text,images:media?.images,files:media?.files};
    try{storage.setItem(key,JSON.stringify(ticket));}catch(error){if(!ticket.call)draft.rejected(ticket.requestId);if(ticket.sharedDraft)await shared?.rejected(ticket.sharedDraft);throw error;}
    pending=ticket;pendingKey=key;
    resultForCaller={outcome:'unknown',requestId:ticket.requestId};
    submitted=choice||callRequest?null:{revision,text,media};
    if(!choice){if(submitted){submitted.media?.submitted?.();field.value='';view.resize();}reply?.submitted({...ticket,...ticket.input});}
    else reply?.start();
    if(callRequest){let resolveStart;activePhone={callId:ticket.call,ticket,started:new Promise(resolve=>resolveStart=resolve),resolveStart};}
    const sent=await port.send(cmd,event=>{
     stream(ticket,event);
     if(event.type==='started'){
      if(activePhone?.ticket===ticket)activePhone.resolveStart(event.guardedStop?ticket:null);
      callRequest?.onStarted?.();
     }
    });
    if(sent==='rejected'||sent?.outcome==='rejected'){
     if(disposed)return resultForCaller;
     storage.removeItem(pendingKey);pending=null;reply?.clear();
     if(!ticket.call)draft.rejected(ticket.requestId);
     submitted?.media?.rejected?.();
     if(submitted?.revision===revision&&!field.value){field.value=submitted.text;view.resize();}
     if(ticket.sharedDraft)await shared?.rejected(ticket.sharedDraft);
     message=sent==='rejected'?'内容已变化，请重新读取。':errorMessage(sent,'消息未发送，请检查内容。');
     resultForCaller={...(typeof sent==='object'?sent:{}),outcome:'rejected',requestId:ticket.requestId,reason:message};
    }
   }
   if(disposed)return resultForCaller;
   if(pending){
    const result=await port.check(pending);
    if(disposed)return resultForCaller;
    if(result.turnId){pending.turnId=result.turnId;storage.setItem(pendingKey,JSON.stringify(pending));}
    if(!['confirmed','reply-incomplete'].includes(result.outcome)){
     void approvals?.read();
     message=result.outcome==='pending'?'回复仍在进行。':'发送结果未确认。';return {...result,requestId:pending.requestId};
    }
    const requestId=pending.requestId,sharedTicket=pending.sharedDraft;
    resultForCaller={...result,requestId};
    const phone=pending.call;
    storage.removeItem(pendingKey);pending=null;
    submitted?.media?.confirmed?.();
    if(sharedTicket)await shared?.confirmed(sharedTicket);
    if(!phone){if(draft.enabled){if(draft.confirmed(requestId,revision!==(submitted?.revision??0)))view.resize();}
    else if(submitted?.revision===revision&&submitted.text===field.value){field.value='';view.resize();}}
    submitted=null;message='';
   }
   stale=true;
   if(await refresh()){
    stale=false;reply?.clear();
    if(callRequest&&resultForCaller.outcome==='confirmed'){
     const turn=readState.turns?.find(t=>t.id===resultForCaller.turnId&&t.phoneSessionId===callRequest.call.id);
     const candidate=turn?.candidates.find(c=>c.id===resultForCaller.candidateId&&c.id===turn.selectedCandidateId);
     const first=candidate?.replyVersions[0];
     // The receipt identifies the candidate created by this request. Later edits append versions.
     if(first&&!first.discardedAsError&&first.id===candidate.selectedReplyVersionId)resultForCaller.messageId=first.id;
    }
   }
   else message='刷新失败，请重新读取。';
  }catch(e){
   if(e.message==='expired')expire();
   message=pending?'连接中断，发送结果未确认。':stale?'请重新读取聊天。':errorMessage(e,'消息未发送，请重试。');
   if(pending)reply?.status('发送结果未确认。');
  }finally{
   if(activePhone){activePhone.resolveStart(null);activePhone=null;}
   busy=false;stopControl=null;paint(message);
  }
  return resultForCaller;
 }
 tools();paint();
 return {field,paint,sync,forgetDraft:()=>draft.forget(),snapshot:()=>({pending:pending?{...pending}:null,busy,stale,reading,revision,phase:phase()}),
  async sendCall(request){
   if(!request?.text?.trim()||!request.call?.id)return {outcome:'rejected',reason:'电话文字或会话编号无效。'};
   return run(null,false,source.generation(),request);
  },
  async checkCall(requestId){
   if(disposed||expired||busy||reading||readState.pending||!requestId)return {outcome:'unknown'};
   if(pending?.requestId===requestId&&pending.call)return run(null,true);
   return port.check({requestId});
  },
  stopCall(sessionId){
   const active=activePhone;if(!active||active.callId!==sessionId)return false;
   return active.stop??=active.started.then(ticket=>{
    if(disposed||!ticket||activePhone!==active||pending!==ticket||stopControl?.ticket!==ticket)return false;
    return port.stop(ticket).catch(()=>false);
   });
  },
  readState(value){readState=value;if(pending?.turnId&&value.turns?.some(turn=>turn.id===pending.turnId))reply?.persisted();if(value.issue)stale=true;else if(value.loaded&&!value.pending&&!busy){stale=false;if(!pending)reply?.clear();}paint();if(value.loaded&&!value.pending&&(source.generation()?.busy||approvals?.visible))void approvals?.read();
   if(value.loaded&&!value.pending&&!value.issue&&!initialCheck){initialCheck=true;if(pending&&source.draftScope)queueMicrotask(()=>{if(!document.hidden)void run(null,true);});}
  },
  setDevice(next){app.dispatchEvent(new Event('sea-usage-close'));view.setDevice(next);tools();paint();},
  dispose(){disposed=true;clearTimeout(timer);listeners.abort();retryReview?.dispose();shared?.dispose();approvals?.dispose();reply?.dispose();view.dispose();}
 };
}
