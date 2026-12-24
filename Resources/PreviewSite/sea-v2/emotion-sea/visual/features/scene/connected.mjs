import {begin,loadStyle,el,button,note,section,field,select,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';

export function mountConnectedScene(ctx){
 const root=begin(ctx.host,'scene');root.dataset.featureDepth='3';loadStyle(new URL('./page.css',import.meta.url));
 const cache=ctx.state??new Map(),state=cache.get('connected-scene')??{draft:null,base:null,baseVersion:null,submitted:null,notice:''};cache.set('connected-scene',state);
 let disposed=false,working=false,reading=false,confirming=false,resource,save;
 resource=createFeatureResource({scope:'scene',port:ctx.features,onChange:changed});
 const snapshot=()=>resource.snapshot(),dirty=()=>state.draft!==null&&JSON.stringify(state.draft)!==state.base,locked=()=>working||!!snapshot().pending;
 function changed(){if(!resource)return;render();const s=snapshot();if(!state.submitted||s.pending||working||reading)return;if(s.result?.outcome==='confirmed'&&s.status==='ready')void load();else if(['rejected','closed'].includes(s.result?.outcome)){accept(s.result);if(s.result.outcome==='closed')void load();render();}}
 function sync(){
  const s=snapshot(),ambient=s.value?.ambient;if(state.submitted||s.status!=='ready'||!ambient)return;
  if(state.draft===null||!dirty()){state.draft=structuredClone(ambient);state.base=JSON.stringify(ambient);state.baseVersion=s.version;}
  else if(state.base===JSON.stringify(ambient))state.baseVersion=s.version;
 }
 function can(kind){const s=snapshot();return s.status==='ready'&&!!s.value?.[kind==='save'?'bodyId':'sceneId']&&s.capabilities[kind]===true&&!locked()&&!state.submitted&&s.issue!=='saved-refresh';}
 function canSave(){return can('save')&&dirty()&&state.baseVersion===snapshot().version;}
 function update(){if(save)save.disabled=!canSave();}
 function status(){
  const s=snapshot(),labels={unread:'尚未读取场景。',loading:'正在读取场景。',failed:'场景读取失败，已有内容和修改保留。',expired:'登录已过期，修改保留。',unavailable:'场景接口尚未接入。'};
  const box=el('div',{class:'sf-status',role:'status'},s.pending?'场景结果待核对，原请求和修改保留。':s.issue==='saved-refresh'||s.result?.outcome==='confirmed'&&state.submitted?'场景操作已确认，页面尚未读回；只重新读取。':state.notice||labels[s.status]||(s.status==='ready'&&(!s.value?.bodyId||!s.value?.sceneId)?'场景操作身份尚未读到，相应操作暂不可用。':''));
  if(s.pending)box.append(button('核对场景结果',()=>check(),{disabled:working||s.working}));
  else if(s.status!=='loading')box.append(button('重新读取场景',()=>load(),{disabled:working}));
  return box;
 }
 function render(){
  if(disposed||confirming)return;sync();const s=snapshot(),value=s.value??{},draft=state.draft??{},catalog=value.catalogStatus==='ready'&&Array.isArray(value.environments),edit=state.draft!==null&&s.capabilities.save===true&&!['expired','unavailable'].includes(s.status);
  const environments=[['','不在任何环境'],...(value.environments??[]).map(item=>[item.id,item.label??item.id])];if(draft.environment&&!environments.some(([id])=>id===draft.environment))environments.push([draft.environment,draft.environment]);
  const environment=select('所在环境',environments,draft.environment??'',value=>{state.draft.environment=value;update();}),
   weather=select('天气',[['','尚未读到'],['indoor','室内'],['sunny','晴天'],['cloudy','多云'],['rain','雨'],['snow','雪']],draft.weather?.condition??'',value=>{state.draft.weather={...state.draft.weather,condition:value};update();}),
   temperature=field('气温（°C）',draft.weather?.tempC??'','number',{min:-30,max:45,step:1}),
   position=select('体位',[['','无特定体位'],['lying_back','仰躺'],['lying_side','侧躺'],['lying_face','趴着'],['kneeling','跪趴'],['standing','站着'],['sitting_lean','靠坐']],draft.position??'',value=>{state.draft.position=value||null;update();});
  temperature.input.oninput=()=>{state.draft.weather={...state.draft.weather,tempC:temperature.input.value===''?null:Number(temperature.input.value)};update();};
  for(const field of [environment,weather,temperature,position])field.input.disabled=!edit;environment.input.disabled=!edit||!catalog;
  save=button('保存环境与天气',()=>{if(temperature.input.checkValidity())void submitAmbient();},{class:'sf-primary',disabled:!canSave()});
  const phase=el('p',{class:'sf-status',role:'status'},typeof value.active==='boolean'?(value.active?'进行中':'未开始'):'尚未读到场景状态。');
  root.replaceChildren(section('环境与天气',environment.root,weather.root,temperature.root,position.root,note('环境在普通场景里也生效。重新保存相同环境不会再次激活该环境。'),save),
   section('亲密场景',phase,el('div',{class:'scene-actions'},
    button('开始亲密场景',()=>submitAction('scene-start','start'),{disabled:!can('start')||!catalog||value.active!==false}),
    button('结束亲密场景',()=>submitAction('scene-stop','stop'),{disabled:!can('stop')||value.active!==true})),
    catalog?null:note('场景目录尚未读到，不能开始；已有场景仍可结束。')),
   status(),button('返回涨落',()=>ctx.navigate?.('body')));
  if(dirty()&&state.baseVersion!==s.version)root.append(note('环境与天气已被另一端修改，请核对最新内容。'),el('details',{},el('summary',{},'最新环境与天气'),el('pre',{},JSON.stringify(value.ambient??{},null,2))),
   button('核对好了，保留我的修改',()=>{state.base=JSON.stringify(value.ambient);state.baseVersion=s.version;state.notice='';render();},{disabled:s.status!=='ready'||locked()}));
 }
 function finish(submitted){
  if(submitted.kind==='scene-ambient'){state.base=JSON.stringify(submitted.ambient);state.baseVersion=snapshot().version;}
  state.notice=submitted.kind==='scene-ambient'?'环境与天气已保存。':submitted.kind==='scene-start'?'场景开始已确认。':'场景结束已确认。';state.submitted=null;
 }
 function accept(result){
  if(disposed)return;
  if(result.outcome==='confirmed'){if(snapshot().status==='ready')finish(state.submitted);else state.notice='场景操作已确认，页面重读失败；只重新读取。';}
  else if(result.outcome==='closed'){state.submitted=null;state.notice=result.reason||'原请求已封存，请核对最新场景。';}
  else if(result.outcome==='rejected'){state.submitted=null;state.notice='场景操作未完成，修改保留。'+(result.reason?' '+result.reason:'');}
  else state.notice='场景结果待核对，原请求和修改保留。';
 }
 async function load(){if(disposed||locked()||reading)return;state.notice='';reading=true;try{await resource.load();if(disposed)return;if(snapshot().status==='ready'&&snapshot().result?.outcome==='confirmed'&&state.submitted)finish(state.submitted);}finally{reading=false;if(!disposed)render();}}
 async function perform(kind,target,payload){working=true;state.notice='正在提交场景操作…';render();try{accept(await resource.submit({kind,target,payload}));}finally{working=false;if(!disposed)render();}}
 async function submitAmbient(){
  if(disposed||!canSave())return;const s=snapshot(),ambient=structuredClone(state.draft),base=JSON.parse(state.base);
  if(ambient.environment!==base.environment&&s.value.catalogStatus!=='ready')return;
  const payload={weather:structuredClone(ambient.weather),position:ambient.position||null};
  if(ambient.environment!==base.environment)payload.environment=ambient.environment?{action:'activate',id:ambient.environment}:{action:'leave'};
  state.submitted={kind:'scene-ambient',ambient};await perform('scene-ambient',{bodyId:s.value.bodyId},payload);
 }
 async function submitAction(kind,capability){
  const s=snapshot();if(disposed||!can(capability))return;if(kind==='scene-start'&&(s.value?.catalogStatus!=='ready'||!Array.isArray(s.value.environments)||s.value.active!==false)||kind==='scene-stop'&&s.value?.active!==true)return;
  state.submitted={kind};await perform(kind,{sceneId:s.value.sceneId},{action:kind==='scene-start'?'active':'end'});
 }
 async function check(){if(disposed||working||!snapshot().pending||snapshot().working)return;working=true;render();try{accept(await resource.check());}finally{working=false;if(!disposed)render();}}
 render();void load();
 return {resource,async beforeClose(){if(confirming)return false;if(!dirty())return true;confirming=true;const approved=await confirmation(root,'环境与天气还没保存，确定放弃本页修改并离开吗？');confirming=false;if(approved)state.draft=JSON.parse(state.base);render();return approved;},
  dispose(){disposed=true;resource.dispose();root.querySelectorAll('dialog').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));root.remove();}};
}
