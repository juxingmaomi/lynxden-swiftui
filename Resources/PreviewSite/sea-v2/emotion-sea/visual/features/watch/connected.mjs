import {begin,loadStyle,el,button,note,section,toggle,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';

export function mountConnectedWatch(ctx){
 const root=begin(ctx.host,'watch');root.dataset.featureDepth='3';loadStyle(new URL('./page.css',import.meta.url));
 const cache=ctx.state??new Map(),state=cache.get('connected-watch')??{draft:null,base:null,baseVersion:null,submitted:null,notice:'',shown:false};cache.set('connected-watch',state);
 let disposed=false,working=false,reading=false,confirming=false,resource,save;
 resource=createFeatureResource({scope:'watch',port:ctx.features,onChange:changed});
 const snapshot=()=>resource.snapshot(),dirty=()=>state.draft!==null&&state.draft!==state.base;
 const locked=()=>working||!!snapshot().pending;
 function changed(){if(!resource)return;render();const s=snapshot();if(!state.submitted||s.pending||working||reading)return;if(s.result?.outcome==='confirmed'&&s.status==='ready')void load();else if(['rejected','closed'].includes(s.result?.outcome)){accept(s.result);if(s.result.outcome==='closed')void load();render();}}
 function sync(){
  const s=snapshot(),health=s.value?.health;if(state.submitted||s.status!=='ready'||typeof health!=='boolean')return;
  if(state.draft===null||!dirty()){state.draft=health;state.base=health;state.baseVersion=s.version;}
  else if(state.base===health)state.baseVersion=s.version;
 }
 function canSave(){const s=snapshot();return s.status==='ready'&&!!s.value?.presenceId&&s.capabilities.save===true&&!locked()&&!state.submitted&&dirty()&&state.baseVersion===s.version&&s.issue!=='saved-refresh';}
 function update(){if(save)save.disabled=!canSave();}
 function status(){
  const s=snapshot(),labels={unread:'尚未读取手表数据。',loading:'正在读取手表数据。',failed:'手表数据读取失败，已有内容和修改保留。',expired:'登录已过期，修改保留。',unavailable:'手表接口尚未接入。'};
  const box=el('div',{class:'sf-status',role:'status'},s.pending?'更改结果待核对，原请求和选择保留。':s.issue==='saved-refresh'||s.result?.outcome==='confirmed'&&state.submitted?'手表开关已保存，页面尚未读回；只重新读取。':state.notice||labels[s.status]||(s.status==='ready'&&!s.value?.presenceId?'手表设置身份尚未读到，不能保存。':''));
  if(s.pending)box.append(button('核对手表结果',()=>check(),{disabled:working||s.working}));
  else if(s.status!=='loading')box.append(button('重新读取手表数据',()=>load(),{disabled:working}));
  return box;
 }
 function render(){
  if(disposed||confirming)return;sync();const s=snapshot(),value=s.value??{},share=toggle('自动分享手表数据',state.draft===true,value=>{state.draft=value;update();});
  share.querySelector('input').disabled=state.draft===null||s.capabilities.save!==true||['expired','unavailable'].includes(s.status);
  save=button('保存手表开关',()=>submit(),{class:'sf-primary',disabled:!canSave()});
  const history=el('div',{class:'watch-history'});
  for(const item of value.history??[])history.append(el('p',{},el('time',{},item.at??''),el('span',{},item.text??'')));
  if(s.status==='ready'&&!value.history?.length)history.append(note('还没有手表数据。'));
  const sleep=el('div',{class:'watch-history'});
  for(const item of value.sleepRecords??[])sleep.append(el('p',{},el('time',{},item.at??''),el('span',{},item.text??'')));
  if(s.status==='ready'&&!value.sleepRecords?.length)sleep.append(note('还没有睡眠记录。'));
  const card=el('pre',{class:'watch-card',hidden:!state.shown},value.card??'尚未读到身体卡。');
  root.replaceChildren(section('让他知道我的身体',share,note('关闭后数据只保留在下面，不在聊天或唤醒中自动分享。重新开启后，近期旧数据也可能被分享，包括关闭期间收到的记录。'),save),
   el('details',{class:'watch-fold',open:true},el('summary',{},'手表传来的身体数据'),history),
   el('details',{class:'watch-fold'},el('summary',{},'手表的睡眠记录'),sleep),
   section('主动查看',note('自动分享开关不影响主动查看；“她的心率”已启用时，小克仍可按需查看近期数据。'),
    button('主动查看心率',async()=>{state.shown=true;await load();},{disabled:s.status!=='ready'||s.capabilities.view!==true||locked()}),card),
   status(),button('返回在不在设置',()=>ctx.navigate?.('presence')));
  if(dirty()&&state.baseVersion!==s.version)root.append(note('手表开关已被另一端修改，请核对最新选择。'),
   button('核对好了，保留我的选择',()=>{state.base=value.health;state.baseVersion=s.version;state.notice='';render();},{disabled:s.status!=='ready'||locked()}));
 }
 function finish(submitted){state.base=submitted.health;state.baseVersion=snapshot().version;state.submitted=null;state.notice='手表开关已保存。';}
 function accept(result){
  if(disposed)return;
  if(result.outcome==='confirmed'){if(snapshot().status==='ready')finish(state.submitted);else state.notice='手表开关已保存，页面重读失败；只重新读取。';}
  else if(result.outcome==='closed'){state.submitted=null;state.notice=result.reason||'原请求已封存，请核对最新开关。';}
  else if(result.outcome==='rejected'){state.submitted=null;state.notice='开关未保存，当前选择保留。'+(result.reason?' '+result.reason:'');}
  else state.notice='更改结果待核对，当前选择保留。';
 }
 async function load(){
  if(disposed||locked()||reading)return;state.notice='';reading=true;
  try{await resource.load();if(disposed)return;if(snapshot().status==='ready'&&snapshot().result?.outcome==='confirmed'&&state.submitted)finish(state.submitted);}
  finally{reading=false;if(!disposed)render();}
 }
 async function submit(){
  if(disposed||!canSave())return;const s=snapshot();state.submitted={health:state.draft};working=true;state.notice='正在保存手表开关…';render();
  try{accept(await resource.submit({kind:'watch-settings',target:{presenceId:s.value.presenceId},payload:{health:state.submitted.health}}));}
  finally{working=false;if(!disposed)render();}
 }
 async function check(){if(disposed||working||!snapshot().pending||snapshot().working)return;working=true;render();try{accept(await resource.check());}finally{working=false;if(!disposed)render();}}
 render();void load();
 return {resource,async beforeClose(){if(confirming)return false;if(!dirty())return true;confirming=true;const approved=await confirmation(root,'手表开关还没保存，确定放弃本页修改并离开吗？');confirming=false;if(approved)state.draft=state.base;render();return approved;},
  dispose(){disposed=true;resource.dispose();root.querySelectorAll('dialog').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));root.remove();}};
}
