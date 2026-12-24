import {requestId as freshId} from '../../../../core/request-id.mjs';
import {begin,loadStyle,el,button,field,toggle,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {visibleItems} from './model.mjs';
import {strictFeaturePort,resourceMessage,resourceActions,closeConfirmations} from './port.mjs';
export function engawaDraftCurrent(base,snapshot){return snapshot.status==='ready'&&!!base&&base.version===snapshot.version&&base.porchId===snapshot.value?.porchId;}
export const engawaRetryAllowed=(item,enabled)=>enabled===true&&!item.retryRequested&&['deferred','delivered'].includes(item.status);
const statusLabel={pending:'等他醒来',delivered:'已送达',read:'已读',deferred:'稍后看'};
const porchTime=value=>value==null?'':new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
function porchLink(value){try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}}

export function mountConnectedEngawa(ctx){
 const root=begin(ctx.host,'engawa');loadStyle(new URL('./page.css',import.meta.url));
 const s=ctx.state.get('connected-engawa')??{mode:'main',formOpen:false,optionsOpen:false,scope:'recent',draft:{title:'',text:'',url:'',images:[]},settings:null,options:null,settingsDirty:false,optionsDirty:false,revision:0,settingsRevision:0,optionsRevision:0,files:new WeakMap(),uploads:new WeakMap(),active:null,message:''};ctx.state.set('connected-engawa',s);
 let disposed=false;
 const resource=createFeatureResource({scope:'engawa',port:strictFeaturePort(ctx.features),onChange:render});
 const allowed=cap=>{const x=resource.snapshot();return x.status==='ready'&&!!x.value?.porchId&&!x.pending&&x.capabilities[cap]===true;};
 function hydrate(){const x=resource.snapshot(),v=x.value;if(x.status!=='ready'||!v||s.loadedVersion===x.version&&s.loadedPorch===v.porchId)return;s.loadedVersion=x.version;s.loadedPorch=v.porchId;
  if(!s.settingsDirty){s.settings=structuredClone(v.settings??{enabled:false,chatLook:false});s.settingsBase={version:x.version,porchId:v.porchId};}
  if(!s.optionsDirty){s.options=structuredClone(v.options??[]);s.optionsBase={version:x.version,porchId:v.porchId};}
 }
 async function act(kind,target,payload,revision){
  const cap={'engawa-deliver':'deliver','engawa-settings':'settings','engawa-options':'options','engawa-retry':'retry'}[kind],x=resource.snapshot();if(!allowed(cap)||target.porchId!==x.value.porchId)return;
  if(kind==='engawa-retry'&&!x.value.items?.some(item=>item.id===target.itemId&&engawaRetryAllowed(item,x.value.settings?.enabled)))return;
  if(kind==='engawa-settings'&&!engawaDraftCurrent(s.settingsBase,x)||kind==='engawa-options'&&(!engawaDraftCurrent(s.optionsBase,x)||!s.options.every(option=>option.id)))return;
  const active={kind,target:structuredClone(target),payload:structuredClone(payload),revision};s.active=active;
  const work=resource.submit({kind,target,payload});active.requestId=resource.snapshot().pending?.requestId;
  const result=await work;settle(result,active);if(!disposed)render();
 }
 function settle(result,active){if(s.active!==active)return;if(['rejected','closed'].includes(result.outcome)){s.message=result.reason||'檐廊操作未完成，原内容保留。';s.active=null;return;}if(result.outcome!=='confirmed')return;
  if(active.kind==='engawa-deliver'&&active.revision===s.revision){s.draft={title:'',text:'',url:'',images:[]};s.formOpen=false;}
  if(active.kind==='engawa-settings'&&active.revision===s.settingsRevision)s.settingsDirty=false;
  if(active.kind==='engawa-options'&&active.revision===s.optionsRevision){s.optionsDirty=false;s.optionsOpen=false;}
  if(active.kind==='engawa-retry')s.message='会在下次醒来时递给他。';
  if(active.kind==='engawa-upload'&&result.imageId){const file=active.file;s.uploads.set(file,{id:result.imageId,name:file.name,fileIdentity:active.target.fileIdentity});if(active.revision===s.revision&&!s.draft.images.some(i=>i.id===result.imageId)){s.draft.images.push(s.uploads.get(file));s.revision++;}}
  s.active=null;
 }
 function render(){if(disposed)return;const x=resource.snapshot();if(s.active&&x.result&&x.result.requestId===s.active.requestId)settle(x.result,s.active);hydrate();for(const child of [...root.children])if(!child.matches('dialog.sf-confirm'))child.remove();root.dataset.featureDepth=s.mode==='settings'?'3':'2';root.dataset.pageTitle=s.mode==='settings'?'檐廊设置':'檐廊';
  if(s.mode==='settings')renderSettings();else renderMain();
  root.append(el('p',{class:'eg-muted',role:'status'},s.message||resourceMessage(x)));resourceActions(root,resource,button,el);
 }
 function renderMain(){const x=resource.snapshot(),enabled=x.value?.settings?.enabled===true;
  root.append(el('section',{class:'eg-hero'},el('p',{},s.settings?(enabled?'他下次醒来时会收到。':'檐廊已关闭。内容、时间和历史还在这里。'):'檐廊资料尚未读取。'),button('给小克留一份',()=>{s.formOpen=!s.formOpen;render();},{class:'eg-primary',disabled:!enabled,'aria-expanded':s.formOpen})));
  if(s.formOpen)renderDelivery();
  const list=el('section',{class:'eg-list'}),filters=el('div',{class:'eg-scopes',role:'group','aria-label':'投递范围'});
  for(const[id,title]of [['recent','最近'],['mine','我留下的'],['browse','他看的'],['all','全部']])filters.append(button(title,()=>{s.scope=id;render();},{'aria-pressed':s.scope===id,'data-scope':id}));list.append(filters);
  const items=visibleItems({items:x.value?.items??[]},s.scope);if(!items.length&&x.status==='ready')list.append(el('p',{class:'eg-muted'},s.scope==='browse'?'这里还没有阅读记录。':'这里还没有投递。'));
  for(const item of items){
   const detail=el('details',{class:'eg-item','data-engawa-item':item.id,open:s.detailId===item.id},el('summary',{},item.title||'一份投递',el('small',{},' · '+(statusLabel[item.status]??''))));
   detail.ontoggle=()=>{if(!detail.isConnected)return;if(detail.open)s.detailId=item.id;else if(s.detailId===item.id)s.detailId=null;};
   detail.append(el('p',{class:'eg-muted'},[statusLabel[item.status],item.imageMode==='transcription'?'收到图片转录':item.imageMode==='image'?'收到图片':'',porchTime(item.readAt??item.deliveredAt??item.queuedAt??item.at)].filter(Boolean).join(' · ')));
   if(item.failed)detail.append(el('p',{class:'eg-muted',role:'status'},item.failed));if(item.text)detail.append(el('p',{class:'eg-text'},item.text));
   if(item.source)detail.append(el('small',{},item.source));const url=porchLink(item.url);if(url)detail.append(el('p',{},el('a',{href:url,target:'_blank',rel:'noopener noreferrer'},'打开原链接')));
   for(const image of item.images??[]){const src='/api/images/'+encodeURIComponent(image.id);detail.append(el('a',{href:src,target:'_blank',rel:'noopener noreferrer',class:'eg-image'},el('img',{src,alt:image.name??'',loading:'lazy'})));}
   if(engawaRetryAllowed(item,enabled))detail.append(button('下次醒来再递给他',()=>act('engawa-retry',{porchId:x.value.porchId,itemId:item.id},{},s.revision),{disabled:!allowed('retry'),'data-engawa-retry':item.id}));
   if(item.retryRequested)detail.append(el('p',{class:'eg-muted'},'已留待下次唤醒。'));list.append(detail);
  }root.append(list);
 }
 function renderDelivery(){const form=el('form',{class:'eg-delivery'});form.onsubmit=e=>e.preventDefault();
  for(const[label,key,type]of [['标题','title','text'],['文字','text','textarea'],['链接','url','text']]){const f=field(label,s.draft[key],type);f.input.oninput=()=>{s.draft[key]=f.input.value;s.revision++;};form.append(f.root);}
  const input=el('input',{type:'file',accept:'image/*','aria-label':'选择檐廊图片',disabled:!allowed('upload')||s.draft.images.length>=4});input.onchange=()=>upload(input.files?.[0]);
  form.append(el('label',{class:'sf-field'},'图片',input),el('div',{class:'eg-images'},...s.draft.images.map((image,i)=>el('span',{},image.name,button('×',()=>{s.draft.images.splice(i,1);s.revision++;render();},{'aria-label':'移除图片'+(i+1)})))));
  if(!resource.snapshot().capabilities.upload)form.append(el('p',{class:'eg-muted'},'图片上传尚未接入，已选择的图片不会被当作上传成功。'));
  form.append(el('div',{class:'sf-actions'},button('放进檐廊',()=>{if(!s.draft.text.trim()&&!s.draft.url.trim()&&!s.draft.images.length){s.message='请写下内容或加附件。';render();return;}if(s.draft.text.length>12000){s.message='文字最多 12000 字。';render();return;}s.message='';act('engawa-deliver',{porchId:resource.snapshot().value.porchId},{title:s.draft.title,text:s.draft.text,url:s.draft.url,imageIds:s.draft.images.map(x=>x.id)},s.revision);},{class:'eg-primary',disabled:!allowed('deliver')}),button('取消',()=>{s.formOpen=false;render();})));root.append(form);
 }
 async function upload(file){if(!file||!allowed('upload'))return;const cached=s.uploads.get(file);if(cached){if(!s.draft.images.some(x=>x.id===cached.id))s.draft.images.push(cached);s.revision++;render();return;}
  if(!s.files.has(file))s.files.set(file,freshId());const target={porchId:resource.snapshot().value.porchId,fileIdentity:s.files.get(file)},active={kind:'engawa-upload',target,revision:s.revision,file};s.active=active;
  const work=resource.submit({kind:active.kind,target,payload:{file,name:file.name,size:file.size,type:file.type}});active.requestId=resource.snapshot().pending?.requestId;settle(await work,active);if(!disposed)render();
 }
 function renderSettings(){const ready=resource.snapshot().status==='ready';
  const card=el('section',{class:'eg-settings-card'});for(const[label,key]of [['启用檐廊','enabled'],['聊天时可以翻檐廊','chatLook']]){const t=toggle(label,s.settings?.[key]===true,v=>{s.settings??={enabled:false,chatLook:false};s.settings[key]=v;s.settingsDirty=true;s.settingsRevision++;});t.querySelector('input').disabled=!ready;card.append(t);}card.append(button('保存檐廊设置',()=>act('engawa-settings',{porchId:resource.snapshot().value.porchId},{settings:s.settings},s.settingsRevision),{disabled:!allowed('settings')||!engawaDraftCurrent(s.settingsBase,resource.snapshot()),'data-engawa-save-settings':''}));review(card,'settings');root.append(card);
  const section=el('section',{class:'eg-settings-card'},el('div',{class:'eg-heading'},el('h3',{},'小克可以看什么'),button(s.optionsOpen?'收起管理':'管理',()=>{s.optionsOpen=!s.optionsOpen;render();},{disabled:!s.options})));
  if(!s.optionsOpen)section.append(el('div',{class:'eg-chips'},...(s.options??[]).filter(x=>x.enabled).map(x=>el('span',{},x.title))));else{
   for(const option of s.options??[]){const line=el('div',{class:'eg-option'}),name=field('显示名称',option.title),controls=[['title',name]],queryLabel={topic:'新闻关键词',paper:'arXiv 分类',art:'馆藏关键词',shelf:'订阅源名称'}[option.kind];line.append(toggle('开放 '+option.title,option.enabled,v=>{option.enabled=v;s.optionsDirty=true;s.optionsRevision++;}),name.root);
    if(queryLabel){const query=field(queryLabel,option.query??'');controls.push(['query',query]);line.append(query.root);}
    if(option.kind==='heart')line.append(el('p',{class:'eg-muted'},'开放后，他醒来时可以自己选择看你手表传来的最新心率；不定时投递。'));
    else{const time=field('每日投递时间',option.time,'time');controls.push(['time',time]);line.append(time.root);}
    for(const[key,f]of controls)f.input.oninput=()=>{option[key]=f.input.value;s.optionsDirty=true;s.optionsRevision++;};
    if(option.kind==='topic')line.append(button('移除',()=>{s.options=s.options.filter(item=>item!==option);s.optionsDirty=true;s.optionsRevision++;render();}));section.append(line);
   }
   section.append(button('添加新闻主题',()=>{s.options.push({id:freshId(),title:'主题新闻',kind:'topic',query:'',enabled:true,time:''});s.optionsDirty=true;s.optionsRevision++;render();}),button('保存选项',()=>act('engawa-options',{porchId:resource.snapshot().value.porchId},{options:s.options,settingsVersion:resource.snapshot().version},s.optionsRevision),{disabled:!allowed('options')||!engawaDraftCurrent(s.optionsBase,resource.snapshot())||!s.options.every(option=>option.id),'data-engawa-save-options':''}));if(s.options.some(option=>!option.id))section.append(el('p',{class:'eg-muted'},'选项编号尚未读到，原稿保留。'));
  }review(section,'options');root.append(section);
 }
 function review(host,key){const x=resource.snapshot();if(!s[key+'Dirty']||engawaDraftCurrent(s[key+'Base'],x))return;host.append(el('details',{},el('summary',{},'核对最新'+(key==='settings'?'设置':'选项')),el('pre',{},JSON.stringify(x.value?.[key]??null,null,2))),button('核对好了，保留我的修改',()=>{const current=resource.snapshot();if(current.status!=='ready'||!current.value?.porchId||current.pending)return;s[key+'Base']={version:current.version,porchId:current.value.porchId};s.message='原稿保留，尚未保存。';render();},{disabled:x.status!=='ready'||!x.value?.porchId||!!x.pending,'data-engawa-review':key}));}
 render();if(['unread','loading'].includes(resource.snapshot().status)&&!resource.snapshot().pending)resource.load();
 return{resource,configure(){s.mode=s.mode==='main'?'settings':'main';render();},back(){if(s.mode==='settings'){s.mode='main';render();return true;}if(s.formOpen){s.formOpen=false;render();return true;}return false;},async beforeClose(){if(resource.snapshot().pending)return true;return !(s.draft.title||s.draft.text||s.draft.url||s.draft.images.length||s.settingsDirty||s.optionsDirty)||await confirmation(root,'还有未保存的檐廊内容。离开后草稿会保留，确定离开吗？');},dispose(){disposed=true;closeConfirmations(root);resource.dispose();root.remove();}};
}
