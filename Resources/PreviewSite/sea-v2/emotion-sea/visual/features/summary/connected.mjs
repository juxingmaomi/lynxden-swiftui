import {begin,loadStyle,el,button,note,section,field,toggle,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';

export function mountConnectedSummary(ctx){
 const root=begin(ctx.host,'summary');root.dataset.featureDepth='4';root.dataset.nested=String(!!ctx.nested);loadStyle(new URL('./page.css',import.meta.url));
 const state=ctx.state.get('connected-summary')??{only:false,drafts:new Map(),editor:null,submitted:null,completedRuns:new Set(),status:''};ctx.state.set('connected-summary',state);
 const tasks=el('div'),index=el('div'),list=el('div',{class:'summary-records'}),feedback=el('div');let disposed=false,working=false,confirming=false,resource,dialog=null;
 root.append(note('这里只显示可参与召回的短期摘要；不会把本页全部摘要带给小克。原始聊天仍保留。'),el('div',{class:'summary-toolbar'},button('刷新摘要',()=>load(),{'data-summary-refresh':''}),toggle('只看最近一次回复用到的摘要',state.only,value=>{state.only=value;render();})),feedback,tasks,index,list);
 resource=createFeatureResource({scope:'summary',port:ctx.features,onChange:()=>resource&&render()});
 const key=row=>JSON.stringify([row.summaryId??row.id,row.sliceId]);
 const snap=()=>resource.snapshot(),items=()=>snap().value?.items??[],busy=()=>working||!!snap().pending;
 const allowed=cap=>snap().status==='ready'&&snap().capabilities[cap]===true&&!busy();
 function finish(){
  const s=snap(),submitted=state.submitted;if(!submitted)return;
  if(s.status==='loading'&&s.result?.outcome==='confirmed'&&!s.pending)submitted.readStarted=true;
  if(busy()||s.pending)return;
  if(s.result?.outcome==='confirmed'){
   if(s.result.alreadyCompleted===true&&submitted.kind==='summary-retry')state.completedRuns.add(submitted.target.runId);
   if(s.status!=='ready'||!submitted.readStarted)return;
   if(submitted.kind==='summary-edit'){
    const editor=state.editor&&key(state.editor)===key(submitted.target)?state.editor:state.drafts.get(key(submitted.target)),latest=items().find(item=>key(item)===key(submitted.target));
    if(editor&&latest){editor.version=s.version;editor.original=latest.text;editor.originalTags=[...(latest.tags??[])];
     if(editor.text===submitted.payload.text&&JSON.stringify(editor.tags)===JSON.stringify(submitted.payload.tags)){state.drafts.delete(key(editor));if(state.editor===editor)closeEditor(false);}}
   }else if(submitted.kind==='summary-delete'){state.drafts.delete(key(submitted.target));if(state.editor&&key(state.editor)===key(submitted.target))closeEditor(false);}
   const count=value=>Array.isArray(value)?value.length:value;
   state.status=s.result.alreadyCompleted===true?'这批总结已经完成，没有重复总结。':submitted.kind==='summary-index'&&s.result.indexed!=null?`索引操作已确认：已补齐 ${count(s.result.indexed)} 条${s.result.failed!=null?'，失败 '+count(s.result.failed)+' 条':''}。`:submitted.kind==='summary-edit'?(s.result.indexed===false?'摘要已保存，语义索引尚未补齐。':'摘要修改已确认。'):submitted.kind==='summary-delete'?'摘要删除已确认。':'总结操作已确认。';
   state.submitted=null;
  }else if(['rejected','closed'].includes(s.result?.outcome)){state.status=s.result.outcome==='closed'?'原操作已封存，没有确认完成。':'操作明确失败，原摘要和修改保留。'+(s.result.reason?' '+s.result.reason:'');state.submitted=null;}
 }
 function render(){
  if(disposed||confirming)return;finish();const s=snap(),labels={unread:'尚未读取摘要。',loading:'正在读取摘要，已有内容和修改保留。',failed:'摘要读取失败，已有内容和修改保留。',expired:'登录已过期，摘要和修改保留。',unavailable:'摘要接口尚未接入。'};
  let status=labels[s.status]??state.status;if(s.issue==='saved-refresh')status='操作已确认，摘要列表尚未读回；只重新读取，不重复提交。';else if(s.pending)status=s.working?'正在提交或核对摘要操作。':'摘要操作结果待核对，保留原请求，不重复提交。';
  feedback.replaceChildren(el('p',{class:'sf-status',role:'status'},status));
  if(s.pending)feedback.append(button('核对摘要结果',()=>check(),{'data-summary-check':'',disabled:working||s.working}));
  else if(['failed','expired','unavailable'].includes(s.status))feedback.append(button(s.issue==='saved-refresh'?'只重新读取':'重新读取摘要',()=>load(),{'data-summary-reload':'',disabled:working}));
  root.querySelector('[data-summary-refresh]').disabled=busy()||s.status==='loading';
  tasks.replaceChildren(...(s.value?.runs??[]).map(run=>section(run.title??'未完成总结',el('span',{class:'summary-tag'},run.status??'状态未提供'),note(run.reason??''),run.lastAttemptAt?note('最近尝试：'+run.lastAttemptAt):null,button(state.completedRuns.has(run.id)||run.alreadyCompleted===true?'这批已经完成':'重试这批总结',()=>submit('summary-retry',{runId:run.id},{}),{disabled:!allowed('retry')||run.retryable===false||run.status==='completed'||run.alreadyCompleted===true||state.completedRuns.has(run.id)}),el('details',{class:'summary-fold'},el('summary',{},'查看上次交给总结模型的内容'),el('pre',{},run.requestText??'请求内容尚未提供。')))));
  index.replaceChildren(section('向量索引',note(s.value?.pendingVectors!=null?'等待补齐 '+s.value.pendingVectors+' 条语义索引。':'索引状态尚未提供。'),s.value?.embeddingConfigured===false?note('向量模型尚未配置。'):null,button('补齐摘要的语义索引',()=>submit('summary-index',{memoryId:s.value.memoryId},{ids:items().filter(item=>item.vectorStatus!=='ready').map(item=>item.sliceId)}),{disabled:!allowed('index')||s.value?.embeddingConfigured!==true||!s.value?.memoryId||!(s.value?.pendingVectors>0)})));
  const shown=items().filter(item=>!state.only||item.recalled===true);
  list.replaceChildren(...shown.map(item=>section('摘要 '+(item.index??''),
   el('div',{class:'summary-tags'},el('span',{class:'summary-tag'},'可参与召回'),el('span',{class:'summary-tag'},item.recalled==null?'最近召回状态未提供':item.recalled?'最近一次回复已用到':'最近一次回复未用到'),el('span',{class:'summary-tag'},item.vectorStatus==null?'索引状态未提供':item.vectorStatus==='ready'?'可按意思搜索':'语义索引未就绪'),...(item.tags??[]).map(tag=>el('span',{class:'summary-tag'},tag))),
   el('p',{class:'summary-record-text','data-summary-id':item.id},item.text),
   el('div',{class:'sf-actions'},button('编辑这条',()=>openEditor(item),{disabled:busy()}),button('删除这条',()=>remove(item),{disabled:!allowed('delete')})),
   el('details',{class:'summary-fold'},el('summary',{},'来源编号与交接记录'),el('pre',{},JSON.stringify({summaryId:item.id,sliceId:item.sliceId,sourceRefs:item.sourceRefs??[]},null,2)))
  )));
  if(!shown.length&&s.status==='ready')list.append(note(state.only&&items().some(item=>item.recalled==null)?'最近召回状态未提供。':state.only?'最近一次回复没有用到当前可用的摘要。':'当前没有可参与召回的摘要。'));
  updateEditor();
 }
 function openEditor(item){
  if(disposed||state.editor)return;state.editor=state.drafts.get(key(item))??{id:item.id,sliceId:item.sliceId,version:snap().version,original:item.text,originalTags:[...(item.tags??[])],text:item.text,tags:[...(item.tags??[])]};createEditor();
 }
 function createEditor(){
  const editor=state.editor;if(!editor||dialog||disposed)return;
  dialog=el('dialog',{class:'summary-editor','aria-label':'编辑这条短期记忆'});const text=field('短期记忆正文',editor.text,'textarea',{maxlength:100000,required:true}),tags=field('记忆标签',editor.tags.join(', '));
  text.input.oninput=()=>{editor.text=text.input.value;updateEditor();};tags.input.oninput=()=>{editor.tags=tags.input.value.split(/[,，]/).map(value=>value.trim()).filter(Boolean);updateEditor();};
  dialog.append(el('header',{},el('h2',{},'编辑这条短期记忆'),button('取消',closeEditor)),note('只修改这条短期摘要，原始聊天和长期记忆仍保留。'),text.root,tags.root,el('div',{class:'summary-review'}),el('div',{class:'sf-actions'},button('保存修改',()=>submit('summary-edit',{summaryId:editor.id,sliceId:editor.sliceId},{text:editor.text,tags:editor.tags}),{'data-summary-save':'',class:'sf-primary'})),feedback);
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeEditor();});root.append(dialog);dialog.showModal();updateEditor();text.input.focus();
 }
 function updateEditor(){
  if(!state.editor)return;if(!dialog){createEditor();return;}const editor=state.editor,s=snap(),changed=editor.version!==s.version;
  dialog.querySelector('[data-summary-save]').disabled=!allowed('edit')||changed||!editor.text.trim()||s.issue==='saved-refresh';
  const review=dialog.querySelector('.summary-review');review.replaceChildren();
  if(changed){const latest=items().find(item=>key(item)===key(editor));review.append(note('摘要已更新，旧原文和修改保留，请核对最新内容。'),el('details',{},el('summary',{},'编辑开始时的原文'),el('pre',{},editor.original)),el('details',{open:true},el('summary',{},'最新内容'),el('pre',{},latest?.text??'这条摘要已经移除。')));
   if(latest&&s.status==='ready')review.append(button('核对好了，保留我的修改',()=>{editor.version=s.version;editor.original=latest.text;editor.originalTags=[...(latest.tags??[])];updateEditor();},{disabled:busy()}));}
  if(s.issue==='saved-refresh')review.append(note('摘要修改已确认，列表尚未读回；只重新读取，不重复保存。'));
 }
 function closeEditor(preserve=true){if(state.editor&&preserve)state.drafts.set(key(state.editor),state.editor);state.editor=null;root.insertBefore(feedback,tasks);dialog?.close();dialog?.remove();dialog=null;}
 async function remove(item){
  if(!allowed('delete')||confirming)return;const version=snap().version;confirming=true;
  const approved=await confirmation(root,'删除这条短期记忆？\n'+item.text);confirming=false;if(disposed)return;
  if(!approved){state.status='已取消删除，摘要保留。';render();return;}
  if(version!==snap().version||!allowed('delete')){state.status='摘要列表已变化，请核对后再删除。';render();return;}
  await submit('summary-delete',{summaryId:item.id,sliceId:item.sliceId},{});
 }
 async function submit(kind,target,payload){
  const cap={'summary-retry':'retry','summary-index':'index','summary-edit':'edit','summary-delete':'delete'}[kind];if(!allowed(cap))return;
  if(kind==='summary-edit'&&(state.editor?.version!==snap().version||!payload.text.trim()))return;
  state.submitted=structuredClone({kind,target,payload});working=true;state.status='正在提交摘要操作…';render();
  try{await resource.submit({kind,target,payload});}finally{working=false;render();}
 }
 async function check(){if(working||snap().working)return;working=true;render();try{await resource.check();}finally{working=false;render();}}
 async function load(){if(busy())return;state.status='';await resource.load();render();}
 render();void resource.load();
 return {resource,beforeClose:()=>!confirming,dispose(){disposed=true;if(state.editor)state.drafts.set(key(state.editor),state.editor);root.querySelectorAll('.sf-confirm').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));dialog?.remove();resource.dispose();root.remove();}};
}
