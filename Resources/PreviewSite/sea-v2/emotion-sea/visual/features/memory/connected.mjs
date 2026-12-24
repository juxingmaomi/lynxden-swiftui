import {requestId as freshId} from '../../../../core/request-id.mjs';
import {begin,loadStyle,el,button,note,section,field,select,toggle,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {mountConnectedAux} from './connected-auxiliary.mjs';
import {paintMemoryConnections} from './connection-editor.mjs';

const tabs=[['summary','什么时候总结'],['retrieval','回想哪些记忆'],['records','可召回的摘要'],['photos','照片转录'],['connections','记忆服务连接'],['aux','副LLM轮换']];
export function mountConnectedMemory(ctx){
 const root=begin(ctx.host,'memory');loadStyle(new URL('./page.css',import.meta.url));
 const state=ctx.state.get('connected-memory')??{tab:'summary',draft:null,original:null,version:null,connections:new Map(),invalid:new Set(),openFolds:new Map(),submitted:null,status:'',manual:false,preview:null};ctx.state.set('connected-memory',state);
 if(tabs.some(([id])=>id===ctx.subsection))state.tab=ctx.subsection;
 const content=el('div',{class:'memory-content'}),tabbar=el('nav',{class:'memory-tabs','aria-label':'短期记忆分类'}),header=el('div',{class:'memory-switch'}),feedback=el('div');
 let disposed=false,working=false,confirming=false,resource,child=null,revision=0,previewSequence=0,leaf=ctx.device!=='phone'||!!ctx.subsection,previewController;
 const leafBar=el('div',{class:'memory-leaf-bar'},button('‹ 短期记忆',()=>{leaf=false;show();}),el('span'));leafBar.hidden=true;root.append(leafBar,header,tabbar,content,feedback);
 resource=createFeatureResource({scope:'memory',port:ctx.features,onChange:()=>{if(resource&&!disposed){adopt();paintFeedback();if(!child)show();}}});
 const snap=()=>resource.snapshot(),busy=()=>working||!!snap().pending,dirty=()=>state.draft&&JSON.stringify(state.draft)!==state.original;
 const canSave=()=>snap().status==='ready'&&!!snap().value?.memoryId&&snap().capabilities.saveSettings===true&&!busy()&&!state.needsReview&&!state.invalid.size;
 function adopt(){
  const s=snap();if(state.submitted&&s.status==='loading'&&s.result?.outcome==='confirmed'&&!s.pending)state.submitted.readStarted=true;if(s.status!=='ready'||!s.value)return;
  if(state.draft===null&&s.value.settings){state.draft=structuredClone(s.value.settings);state.original=JSON.stringify(s.value.settings);state.version=s.version;}
  else if(state.version!==s.version&&s.value.settings){
   if(!dirty()&&state.submitted?.kind!=='memory-settings-save'){state.draft=structuredClone(s.value.settings);state.original=JSON.stringify(s.value.settings);state.version=s.version;state.needsReview=false;}
   else if(state.submitted?.kind!=='memory-settings-save')state.needsReview=true;
   state.preview=null;
  }
  const submitted=state.submitted;if(!submitted||busy())return;
  if(s.result?.outcome==='confirmed'){
   if(s.issue==='saved-refresh'||!submitted.readStarted)return;
   if(submitted.kind==='memory-settings-save'){
    const unchanged=JSON.stringify(state.draft)===JSON.stringify(submitted.payload);if(unchanged&&s.value.settings)state.draft=structuredClone(s.value.settings);
    state.original=JSON.stringify(s.value.settings??submitted.payload);state.version=s.version;state.needsReview=false;
   }else if(submitted.kind==='memory-connection-save'){
    const held=state.connections.get(submitted.target.service);
    if(held&&JSON.stringify(held.value)!==JSON.stringify(submitted.payload))held.version=s.version;else state.connections.delete(submitted.target.service);
   }else if(submitted.kind.startsWith('memory-profile-')){
    const held=state.connections.get(submitted.target.service);if(held){held.version=s.version;held.editor=null;}
   }
   state.status=submitted.kind==='memory-manual-summarize'?'整理操作已确认。':'记忆设置已确认。';state.submitted=null;state.preview=null;
  }else if(['rejected','closed'].includes(s.result?.outcome)){state.status=s.result.outcome==='closed'?'原记忆操作已封存，没有确认完成。':'操作明确失败，已有设置和修改保留。'+(s.result.reason?' '+s.result.reason:'');state.submitted=null;}
 }
 function paintFeedback(){
  if(disposed)return;const s=snap(),labels={unread:'尚未读取记忆设置。',loading:'正在读取记忆设置，已有修改保留。',failed:'记忆设置读取失败，已有修改保留。',expired:'登录已过期，已有记忆设置和修改保留。',unavailable:'记忆接口尚未接入。'};
  let status=labels[s.status]??state.status;if(s.issue==='saved-refresh')status='记忆操作已确认，页面尚未读回；只重新读取，不重复提交。';else if(s.pending)status=s.working?'正在提交或核对记忆操作。':'记忆操作结果待核对，保留原请求，不重复提交。';
  feedback.replaceChildren(el('p',{class:'sf-status',role:'status'},status));
  if(s.pending)feedback.append(button('核对记忆结果',()=>check(),{'data-memory-check':'',disabled:working||s.working}));
  else feedback.append(button(s.issue==='saved-refresh'?'只重新读取':'重新读取记忆设置',()=>load(),{'data-memory-reload':'',disabled:working||s.status==='loading'}));
  if(state.needsReview){feedback.append(note('记忆设置已经更新，旧设置和修改保留，请核对最新内容。'),el('details',{},el('summary',{},'最新记忆设置'),el('pre',{},JSON.stringify(s.value?.settings,null,2))),button('核对好了，保留我的修改',()=>{state.version=s.version;state.original=JSON.stringify(s.value.settings);state.needsReview=false;state.preview=null;show();paintFeedback();},{disabled:s.status!=='ready'||busy()}));}
  updateSaves();
 }
 function changed(){state.status='';updateSaves();}
 function updateSaves(){root.querySelectorAll('[data-memory-save]').forEach(control=>control.disabled=!canSave());}
 const fold=(title,...children)=>el('details',{class:'memory-advanced'},el('summary',{},title),el('div',{class:'memory-advanced-body'},...children));
 function control(key,label,type='number',options={}){const f=field(label,state.draft[key],type,options);f.input.oninput=()=>{state.draft[key]=type==='number'?Number(f.input.value):f.input.value;changed();};return f.root;}
 function checkControl(key,label){return toggle(label,state.draft[key]===true,value=>{state.draft[key]=value;changed();});}
 function jsonControl(key,label){const f=field(label,JSON.stringify(state.draft[key],null,2)??'','textarea');f.input.oninput=()=>{try{state.draft[key]=JSON.parse(f.input.value);state.invalid.delete(key);f.input.setCustomValidity('');}catch{state.invalid.add(key);f.input.setCustomValidity('请填写有效 JSON');}changed();};return el('details',{class:'memory-json'},el('summary',{},label+' · 高级'),f.root);}
 const saveButton=label=>button(label,()=>submit('memory-settings-save',{memoryId:snap().value.memoryId},state.draft),{class:'sf-primary','data-memory-save':'',disabled:!canSave()});
 function summary(){
  const blocks=el('div',{class:'memory-prompts'});
  function paint(){blocks.replaceChildren(...(state.draft.blocks??[]).map((block,i)=>{const f=field('提示词 '+(i+1),block.text,'textarea');f.input.oninput=()=>{block.text=f.input.value;changed();};return el('section',{class:'memory-prompt-block'},el('div',{class:'memory-prompt-head'},toggle('启用提示词 '+(i+1),block.enabled===true,value=>{block.enabled=value;changed();}),select('提示词 '+(i+1)+' 的身份',[['system','系统规则'],['user','用户消息']],block.role,value=>{block.role=value;changed();}).root,button('↑',()=>{[state.draft.blocks[i-1],state.draft.blocks[i]]=[block,state.draft.blocks[i-1]];paint();changed();},{disabled:i===0,'aria-label':'上移提示词 '+(i+1)}),button('↓',()=>{[state.draft.blocks[i+1],state.draft.blocks[i]]=[block,state.draft.blocks[i+1]];paint();changed();},{disabled:i===state.draft.blocks.length-1,'aria-label':'下移提示词 '+(i+1)}),button('删除',async()=>{const version=snap().version;confirming=true;const approved=await confirmation(root,'删除这个总结提示词块？');confirming=false;if(approved&&!disposed&&version===snap().version){state.draft.blocks.splice(i,1);paint();changed();}else if(approved&&!disposed){state.status='记忆设置已变化，请重新核对。';paintFeedback();}})),f.root);}));}paint();
  content.append(fold('手动提前总结 · 可选设置',note('自动摘要仍按既有水位整理。手动提前整理先预览本次范围。'),control('batch','点击提前总结时，最多整理几轮','number',{min:1,max:100})),section('允许总结模型看到什么',...['includeUser','includeAssistant','includeImages','includePrevious','omitCodeBlocks'].map((key,i)=>checkControl(key,['我的聊天正文','小克的回复正文','附带照片的文字转录，不发送原图','附带最近一个摘要切片，帮助衔接','跳过代码块，不把整段代码交给总结模型'][i])),note('工具、工具结果与原生思考不交给总结模型。')),section('你希望它怎样总结',note('{{context}} 与 {{previous_summary}} 由既有总结入口组装。'),blocks,button('＋ 添加提示词块',()=>{state.draft.blocks??=[];state.draft.blocks.push({id:freshId(),role:'system',enabled:true,text:''});paint();changed();})),fold('额外的文字清理规则 · 高级',checkControl('skipUserRules','额外清理规则不处理我的消息'),jsonControl('inputRules','交给总结模型前的清理规则'),jsonControl('outputRules','保存摘要前的清理规则')),saveButton('保存总结设置'),button('现在提前整理一批…',()=>{state.manual=true;state.preview=null;show();},{disabled:snap().capabilities.summarize!==true||typeof ctx.features.preview!=='function'||busy()}));
 }
 function retrieval(){
  content.append(section('每轮带回哪些摘要',checkControl('rag','自动为小克找回短期记忆'),control('recent','固定带上最近几条摘要','number',{min:0}),el('div',{class:'memory-grid'},control('vector','按意思查找：基础条数','number',{min:1}),control('keywords','按关键词查找：最多几条','number',{min:1})),checkControl('bm25','同时按关键词查找（BM25）'),checkControl('rerank','让重排模型再判断相关程度')),section('刚提到的记忆多留几轮',checkControl('echo','开启记忆续留（Anima Echo）'),el('div',{class:'memory-grid'},control('life','普通记忆续留几轮','number',{min:0}),control('importantLife','重要记忆续留几轮','number',{min:0}))),fold('搜索的数量分配与打分 · 高级',checkControl('distributed','多策略选取：兼顾相关、重要和多样的记忆'),el('div',{class:'memory-grid'},...[
   ['minScore','向量相关性的最低分',{step:.01}],['candidateMultiplier','先多找多少倍候选',{min:1}],['importantCount','每种重要标签额外选几条',{min:0}],['diversityCount','多样性策略选几条',{min:0}],['rerankCount','交给重排的候选额度',{min:1}],['echoMaxCount','本轮向量结果与续留的名额',{min:0}],['recentWeight','当前聊天库的加权值',{step:.01}]
  ].map(([key,label,options])=>control(key,label,'number',options)))),fold('词典与搜索用哪些聊天内容 · 高级',checkControl('captureTags','接收总结模型给出的词典更新'),jsonControl('dictionary','人名与关键词词典'),jsonControl('vectorPrompt','按意思搜索时使用的内容'),jsonControl('keywordContent','按关键词搜索时使用的内容'),jsonControl('searchRules','搜索文字的额外清理规则')),saveButton('保存召回设置'));
 }
 function connections(){paintMemoryConnections(ctx,{host:content,snapshot:snap,state,submit,busy,feedback:paintFeedback,refresh:show});}
 function manual(){
  const config=snap().value?.manual,count=field('总结最早多少个完整轮次',state.manualCount??config?.defaultCount??'','number',{min:1,max:config?.maxCount}),preview=el('div',{class:'memory-manual-preview'});
  const captured=state.preview;if(captured)preview.append(el('pre',{},captured.requestText??''),note('本次预览：'+captured.count+' 个完整轮次。'));
  const run=button('总结并滑出这批正文',()=>runManual(),{class:'sf-primary','data-memory-manual-run':'',disabled:!manualReady()});
  count.input.oninput=()=>{previewSequence++;previewController?.abort();state.manualCount=Number(count.input.value);state.preview=null;preview.replaceChildren();run.disabled=true;};
  content.append(section('提前整理旧对话',note('最新一轮保留供编辑。先核对这次完整轮次和原文范围。'),count.root,button('预览这批请求',()=>previewManual(Number(count.input.value)),{'data-memory-preview':'',disabled:working||busy()||snap().status!=='ready'||snap().capabilities.summarize!==true||typeof ctx.features.preview!=='function'||!config?.chatId}),preview,run,button('取消提前整理',()=>{previewSequence++;previewController?.abort();revision++;state.manual=false;state.preview=null;state.status='已取消提前整理，没有提交总结。';show();paintFeedback();})));
 }
 function manualReady(){const p=state.preview,s=snap();return !!p&&s.status==='ready'&&s.capabilities.summarize===true&&!busy()&&p.chatId===s.value?.manual?.chatId&&p.version===s.version&&(!p.expiresAt||Date.now()<Date.parse(p.expiresAt));}
 async function previewManual(count){
  const s=snap(),config=s.value?.manual;if(busy()||typeof ctx.features.preview!=='function'||!config?.chatId||!Number.isInteger(count)||count<1||count>config.maxCount){state.status='请选择当前可预览的完整轮次数。';paintFeedback();return;}
  const own=++previewSequence,query={scope:'memory',kind:'memory-manual-summarize',target:{chatId:config.chatId},payload:{count},expectedVersion:s.version};state.manualCount=count;state.preview=null;previewController?.abort();previewController=new AbortController();working=true;state.status='正在读取本次整理预览…';show();paintFeedback();
  try{const result=await ctx.features.preview(query,{signal:previewController.signal});if(disposed||own!==previewSequence||!state.manual)return;
   if(result.chatId!==config.chatId||result.version!==s.version||snap().version!==s.version||result.count!==count||!Array.isArray(result.turnIds)||result.turnIds.length!==count||!result.previewId)throw Error('整理预览范围已变化');
   state.preview=structuredClone(result);state.status='请核对本次整理预览。';
  }catch(error){if(!disposed&&own===previewSequence){state.status=error.message==='expired'?'登录已过期，整理没有提交。':'整理预览读取失败或已变化，请重新预览。';}}
  finally{working=false;if(!disposed){show();paintFeedback();}}
 }
 async function runManual(){
  if(!manualReady())return;const captured=structuredClone(state.preview),version=snap().version;confirming=true;const approved=await confirmation(root,'整理本会话最早 '+captured.count+' 个完整轮次，并将这批正文滑出当前上下文？');confirming=false;if(disposed)return;
  if(!approved){state.status='已取消提前整理，没有提交总结。';paintFeedback();return;}
  if(!manualReady()||snap().version!==version||JSON.stringify(state.preview)!==JSON.stringify(captured)){state.preview=null;state.status='本次预览已过期或范围已变化，请重新预览。';show();paintFeedback();return;}
  await submit('memory-manual-summarize',{chatId:captured.chatId},{previewId:captured.previewId,count:captured.count,turnIds:captured.turnIds});
 }
 async function show(){
  if(disposed||confirming)return;const own=++revision,active=document.activeElement,label=active?.getAttribute('aria-label'),selection=active?.selectionStart!=null?[active.selectionStart,active.selectionEnd]:null,oldTab=content.dataset.memoryTab;
  if(oldTab&&root.querySelector('.memory-advanced,.memory-json'))state.openFolds.set(oldTab,[...root.querySelectorAll('.memory-advanced[open],.memory-json[open]')].map(detail=>detail.dataset.memoryFold??detail.firstElementChild.textContent));
  child?.dispose?.();child=null;content.replaceChildren();content.dataset.memoryTab=state.tab;root.dataset.directory=String(!leaf);root.dataset.featureDepth=String(ctx.device==='phone'?(leaf?4:3):3);root.dataset.pageTitle=ctx.device==='phone'&&leaf?(tabs.find(([id])=>id===state.tab)?.[1]??'短期记忆'):'短期记忆与连接';leafBar.hidden=ctx.device!=='phone'||!leaf;leafBar.lastChild.textContent=tabs.find(([id])=>id===state.tab)?.[1]??'';
  for(const tab of tabbar.children)tab.setAttribute('aria-selected',String(tab.dataset.tab===state.tab));
  header.replaceChildren();if(state.draft)header.append(fold('撤销本页未保存的修改',note('只放弃未保存的记忆设置，不删除聊天或摘要。'),button('撤销修改并重新读取',()=>undo(),{disabled:busy()})),checkControl('enabled','启用短期记忆'),note('总结和短期摘要检索。暂停后已有记录仍可查看。'));
  if(!leaf)return;
  if(state.tab==='records'||state.tab==='photos'){const module=await import('../'+(state.tab==='records'?'summary':'photos')+'/page.mjs');if(disposed||own!==revision)return;child=module.mountPage({...ctx,host:content,nested:true});}
  else if(state.tab==='aux')child=mountConnectedAux({...ctx,host:content});
  else if(state.tab==='connections')connections();
  else if(state.draft){if(state.manual&&state.tab==='summary')manual();else if(state.tab==='summary')summary();else retrieval();}
  else if(snap().status==='ready')content.append(note('记忆规则与手动整理尚未接入。'));
  if(!child&&state.tab!=='connections'&&state.tab!=='aux'&&snap().capabilities.saveSettings!==true&&!state.manual)root.querySelectorAll('input,select,textarea').forEach(input=>input.disabled=true);
  const open=state.openFolds.get(state.tab)??[];root.querySelectorAll('.memory-advanced,.memory-json').forEach(detail=>detail.open=open.includes(detail.dataset.memoryFold??detail.firstElementChild.textContent));
  if(label){const next=[...root.querySelectorAll('input,textarea,select')].find(input=>input.getAttribute('aria-label')===label);next?.focus({preventScroll:true});if(next&&selection)next.setSelectionRange(...selection);}
  updateSaves();
 }
 for(const [id,label]of tabs){const item=button(label,()=>{previewSequence++;previewController?.abort();state.tab=id;state.manual=false;state.preview=null;leaf=true;show();},{role:'tab','data-tab':id,'aria-selected':String(state.tab===id)});if(ctx.device==='phone')item.replaceChildren(el('span',{class:'memory-tab-label'},label),el('span',{class:'memory-tab-right','aria-hidden':'true'},el('i',{class:'memory-tab-dot'}),el('span',{class:'memory-tab-chevron'})));tabbar.append(item);}
 async function undo(){
  if(busy()||!state.draft)return;const version=snap().version,previous=JSON.stringify(state.draft);confirming=true;const approved=await confirmation(root,'放弃尚未保存的记忆设置，重新读取已保存版本？');confirming=false;if(!approved||disposed)return;
  if(version!==snap().version||previous!==JSON.stringify(state.draft)){state.status='设置或修改已经变化，请重新核对。';paintFeedback();return;}
  state.draft=structuredClone(snap().value.settings);state.original=JSON.stringify(state.draft);state.version=version;state.needsReview=false;state.invalid.clear();await load();
 }
 async function submit(kind,target,payload){
  const s=snap(),action=kind.slice('memory-profile-'.length),cap=kind.startsWith('memory-profile-')?'profile'+action[0].toUpperCase()+action.slice(1):kind==='memory-settings-save'?'saveSettings':kind==='memory-connection-save'?'saveConnection':'summarize';if(s.status!=='ready'||busy()||s.capabilities[cap]!==true||(kind==='memory-settings-save'&&!canSave()))return;
  state.submitted=structuredClone({kind,target,payload});working=true;state.status='正在提交记忆操作…';paintFeedback();
  try{await resource.submit({kind,target,payload:state.submitted.payload});}finally{working=false;adopt();show();paintFeedback();}
 }
 async function check(){if(working||snap().working)return;working=true;paintFeedback();try{await resource.check();}finally{working=false;adopt();show();paintFeedback();}}
 async function load(){if(busy())return;state.status='';await resource.load();adopt();show();paintFeedback();}
 show();paintFeedback();void resource.load();
 return {resource,async beforeClose(){
  if(confirming||disposed)return false;confirming=true;
  const childApproved=await child?.beforeClose?.();if(disposed){confirming=false;return false;}
  const approved=childApproved!==false&&(!dirty()||await confirmation(root,'短期记忆设置尚未保存，确定离开吗？草稿仍保留在本次页面会话。'));
  confirming=false;if(disposed)return false;adopt();show();paintFeedback();return approved;
 },back(){if(state.manual){previewSequence++;previewController?.abort();state.manual=false;state.preview=null;show();return true;}if(ctx.device==='phone'&&leaf){leaf=false;show();return true;}return child?.back?.()??false;},dispose(){for(const held of state.connections.values())if(held.editor){held.editor.apiKey='';held.editor.sequence++;}disposed=true;revision++;previewSequence++;previewController?.abort();child?.dispose?.();root.querySelectorAll('.sf-confirm').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));resource.dispose();root.remove();}};
}
