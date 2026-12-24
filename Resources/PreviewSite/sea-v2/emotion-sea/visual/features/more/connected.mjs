import {hasRequestId} from '../../../../core/request-id.mjs';
import {el,button,begin,loadStyle,section,note,toggle,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {resourceMessage,closeConfirmations} from '../engawa/port.mjs';
import {maintenanceFeaturePort,moreActionAllowed} from './port.mjs';

export function mountConnectedMore(ctx){
 loadStyle(new URL('./more.css',import.meta.url));const root=begin(ctx.host,'more'),cache=ctx.state??new Map();
 const state=cache.get('connected-more')??{intent:null,panel:'',held:null,notice:''};cache.set('connected-more',state);
 let disposed=false,working=false,confirming=false,resource;root.dataset.featureDepth='2';root.dataset.pageTitle='更多';
 const snapshot=()=>resource.snapshot(),value=()=>snapshot().value??{},locked=()=>working||!!state.held||!!snapshot().pending||snapshot().issue==='saved-refresh';
 function can(kind){return !disposed&&!locked()&&hasRequestId()&&moreActionAllowed(snapshot(),kind,state.intent);}
 function accept(result){if(disposed||!state.held)return;const s=snapshot(),held=state.held;
  if(result.outcome==='confirmed'){if(s.status!=='ready'){state.notice='操作意图已确认，页面读回失败；只重新读取。';return;}if(held.kind==='notifications-set'&&state.intent===held.intent&&held.moreId===s.value?.moreId)state.intent=null;if(held.kind==='chat-backup-preview'&&result.downloadUrl==='/api/backup')state.backupDownloadUrl=result.downloadUrl;state.held=null;state.notice=held.kind==='service-restart-preview'?'已重启，正在刷新页面…':'操作意图已确认，状态以读回为准。';if(held.kind==='service-restart-preview')ctx.features.restartReload?.();}
  else if(['rejected','closed'].includes(result.outcome)){state.held=null;state.notice=result.reason||'操作未完成，原意愿与选择保留。';}
  else state.notice='结果未知，原操作身份保留；只核对原请求。';
 }
 function changed(){if(!resource||disposed)return;const s=snapshot();if(state.held&&s.result?.outcome==='confirmed'&&s.status==='loading')state.held.rereading=true;if(!working&&state.held&&!s.pending&&s.result&&(s.result.outcome!=='confirmed'||state.held.rereading&&s.status==='ready'))accept(s.result);render();}
 resource=createFeatureResource({scope:'more',port:maintenanceFeaturePort(ctx.features),onChange:changed});
 async function submit(kind,payload={},target={}){
  if(!can(kind))return;state.held={kind,intent:state.intent,moreId:value().moreId};working=true;state.notice='正在核对操作意图…';render();
  try{accept(await resource.submit({kind,target:{moreId:state.held.moreId,...(value().notifications?.currentId?{subscriptionId:value().notifications.currentId}:{}),...target},payload}));}finally{working=false;if(!disposed)render();}
 }
 function action(label,kind,payload=()=>({}),{target=()=>({}),confirm=''}={}){
  const node=button(label,async()=>{
   if(!can(kind))return;const s=snapshot(),heldPayload=structuredClone(payload()),heldTarget=structuredClone(target());
   if(confirm){confirming=true;const approved=await confirmation(root,confirm);confirming=false;if(!approved){render();return;}if(s.version!==snapshot().version||s.value.moreId!==value().moreId){state.notice='对象或版本已变化，请重新核对。';render();return;}}
   if(can(kind))await submit(kind,heldPayload,heldTarget);
  },{'data-more-action':kind,disabled:!can(kind)});return node;
 }
 async function load(){if(disposed||working||snapshot().pending)return;await resource.load();if(!disposed){if(state.held&&snapshot().result?.outcome==='confirmed'&&snapshot().status==='ready')accept(snapshot().result);else if(value().service?.restarted===true)ctx.features.restartReload?.();render();}}
 async function checkRestart(){const command=value().service?.restartRequest;if(!command||working)return;working=true;state.notice='正在核对原重启请求…';render();try{const result=await ctx.features.check(command);state.notice=result.outcome==='confirmed'?'已重启，正在刷新页面…':result.reason;if(result.outcome==='confirmed')ctx.features.restartReload?.();await resource.load();}finally{working=false;if(!disposed)render();}}
 async function check(){if(disposed||working||!snapshot().pending||snapshot().working)return;working=true;render();try{accept(await resource.check());}finally{working=false;if(!disposed)render();}}
 function status(){const s=snapshot(),box=el('p',{class:'sf-status',role:'status','data-more-status':''},resourceMessage(s)||state.notice||(!value().moreId?'尚未读到维护对象身份。':''));
  if(s.pending)box.append(button('核对原请求',()=>check(),{'data-more-action':'check',disabled:s.working}));else if(['failed','unavailable','expired'].includes(s.status)||s.issue)box.append(button(s.issue==='saved-refresh'?'只重读':'重新读取',()=>load(),{'data-more-action':'read'}));return box;
 }
 function show(panel){state.panel=panel;render();}
 function help(title,text){return section(title,el('pre',{},text??'说明尚未读到。'),button('返回',()=>show(''),{'data-more-action':'back'}));}
 function networkHelp(network){const panel=help('家中访问与证书',network?.instructions);for(const link of network?.links??[])if(['/home-https/xiaoke-home.mobileconfig','/home-https/xiaoke-home-ca.cer'].includes(link.href))panel.append(el('a',{href:link.href,download:'','data-home-certificate':''},link.title));return panel;}
 function render(){
  if(disposed||!resource||confirming)return;const v=value(),n=v.notifications??{},install=v.install??{},memory=v.memory??{},service=v.service??{};
  root.dataset.featureDepth=state.panel?'3':'2';
  if(state.panel){
   const panels={install:()=>help('安装说明',install.instructions),network:()=>networkHelp(v.network),serein:()=>help('Serein 访问说明',memory.instructions)};
   root.replaceChildren((panels[state.panel]??panels.install)(),status());return;
  }
  // A later preference can be edited while the original request stays locked.
  const notificationAllowed=()=>!disposed&&hasRequestId()&&moreActionAllowed({...snapshot(),pending:null},'notifications-set',true);
  const notification=toggle('回复通知',state.intent??n.preference===true,intent=>{if(notificationAllowed()){state.intent=intent;state.notice=n.storageStatus==='failed'?'只保留本页通知意愿，未保存或注册推送。':'通知意愿尚未应用。';}render();});notification.querySelector('input').disabled=!notificationAllowed();
  const subscriptionText=n.hasSubscription===true?'已有通知订阅'+(n.currentId?' · '+n.currentId:'，编号尚未读到'):n.hasSubscription===false?'当前没有通知订阅；只有明确开启后才准备订阅。':'通知订阅尚未读到。';
  const cards=[
   section('回复通知',notification,note(subscriptionText),note(n.permission?({granted:'已获通知许可',denied:'通知许可被拒绝',default:'尚未授权通知'}[n.permission]??n.permission):'通知许可尚未读到。'),action('应用通知意愿','notifications-set',()=>({preference:state.intent,intent:true}),{target:()=>n.currentId?{subscriptionId:n.currentId}:{}}),action('同步现有订阅','notifications-sync',()=>({}),{target:()=>({subscriptionId:n.currentId})}),
    note(n.cleanupStatus==='failed'?'通知偏好已保存；旧订阅清理未完成。'+(n.reason?' '+n.reason:''):n.cleanupStatus==='complete'?'旧订阅已清理。':n.reason??''),action('重试清理旧订阅','notifications-cleanup',()=>({ids:n.cleanupIds??[]})),note(n.storageStatus==='failed'?'存储不可用，通知意愿只保留在本页。':'只有明确开启回复通知后，才准备当前浏览器的订阅。')),
   section('安装到桌面',note(install.standalone===true?'已在独立窗口打开。':install.status==='installed'?'已安装到桌面。':install.status==='installing'?'安装流程等待中。':install.available===false?'当前平台没有安装入口。':install.status==='failed'?'安装流程失败。'+(install.reason?' '+install.reason:''):install.status==='ready'?'安装入口已准备。':'安装能力尚未读到。'),action('安装到桌面','install-preview',()=>({platform:install.platform}),{confirm:'打开当前浏览器的安装流程？可以在浏览器中取消。'}),button('查看安装说明',()=>show('install'),{'data-more-action':'install-help'})),
   section('家中访问与证书',note(v.network?.status??'访问状态尚未读到。'),button('查看访问与证书说明',()=>show('network'),{'data-more-action':'network-help'})),
   section('备份与恢复',action('准备聊天备份下载','chat-backup-preview'),state.backupDownloadUrl==='/api/backup'?el('a',{href:state.backupDownloadUrl,download:'','data-more-backup-download':''},'下载聊天备份'):null,button('恢复聊天备份…',()=>ctx.navigate?.('restore'),{'data-more-action':'restore'}),button('整套加密备份与存储状态',()=>ctx.navigate?.('backup'),{'data-more-action':'backup'})),
   section('Serein 记忆维护',note(memory.status??'记忆维护状态尚未读到。'),note(memory.reason??''),memory.candidatesUrl?el('a',{href:memory.candidatesUrl,target:'_blank',rel:'noopener noreferrer','data-more-action':'candidates'},'待审记忆 ↗'):button('待审记忆',()=>{}, {'data-more-action':'candidates',disabled:true,title:'当前服务没有待审清单入口'}),memory.homeUrl?el('a',{href:memory.homeUrl,target:'_blank',rel:'noopener noreferrer','data-more-action':'serein-home'},'家里打开 Serein'):button('家里打开 Serein · 查看说明',()=>show('serein'),{'data-more-action':'serein-home'}),memory.awayUrl?el('a',{href:memory.awayUrl,target:'_blank',rel:'noopener noreferrer','data-more-action':'serein-away'},'外出打开 Serein'):button('外出打开 Serein · 查看说明',()=>show('serein'),{'data-more-action':'serein-away'}),action('同步记忆状态','serein-sync-preview'),action('归档记忆','serein-archive-preview',()=>({}),{confirm:'按现有服务规则归档已完成的记忆？'})),
   section('服务与诊断',note(service.status??'服务状态尚未读到。'),note(service.reason??''),note('更新代码后用来让新版本生效。只重启聊天服务，Serein 和远程通道不受影响。'),button('故障记录与复制诊断',()=>ctx.navigate?.('diagnostics'),{'data-more-action':'diagnostics'}),action('重启聊天服务','service-restart-preview',()=>({}),{target:()=>({serviceId:service.id,bootId:service.bootId}),confirm:'重启会中断正在进行的回复、语音通话和工作窗任务；Serein 不受影响，大约十几秒后恢复。确定重启吗？'}),service.restartRequest?button('核对原重启请求',()=>checkRestart(),{'data-more-restart-check':'',disabled:working}):null),
   section('来源与许可',button('查看来源与许可',()=>ctx.navigate?.('licenses'),{'data-more-action':'licenses'}))
  ];
  const allow={notifications:['回复通知'],install:['安装到桌面','家中访问与证书'],backup:['备份与恢复'],memory:['Serein 记忆维护'],service:['服务与诊断'],licenses:['来源与许可']}[ctx.subsection];root.replaceChildren(...cards.filter(card=>!allow||allow.includes(card.querySelector('h3').textContent)),status());
 }
 render();void load();return {resource,back(){if(state.panel){show('');return true;}return false;},async beforeClose(){if(state.intent===null)return true;confirming=true;const approved=await confirmation(root,'通知意愿尚未应用，确定离开吗？本页意愿会保留。');confirming=false;render();return approved;},dispose(){disposed=true;resource.dispose();closeConfirmations(root);root.remove();}};
}
