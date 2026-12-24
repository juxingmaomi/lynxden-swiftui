import {strictFeaturePort} from '../engawa/port.mjs';
const ports=new WeakMap();
// Local maintenance receipt checks supplement the already shared identity checks.
export function maintenancePort(raw){
 if(!raw||typeof raw!=='object')return undefined;if(ports.has(raw))return ports.get(raw);
 const base=strictFeaturePort(raw),port={};if(base.read)port.read=(...args)=>base.read(...args);
 for(const method of ['perform','check'])if(base[method])port[method]=async command=>{
  const receipt=await base[method](command);
  if(receipt.outcome==='confirmed'&&command.kind==='restore-intent'&&receipt.restored!==true)return {outcome:'unknown',reason:'恢复完成标记尚未确认，只核对原请求'};
  if(receipt.outcome==='confirmed'&&command.kind==='backup-create-intent'&&(typeof receipt.jobId!=='string'||!receipt.jobId.trim()))return {outcome:'unknown',reason:'备份任务编号尚未确认，只核对原请求'};
  return receipt;
 };ports.set(raw,port);return port;
}
