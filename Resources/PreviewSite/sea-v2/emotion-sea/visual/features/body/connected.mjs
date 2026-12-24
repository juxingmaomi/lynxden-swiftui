import {begin,loadStyle,el,button,note,section,field,select,toggle,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {curveGeometry} from './curve.mjs';

export function mountConnectedBody(ctx){
 const root=begin(ctx.host,'body');loadStyle(new URL('./page.css',import.meta.url));
 const cache=ctx.state??new Map(),state=cache.get('connected-body')??{tab:'now',range:'6',draft:null,base:null,baseVersion:null,submitted:null,notice:''};cache.set('connected-body',state);
 const nav=el('nav',{class:'body-tabs','aria-label':'涨落子页'}),content=el('div',{class:'body-content'});let disposed=false,working=false,reading=false,confirming=false,resource,save;
 resource=createFeatureResource({scope:'body',port:ctx.features,onChange:changed});
 const bodySettings=({activityTime,...settings})=>settings;
 const snapshot=()=>resource.snapshot(),dirty=()=>state.draft!==null&&JSON.stringify(state.draft)!==state.base,locked=()=>working||!!snapshot().pending;
 function changed(){if(!resource)return;render();const s=snapshot();if(!state.submitted||s.pending||working||reading)return;if(s.result?.outcome==='confirmed'&&s.status==='ready')void load();else if(['rejected','closed'].includes(s.result?.outcome)){accept(s.result);if(s.result.outcome==='closed')void load();render();}}
 function sync(){
  const s=snapshot(),settings=s.value?.settings&&bodySettings(s.value.settings);if(state.submitted||s.status!=='ready'||!settings)return;
  if(state.draft===null||!dirty()){state.draft=structuredClone(settings);state.base=JSON.stringify(settings);state.baseVersion=s.version;}
  else if(state.base===JSON.stringify(settings))state.baseVersion=s.version;
 }
 function canSave(){const s=snapshot();return s.status==='ready'&&!!s.value?.bodyId&&s.capabilities.save===true&&!locked()&&!state.submitted&&dirty()&&state.baseVersion===s.version&&s.issue!=='saved-refresh';}
 function update(){if(save)save.disabled=!canSave();}
 function status(){
  const s=snapshot(),labels={unread:'尚未读取涨落状态。',loading:'正在读取涨落状态。',failed:'涨落读取失败，已有内容和修改保留。',expired:'登录已过期，修改保留。',unavailable:'涨落接口尚未接入。'};
  const box=el('div',{class:'sf-status',role:'status'},s.pending?'设置结果待核对，原请求与修改保留。':s.issue==='saved-refresh'||s.result?.outcome==='confirmed'&&state.submitted?'涨落设置已保存，页面尚未读回；只重新读取。':state.notice||labels[s.status]||(s.status==='ready'&&!s.value?.bodyId?'涨落设置身份尚未读到，不能保存。':''));
  if(s.pending)box.append(button('核对涨落结果',()=>check(),{disabled:working||s.working}));
  else if(['failed','expired','unavailable'].includes(s.status)||s.issue)box.append(button('重新读取涨落',()=>load(),{disabled:working}));
  return box;
 }
 function chart(curve){
  const geometry=curveGeometry(curve,state.range),block=el('section',{class:'body-curve'},el('div',{class:'body-curve-head'},el('span',{},'思念曲线'),el('div',{class:'body-curve-range'},...['3','6','12'].map(value=>button(value+' 小时',()=>{state.range=value;render();},{'data-range':value,'aria-pressed':String(state.range===value)})))),
   el('div',{class:'body-curve-legend'},el('span',{},'— 想念'),el('span',{},'— 焦'),el('span',{},'--- 叫醒线'),el('span',{},'● 她说话')));
  block.append(note(curve?.mode!=null&&Number.isFinite(curve.threshold)?'叫醒线 · '+({'api':'API','subscription':'订阅'}[curve.mode]??curve.mode)+' · '+curve.threshold:'尚未读到当前模式的叫醒线。'));
  if(!geometry.samples.length){block.append(el('p',{class:'body-curve-empty'},'这个范围内还没有曲线记录。'));return block;}
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 400 105');svg.setAttribute('class','body-history');svg.setAttribute('role','img');svg.setAttribute('aria-label','最近'+state.range+'小时的实际思念曲线');
  function shape(tag,attrs){const node=document.createElementNS(svg.namespaceURI,tag);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,String(value));svg.append(node);}
  shape('path',{d:geometry.missing,class:'body-history-missing'});shape('path',{d:geometry.anxiety,class:'body-history-anxiety'});
  if(geometry.threshold!==null)shape('line',{x1:5,x2:395,y1:geometry.threshold,y2:geometry.threshold,class:'body-history-threshold'});
  for(const event of geometry.events)shape('circle',{cx:event.x,cy:event.y,r:3,class:'body-history-event'});block.append(svg);return block;
 }
 function now(){
  const s=snapshot(),value=s.value??{},current=value.current??{},settings=value.settings??{},hero=el('div',{class:'body-hero'});
  if(settings.enabled===false)hero.append(note('涨落已停用。'));
  else hero.append(el('div',{class:'body-hero-main'},el('span',{class:'body-hr-num'},current.heartRate??'—'),el('span',{class:'body-hr-unit'},'bpm'),el('span',{class:'body-trend'},current.trend?el('i',{class:'body-dot'}):null,current.trend??'尚未读到')),el('p',{class:'body-hero-sub'},[current.tempC!=null?'体温 '+current.tempC+'°C':null,current.breath].filter(value=>value!=null).join(' · ')));
  content.append(hero);
  if(current.chord!=null)content.append(el('div',{class:'body-chord'},el('span',{class:'body-chord-name'},current.chord),el('span',{class:'body-chord-meaning'},current.chordMeaning?' · '+current.chordMeaning:''),current.progression?el('p',{class:'body-chord-progression'},current.progression):null));
  if(current.moment!=null)content.append(el('p',{class:'body-moment'},'此刻：'+current.moment));content.append(chart(value.curve));
  if(current.tags?.length)content.append(el('section',{class:'body-baseline'},el('span',{class:'body-label'},'情绪底色'),el('div',{class:'body-tags'},...current.tags.map(tag=>el('span',{},tag)))));
  const tiles=el('div',{class:'body-tiles'});for(const tile of current.tiles??[]){const bar=el('i');if(Number.isFinite(tile.percent)&&tile.percent>=0&&tile.percent<=100)bar.style.width=tile.percent+'%';tiles.append(el('div',{class:'body-tile'},el('b',{},tile.value??'—'),el('span',{},tile.label??''),bar));}if(tiles.childNodes.length)content.append(tiles);
  if(current.location!=null)content.append(el('p',{class:'body-line'},current.location));if(current.weather!=null||current.position!=null)content.append(el('p',{class:'body-line'},[current.weather,current.position].filter(value=>value!=null).join(' · ')));
  content.append(el('details',{class:'body-fold'},el('summary',{},'他这一轮读到的身体卡'),el('pre',{},current.card??'尚未读到身体卡。')),
   button('刷新状态',()=>load(),{disabled:locked()||s.status==='loading'}));
  if(ctx.device==='phone')content.append(button('打开功能设置',()=>show('settings')));
  if(settings.nsfwEnabled===true)content.append(section('亲密场景',button('环境与场景',()=>ctx.navigate?.('scene'))));
 }
 function settings(){
  const s=snapshot(),draft=state.draft??{},edit=state.draft!==null&&s.capabilities.save===true&&!['expired','unavailable'].includes(s.status);
  function toggleField(label,key){const row=toggle(label,draft[key]===true,value=>{state.draft[key]=value;update();});row.querySelector('input').disabled=!edit||s.capabilities[key]===false||typeof draft[key]!=='boolean';return row;}
  const model=select('聊天识别方式',[['','尚未读到'],['rules','本地规则 · 不调用外部 AI，不生成“此刻”'],['llm','副 LLM'],['jev','Jev · 尚未接入']],draft.recognition??'',value=>{state.draft.recognition=value;external.hidden=value!=='llm';update();}),external=el('div',{class:'body-external',hidden:draft.recognition!=='llm'});
  const timing=select('识别时机',[['','尚未读到'],['split','分开读 · 回复前后分别识别'],['before','都在回复前读'],['after','都在回复后读']],draft.timing??'',value=>{state.draft.timing=value;update();});
  const sites=s.value?.catalog?.sites??[],siteOptions=[['','请选择副 LLM 站点'],...sites.map(site=>[site.id,site.label??site.id])];if(draft.siteId&&!sites.some(site=>site.id===draft.siteId))siteOptions.push([draft.siteId,draft.siteId]);
  const site=select('站点',siteOptions,draft.siteId??'',value=>{state.draft.siteId=value;render();}),models=sites.find(site=>site.id===draft.siteId)?.models??[],modelOptions=[['','请选择模型'],...models.map(model=>[model.id,model.label??model.id])];if(draft.model&&!models.some(model=>model.id===draft.model))modelOptions.push([draft.model,draft.model]);
  const choice=select('模型',modelOptions,draft.model??'',value=>{state.draft.model=value;update();}),timeout=field('最长识别等待（毫秒）',draft.timeoutMs??'','number',{min:500,max:10000,step:500});timeout.input.oninput=()=>{state.draft.timeoutMs=timeout.input.value===''?null:Number(timeout.input.value);update();};
  for(const control of [model,timing,site,choice,timeout])control.input.disabled=!edit;site.input.disabled=!edit||!sites.length;choice.input.disabled=!edit||!models.length;
  external.append(timing.root,site.root,choice.root,timeout.root,el('details',{},el('summary',{},'配置 API 与模型'),button('打开连接设置',()=>ctx.navigate?.('connection'))));
  save=button('保存身体设置',()=>{if(timeout.input.checkValidity())void submit();},{class:'sf-primary',disabled:!canSave()});
  content.append(section('设置',toggleField('涨落总开关','enabled'),toggleField('NSFW 部分（亲密场景、玩具、幻想）','nsfwEnabled'),toggleField('允许回报与修改','reportsEnabled'),model.root,external,note('关闭后停用状态推进、识别、状态卡、语料和后台唤醒；重新开启从当前时刻开始。'),save),
   section('做事时间感',activityToggle()),section('环境与天气',button('打开环境与天气',()=>ctx.navigate?.('scene'))));
  if(dirty()&&state.baseVersion!==s.version)content.append(note('涨落设置已被另一端修改，请核对最新设置。'),el('details',{},el('summary',{},'最新设置'),el('pre',{},JSON.stringify(s.value?.settings??{},null,2))),
   button('核对好了，保留我的修改',()=>{state.base=JSON.stringify(bodySettings(s.value.settings));state.baseVersion=s.version;state.notice='';render();},{disabled:s.status!=='ready'||locked()}));
 }
 function activityToggle(){const s=snapshot(),row=toggle('开启做事时间感',s.pending?.kind==='body-activity-time'?s.pending.payload.enabled:s.value?.settings.activityTime===true,async enabled=>{
  if(locked()||s.status!=='ready')return;working=true;try{const result=await resource.submit({kind:'body-activity-time',target:{bodyId:s.value.bodyId},payload:{enabled}});state.notice=result.outcome==='confirmed'?'做事时间感已保存。':result.reason??'结果待核对，请保留原请求。';}finally{working=false;render();}
 });row.querySelector('input').disabled=locked()||s.status!=='ready'||s.capabilities.activityTime!==true;return row;}
 function show(tab){state.tab=tab;render();}
 function render(){if(disposed||confirming)return;sync();save=null;root.dataset.featureDepth=state.tab==='now'?'2':'3';root.dataset.pageTitle=state.tab==='now'?'涨落':'涨落设置';nav.replaceChildren(...[['now','此刻'],['settings','设置']].map(([id,label])=>button(label,()=>show(id),{'data-tab':id,'aria-selected':String(id===state.tab)})));content.replaceChildren();state.tab==='now'?now():settings();content.append(status());root.replaceChildren(nav,content);}
 function finish(submitted){state.base=JSON.stringify(submitted);state.baseVersion=snapshot().version;state.submitted=null;state.notice='涨落设置已保存。';}
 function accept(result){
  if(disposed)return;
  if(result.outcome==='confirmed'){if(snapshot().status==='ready')finish(state.submitted);else state.notice='涨落设置已保存，页面重读失败；只重新读取。';}
  else if(result.outcome==='closed'){state.submitted=null;state.notice=result.reason||'原请求已封存，请核对最新设置。';}
  else if(result.outcome==='rejected'){state.submitted=null;state.notice='设置未保存，修改保留。'+(result.reason?' '+result.reason:'');}
  else state.notice='设置结果待核对，原请求与修改保留。';
 }
 async function load(){if(disposed||locked()||reading)return;state.notice='';reading=true;try{await resource.load();if(disposed)return;if(snapshot().status==='ready'&&snapshot().result?.outcome==='confirmed'&&state.submitted)finish(state.submitted);}finally{reading=false;if(!disposed)render();}}
 async function submit(){if(disposed||!canSave())return;const s=snapshot();state.submitted=structuredClone(state.draft);working=true;state.notice='正在保存身体设置…';render();try{accept(await resource.submit({kind:'body-settings',target:{bodyId:s.value.bodyId},payload:state.submitted}));}finally{working=false;if(!disposed)render();}}
 async function check(){if(disposed||working||!snapshot().pending||snapshot().working)return;working=true;render();try{accept(await resource.check());}finally{working=false;if(!disposed)render();}}
 render();void load();
 return {resource,configure(){show('settings');},back(){if(state.tab==='settings'){show('now');return true;}return false;},
  async beforeClose(){if(confirming)return false;if(!dirty())return true;confirming=true;const approved=await confirmation(root,'涨落设置还没保存，确定放弃本页修改并离开吗？');confirming=false;if(approved)state.draft=JSON.parse(state.base);render();return approved;},
  dispose(){disposed=true;resource.dispose();root.querySelectorAll('dialog').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));root.remove();}};
}
