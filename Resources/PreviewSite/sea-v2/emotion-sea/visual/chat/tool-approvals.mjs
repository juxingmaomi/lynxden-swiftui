import {el,button} from '../shared/dom.mjs';
import {loadStyle} from '../shared/controls.mjs';

// The original broker owns every approval. This view only keeps pending UI and uncertain decisions.
export function mountToolApprovals({host,port,onChange}){
 loadStyle(new URL('./actions.css',import.meta.url));
 const root=el('section',{class:'sea-tool-approvals',hidden:true,'aria-label':'工具审批'}),items=new Map();
 host.append(root);let disposed=false,closedDuringRead=null,sequence=0,notice='';
 function paint(){
  if(disposed)return;
  root.hidden=!items.size&&!closedDuringRead&&!notice;root.replaceChildren();
  for(const item of items.values()){
   const {approval}=item,locked=item.working||item.uncertain;
   const box=el('section',{class:'msg-confirm','data-tool-approval':approval.id},
    el('p',{},'工具等待确认：'+approval.toolName),
    button('允许工具',()=>void decide(item,'allow'),{disabled:locked,'data-tool-allow':''}),
    button('拒绝工具',()=>void decide(item,'deny'),{disabled:locked,'data-tool-deny':''}));
   if(item.working)box.append(el('p',{role:'status'},'正在提交这项决定…'));
   if(item.uncertain)box.append(el('p',{role:'status'},'决定结果尚未确认，请只重新读取，不重复决定。'));
   box.append(el('pre',{class:'sea-pending-original'},JSON.stringify(approval.input,null,2)));
   root.append(box);
  }
  if(closedDuringRead||notice)root.append(el('p',{role:'status'},closedDuringRead?'正在读取工具审批…':notice));
  if(items.size||notice)root.append(button('重新读取审批',()=>void read(),{disabled:!!closedDuringRead,'data-tool-reread':''}));
  onChange();
 }
 // Preserve the object held by an in-flight decision across list and stream updates.
 function update(approval){
  const item=items.get(approval.id);
  if(item)item.approval=approval;
  else items.set(approval.id,{approval,working:false,uncertain:false});
 }
 function accept(approval){
  if(disposed)return;
  sequence++;update(approval);notice='';paint();
 }
 async function read(){
  if(disposed||closedDuringRead)return false;
  const token=++sequence;closedDuringRead=new Set();paint();
  try{
   const pending=await port.listApprovals();
   if(disposed||token!==sequence)return false;
   const ids=new Set(pending.map(item=>item.id));
   const reconciled=[...items.values()].some(item=>item.uncertain&&!ids.has(item.approval.id));
   for(const id of items.keys())if(!ids.has(id))items.delete(id);
   for(const approval of pending)if(!closedDuringRead.has(approval.id))update(approval);
   notice=reconciled?'这项审批已不在等待列表，回复结果仍按原发送回执核对。':'';return true;
  }catch{if(!disposed&&token===sequence)notice='工具审批读取失败，已有请求保留，请重新读取。';return false;}
  finally{closedDuringRead=null;if(!disposed)paint();}
 }
 async function decide(item,behavior){
  if(disposed||item.working||item.uncertain||items.get(item.approval.id)!==item)return;
  sequence++;item.working=true;notice='';paint();
  try{
   const result=await port.decideApproval(item.approval.id,behavior);
   if(disposed)return;
   // A list requested during POST can still contain the just-closed approval.
   if(result.outcome==='confirmed'||result.outcome==='closed')closedDuringRead?.add(item.approval.id);
   if(result.outcome==='confirmed'){items.delete(item.approval.id);notice=behavior==='allow'?'工具决定已提交，等待原回复继续。':'已拒绝这项工具，等待原回复结果。';}
   else if(result.outcome==='closed'){items.delete(item.approval.id);notice='审批已结束，请核对原回复结果。';}
   else{item.uncertain=true;notice='工具决定结果未确认，请只重新读取。';}
  }catch{if(!disposed){item.uncertain=true;notice='工具决定结果未确认，请只重新读取。';}}
  finally{item.working=false;if(!disposed)paint();}
 }
 return {accept,read,get visible(){return !root.hidden;},dispose(){disposed=true;sequence++;root.remove();}};
}
