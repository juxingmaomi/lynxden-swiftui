export function createSendFlow({field,source,operations,refresh,onChange,getAttachments=()=>[],clearAttachments=()=>{}}){
 let request=null,record=null,phase='idle',message='',busy=false,recallAttempt=0,draftRevision=0,disposed=false;
 const update=()=>{if(!disposed)onChange(snapshot());},snapshot=()=>({request:request?structuredClone(request):null,record,phase,message,busy,recallAttempt,draftRevision});
 const newRequest=()=>({id:crypto.randomUUID(),text:field.value,attachments:structuredClone(getAttachments()),draftRevision,expectedVersion:source.getRuntime().revision});
 const sameDraft=()=>request&&draftRevision===request.draftRevision&&field.value===request.text&&JSON.stringify(getAttachments())===JSON.stringify(request.attachments);
 async function reload(){try{return await refresh();}catch{return false;}}
 async function accepted(){
  if(record.result.outcome==='confirmed'){
   phase=record.result.refresh==='failed'?'saved-refresh-failed':'confirmed';message=phase==='saved-refresh-failed'?'合成发送已确认，页面重读失败；只重读，不重复发送。':'合成发送已确认，等待合成回复。';
   if(sameDraft()){field.value='';clearAttachments();draftRevision++;}
   if(record.result.refresh!=='failed'&&!await reload()){phase='saved-refresh-failed';message='合成发送已确认，页面重读失败；只重读，不重复发送。';}
  }else if(record.result.outcome==='rejected'){phase='failed';message='合成发送明确失败，原文保留。可修改后手动重发。';}
  else{phase=record.result.outcome==='pending'?'pending':'unknown';message=phase==='pending'?'等待过久；已知阶段为等待合成回执。原文与请求身份保留。':'发送结果未知；原文与同一请求身份保留，先核对，不自动重发。';}
  update();
 }
 async function submit({direct=false,retryRecall=false}={}){
  if(disposed||busy)return false;
  if(['unknown','pending','saved-refresh-failed'].includes(phase)){message='这条合成发送尚需核对或只重读，不会再次提交。';update();return false;}
  const runtime=source.getRuntime();if(runtime.activity!=='idle'||runtime.busy){message=runtime.activity!=='idle'?'小克正在读书与整理念头；自主活动不会被打断，忙完再发送。':'小克正在处理合成回复，可等他完成或明确停止。';update();return false;}
  if(!field.value.trim()){message='请先填写合成消息。';update();return false;}
  if((direct||retryRecall)&&(phase!=='recall-choice'||!sameDraft())){message='草稿已变化，这个选择仅适用于原稿；请重新发送新草稿。';update();return false;}
  if(phase==='recall-choice'&&sameDraft()&&!direct&&!retryRecall){message='这条消息已经召回五次，请明确选重新召回或直接发送。';update();return false;}
  if(!sameDraft()||['confirmed','idle'].includes(phase)){request=newRequest();record=null;recallAttempt=0;}
  if(retryRecall)recallAttempt=0;
  busy=true;
  if(!direct){phase='recalling';for(;recallAttempt<5;){recallAttempt++;message=`正在召回合成记忆 ${recallAttempt}/5`;update();let result;try{result=await source.recall({requestId:request.id,text:request.text,attempt:recallAttempt});}catch{result={ok:false};}if(disposed)return false;if(result?.ok)break;if(recallAttempt===5){phase='recall-choice';message='记忆召回已失败五次，原稿保留。请重新召回或直接发送。';busy=false;update();return false;}}}
  phase='submitting';message='正在提交合成消息，等待回执。';update();
  record=await operations.attempt({kind:'send',requestId:request.id,target:{chatId:'synthetic-sea',draftId:request.id},expectedVersion:request.expectedVersion,payload:{text:request.text,attachments:request.attachments}});if(!disposed)await accepted();busy=false;update();return record.result.outcome==='confirmed';
 }
 const onInput=()=>{draftRevision++;};field.addEventListener('input',onInput);
 return {submit,snapshot,markDraftChanged(){draftRevision++;},async check(){
  if(disposed||busy||!record||!['unknown','pending'].includes(phase))return;
  busy=true;update();
  try{
   try{record=await operations.check(record);}
   catch{message='回执核对暂时失败，保留原稿，请稍后再核对。';return;}
   if(disposed)return;
   if(['unknown','pending'].includes(record.result.outcome))message='尚无明确的合成核对结果。保留原稿与请求身份，没有自动重交。';
   else await accepted();
  }finally{busy=false;update();}
 },async reread(){
  if(disposed||busy||phase!=='saved-refresh-failed')return;
  busy=true;update();
  if(await reload()){phase='confirmed';message='已读到合成发送结果；没有再次发送。';}
  else message='已确认发送，页面仍未重读成功。';
  busy=false;update();
 },dispose(){disposed=true;field.removeEventListener('input',onInput);}};
}
