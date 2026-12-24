import {el,button} from '../shared/dom.mjs';
import {errorMessage} from '../shared/notice.mjs';

// Review the original service's evidence before re-executing tools in this turn.
export function mountRetryReview({host,port,canReview,current,refresh,retry}){
 let dialog,disposed=false;
 async function open(){
  if(disposed||dialog||!canReview())return;
  const origin=document.activeElement,body=el('div',{class:'sea-retry-body'},el('p',{role:'status'},'正在读取本轮最新操作记录…'));
  const currentDialog=dialog=el('dialog',{class:'sea-v2-dialog sea-retry-review','aria-label':'查看操作并重试本轮'},el('h2',{},'重试前核对操作'),body,button('取消',()=>currentDialog.close()));
  currentDialog.addEventListener('close',()=>{currentDialog.remove();if(dialog===currentDialog)dialog=null;if(origin?.isConnected)origin.focus({preventScroll:true});},{once:true});host.append(currentDialog);currentDialog.showModal();
  try{
   const review=await port.reviewRetry();if(!currentDialog.open||disposed)return;
   if(!review.available||typeof review.reviewToken!=='string'||typeof review.generationVersion!=='string'||!review.turnId){body.replaceChildren(el('p',{},'本轮状态已变化，请关闭后核对最新聊天。'));return;}
   const effects={read:'只读操作',write:'写入操作，重试可能重复写入',unknown:'影响无法判断，请核对输入内容'},list=el('ol',{class:'retry-operation-list','aria-label':'本轮各次尝试的工具操作'});
   for(const tool of review.tools??[])list.append(el('li',{'data-tool-id':tool.id},el('strong',{},`第 ${tool.attempt} 次尝试 · ${tool.name}`),el('p',{},`${tool.completed?'已收到完成结果':'完成情况未确认'} · ${effects[tool.effect]??effects.unknown}`),el('pre',{},typeof tool.inputPreview==='string'?tool.inputPreview:JSON.stringify(tool.inputPreview??{}))));
   const check=el('input',{type:'checkbox'}),ack=el('label',{class:'retry-acknowledgement'},check,'我已核对操作，理解重试可能再次执行工具，并确认重试本轮。'),status=el('p',{role:'status'});let working=false;
   const confirm=button('确认重试本轮',async()=>{
    if(working||!check.checked||!currentDialog.open)return;working=true;confirm.disabled=true;
    try{
     const refreshed=await refresh();if(disposed||!currentDialog.open||dialog!==currentDialog||!check.checked)return;
     const head=current();if(!refreshed||!canReview()||head.turnId!==review.turnId||head.version!==review.generationVersion){status.textContent='聊天或操作记录已经变化，请取消并重新查看最新记录。';check.disabled=true;return;}
     currentDialog.close();await retry({kind:'reviewed',turnId:review.turnId,generationVersion:review.generationVersion,reviewToken:review.reviewToken},head);
    }catch(error){if(currentDialog.open)status.textContent=errorMessage(error,'读取失败，请重新打开。');}
    finally{working=false;confirm.disabled=check.disabled||!check.checked;}
   },{disabled:true});check.addEventListener('change',()=>confirm.disabled=working||!check.checked);
   body.replaceChildren(el('p',{},'重试会重新回答同一个提问，仍在本轮内；可能再次执行工具。原失败内容和操作记录保留。'),el('p',{},`已记录 ${review.attemptCount} 次尝试、${review.tools?.length??0} 项工具操作。`),...(review.uncertain?[el('p',{},'部分操作的影响或执行情况无法确认，请一并核对。')]:[]),review.tools?.length?list:el('p',{},'当前没有可列出的工具记录；这不代表能够确认之前没有执行操作。'),ack,status,confirm);
  }catch(error){if(currentDialog.open)body.replaceChildren(el('p',{},errorMessage(error,'操作记录读取失败，请重新打开。')));}
 }
 return {open,dispose(){disposed=true;dialog?.close();}};
}
