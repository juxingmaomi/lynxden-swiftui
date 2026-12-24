import {requestId as freshId} from '../../../core/request-id.mjs';
import {el,button} from './dom.mjs';
export {el,button};
export function loadStyle(url){const href=String(url);if(document.querySelector(`link[data-feature-style="${href}"]`))return;document.head.append(el('link',{rel:'stylesheet',href,'data-feature-style':href}));}
export function begin(host,id){loadStyle(new URL('./controls.css',import.meta.url));const root=el('section',{class:'sea-feature','data-feature':id});host.append(root);return root;}
export const note=text=>el('p',{class:'sf-note'},text);
export const section=(title,...children)=>el('section',{class:'sf-card'},el('h3',{},title),...children);
export function field(label,value='',type='text',options={}){
 const input=el(type==='textarea'?'textarea':'input',{'aria-label':label,...(type==='textarea'?{}:{type}),...options});input.value=String(value??'');
 return {root:el('label',{class:'sf-field'},el('span',{},label),input),input};
}
export function select(label,options,value,change){const input=el('select',{'aria-label':label},options.map(([id,text])=>el('option',{value:id},text)));input.value=value;input.addEventListener('change',()=>change?.(input.value));return {root:el('label',{class:'sf-field'},el('span',{},label),input),input};}
export function toggle(label,value,change){const input=el('input',{type:'checkbox','aria-label':label});input.checked=value;input.addEventListener('change',()=>change?.(input.checked));return el('label',{class:'sf-check'},input,el('span',{},label));}
export function switchRow(label,value,change){const control=button('',()=>{value=!value;paint();change?.(value);},{role:'switch','aria-label':label,class:'sf-switch'});function paint(){control.setAttribute('aria-checked',String(value));}paint();return el('div',{class:'sf-switch-row'},el('span',{},label),control);}
export function segmented(label,choices,value,change){const root=el('div',{class:'sf-segmented',role:'group','aria-label':label});for(const [id,text]of choices)root.append(button(text,()=>{root.querySelectorAll('button').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.value===id)));change?.(id);},{'data-value':id,'aria-pressed':String(id===value)}));return root;}
const confirmations=new WeakSet();
export function confirmation(root,message,{confirmLabel}={}){
 if(!root?.isConnected||confirmations.has(root))return Promise.resolve(false);
 loadStyle(new URL('./controls.css',import.meta.url));confirmations.add(root);
 return new Promise(resolve=>{
  const origin=document.activeElement,destructive=/^(删除|移除)/.test(message),label=confirmLabel??(destructive?message.startsWith('删除')?'删除':'移除':'确认');
  const dialog=el('dialog',{class:'sf-confirm','aria-label':message.split(/[？?]/)[0]}),parts=message.split(/[？?]/),title=parts.shift();
  dialog.append(el('h2',{},title+(parts.length?'？':'')),...(parts.join('？').trim()?[el('p',{},parts.join('？').trim())]:[]));
  let settled=false;const observer=new MutationObserver(()=>{if(!dialog.isConnected)close(false);});
  function close(value){if(settled)return;settled=true;observer.disconnect();confirmations.delete(root);if(dialog.open)dialog.close();dialog.remove();if(origin?.isConnected)origin.focus({preventScroll:true});resolve(value);}
  const cancel=button('取消',()=>close(false)),accept=button(label,()=>close(true),{class:destructive?'sf-danger':'sf-primary'});
  dialog.append(el('div',{class:'sf-actions'},cancel,accept));dialog.addEventListener('cancel',event=>{event.preventDefault();close(false);});dialog.addEventListener('close',()=>close(false));
  dialog.addEventListener('keydown',event=>{if(event.key==='Tab'&&(event.shiftKey&&document.activeElement===cancel||!event.shiftKey&&document.activeElement===accept)){event.preventDefault();(event.shiftKey?accept:cancel).focus();}});
  root.append(dialog);observer.observe(document.documentElement,{childList:true,subtree:true});
  try{dialog.showModal();cancel.focus();}catch{close(false);}
 });
}
// This shows simulated receipt states. It is not a real permission or receipt resolver.
export function saveAction(ctx,{kind,target,payload,confirmed,reread,label='保存设置'}){
 const status=el('p',{class:'sf-status',role:'status'}),footer=el('div',{class:'sf-actions'});let pending=false,locked=false,disposed=false;
 const save=button(label,async()=>{
  if(pending||locked||disposed)return;
  pending=true;save.disabled=true;const snapshot=structuredClone(payload()),command={kind,requestId:freshId(),target:structuredClone(typeof target==='function'?target():target),payload:snapshot};
  status.textContent='正在保存 · 模拟';
  try{const receipt=await ctx.source.perform(command);
   if(receipt.outcome==='confirmed'){confirmed?.(snapshot,receipt);status.textContent=receipt.refresh==='failed'?'已保存，页面重读失败。':'已保存 · 模拟';if(receipt.refresh==='failed'){locked=true;save.hidden=true;footer.append(button('只重读',()=>{status.textContent='已读到本页已保存的模拟设置。';save.hidden=false;save.disabled=false;locked=false;reread?.(snapshot);}));}}
   else if(['unknown','pending'].includes(receipt.outcome)){locked=true;status.textContent='结果待核对，原文仍保留；不会自动重交。';}
   else status.textContent='保存明确失败，修改仍保留，可重试 · 模拟';
  }catch{status.textContent='保存失败，修改仍保留，可重试 · 模拟';}
  finally{pending=false;if(!locked&&!disposed)save.disabled=false;}
 },{class:'sf-primary'});footer.append(save);return {root:el('div',{class:'sf-save'},footer,status),status,save,get pending(){return pending;},get locked(){return locked;},dispose(){disposed=true;}};
}
