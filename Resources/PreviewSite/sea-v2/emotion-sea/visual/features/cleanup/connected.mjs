import {reviewCleanup} from '../../../../core/transport/cleanup.mjs';
import {begin,loadStyle,el,button,note,toggle,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';

export function mountConnectedCleanup(ctx){
 const root=begin(ctx.host,'cleanup');loadStyle(new URL('./page.css',import.meta.url));root.dataset.featureDepth='3';
 const state=ctx.state.get('connected-cleanup')??{count:0,allow:false,revision:0,key:null,expanded:new Set(),submitted:null,status:''};ctx.state.set('connected-cleanup',state);
 let disposed=false,confirming=false,working=false,resource;
 resource=createFeatureResource({scope:'cleanup',port:ctx.features,onChange:()=>resource&&render()});
 const snapshot=()=>resource.snapshot(),rows=()=>snapshot().value?.rows??[],busy=()=>working||!!snapshot().pending;
 const expired=()=>snapshot().value?.expiresAt!=null&&Date.now()>=Date.parse(snapshot().value.expiresAt);
 const writable=()=>snapshot().status==='ready'&&snapshot().capabilities.cleanup===true&&!!snapshot().value?.chatId&&!state.needsPreview&&!expired()&&!busy();
 function resetSelection(){state.count=0;state.allow=false;state.revision++;}
 function reconcile(){
  const s=snapshot();if(s.status==='ready'){
   const key=JSON.stringify([s.value?.chatId,s.version]);
   if(state.key!==key){if(state.key!==null&&!state.needsPreview)state.status='预览范围已更新，请重新选择移出位置。';resetSelection();state.key=key;}
  }
  if(state.submitted&&!state.submitted.handled&&!s.pending&&['confirmed','closed','rejected'].includes(s.result?.outcome)){
   state.submitted.handled=true;resetSelection();state.status=s.result.outcome==='confirmed'?'移出已确认，原话仍保留在聊天记录中。':s.result.outcome==='closed'?'原请求已封存，没有确认移出；请重新预览。':'移出未获确认：'+(s.result.reason??'操作被拒绝')+'。请重新读取预览。';state.needsPreview=s.result.outcome==='rejected';
  }
 }
 function render(){
  if(disposed||confirming)return;reconcile();const s=snapshot(),all=rows(),selected=all.slice(0,state.count);
  const options=el('div',{class:'cleanup-options','aria-label':'移出截止轮次'});
  for(const [i,row]of all.entries()){
   const choice=button('',()=>{if(!writable())return;state.count=state.count===i+1?0:i+1;state.revision++;state.status='';render();},{class:'cleanup-choice','data-cutoff':i+1,'aria-pressed':state.count===i+1,disabled:!writable()});
   const label=row.covered===true?'本轮已形成 Event':row.state==='deferred'?'本轮暂缓整理':'本轮状态未确认';
   choice.append(el('span',{class:'cleanup-main'},el('span',{},[row.time,label].filter(Boolean).join(' · ')),row.eventId!=null?el('span',{class:'cleanup-events'},el('span',{class:'cleanup-event'},'Event '+row.eventId),row.split?el('small',{},'在此移出会切开 Event'):null):null),el('span',{class:'cleanup-check','aria-hidden':'true'},'✓'));
   const open=state.expanded.has(row.turnId),original=el('div',{class:'cleanup-original',hidden:!open});
   if(open)original.append(el('strong',{},'用户'),el('pre',{},row.userText??'本轮用户原话尚未提供。'),el('strong',{},'回复'),el('pre',{},row.replyText??'本轮回复原话尚未提供。'));
   options.append(el('section',{},el('div',{class:'cleanup-row'},choice,button(open?'▼':'▶',()=>{open?state.expanded.delete(row.turnId):state.expanded.add(row.turnId);render();},{class:'cleanup-expand','aria-label':'展开本轮原话：'+(row.time??row.turnId),'aria-expanded':open})),original));
  }
  const consent=toggle('允许同时移出未形成 Event 或状态未确认的原话',state.allow,value=>{if(!writable())return;state.allow=value;state.revision++;state.status='选择或授权已变化，请重新确认。';render();});consent.querySelector('input').disabled=!writable();
  const scope=state.count?`将移出前 ${state.count} 轮${selected.every(r=>Number.isFinite(r.tokens))?'，约 '+selected.reduce((n,r)=>n+r.tokens,0)+' tokens':''}；${selected.every(r=>r.covered===true)?'均已形成 Event':'含尚未完全形成 Event 的原话'}。`:'尚未选择移出范围。';
  const labels={unread:'尚未读取移出预览。',loading:'正在读取移出预览，已有原话保留。',failed:'移出预览读取失败，已有原话保留。',expired:'登录已过期，原话保留。',unavailable:'原话移出接口尚未接入。'};
  let status=labels[s.status]??state.status;
  if(s.issue==='saved-refresh')status='移出已确认，页面尚未读回；只重新读取，不重复移出。';
  else if(s.pending)status=s.working?'正在核对或提交移出，原话仍保留。':'移出结果待核对，原话保留；不会重复提交。';
  else if(expired())status='移出预览已过期，请重新读取。';
  root.replaceChildren(note('选择移出截止位置；原话仍保留在聊天记录中。同一编号属于同一个 Event。'),options,el('p',{class:'cleanup-selection',role:'status'},scope));
  if(!all.length&&s.status==='ready')root.append(el('p',{class:'sf-note'},'当前没有可移出的原话。'));
  if(selected.at(-1)?.split)root.append(el('p',{class:'cleanup-warning',role:'status'},'这个截止位置会切开 Event；可换一个位置将原话留在一起。'));
  root.append(consent,button('确认移出所选原话',()=>submit(),{class:'sf-primary',disabled:!writable()||!state.count}),el('p',{class:'sf-status',role:'status'},status));
  if(s.pending)root.append(button('核对移出结果',()=>check(),{disabled:busy()&&s.working,'data-cleanup-check':''}));
  else root.append(button(s.issue==='saved-refresh'?'只重新读取':'重新读取预览',()=>load(),{disabled:working||s.status==='loading','data-cleanup-reload':''}));
 }
 async function submit(){
  if(!writable()||!state.count||confirming)return;
  const s=snapshot(),preview={version:s.version,rows:rows()},chatId=s.value.chatId,expiry=s.value.expiresAt,epoch=state.revision;
  let review;try{review=reviewCleanup(preview,state.count,state.allow,epoch);}catch(error){state.status=error.message;render();return;}
  const selected=rows().slice(0,state.count),range=[selected[0].time??selected[0].turnId,selected.at(-1).time??selected.at(-1).turnId].join(' → ');
  confirming=true;const ok=await confirmation(root,`移出本会话前 ${review.payload.count} 轮（${range}）；原话仍保留在聊天记录中。是否确认？`);confirming=false;
  if(disposed)return;if(!ok){state.status='已取消移出，原话保留。';render();return;}
  const current=snapshot();
  if(!writable()||current.value.chatId!==chatId||current.value.expiresAt!==expiry||!review.confirm({version:current.version,rows:rows()},state.count,state.allow,state.revision)){
   resetSelection();state.needsPreview=true;state.status='会话、范围、版本或授权已变化，请重新读取预览。';render();return;
  }
  state.submitted={chatId,payload:review.payload,handled:false};working=true;state.status='正在移出，原话仍保留。';render();
  try{const result=await resource.submit({kind:'context-cleanup',target:{chatId},payload:review.payload});if(disposed)return;
   if(result.outcome==='rejected'){resetSelection();state.status='移出未获确认：'+(result.reason??'操作被拒绝')+'。请重新读取预览。';}
  }finally{working=false;render();}
 }
 async function check(){if(working||snapshot().working)return;working=true;render();try{await resource.check();}finally{working=false;render();}}
 async function load(){if(busy())return;state.status='';if(await resource.load())state.needsPreview=false;render();}
 render();void resource.load();
 return {resource,beforeClose:()=>!working&&!confirming,dispose(){disposed=true;root.querySelectorAll('dialog').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));resource.dispose();root.remove();}};
}
