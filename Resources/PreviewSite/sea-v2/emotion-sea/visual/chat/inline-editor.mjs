import {el,button} from '../shared/dom.mjs';

const coordinates=target=>JSON.stringify([target.chatId,target.turnId,target.entryId,target.side,target.candidateId,target.versionId,target.conversation]);

// A restored editor keeps its original write coordinates. Reading a newer page never rebases a draft.
export function mountInlineEditor({row,version:currentVersion,side,target:currentTarget,operations,refresh,initialText,session,synthetic=false,restricted=false}){
 const bubbles=[...row.querySelectorAll('.message-content>.bubble')],bubble=bubbles[0];if(!bubble)return null;
 const version=session?.version??currentVersion,target=session?.target??currentTarget;
 let conflict=!!session&&(session.conflict||coordinates(target)!==coordinates(currentTarget)||version.text!==currentVersion.text);
 const old=[...bubble.childNodes],rest=bubbles.slice(1).map(node=>({node,next:node.nextSibling}));rest.forEach(({node})=>node.remove());
 const command={kind:side==='user'?'edit-user':'edit-assistant',target,expectedVersion:version.id,payload:{text:version.text}},prior=operations.get(command);
 const field=el('textarea',{'aria-label':'修改内容'});field.value=initialText??prior?.command.payload.text??version.text;
 const status=el('p',{role:'status'}),footer=el('footer'),conflictNote=el('section',{class:'sea-edit-conflict',hidden:!conflict,'aria-label':'编辑冲突'},
  el('p',{},'这条消息或编辑权限已变化。旧原文和修改保留，请取消后按最新内容重新编辑。'),
  el('details',{},el('summary',{},'编辑开始时的原文'),el('pre',{},version.text)),
  el('details',{},el('summary',{},'最新原文'),el('pre',{},currentVersion.text)));
 const form=el('form',{class:'sea-inline-editor'},el('span',{class:'sea-edit-title'},side==='user'?'正在编辑这条提问':'正在编辑这条回复'),field,conflictNote,status,footer);
 let record=prior,disposed=false,pending=!!prior?.pending,finishing=false,readOnly=prior&&(prior.pending||['confirmed','unknown','pending'].includes(prior.result?.outcome)),checking=false;
 const cancel=button('取消',()=>{if(!pending&&!checking)close();}),save=button('保存',()=>commit());footer.append(cancel,save);bubble.replaceChildren(form);
 const autoHeight=()=>{const phone=document.documentElement.dataset.device==='phone',minH=phone?165:190,maxH=Math.min(phone?360:460,Math.round(innerHeight*(phone?.48:.58)));field.style.height='auto';field.style.height=Math.max(minH,Math.min(field.scrollHeight+14,maxH))+'px';};
 field.addEventListener('input',autoHeight);
 save.disabled=conflict||!!readOnly;autoHeight();field.focus({preventScroll:true});form.scrollIntoView({block:'nearest'});
 function close(){
  if(disposed)return;
  bubble.replaceChildren(...old);for(const {node,next}of rest.reverse())bubble.parentElement.insertBefore(node,next?.isConnected?next:null);
  disposed=true;row._editor=null;row.querySelector('.act-edit')?.focus({preventScroll:true});row.dispatchEvent(new CustomEvent('sea-editor-close',{bubbles:true}));
 }
 function reopen(text){
  const current=[...row.ownerDocument.querySelectorAll('.row')].find(n=>(target.entryId?n.dataset.outreach===target.entryId:n.dataset.turn===target.turnId)&&n.dataset.side===side);
  // Later typing after our confirmed write starts against the freshly read version.
  current?._openEditor?.(text);
 }
 function readFailed(){
  finishing=false;readOnly=true;save.hidden=true;cancel.disabled=false;status.textContent='已保存，页面重读失败。只重读，不重复保存。';
  if(footer.querySelector('[data-edit-reread]'))return;
  footer.append(button('只重读',async()=>{
   if(pending||checking)return;
   checking=true;const later=field.value!==record.command.payload.text?field.value:null;finishing=true;
   try{if(await refresh()){if(later)reopen(later);else close();}else{finishing=false;status.textContent='已保存，重读仍失败，原文与修改保留。';}}
   finally{checking=false;}
  },{'data-edit-reread':''}));
 }
 async function finish(){
  if(disposed)return;const result=record.result;
  if(result.outcome==='confirmed'){
   const later=field.value!==record.command.payload.text?field.value:null;
   if(result.refresh==='failed')return readFailed();
   finishing=true;
   if(await refresh()){if(later)reopen(later);else close();}else readFailed();
  }else if(['unknown','pending'].includes(result.outcome)){
   readOnly=true;save.disabled=true;
   status.replaceChildren(result.outcome==='pending'?'等待回执，原文与同一请求身份保留。':'结果未知，原文与同一请求身份保留。',
    el('pre',{class:'sea-pending-original'},record.command.payload.text),button('核对修改回执',async e=>{
     if(checking||pending)return;
     checking=true;const control=e.currentTarget;control.disabled=cancel.disabled=true;
     try{
      record=await operations.check(record);
      if(disposed)return;
      if(['unknown','pending'].includes(record.result.outcome))status.firstChild.textContent=synthetic?'尚无明确合成核对结果；不会自动重交。':'尚无明确核对结果；不会自动重交。';
      else{readOnly=false;save.disabled=conflict;await finish();}
     }catch{if(!disposed)status.firstChild.textContent='核对失败，原文与同一请求身份保留，请稍后再核对。';}
     finally{checking=false;if(!disposed)control.disabled=cancel.disabled=false;}
    },{'data-edit-check':''}));
  }else{
   readOnly=restricted;save.disabled=conflict||restricted;
   if(restricted){
    status.replaceChildren('未保存，当前内容或编辑权限需要核对。旧原文和修改保留。'+(result.reason?' '+result.reason:''),
     el('details',{},el('summary',{},'编辑开始时的原文'),el('pre',{},version.text)),
     button('重读最新内容',async e=>{
      if(checking||pending)return;checking=true;const control=e.currentTarget;control.disabled=true;
      try{if(!await refresh()&&!disposed)status.firstChild.textContent='重读失败，旧原文和修改保留，请稍后再读。';}
      finally{checking=false;if(!disposed)control.disabled=false;}
     },{'data-edit-reload':''}));
   }else status.textContent='保存明确失败，修改保留'+(conflict?'，请按最新内容重新编辑。':'，可修改后重试'+(synthetic?' · 模拟':''))+(result.reason?'：'+result.reason:'');
  }
 }
 async function commit(){
  if(disposed||pending||checking||readOnly||conflict||!field.value.trim())return;
  pending=true;save.disabled=cancel.disabled=true;status.textContent=synthetic?'正在保存 · 模拟':'正在保存…';
  record=await operations.attempt({...command,payload:{text:field.value}});
  pending=false;cancel.disabled=false;if(!disposed)await finish();
 }
 form.addEventListener('submit',e=>{e.preventDefault();void commit();});
 field.addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(e.key==='Escape'&&!pending&&!checking){e.preventDefault();e.stopPropagation();close();}
  else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();void commit();}
 });
 if(prior?.pending){
  save.disabled=cancel.disabled=true;status.textContent=synthetic?'正在保存 · 同一合成请求仍在等待':'正在保存 · 同一请求仍在等待';
  void prior.completion.then(()=>{pending=false;cancel.disabled=false;if(!disposed)void finish();});
 }else if(prior)void finish();
 const api={field,form,get pending(){return pending;},snapshot(){return disposed||finishing?null:{text:field.value,version:structuredClone(version),target:structuredClone(target),conflict};},
  markConflict(reason){conflict=true;save.disabled=true;conflictNote.hidden=false;conflictNote.firstChild.textContent=reason+'。旧原文和修改保留，不能保存到新的消息。';},
  dispose(){disposed=true;}};
 return api;
}
