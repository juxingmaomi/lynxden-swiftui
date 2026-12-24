import {el,button} from '../shared/dom.mjs';
import {requestId} from '../../../core/request-id.mjs';

// Selected work files belong to the work session; sending consumes only its captured revision.
export function createWorkAttachments({resource,state,onChange=()=>{}}){
 let records=state.get('visual-work-attachments');
 if(!records){records=new Map();state.set('visual-work-attachments',records);}
 const root=el('div',{class:'sw-attachments'}),entry=id=>{
  if(!records.has(id))records.set(id,{items:[],revision:0,selection:null,requests:new Set(),sends:new Map()});
  return records.get(id);
 };
 function synchronize(){
  for(const record of resource.snapshot().records){
   const data=records.get(record.command.target.sessionId),sent=data?.sends.get(record.command.requestId);
   if(sent&&record.result?.outcome==='confirmed'){consume(sent);data.sends.delete(record.command.requestId);}
   if(record.command.kind!=='work-upload'||record.result?.outcome!=='confirmed'||!record.result.file)continue;
   const owner=entry(record.command.target.sessionId);
   if(owner.requests.has(record.command.requestId))continue;
   owner.requests.add(record.command.requestId);owner.items.push(record.result.file);owner.revision++;
   if(owner.selection?.id===record.command.payload.selectionId)owner.selection=null;
  }
 }
 function choose(sessionId){
  if(!sessionId)return;
  const input=el('input',{type:'file','aria-label':'选择工作附件'});input.hidden=true;root.append(input);
  input.addEventListener('change',()=>{const file=input.files?.[0];input.remove();if(file){entry(sessionId).selection={file,id:requestId()};onChange();}},{once:true});
  input.addEventListener('cancel',()=>input.remove(),{once:true});input.click();
 }
 async function upload(sessionId){
  const data=entry(sessionId),selection=data.selection,file=selection?.file;if(!file)return;
  if(!file.size||file.size>20*1024*1024){data.issue='请选择 20 MB 以内的非空附件';onChange();return;}
  if(data.items.length>=8){data.issue='一轮最多附带 8 个文件';onChange();return;}
  data.issue='';
  const result=await resource.submit({kind:'work-upload',target:{sessionId},payload:{file,selectionId:selection.id}});
  synchronize();
  if(result.outcome==='rejected')data.issue=result.reason??'附件尚未上传';
  onChange();
 }
 function render(sessionId){
  synchronize();root.replaceChildren();if(!sessionId)return;
  const data=entry(sessionId);
  for(const file of data.items)root.append(el('span',{class:'sw-attachment'},file.name,button('×',()=>{data.items=data.items.filter(item=>item.id!==file.id);data.revision++;onChange();},{'aria-label':'取消附件 '+file.name})));
  if(data.selection)root.append(el('span',{class:'sw-attachment'},'待上传：'+data.selection.file.name,button('取消选择',()=>{data.selection=null;data.issue='';onChange();},{disabled:!!resource.pending(sessionId,null)}),button('上传附件',()=>upload(sessionId),{disabled:!resource.can('work-upload',{sessionId})})));
  if(data.issue)root.append(el('p',{class:'sw-notice',role:'status'},data.issue));
 }
 function consume(captured){const data=entry(captured.sessionId);if(data.revision===captured.revision){data.items=[];data.revision++;}}
 return {root,choose,render,synchronize,
  capture(sessionId){const data=entry(sessionId);return {sessionId,revision:data.revision,ids:data.items.map(file=>file.id)};},
  trackSend(result,captured){if(result.command){entry(captured.sessionId).sends.set(result.command.requestId,captured);synchronize();}},
  dispose(){root.remove();}
 };
}
