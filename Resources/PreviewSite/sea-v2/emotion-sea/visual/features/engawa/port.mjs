import {sameTarget,requiresJobId} from '../../../../core/feature-identity.mjs';
import {errorMessage} from '../../shared/notice.mjs';
export {sameTarget,requiresJobId};
// Keep the original port identity across mounts, so an unresolved command survives closing.
const adapters=new WeakMap();
export function strictFeaturePort(port){
 if(!port||typeof port!=='object')return undefined;
 if(adapters.has(port))return adapters.get(port);
 const adapter={};
 if(typeof port.read==='function')adapter.read=async(...args)=>{const response=await port.read(...args);if(response?.status==='denied'||response?.capabilities?.read===false)throw Error('denied');if(response?.status==='expired')throw Error('expired');return response;};
 for(const method of ['perform','check'])if(typeof port[method]==='function')adapter[method]=async command=>{
  const receipt=await port[method](command);
  if(!receipt||receipt.requestId!==command.requestId||receipt.scope!==command.scope||receipt.expectedVersion!==command.expectedVersion||!sameTarget(receipt.target,command.target))return {outcome:'unknown',reason:'回执身份不匹配，继续核对原请求'};
  if(receipt.outcome==='confirmed'&&requiresJobId.has(command.kind)&&(typeof receipt.jobId!=='string'||!receipt.jobId.trim()))return {outcome:'unknown',reason:'任务编号尚未确认，只核对原请求'};
  if(receipt.outcome==='confirmed'&&command.kind==='engawa-upload'&&(typeof receipt.imageId!=='string'||!receipt.imageId.trim()))return {outcome:'unknown',reason:'图片编号尚未确认，只核对原文件请求'};
  const {value,...verified}=receipt;return verified;
 };
 adapters.set(port,adapter);return adapter;
}
export function resourceMessage(snapshot){
 if(snapshot.pending)return snapshot.working?'正在处理…':'操作结果未确认。';
 if(snapshot.issue==='saved-refresh')return '已完成，刷新失败，请重新读取。';
 if(snapshot.issue==='denied')return '没有查看权限。';
 if(snapshot.status==='ready'&&snapshot.value===null)return '尚未读到资料';
 return {unread:'尚未读取',loading:'正在读取…',unavailable:'暂时不可用。',expired:'登录已过期，请重新登录。',failed:'读取失败，请重试。'}[snapshot.status]??(snapshot.result?.outcome==='rejected'?errorMessage(snapshot.result):'');
}
export function resourceActions(root,resource,button,el){
 const snapshot=resource.snapshot();
 const row=el('div',{class:'sf-actions'});
 if(snapshot.pending)row.append(button('查看结果',()=>resource.check(),{disabled:snapshot.working}));
 else row.append(button('重新读取',()=>resource.load(),{disabled:snapshot.status==='loading'}));
 root.append(row);
}
export function closeConfirmations(root){for(const dialog of root.querySelectorAll('dialog.sf-confirm'))dialog.dispatchEvent(new Event('cancel',{cancelable:true}));}
