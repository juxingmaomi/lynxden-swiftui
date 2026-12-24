import {requestId as freshId} from '../../../../core/request-id.mjs';
import {begin,loadStyle,el,button,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {notesList} from './model.mjs';
import {noteTime} from './time.mjs';

// The page owns drafts only. Write identities, receipts and accepted values belong to the resource.
export function mountConnectedNotes(ctx){
 const root=begin(ctx.host,'notes');loadStyle(new URL('./page.css',import.meta.url));
 const state=ctx.state.get('connected-notes')??{query:'',filter:'all',sort:'new',editor:null,drafts:new Map(),submitted:null,status:''};ctx.state.set('connected-notes',state);
 let disposed=false,working=false,confirming=false,resource;
 root.dataset.pageTitle='便签';root.dataset.pageSubtitle='只给自己看，不会发给小克';
 const headerTools=el('div',{class:'pn-head-actions'},button('↻',()=>load(),{'aria-label':'刷新便签'}));
 resource=createFeatureResource({scope:'notes',port:ctx.features,onChange:()=>resource&&render()});
 const snapshot=()=>resource.snapshot(),items=()=>snapshot().value?.items??[],locked=()=>working||!!snapshot().pending;
 const writeable=()=>snapshot().status==='ready'&&snapshot().capabilities?.save===true&&!locked();
 function statusNodes(){
  const s=snapshot(),labels={unread:'尚未读取便签。',loading:'正在读取便签，已有内容和草稿保留。',failed:'便签读取失败，已有内容和草稿保留。',expired:'登录已过期，便签和草稿保留。',unavailable:'便签接口尚未接入。'};
  const nodes=[el('p',{class:'pn-status',role:'status'},state.status||labels[s.status]||'')];
  if(s.pending){nodes.push(el('p',{class:'pn-status'},'操作结果待核对，保留同一请求身份，不自动重复提交。'),button('核对便签结果',()=>check(),{'data-notes-check':'',disabled:working}));if(state.submitted?.kind==='notes-save'){nodes.push(el('details',{},el('summary',{},'提交时的原文'),el('pre',{},state.submitted.text)));if(!state.editor)nodes.push(button('查看未确认原文',()=>{state.editor=state.drafts.get(state.submitted.id)??{id:state.submitted.id,creating:true,text:state.submitted.text,original:'',version:s.version};render();}));}}
  else if(['failed','expired','unavailable'].includes(s.status))nodes.push(button('重新读取',()=>load(),{'data-notes-reload':'',disabled:working}));
  return nodes;
 }
 function render(){
  if(disposed||confirming)return;const s=snapshot();root.dataset.featureDepth=state.editor?'3':'2';headerTools.querySelector('button').disabled=working||s.status==='loading'||!!s.pending;
  if(state.editor)return renderEditor();
  const search=el('input',{type:'search','aria-label':'搜索便签正文或日期',placeholder:'搜索便签正文或日期'});search.value=state.query;
  const list=el('div',{class:'pn-list'});search.oninput=()=>{state.query=search.value;paintList(list);};
  const filters=el('div',{class:'pn-filters',role:'group','aria-label':'便签类型'});
  for(const [id,title]of [['all','全部'],['links','含链接']])filters.append(button(title,()=>{state.filter=id;render();},{'aria-pressed':state.filter===id}));
  const sort=el('select',{'aria-label':'便签排序'},el('option',{value:'new'},'最近更新'),el('option',{value:'old'},'最早更新'));sort.value=state.sort;sort.onchange=()=>{state.sort=sort.value;render();};
  const content=[];if(ctx.device==='phone')content.push(el('div',{class:'pn-search'},search),el('div',{class:'pn-line'},filters,sort));
  content.push(button('+　写一条新的…',()=>open(),{class:'pn-new',disabled:!writeable()}),list);
  paintList(list);root.replaceChildren(...content,...statusNodes());
 }
 function paintList(list){
  list.replaceChildren();const rows=notesList({...state,items:items()});
  if(!rows.length&&snapshot().status==='ready')list.append(el('div',{class:'pn-empty'},el('p',{},items().length?'没有匹配的便签':'还没有便签'),el('p',{},items().length?'清除筛选后，再看看。':'常用的链接、地址、要反复用的一段话，都可以放在这里，用的时候点「复制」。')));
  for(const item of rows)list.append(el('article',{class:'pn-card','data-note-id':item.id},
   button(item.text,()=>open(item),{class:'pn-open','aria-label':'查看便签：'+item.text.slice(0,40)}),
   el('footer',{},el('time',{datetime:item.at},noteTime(item.at)),button('复制',()=>copy(item.text)),button('删除',()=>remove(item),{disabled:locked()||snapshot().status!=='ready'||snapshot().capabilities?.delete!==true}))));
 }
 function open(item){
  const id=item?.id??state.newId??freshId();if(!item)state.newId=id;
  state.editor=state.drafts.get(id)??{id,creating:!item,text:item?.text??'',original:item?.text??'',version:snapshot().version};
  state.status='';render();root.querySelector('textarea')?.focus({preventScroll:true});
 }
 function closeEditor(){if(!state.editor)return;state.drafts.set(state.editor.id,state.editor);state.editor=null;state.status='';render();}
 function renderEditor(){
  const editor=state.editor,s=snapshot(),input=el('textarea',{'aria-label':'便签正文',maxlength:20000,placeholder:'写下要留给自己的文字…'}),count=el('output',{class:'pn-count'},editor.text.length+' / 20000');input.value=editor.text;
  const changed=editor.version!==s.version,save=button('保存',()=>saveEditor(editor),{class:'pn-save',disabled:!editor.text.trim()||!writeable()||changed||!!state.confirmed});
  input.oninput=()=>{editor.text=input.value;count.textContent=editor.text.length+' / 20000';save.disabled=!editor.text.trim()||!writeable()||changed||!!state.confirmed;};
  input.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!save.disabled)void saveEditor(editor);}};
  const nodes=[input,count,el('div',{class:'pn-editor-actions'},button('复制文字',()=>copy(editor.text)),button('取消',closeEditor),save)];
  if(changed){nodes.push(el('p',{class:'pn-status'},'便签已更新，旧原文和修改保留，请核对最新内容。'),el('details',{},el('summary',{},'编辑开始时的原文'),el('pre',{},editor.original)));if(s.status==='ready'){
   const latest=items().find(n=>n.id===editor.id);nodes.push(el('details',{open:true},el('summary',{},'最新内容'),el('pre',{},latest?.text??'这条便签已从列表移除。')),
    button(latest||editor.creating?'核对好了，保留我的修改':'将我的文字另存为新便签',()=>{if(latest||editor.creating){editor.version=s.version;editor.original=latest?.text??'';}else{state.drafts.delete(editor.id);editor.id=freshId();editor.creating=true;editor.original='';editor.version=s.version;}state.confirmed=null;render();},{disabled:locked()}));
  }}
  if(state.confirmed)nodes.push(el('p',{class:'pn-status'},'便签已经保存，列表尚未读回；只重新读取，不重复保存。'),button('只重新读取',()=>load(),{disabled:working}));
  root.replaceChildren(...nodes,...statusNodes());
 }
 async function load(){
  if(disposed||working||snapshot().pending)return;state.status='';await resource.load();
  if(disposed)return;if(snapshot().status==='ready'){const submitted=state.confirmed??(snapshot().result?.outcome==='confirmed'?state.submitted:null);if(submitted)finish(submitted);state.confirmed=null;}render();
 }
 function finish(submitted){
  if(submitted.kind==='notes-save'){
   const editor=state.editor??state.drafts.get(submitted.id);
   if(editor){editor.version=snapshot().version;editor.original=submitted.text;editor.creating=false;
    if(editor.text===submitted.text){state.drafts.delete(editor.id);if(state.editor===editor)state.editor=null;if(state.newId===editor.id)state.newId=null;}}
   state.status='便签已保存。';
  }else{state.drafts.delete(submitted.id);if(state.editor?.id===submitted.id)state.editor=null;state.status='便签已删除。';}
  state.submitted=null;
 }
 async function accept(result,submitted){
  if(disposed)return;
  if(result?.outcome==='confirmed'){
   if(snapshot().status==='ready')finish(submitted);else{state.confirmed=submitted;state.status='操作已确认，列表重读失败；只重新读取，不重复提交。';}
  }else if(result?.outcome==='closed'){state.submitted=null;state.status=result.reason;}else if(result?.outcome==='rejected'){state.submitted=null;state.status='操作明确失败，原便签和修改保留。'+(result.reason?' '+result.reason:'');}
  else state.status='操作结果未知，原便签和修改保留，先核对。';
 }
 async function saveEditor(editor){
  if(disposed||!writeable()||state.editor!==editor||editor.version!==snapshot().version||state.confirmed||!editor.text.trim())return;
  const submitted={kind:'notes-save',id:editor.id,text:editor.text};state.submitted=submitted;working=true;state.status='正在保存，后来输入的文字也会保留。';render();
  try{await accept(await resource.submit({kind:'notes-save',target:{id:editor.id},payload:{text:submitted.text,creating:editor.creating}}),submitted);}
  finally{working=false;if(!disposed)render();}
 }
 async function remove(item){
  if(disposed||locked()||confirming||snapshot().status!=='ready'||snapshot().capabilities?.delete!==true)return;
  confirming=true;const version=snapshot().version;
  const approved=await confirmation(root,'删除这条便签？原聊天不受影响。');confirming=false;
  if(!approved||disposed||locked()){if(!disposed)render();return;}
  if(version!==snapshot().version){state.status='便签列表已变化，请核对后再删除。';render();return;}
  const submitted={kind:'notes-delete',id:item.id};state.submitted=submitted;working=true;state.status='正在删除…';render();
  try{await accept(await resource.submit({kind:'notes-delete',target:{id:item.id},payload:{}}),submitted);}
  finally{working=false;if(!disposed)render();}
 }
 async function check(){
  if(disposed||working||!snapshot().pending)return;working=true;render();
  try{const result=await resource.check();if(state.submitted)await accept(result,state.submitted);}
  finally{working=false;if(!disposed)render();}
 }
 async function copy(text){
  try{if(ctx.onCopyText)await ctx.onCopyText(text);else await navigator.clipboard.writeText(text);if(!disposed){state.status='正文已复制。';render();}}
  catch{if(disposed)return;const field=el('textarea',{readonly:true,'aria-label':'可复制便签正文'});field.value=text;const d=el('dialog',{class:'sea-v2-dialog'},field,button('关闭',()=>d.close()));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();field.focus();field.select();}
 }
 render();void load();
 return {headerTools,resource,modal:ctx.device==='desktop',chrome:true,panelWidth:760,panelHeight:'calc(100dvh - 94px)',headerHeight:83,
  back(){if(state.editor){closeEditor();return true;}return false;},beforeClose(){return !confirming;},
  dispose(){disposed=true;if(state.editor)state.drafts.set(state.editor.id,state.editor);resource.dispose();root.querySelectorAll('dialog').forEach(d=>d.close());root.remove();}};
}
