import {el,button} from '../shared/dom.mjs';

export function toolTree(calls){
 const nodes=calls.map(call=>({call,children:[],ownershipMissing:false})),index=new Map(nodes.map(node=>[node.call.id,node])),roots=[];
 for(const node of nodes){
  const parent=index.get(node.call.parentToolUseId);
  if(parent&&['Agent','Task'].includes(parent.call.name)){
   let cursor=parent,valid=true;const seen=new Set([node.call.id]);
   while(cursor){if(seen.has(cursor.call.id)){valid=false;break;}seen.add(cursor.call.id);cursor=index.get(cursor.call.parentToolUseId);}
   if(valid){parent.children.push(node);continue;}
  }
  node.ownershipMissing=Boolean(node.call.parentToolUseId)||node.call.traceVersion!==1;roots.push(node);
 }
 return roots;
}
export function historicalToolStatus(call){
 if(['failed','stopped','cancelled'].includes(call.task?.status))return '未完成';
 if(call.task?.finished&&call.task.status==='completed'&&call.completed!==false&&Object.hasOwn(call,'result'))return '已完成';
 if(call.completed!==false&&Object.hasOwn(call,'result'))return call.result?.isError?'返回错误':'已返回';
 return '进行中／未确认完成';
}
export function renderHistoryRecords({content,data={},key,expanded,toolReference,notify}){
 let disposed=false;const references=[];
 function fold(label,text,id){const partKey=JSON.stringify([key,id]),node=el('details',{class:'fold sea-history-record','data-history-record':id},el('summary',{},label),el('pre',{},typeof text==='string'?text:JSON.stringify(text,null,2)));node.open=expanded.get(partKey)??false;node.addEventListener('toggle',()=>expanded.set(partKey,node.open));return node;}
 const nodes=[];
 if(data.heartLook?.text)nodes.push(fold('看了你的心率',data.heartLook.text+(data.heartLook.failed?'\n\n（看完以后没接上，这条回复只有前半段。）':''),'heart'));
 if(data.engawaLook?.text)nodes.push(fold(data.engawaLook.heart?'看了你的心率':'翻了檐廊',data.engawaLook.text+(data.engawaLook.failed?'\n\n（翻完以后没接上，这条回复只有前半段。）':''),'engawa'));
 function card(node,owner='主 agent',depth=0){
  const {call}=node;if(node.ownershipMissing)owner='调用方未记录';
  const details={input:call.input,...(Object.hasOwn(call,'result')?{result:call.result}:{}),...(call.task?{task:call.task}:{})},agent=['Agent','Task'].includes(call.name)&&depth<12;
  const name=call.task?.description||call.input?.description||'未命名任务',root=fold(agent?`子 agent · ${name} · ${historicalToolStatus(call)} · ${node.children.length} 项直接工具调用`:`${owner} · ${call.name} · ${historicalToolStatus(call)}`,details,'tool-'+call.id);
  root.dataset.toolId=call.id;
  if(agent){root.append(el('p',{},`由${owner}委派${call.task?.background?' · 后台任务':''}`));if(call.task?.progress)root.append(el('p',{},call.task.progress));for(const child of node.children)root.append(card(child,`子 agent「${name}」`,depth+1));}
  else if(toolReference){let working=false;const control=button(call.contextReference?'取消后续引用':'后续保留此工具引用',async()=>{if(disposed||working||toolReference.disabled())return;working=true;sync();try{await toolReference.perform(call);}catch(error){if(!disposed)notify(error.message??'工具引用未能更新，请刷新核对。');}finally{working=false;if(!disposed)sync();}},{title:'仅保留对象、状态和编号，完整结果在当前工具记录中。'});references.push({control,working:()=>working});root.append(control);}
  return root;
 }
 if(data.toolCalls?.length){const tools=fold('tools','', 'tools');tools.querySelector('pre').remove();tools.append(...toolTree(data.toolCalls).map(node=>card(node)));nodes.push(tools);}
 content.prepend(...nodes);
 function sync(){for(const item of references)item.control.disabled=item.working()||toolReference.disabled();}
 sync();return {sync,dispose(){disposed=true;}};
}
