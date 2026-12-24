import {requestId as freshId} from '../../../../core/request-id.mjs';
import {begin,loadStyle,el,button,toggle,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {chapterDraft} from './model.mjs';
import {strictFeaturePort,resourceMessage,resourceActions,closeConfirmations} from '../engawa/port.mjs';
import {captureReadingDraft,fillReadingDraft,readingSourceSignature} from './draft.mjs';

export function mountConnectedReading(ctx){
 const root=begin(ctx.host,'co-reading');root.dataset.featureDepth='2';root.dataset.pageTitle='共读';loadStyle(new URL('./page.css',import.meta.url));
 const s=ctx.state.get('connected-co-reading')??{bookId:null,chunkId:null,shown:null,selectionRevision:0,message:'',files:new WeakMap()};ctx.state.set('connected-co-reading',s);let disposed=false;
 const resource=createFeatureResource({scope:'co-reading',port:strictFeaturePort(ctx.features),onChange:render});
 const allowed=cap=>{const x=resource.snapshot();return x.status==='ready'&&!!x.value?.readingId&&!x.pending&&x.capabilities[cap]===true;};
 const book=()=>resource.snapshot().value?.books?.find(b=>b.bookId===s.bookId),chunk=()=>book()?.chunks.find(c=>c.id===s.chunkId);
 const savedChunk=b=>b?.chunks.find(c=>c.id===b.lastChunkId)?.id??b?.chunks[0]?.id??null;
 function selectInitial(){const books=resource.snapshot().value?.books??[];if(!books.some(b=>b.bookId===s.bookId)){s.bookId=books[0]?.bookId??null;s.chunkId=savedChunk(books[0]);s.shown=null;}if(book()&&!book().chunks.some(c=>c.id===s.chunkId))s.chunkId=savedChunk(book());}
 async function act(kind,target,payload){const x=resource.snapshot(),cap=kind==='co-reading-settings'?'settings':kind==='co-reading-progress'?'progress':kind==='co-reading-more'?'more':payload.kind==='book'?'uploadBook':'uploadKindle';if(!allowed(cap)||target.readingId!==x.value.readingId)return;if(kind==='co-reading-progress'&&(!target.bookId||!target.chunkId||target.readingRevision==null||target.readingRevision!==x.value.readingRevision||!x.value.books?.some(b=>b.bookId===target.bookId&&b.chunks.some(c=>c.id===target.chunkId))))return;s.message='';await resource.submit({kind,target,payload});if(!disposed)render();}
 const sourceSignature=target=>JSON.stringify([resource.snapshot().value?.readingId,readingSourceSignature(resource.snapshot(),target)]);
 async function transfer(readingTarget,text){const sequence=s.selectionRevision,signature=sourceSignature(readingTarget),command=captureReadingDraft(ctx.readingDraft,readingTarget,text);if(!command){s.message='聊天草稿接口尚未接入，未填写或发送消息。';render();return;}
  if(disposed||sequence!==s.selectionRevision)return;let fresh=signature;
  if(ctx.features?.supports?.('co-reading')){
   try{
    const latest=await ctx.features.read('co-reading');
    fresh=JSON.stringify([latest.value?.readingId,readingSourceSignature(latest,readingTarget)]);
   }catch{fresh=null;}
   if(disposed||sequence!==s.selectionRevision)return;
  }
  if(signature!==fresh||signature!==sourceSignature(readingTarget)){if(fresh!==null&&signature!==fresh)await resource.load();
   if(!disposed){s.message=fresh===null?'共读资料暂时无法核对，保留原稿。':'共读资料已有更新，请重新查看并确认。';render();}return;}
  try{const result=await fillReadingDraft(ctx.readingDraft,command);if(disposed||sequence!==s.selectionRevision)return;s.message=result.outcome==='filled'?'已放进聊天输入框，尚未发送。':result.outcome==='changed'?'聊天输入框已有新编辑，保留了后来写的内容，请重新确认。':'聊天草稿暂时不可用，原内容保留。';if(result.outcome==='filled')ctx.navigate?.('chat');}catch{if(!disposed)s.message='填写草稿失败，聊天原文保留。';}if(!disposed)render();
 }
 async function upload(file,kind){if(!file||!allowed(kind==='book'?'uploadBook':'uploadKindle'))return;const limit=kind==='book'?24:8;if(file.size>limit*1024*1024){s.message='文件超过 '+limit+' MB，请重新选择。';render();return;}if(!s.files.has(file))s.files.set(file,freshId());await act('co-reading-upload',{readingId:resource.snapshot().value.readingId,fileIdentity:s.files.get(file)},{kind,file,name:file.name,size:file.size,type:file.type});}
 function render(){if(disposed)return;selectInitial();const x=resource.snapshot(),v=x.value,enabled=v?.enabled===true;for(const child of [...root.children])if(!child.matches('dialog.sf-confirm'))child.remove();root.append(el('h3',{class:'cr-heading'},'和小克一起读书'));
  const enable=toggle('启用共读',enabled,value=>act('co-reading-settings',{readingId:v.readingId},{enabled:value}));enable.classList.add('cr-enable');enable.querySelector('input').disabled=!allowed('settings');root.append(enable,el('p',{class:'cr-muted'},v?(enabled?'已开启 · 下一次正常聊天可以使用共读工具':'已关闭 · 小克不会加载共读工具'):'共读资料尚未读取。'),el('p',{class:'cr-muted'},'上传和选进度不会自动发消息。关闭共读会保留书和笔记。'));
  const controls=el('fieldset',{class:'cr-controls',disabled:!enabled}),library=el('section',{class:'cr-card cr-library',hidden:ctx.device==='phone'&&!(v?.books?.length)}),books=el('select',{'aria-label':'选择共读书籍'}),chunks=el('select',{'aria-label':'选择书中片段'});
  for(const b of v?.books??[])books.append(el('option',{value:b.bookId},b.title));if(!(v?.books?.length))books.append(el('option',{value:''},x.status==='ready'?'还没有书，先导入一本吧':'书架尚未读取'));books.value=s.bookId??'';books.onchange=()=>{s.bookId=books.value;s.chunkId=savedChunk(book());s.shown=null;s.selectionRevision++;render();};for(const c of book()?.chunks??[])chunks.append(el('option',{value:c.id},c.title));chunks.value=s.chunkId??'';chunks.onchange=()=>{s.chunkId=chunks.value;s.shown=null;s.selectionRevision++;render();};
  const identified=!!s.bookId&&!!s.chunkId&&v?.readingRevision!=null,actions=el('div',{class:'cr-actions'},button('查看这段',async()=>{
   const part=chunk(),seq=++s.selectionRevision;
   if(part?.text!=null){s.shown=part.text;render();return;}
   if(!ctx.features?.chunk)return;
   const q={bookId:s.bookId,chunkId:s.chunkId,expectedVersion:x.version,scope:'co-reading'};
   s.shown='正在读取…';render();
   try{
    const data=await ctx.features.chunk(q);
    if(disposed||seq!==s.selectionRevision)return;
    if(resource.snapshot().version!==x.version||data.bookId!==q.bookId||data.chunkId!==q.chunkId||data.readingRevision!==v.readingRevision)throw Error('changed');
    s.shown=data.text;
   }catch{if(disposed||seq!==s.selectionRevision)return;s.shown='片段未读到，请刷新后再试。';}
   render();
  },{disabled:!chunk()}),button('这一段我已读完',()=>act('co-reading-progress',{readingId:v.readingId,bookId:s.bookId,chunkId:s.chunkId,readingRevision:v.readingRevision},{bookId:s.bookId,chunkId:s.chunkId}),{disabled:!chunk()||!identified||!allowed('progress')}),button('放进聊天输入框',()=>transfer({readingId:v.readingId,bookId:s.bookId,chunkId:s.chunkId,readingRevision:v.readingRevision},chapterDraft(book(),chunk())),{disabled:!chunk()||!identified||!v?.readingId}));
  library.append(el('label',{class:'cr-field'},'书架',books),el('p',{class:'cr-muted'},book()?.lastChunkId?'已保存的位置：'+(book().chunks.find(c=>c.id===book().lastChunkId)?.title??book().lastChunkId):'这本书还没有确认阅读进度'),el('label',{class:'cr-field'},'选择片段，核对你读到的位置',chunks),el('div',{class:'cr-excerpt'},s.shown??''),actions,el('p',{class:'cr-muted'},'只有点击“这一段我已读完”才会保存进度。片段与 Kindle 页码可能不同，先查看原文核对。'));
  const annotations=el('section',{class:'cr-card'},el('h3',{},'Kindle 划线与笔记')),typeNames={highlight:'划线',note:'笔记',bookmark:'书签'};if(x.status==='ready'&&!(v?.annotations?.length))annotations.append(el('p',{class:'cr-muted'},'导入后，这里会显示你的 Kindle 划线和笔记。'));for(const a of v?.annotations??[])annotations.append(el('details',{class:'cr-annotation'},el('summary',{},(typeNames[a.type]??'记录')+' · '+a.title),el('p',{class:'cr-excerpt'},a.text||'（书签没有正文）'),button('和小克聊这条',()=>transfer({readingId:v.readingId,annotationId:a.id,bookId:s.bookId,readingRevision:v.readingRevision},'小克，想和你聊这条 Kindle '+(typeNames[a.type]??'记录')+'。\n书名：'+a.title+'\n批注编号：'+a.id+'\n'+(s.bookId?'我选的原书编号：'+s.bookId+'（请核对是不是同一本书）\n':'')+(a.text??'')+'\n请读取完整批注；能在原书唯一定位时再查前后文，找不准就告诉我。'),{disabled:!a.id||!v.readingId||v.readingRevision==null})));
  if(v?.nextOffset!=null)annotations.append(button('再看一些',()=>act('co-reading-more',{readingId:v.readingId,cursor:v.nextOffset},{cursor:v.nextOffset}),{disabled:!allowed('more')}));
  const imports=ctx.device==='phone'?el('details',{class:'cr-card cr-imports',open:enabled&&!(v?.books?.length)},el('summary',{},'导入书籍与 Kindle 批注')):el('section',{class:'cr-card cr-imports'},el('h3',{},'把书和批注带过来'));
  for(const[title,kind,accept]of [['导入原书 · EPUB / TXT / Markdown，最多 24 MB','book','.epub,.txt,.md'],['导入 Kindle 批注 · My Clippings.txt，最多 8 MB','kindle','.txt']]){const input=el('input',{type:'file',accept,'aria-label':kind==='book'?'选择共读书籍':'选择 Kindle 批注',disabled:!allowed(kind==='book'?'uploadBook':'uploadKindle')});input.onchange=()=>upload(input.files?.[0],kind);imports.append(el('label',{class:'cr-field'},title,input));}
  if(!x.capabilities.uploadBook||!x.capabilities.uploadKindle)imports.append(el('p',{class:'cr-muted'},'缺少上传接口的入口保持不可用，不会生成替代书籍或批注。'));
  if(ctx.device==='desktop')controls.append(imports,library,annotations);else controls.append(library,annotations,imports);root.append(controls,el('p',{class:'cr-status',role:'status'},s.message||resourceMessage(x)));resourceActions(root,resource,button,el);
 }
 render();if(['unread','loading'].includes(resource.snapshot().status)&&!resource.snapshot().pending)resource.load();return{resource,beforeClose(){return true;},dispose(){disposed=true;s.selectionRevision++;closeConfirmations(root);resource.dispose();root.remove();}};
}
