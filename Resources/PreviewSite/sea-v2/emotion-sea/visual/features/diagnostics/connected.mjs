import {requestId as freshId} from '../../../../core/request-id.mjs';
import {el,button,begin,loadStyle,section,note,segmented,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {resourceMessage,resourceActions,closeConfirmations} from '../engawa/port.mjs';
import {diagnosticsPort} from './port.mjs';
import {diagnosticQueue,freezeDiagnostic,acknowledgeDiagnostics,hasDiagnosticQueue} from './model.mjs';
import {displayDiagnostic,diagnosticReport,downloadDiagnostic} from './report.mjs';

export function mountConnectedDiagnostics(ctx){
 loadStyle(new URL('./diagnostics.css',import.meta.url));const root=begin(ctx.host,'diagnostics');root.dataset.pageTitle='诊断';root.dataset.featureDepth='2';
 const s=ctx.state.get('connected-diagnostics')??{mode:'errors',rows:[],queues:new Map(),active:null,preview:false,message:''};ctx.state.set('connected-diagnostics',s);let disposed=false;
 const resource=createFeatureResource({scope:'diagnostics',port:diagnosticsPort(ctx.features),onChange:render});
 const allowed=cap=>{const x=resource.snapshot();return x.status==='ready'&&hasDiagnosticQueue(x.value)&&!!x.value?.queueId&&!x.pending&&x.capabilities[cap]===true;};
 function hydrate(){
  const x=resource.snapshot();
  if(x.status!=='ready'||!hasDiagnosticQueue(x.value))return;
  const id=x.value.queueId;
  if(!s.queues.has(id))s.queues.set(id,{localRows:[],acknowledged:new Set()});
  if(s.pendingClient?.length){const queue=s.queues.get(id);for(const event of s.pendingClient){const row=freezeDiagnostic(event,{id:freshId(),time:event.time,client:ctx.device==='phone'?'mobile':'desktop',clientBuild:x.value.clientBuild});if(row)queue.localRows=diagnosticQueue([],queue.localRows.concat(row));}s.pendingClient=[];s.loadedVersion=null;}
  if(s.loadedVersion===x.version&&s.queueId===id)return;
  s.loadedVersion=x.version;s.queueId=id;
  if(!s.queues.has(id))s.queues.set(id,{localRows:[],acknowledged:new Set()});
  const queue=s.queues.get(id);
  s.rows=diagnosticQueue(Array.isArray(x.value.legacyRows)?x.value.legacyRows:[],
   [...(Array.isArray(x.value.rows)?x.value.rows:[]),...queue.localRows]).filter(row=>!queue.acknowledged.has(row.id));
 }
 function settle(result,active){
  if(s.active!==active||result?.outcome!=='confirmed')return;
  const queue=s.queues.get(active.queueId);
  for(const id of result.acknowledgedIds)queue.acknowledged.add(id);
  queue.localRows=acknowledgeDiagnostics(queue.localRows,result.acknowledgedIds);
  s.active=null;
  if(s.queueId!==active.queueId)return;
  s.rows=acknowledgeDiagnostics(s.rows,result.acknowledgedIds);
  s.message=result.acknowledgedIds.length===active.ids.length?'这批诊断已确认接收。':'已确认接收 '+result.acknowledgedIds.length+' 条，其余记录仍保留。';
 }
 async function send(){if(!allowed('send')||!s.rows.length)return;const x=resource.snapshot(),held={version:x.version,queueId:x.value.queueId,rows:structuredClone(s.rows.slice(0,10))};held.ids=held.rows.map(r=>r.id);
  if(!await confirmation(root,'发送这 '+held.ids.length+' 条诊断？只包含匿名编号、版本、操作、错误类别与时间，不含聊天原文、凭据或附件。'))return;
  if(disposed)return;const current=resource.snapshot();if(current.version!==held.version||current.value?.queueId!==held.queueId){s.message='诊断队列已有更新，请重新确认。';render();return;}if(!allowed('send'))return;s.message='';const active={ids:held.ids,queueId:held.queueId};s.active=active;
  const work=resource.submit({kind:'diagnostics-send',target:{queueId:held.queueId,batchId:freshId()},payload:{ids:held.ids,rows:held.rows}});active.requestId=resource.snapshot().pending?.requestId;settle(await work,active);if(!disposed)render();
 }
 const report=()=>s.mode==='display'?s.displayReport:diagnosticReport(resource.snapshot().value,s.rows);
 async function copy(){const text=JSON.stringify(report(),null,2);try{await navigator.clipboard.writeText(text);s.message='诊断已复制。';}catch{s.preview=true;s.message='已展开诊断文本，可使用系统复制。';}if(!disposed){render();if(s.preview)selectText();}}
 function selectText(){const text=root.querySelector('[data-diagnostics-report]');if(text){text.focus({preventScroll:true});text.select();text.setSelectionRange(0,text.value.length);}}
 function textReport(value,label){const text=el('textarea',{readOnly:true,rows:10,'aria-label':label,'data-diagnostics-report':''});text.value=JSON.stringify(value,null,2);return text;}
 function render(){if(disposed)return;const x=resource.snapshot();if(s.active&&x.result?.requestId&&x.result.requestId===s.active.requestId)settle(x.result,s.active);hydrate();for(const child of [...root.children])if(!child.matches('dialog.sf-confirm'))child.remove();root.append(segmented('诊断页签',[['errors','故障记录'],['display','显示诊断'],['service','服务状态']],s.mode,value=>{s.mode=value;if(value==='display')s.displayReport=displayDiagnostic(ctx.device);render();}));const list=el('div',{class:'sv-diagnostic-list'});
  if(s.mode==='errors'){const card=section('故障记录',note('诊断只保留匿名编号、客户端版本、操作、错误类别、时间与耗时。'));if(x.status==='ready'&&!hasDiagnosticQueue(x.value))card.append(note('诊断队列尚未读到。'));else if(x.status==='ready'&&!s.rows.length)card.append(note('没有待发送的诊断记录'));for(const row of s.rows)card.append(el('details',{},el('summary',{},row.operation+' · '+row.code),el('pre',{},JSON.stringify(row,null,2))));card.append(el('details',{},el('summary',{},'原后台故障记录'),note(x.value?.hostStatus==='failed'?'后台日志读取失败，请重新读取。':x.value?.hostStatus==='unavailable'?'后台日志尚未接入。':x.value?.hostRows?.length?'':'没有后台故障记录。'),...(x.value?.hostRows??[]).map(row=>el('details',{},el('summary',{},row.at+' · '+row.component+' · '+row.operation+' · '+row.code),el('pre',{},JSON.stringify(row,null,2))))));card.append(button('复制诊断',copy,{disabled:!x.value&&!s.rows.length}),button('下载诊断文件',()=>downloadDiagnostic(report()),{disabled:!x.value&&!s.rows.length}),button('发送诊断',send,{disabled:!allowed('send')||!s.rows.length,'data-diagnostics-send':''}));if(s.preview)card.append(el('div',{'data-diagnostics-preview':''},textReport(report(),'故障诊断结果'),button('全选文字',selectText)));list.append(card);}
  if(s.mode==='display'){const display=x.value?.display;s.displayReport??=displayDiagnostic(ctx.device);list.append(section('显示诊断',el('dl',{},el('dt',{},'当前布局'),el('dd',{},ctx.device==='phone'?'手机布局':'电脑布局'),el('dt',{},'资料来源'),el('dd',{},x.value?(x.value.storageStatus==='memory'?'内存隔离状态':'宿主提供的诊断状态'):'尚未读取'),el('dt',{},'玻璃'),el('dd',{},display?.glass??document.documentElement.dataset.glass??'当前页面未记录玻璃模式')),note('只读取屏幕尺寸和显示模式，不含聊天或 Key。'),textReport(s.displayReport,'显示诊断结果'),button('复制诊断',copy),button('全选文字',selectText),button('重新读取显示',()=>{s.displayReport=displayDiagnostic(ctx.device);render();})));}
  if(s.mode==='service'){const service=x.value?.service;list.append(section('服务状态',note(service?({ready:'可用',busy:'正在处理聊天或保存',unavailable:'服务尚未接入',failed:'服务状态读取失败',expired:'服务状态已过期'})[service.status]??'服务状态未知':'服务状态尚未读取'),note(service?.storageHealthy===false?'存储状态异常':service?.storageHealthy===true?'存储正常':''),note(service?.startedAt?'本次启动：'+service.startedAt:''),button('重新读取诊断状态',()=>resource.load(),{disabled:x.status==='loading'||!!x.pending||x.capabilities.refresh!==true}),button('备份与存储',()=>ctx.navigate?.('backup'))));}
  root.append(list,el('p',{class:'sf-status',role:'status'},resourceMessage(x)||s.message));resourceActions(root,resource,button,el);
 }
 function recordDiagnostic(event){if(disposed)return false;const x=resource.snapshot(),row=freezeDiagnostic(event,{id:freshId(),time:Date.now(),client:ctx.device==='phone'?'mobile':'desktop',clientBuild:x.value?.clientBuild});if(!row||!x.value?.clientBuild||!hasDiagnosticQueue(x.value)||!x.value.queueId||s.queueId!==x.value.queueId)return false;
  const queue=s.queues.get(s.queueId);
  queue.localRows=diagnosticQueue([],queue.localRows.concat(row));s.rows=diagnosticQueue([],s.rows.concat(row));render();return true;}
 render();if(['unread','loading'].includes(resource.snapshot().status)&&!resource.snapshot().pending)resource.load();return{resource,recordDiagnostic,beforeClose(){return true;},dispose(){disposed=true;closeConfirmations(root);resource.dispose();root.remove();}};
}
