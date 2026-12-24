import {hasRequestId} from '../../../../core/request-id.mjs';
import {el,button,begin,loadStyle,field,note,section,toggle,select,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {strictFeaturePort,resourceMessage,closeConfirmations} from '../engawa/port.mjs';
import {validDeviceLimits,deviceActionAllowed} from './connected-model.mjs';
import {timeText} from '../../shared/dom.mjs';

const taskLabels={idle:'未运行',running:'正在运行',paused:'已暂停',stopped:'已停止',failed:'运行失败'};
const receipts={idle:'尚未发送动作指令。',written:'蓝牙写入完成；设备没有提供实际动作回执。',stop_written:'停止指令写入完成；请以设备实际状态为准。',uncertain:'设备状态未知，请检查设备并使用机身按钮停止。'};
function runDetails(v){
 const current=v.current??{},levels=current.levels,lines=[];
 if(current.status==='running'&&current.step>0&&current.steps>0)lines.push(`第 ${current.step} / ${current.steps} 段`);
 if(levels)lines.push(`最近写入强度：震动 ${levels.vibration} · 吮吸 ${levels.suction} · 微电流 ${levels.electric}`);
 if(current.status==='running'&&Number.isFinite(current.endsAt))lines.push('预计结束 '+timeText(current.endsAt));
 if(receipts[v.receipt])lines.push(receipts[v.receipt]);
 if(current.reason)lines.push(current.reason);
 return lines.join('\n');
}
function connectionText(v){const current=v.current??{};return [typeof v.settings?.enabled==='boolean'?v.settings.enabled?'已开启':'已关闭':'开关尚未读到',current.connected===true?'蓝牙已连接':current.connected===false?'蓝牙未连接':'连接状态尚未读到',taskLabels[current.status]??'运行状态尚未读到'].join(' · ');}

export function mountConnectedDevices(ctx){
 loadStyle(new URL('./devices.css',import.meta.url));const root=begin(ctx.host,'devices'),cache=ctx.state??new Map();
 const state=cache.get('connected-devices')??{draft:null,base:null,baseVersion:null,baseTarget:null,deviceId:'',programId:'',held:null,notice:''};cache.set('connected-devices',state);
 root.dataset.pageTitle='设备';root.dataset.featureDepth='2';let disposed=false,working=false,confirming=false,polling=false,renderedConfig='',resource,saveButton,actions=[];
 const snapshot=()=>resource.snapshot(),value=()=>snapshot().value??{},dirty=()=>state.draft!==null&&JSON.stringify(state.draft)!==state.base,locked=()=>working||!!state.held||!!snapshot().pending||snapshot().issue==='saved-refresh';
 function sync(){const s=snapshot(),v=s.value;if(s.status!=='ready'||!v?.settings||!v.devicesId||state.held)return;if(state.draft===null||!dirty()){state.draft=structuredClone(v.settings);state.base=JSON.stringify(v.settings);state.baseVersion=s.version;state.baseTarget=v.devicesId;}else if(state.baseTarget===v.devicesId&&state.base===JSON.stringify(v.settings))state.baseVersion=s.version;}
 function accept(result){
  if(disposed||!state.held)return;const held=state.held,s=snapshot();
  if(result.outcome==='confirmed'){
   if(s.status!=='ready'){state.notice='操作已确认，页面读回失败；只重新读取。';return;}
   if(held.settings&&held.devicesId===s.value?.devicesId){state.base=JSON.stringify(held.settings);state.baseVersion=s.version;state.baseTarget=held.devicesId;}
   state.held=null;state.notice='操作意图已确认，实际状态以读回为准。';
  }else if(['rejected','closed'].includes(result.outcome)){state.held=null;state.notice=result.reason||'操作未完成，设置和选择保留。';}
  else state.notice='操作结果未知，原选择和设置保留；只核对原请求。';
 }
 function configuration(){const {current,...rest}=value();return JSON.stringify([rest,current?.connected,snapshot().capabilities]);}
 function changed(){if(!resource||disposed)return;const s=snapshot();if(state.held&&s.result?.outcome==='confirmed'&&s.status==='loading')state.held.rereading=true;if(!working&&state.held&&!s.pending&&s.result&&(s.result.outcome!=='confirmed'||state.held.rereading&&s.status==='ready'))accept(s.result);sync();if(polling&&s.status==='loading')return;if(polling&&s.status==='ready'&&renderedConfig===configuration()){root.querySelector('[data-device-connection]').textContent=connectionText(value());root.querySelector('[data-device-progress]').textContent=runDetails(value());update();}else render();}
 resource=createFeatureResource({scope:'devices',port:strictFeaturePort(ctx.features),onChange:changed});
 function can(kind){return !disposed&&!locked()&&(typeof globalThis.crypto?.randomUUID==='function'||ctx.features?.supports?.('devices')&&hasRequestId())&&deviceActionAllowed(snapshot(),kind,state);}
 function canSave(){const s=snapshot();return can('devices-settings')&&dirty()&&validDeviceLimits(state.draft?.limits)&&state.baseVersion===s.version&&state.baseTarget===s.value?.devicesId;}
 function update(){if(saveButton)saveButton.disabled=!canSave();for(const item of actions)item.node.disabled=item.blocked();}
 async function submit(kind,payload={},target={},settings=null){
  if(!can(kind))return;const v=value();state.held={kind,devicesId:v.devicesId,settings:settings?structuredClone(settings):null};working=true;state.notice='正在处理操作意图…';render();
  try{accept(await resource.submit({kind,target:{devicesId:v.devicesId,...target},payload}));}finally{working=false;if(!disposed){sync();render();}}
 }
 function action(label,kind,payload=()=>({}),{target=()=>({}),confirm='',class:className='',disabled=()=>false}={}){
  const blocked=()=>!can(kind)||disabled(),node=button(label,async()=>{
   if(blocked())return;const s=snapshot(),heldTarget=structuredClone(target()),heldPayload=structuredClone(payload());
   if(confirm){confirming=true;const approved=await confirmation(root,confirm);confirming=false;if(!approved){render();return;}if(s.version!==snapshot().version||s.value.devicesId!==value().devicesId){state.notice='对象或版本已变化，请重新核对。';render();return;}}
   if(!blocked())await submit(kind,heldPayload,heldTarget);
  },{'data-device-action':kind,class:className});actions.push({node,blocked});node.disabled=blocked();return node;
 }
 async function load(){if(disposed||working||snapshot().pending)return;await resource.load();if(!disposed){if(state.held&&snapshot().result?.outcome==='confirmed'&&snapshot().status==='ready')accept(snapshot().result);sync();if(!polling)render();}}
 async function check(){if(disposed||working||!snapshot().pending||snapshot().working)return;working=true;render();try{accept(await resource.check());}finally{working=false;if(!disposed){sync();render();}}}
 function status(){const s=snapshot(),text=resourceMessage(s)||state.notice||(!value().devicesId?'尚未读到设备宿主身份。':''),box=el('p',{class:'sf-status',role:'status','data-device-status':''},text);
  if(s.pending)box.append(button('核对原请求',()=>check(),{'data-device-action':'check',disabled:s.working}));else if(['failed','unavailable','expired'].includes(s.status)||s.issue)box.append(button(s.issue==='saved-refresh'?'只重读':'重新读取',()=>load(),{'data-device-action':'read'}));
  if(typeof globalThis.crypto?.randomUUID!=='function'&&!(ctx.features?.supports?.('devices')&&hasRequestId()))box.append(note('当前页面缺少安全请求编号能力，不能提交操作。'));return box;
 }
 function render(){
  if(disposed||!resource||confirming)return;sync();actions=[];const v=value(),current=v.current??{},catalog=v.catalog??{},auth=v.authorization??{},draft=state.draft??{};
  const enabled=toggle('启用啵啵贝',v.settings?.enabled===true,enabled=>{if(can('device-enable'))void submit('device-enable',{enabled});else render();});enabled.querySelector('input').disabled=!can('device-enable');
  const labels={granted:'已授权',denied:'授权被拒绝',expired:'授权已过期',unknown:'尚未读到授权'},catalogLabels={ready:'设备目录已读到',loading:'正在读取设备目录',failed:'设备目录读取失败',unavailable:'设备目录未接入'};
  const connection=select('选择啵啵贝',[['','请选择设备'],...(catalog.items??[]).map(item=>[item.id,item.name??item.id])],state.deviceId,id=>{state.deviceId=id;render();});connection.input.disabled=catalog.status!=='ready'||locked()||current.connected===true;
  const limits=['震动','吮吸','微电流'].map((label,i)=>{const key=['vibration','suction','electric'][i],control=field(label+'强度上限',draft.limits?.[key]??'','number',{min:0,max:100,step:1});control.input.disabled=v.settings?.enabled!==false||!draft.limits;control.input.oninput=()=>{draft.limits[key]=control.input.value===''?null:Number(control.input.value);update();};return control;});
  saveButton=button('保存强度上限',()=>{if(!canSave())return;const settings=structuredClone(state.draft);void submit('devices-settings',{settings},{},settings);},{class:'sf-primary','data-device-action':'devices-settings',disabled:!canSave()});
  const programs=select('运行方案',[['','请选择方案'],...(catalog.programs??[]).map(item=>[item.id,item.label??item.id])],state.programId,id=>{state.programId=id;render();});programs.input.disabled=catalog.status!=='ready'||locked();
  const currentTarget=()=>v.controlMode==='model-command'?{}:({...((current.deviceId??state.deviceId)?{deviceId:current.deviceId??state.deviceId}:{}),...(current.jobId?{jobId:current.jobId}:{})});
  root.replaceChildren(el('h3',{},'让笔记本连接啵啵贝'),enabled,el('p',{class:'sv-device-status',role:'status','data-device-connection':''},connectionText(v)),
   action('立即停止并关闭','device-stop',()=>({}),{target:currentTarget,class:'sv-device-stop'}),status(),note(v.controlMode==='model-command'?'搜索、连接与停止由现有服务执行。运行指令沿用小克的控制权限。':'设备操作由注入端口执行，实际状态以读回为准。'),
   section('设备授权',note((labels[auth.status]??'尚未读到授权')+(auth.reason?' · '+auth.reason:'')),action('查看授权流程','device-authorize',()=>({intent:true}),{confirm:'预览当前设备宿主的授权流程？本页不会申请系统权限。'})),
   section('蓝牙连接',note('由家里的笔记本连接；手机继续用现在的 Lynx 页面聊天。'),note(catalogLabels[catalog.status]??'设备目录尚未读到'),action('搜索设备','device-scan'),connection.root,action('连接设备','device-connect',()=>({}),{target:()=>({deviceId:state.deviceId})})),
   v.controlMode==='model-command'?section('运行状态',note('运行指令由小克按现有权限发出；连接时每 1.5 秒读取状态。'),el('p',{class:'sv-device-progress',role:'status','data-device-progress':''},runDetails(v)),button('刷新运行状态',()=>load(),{'data-device-action':'read',disabled:locked()})):section('运行状态',programs.root,action('开始运行','device-start',()=>({programId:state.programId}),{target:()=>({deviceId:current.deviceId}),confirm:'预览当前设备与方案的运行操作？本页不会启动真实设备。'}),action('暂停','device-pause',()=>({}),{target:currentTarget}),action('恢复','device-resume',()=>({}),{target:currentTarget}),note(current.reason??'')),
   section('强度上限',note('关闭时可修改。0 表示不使用这个通道；超过上限的指令应由设备宿主拒绝。'),el('fieldset',{class:'sv-device-limits'},...limits.map(control=>control.root),saveButton)));
  if(dirty()&&(state.baseVersion!==snapshot().version||state.baseTarget!==v.devicesId))root.append(note('设备设置或宿主已变化，请核对最新上限。'),el('details',{},el('summary',{},'最新设置'),el('pre',{},JSON.stringify(v.settings,null,2))),button('核对好了，保留我的上限',()=>{if(snapshot().status!=='ready'||locked()||!v.settings)return;state.base=JSON.stringify(v.settings);state.baseVersion=snapshot().version;state.baseTarget=v.devicesId;render();},{disabled:locked()}));
  renderedConfig=configuration();
 }
 const timer=setInterval(async()=>{if(disposed||working||confirming||polling||locked()||snapshot().status!=='ready'||value().controlMode!=='model-command'||value().current?.connected!==true||document.visibilityState==='hidden')return;polling=true;try{await load();}finally{polling=false;}},1500);
 render();void load();return {resource,async beforeClose(){if(!dirty())return true;confirming=true;const approved=await confirmation(root,'强度上限尚未保存，确定离开吗？本页修改会保留。');confirming=false;render();return approved;},dispose(){disposed=true;clearInterval(timer);resource.dispose();closeConfirmations(root);root.remove();}};
}
