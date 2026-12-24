import {requestId as freshId} from '../../../../core/request-id.mjs';
import {el,button,note,section,field,toggle,confirmation,loadStyle} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';

export function mountConnectedAux(ctx){
 loadStyle(new URL('./auxiliary.css',import.meta.url));const root=el('section',{class:'memory-aux'});ctx.host.append(root);
 const state=ctx.state.get('connected-memory-aux')??{draft:null,original:null,version:null,selected:'',submitted:null,status:''};ctx.state.set('connected-memory-aux',state);
 const feedback=el('div'),entry=el('div'),main=el('div'),logs=el('div');root.append(entry,main,feedback,logs);
 let disposed=false,working=false,confirming=false,resource,catalogSequence=0,catalogController,keySequence=0,keyController,key='',entryIdentity=null,catalog={siteId:null,status:'unread',models:[]};
 resource=createFeatureResource({scope:'memory-aux',port:ctx.features,onChange:()=>resource&&render()});
 const snap=()=>resource.snapshot(),busy=()=>working||!!snap().pending,dirty=()=>state.draft&&JSON.stringify(state.draft)!==state.original;
 const allowed=cap=>snap().status==='ready'&&snap().capabilities[cap]===true&&!busy();
 function adopt(){
  const s=snap();if(state.submitted&&s.status==='loading'&&s.result?.outcome==='confirmed'&&!s.pending)state.submitted.readStarted=true;if(s.status!=='ready'||!s.value)return;
  if(state.draft===null&&s.value.settings){state.draft=structuredClone(s.value.settings);state.original=JSON.stringify(s.value.settings);state.version=s.version;}
  else if(state.version!==s.version&&s.value.settings){if(!dirty()&&state.submitted?.kind!=='aux-settings'){state.draft=structuredClone(s.value.settings);state.original=JSON.stringify(s.value.settings);state.version=s.version;state.needsReview=false;}else if(state.submitted?.kind!=='aux-settings')state.needsReview=true;invalidateCatalog();}
  if(!state.submitted||busy())return;
  if(s.result?.outcome==='confirmed'){
   if(s.issue==='saved-refresh'||!state.submitted.readStarted)return;
   if(state.submitted.kind==='aux-settings'){if(JSON.stringify(state.draft)===JSON.stringify(state.submitted.payload)&&s.value.settings)state.draft=structuredClone(s.value.settings);state.original=JSON.stringify(s.value.settings??state.submitted.payload);state.version=s.version;state.needsReview=false;}
   state.status=state.submitted.kind==='aux-reset-cooldown'?'失败冷却解除已确认；请回原任务手动重试。':state.submitted.kind==='memory-connection-save'?'总结入口连接已确认。':'轮换设置已确认；后来修改仍保留。';state.submitted=null;
  }else if(['closed','rejected'].includes(s.result?.outcome)){state.status=s.result.outcome==='closed'?'原轮换操作已封存，没有确认完成。':'轮换操作明确失败，设置和修改保留。'+(s.result.reason?' '+s.result.reason:'');state.submitted=null;}
 }
 function render(){
  if(disposed||confirming)return;adopt();const s=snap(),identity=JSON.stringify([s.version,s.value?.entry]),labels={unread:'尚未读取副 LLM 设置。',loading:'正在读取副 LLM 设置，已有修改保留。',failed:'副 LLM 设置读取失败，已有修改保留。',expired:'登录已过期，副 LLM 修改保留。',unavailable:'副 LLM 接口尚未接入。'};
  if(identity!==entryIdentity||s.capabilities.revealKey!==true){entryIdentity=identity;keySequence++;keyController?.abort();key='';}
  let status=labels[s.status]??state.status;if(s.issue==='saved-refresh')status='副 LLM 操作已确认，页面尚未读回；只重新读取，不重复提交。';else if(s.pending)status=s.working?'正在提交或核对副 LLM 操作。':'副 LLM 操作结果待核对，保留原请求，不重复提交。';
  feedback.replaceChildren(el('p',{class:'sf-status',role:'status'},status));if(s.pending)feedback.append(button('核对轮换结果',()=>check(),{'data-aux-check':'',disabled:working||s.working}));else feedback.append(button(s.issue==='saved-refresh'?'只重新读取':'重新读取轮换设置',()=>load(),{'data-aux-reload':'',disabled:working||s.status==='loading'}));
  if(state.needsReview)feedback.append(note('轮换设置已经更新，旧设置和修改保留。'),el('details',{},el('summary',{},'最新轮换设置'),el('pre',{},JSON.stringify(s.value.settings,null,2))),button('核对好了，保留轮换修改',()=>{state.version=s.version;state.original=JSON.stringify(s.value.settings);state.needsReview=false;render();},{disabled:busy()}));
  const current=s.value?.entry,localKey=field('本地副LLM Key',key,'password',{readonly:true,placeholder:current?.hasKey?'已保存，尚未显示':'尚未提供'});
  entry.replaceChildren(section('统一入口 · 填给 Serein 和短期总结',field('统一 API 地址（Serein 填这里）',current?.baseUrl??'','text',{readonly:true}).root,field('短期总结完整接口地址',current?.summaryEndpoint??'','text',{readonly:true}).root,field('统一模型名称',current?.model??'','text',{readonly:true}).root,localKey.root,el('div',{class:'sf-actions'},button('复制统一地址',()=>copy(current.baseUrl),{disabled:!current?.baseUrl}),button('显示本地Key',()=>reveal(),{disabled:!allowed('revealKey')||typeof ctx.features.reveal!=='function'}),button('复制本地Key',()=>copy(key),{disabled:!key})),button('将短期总结接到此入口',()=>submit('memory-connection-save',{service:'summary'},{enabled:true,endpoint:current.summaryEndpoint,model:current.model}),{'data-aux-connect':'',disabled:!allowed('connect')||s.value?.settings?.enabled!==true||!current?.summaryEndpoint||!current?.model})));
  if(key)localKey.input.type='text';
  main.replaceChildren();if(state.draft)paintMain();
  logs.replaceChildren(section('最近的切换记录',button('刷新轮换记录',()=>load(),{disabled:busy()||s.status==='loading'}),button('解除失败冷却',()=>submit('aux-reset-cooldown',{},{}),{disabled:!allowed('resetCooldown')}),...(s.value?.logs??[]).map(log=>el('div',{class:'aux-log-row'},el('strong',{},log.result??'状态未提供'),note([log.at,log.attempt!=null?'第'+log.attempt+'次尝试':null,log.site,log.model].filter(Boolean).join(' · '))))));
  if(s.status==='ready'&&!(s.value?.logs??[]).length)logs.querySelector('.sf-card').append(note('还没有切换记录。'));
 }
 function changed(){root.querySelector('[data-aux-save]').disabled=!allowed('saveSettings')||!!state.needsReview;}
 function paintMain(){
  const draft=state.draft,box=section('副 LLM 备用切换',toggle('开启副LLM备用切换',draft.enabled===true,value=>{draft.enabled=value;changed();}),note('先按站点顺序，再按站点内模型顺序尝试；成功即停止。此页只保存设置，不发起生成。'));
  for(const [name,label,min,max,divisor]of [['attemptTimeoutMs','每个模型最多等待（秒）',1,60,1000],['totalTimeoutMs','整次请求最多等待（秒）',1,100,1000],['maxAttempts','整次最多尝试几个候选',1,30,1],['cooldownMs','失败后冷却（秒）',1,600,1000]]){const f=field(label,draft[name]!=null?draft[name]/divisor:'','number',{min,max});f.input.oninput=()=>{draft[name]=Number(f.input.value)*divisor;changed();};box.append(f.root);}
  const selector=el('select',{'aria-label':'编辑 API 站点'},...(draft.sites??[]).map((site,i)=>el('option',{value:site.id},`${i+1}. ${site.name}${site.enabled?'':' · 已关闭'}`)));
  if(!(draft.sites??[]).some(site=>site.id===state.selected))state.selected=draft.sites?.[0]?.id??'';selector.value=state.selected;selector.onchange=()=>{state.selected=selector.value;invalidateCatalog();render();};
  box.append(button('添加API站点',()=>{draft.sites??=[];const site={id:freshId(),name:'站点'+(draft.sites.length+1),enabled:false,baseUrl:'',models:[],key:''};draft.sites.push(site);state.selected=site.id;invalidateCatalog();render();}),el('label',{class:'sf-field'},el('span',{},'编辑 API 站点'),selector));
  const site=draft.sites?.find(item=>item.id===state.selected);if(site)box.append(paintSite(site));else box.append(note('还没有 API 站点。'));
  box.append(button('保存轮换设置',()=>submit('aux-settings',{},draft),{class:'sf-primary','data-aux-save':'',disabled:!allowed('saveSettings')||!!state.needsReview}),note('关闭轮换后不自动切到其他连接。'));main.append(box);
  if(snap().capabilities.saveSettings!==true)box.querySelectorAll('input,select,button').forEach(control=>control.disabled=true);
 }
 function paintSite(site){
  const sites=state.draft.sites,index=sites.indexOf(site),models=el('div',{class:'aux-selected-models'}),choices=el('div',{class:'aux-model-catalog'}),search=el('input',{type:'search',placeholder:'筛选模型名称','aria-label':'筛选站点'+(index+1)+'模型'});
  const box=section((index+1)+'. '+site.name,toggle('启用站点 '+(index+1),site.enabled===true,value=>{site.enabled=value;changed();}));
  for(const [name,label,type]of [['name','名称','text'],['baseUrl',' API地址','text'],['key',' Key','password']]){const f=field('站点'+(index+1)+label,site[name]??'',type,{autocomplete:'off',...(name==='key'?{placeholder:site.hasKey?'已保存，输入以替换':'尚未填写'}:{})});f.input.oninput=()=>{site[name]=f.input.value;if(name!=='name'){invalidateCatalog();choices.replaceChildren();}changed();};box.append(f.root);}
  function paintChoices(){choices.replaceChildren(...catalog.models.filter(model=>(model.name??model.id).toLowerCase().includes(search.value.toLowerCase())).map(model=>toggle(model.name??model.id,site.models.includes(model.id),checked=>{if(checked&&!site.models.includes(model.id))site.models.push(model.id);if(!checked)site.models=site.models.filter(id=>id!==model.id);paintModels();changed();})));if(catalog.status==='ready'&&!choices.children.length)choices.append(note('没有找到匹配的模型。'));}
  function move(array,i,direction){[array[i],array[i+direction]]=[array[i+direction],array[i]];}
  function paintModels(){models.replaceChildren(...site.models.map((model,i)=>el('div',{class:'aux-model-row'},el('span',{},(i+1)+'. '+model),button('↑',()=>{move(site.models,i,-1);paintModels();changed();},{disabled:i===0,'aria-label':'上移模型 '+model}),button('↓',()=>{move(site.models,i,1);paintModels();changed();},{disabled:i===site.models.length-1,'aria-label':'下移模型 '+model}),button('移除',()=>{site.models.splice(i,1);paintModels();paintChoices();changed();},{'aria-label':'移除模型 '+model}))));}
  const status={unread:'拉取模型后勾选，不需要手写名称。',loading:'正在读取模型目录…',failed:'模型目录读取失败，可重试。',ready:catalog.models.length?'取得模型目录，请选择文字模型。':'该站点没有返回可选模型。'}[catalog.status];
  box.append(button('拉取模型',()=>readCatalog(site),{disabled:!allowed('catalog')||typeof ctx.features.catalog!=='function'||catalog.status==='loading'}),el('p',{class:'sf-status',role:'status'},status),search,choices,el('h4',{},'已选模型 · 按以下顺序尝试'),models,el('div',{class:'sf-actions'},button('上移站点',()=>{move(sites,index,-1);render();},{disabled:index===0}),button('下移站点',()=>{move(sites,index,1);render();},{disabled:index===sites.length-1}),button('删除站点',()=>removeSite(site))));search.oninput=paintChoices;paintModels();paintChoices();return box;
 }
 function invalidateCatalog(){catalogSequence++;catalogController?.abort();catalog={siteId:null,status:'unread',models:[]};}
 async function readCatalog(site){
  if(!allowed('catalog')||typeof ctx.features.catalog!=='function')return;const sequence=++catalogSequence,version=snap().version,identity=JSON.stringify([site.id,site.baseUrl,site.key]),query={scope:'memory-aux',siteId:site.id,baseUrl:site.baseUrl,key:site.key??'',expectedVersion:version};
  catalogController?.abort();catalogController=new AbortController();catalog={siteId:site.id,status:'loading',models:[]};render();
  try{const result=await ctx.features.catalog(query,{signal:catalogController.signal});if(disposed||sequence!==catalogSequence)return;
   const current=state.draft.sites.find(item=>item.id===state.selected);if(!current||identity!==JSON.stringify([current.id,current.baseUrl,current.key])||version!==snap().version){invalidateCatalog();render();return;}
   if(!Array.isArray(result.models))throw Error('模型目录未提供');catalog={siteId:site.id,status:'ready',models:result.models};
  }catch{if(disposed||sequence!==catalogSequence)return;catalog={siteId:site.id,status:'failed',models:[]};}render();
 }
 async function reveal(){
  if(!allowed('revealKey')||typeof ctx.features.reveal!=='function')return;const sequence=++keySequence,identity=entryIdentity;keyController?.abort();keyController=new AbortController();
  try{const result=await ctx.features.reveal({scope:'memory-aux',kind:'local-key',expectedVersion:snap().version},{signal:keyController.signal});if(disposed||sequence!==keySequence||identity!==entryIdentity)return;if(typeof result.key!=='string')throw Error('Key 未提供');key=result.key;state.status='本地 Key 已显示。';}catch{if(disposed||sequence!==keySequence||identity!==entryIdentity)return;state.status='本地 Key 读取失败，没有生成替代值。';}render();
 }
 async function removeSite(site){
  if(!allowed('saveSettings')||confirming)return;const version=snap().version,original=JSON.stringify(state.draft);confirming=true;const approved=await confirmation(root,'删除这个 API 站点？');confirming=false;if(disposed)return;
  if(approved&&version===snap().version&&original===JSON.stringify(state.draft)){state.draft.sites=state.draft.sites.filter(item=>item.id!==site.id);invalidateCatalog();}
  else if(approved)state.status='轮换设置已变化，请重新核对后删除。';render();
 }
 async function submit(kind,target,payload){
  const cap=kind==='aux-settings'?'saveSettings':kind==='aux-reset-cooldown'?'resetCooldown':'connect';if(!allowed(cap)||(kind==='aux-settings'&&state.needsReview))return;state.submitted=structuredClone({kind,target,payload});working=true;state.status='正在提交副 LLM 操作…';render();
  try{await resource.submit({kind,target,payload:state.submitted.payload});}finally{working=false;render();}
 }
 async function check(){if(working||snap().working)return;working=true;render();try{await resource.check();}finally{working=false;render();}}
 async function load(){if(busy())return;state.status='';await resource.load();render();}
 function copy(text){if(ctx.onCopyText)ctx.onCopyText(text);else{const f=field('可复制的入口内容',text,'textarea',{readonly:true}),dialog=el('dialog',{class:'sea-v2-dialog'},f.root,button('关闭',()=>dialog.close()));root.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();f.input.focus();f.input.select();}}
 render();void resource.load();
 return {resource,async beforeClose(){
  if(confirming||disposed)return false;if(!dirty())return true;confirming=true;
  const approved=await confirmation(root,'副 LLM 轮换设置尚未保存，确定离开吗？草稿仍保留。');
  confirming=false;if(disposed)return false;render();return approved;
 },dispose(){disposed=true;invalidateCatalog();keyController?.abort();key='';root.querySelectorAll('.sf-confirm').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));resource.dispose();root.remove();}};
}
