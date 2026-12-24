export function approvalMessage(value){
 if(typeof value?.id!=='string'||!value.id||typeof value.toolName!=='string'||!value.toolName.trim()||
    !value.input||typeof value.input!=='object'||Array.isArray(value.input))throw Error('工具审批格式无效');
 return {id:value.id,toolName:value.toolName,input:structuredClone(value.input)};
}

export async function readReplyStream(body,requestId,onEvent){
 const reader=body.getReader(),decoder=new TextDecoder();
 let pending='',started=false;
 function dispatch(block){
  let event='',data=[];
  for(const line of block.split(/\r?\n/)){
   if(line.startsWith('event:'))event=line.slice(6).trim();
   if(line.startsWith('data:'))data.push(line.slice(5).trimStart());
  }
  if(!['started','text_delta','phase','status','serein_recall_retry','tool_approval_required','done','failed'].includes(event))return;
  const value=JSON.parse(data.join('\n'));
  if(event==='started'){
   if(started||value.requestId!==requestId||!value.turnId)throw Error('流身份不符');
   started=true;
   onEvent({type:event,turnId:value.turnId});
  }else if(started){
   if(event==='tool_approval_required')onEvent({type:event,approval:approvalMessage(value)});
   if(event==='text_delta'&&typeof value.text==='string')onEvent({type:event,text:value.text});
   if(event==='phase'||event==='status'){
    const phase=value?.phase,label=value?.label??value?.message;
    if(typeof phase==='string'&&phase)onEvent({type:'phase',phase,label:typeof label==='string'?label:''});
   }
   if(event==='serein_recall_retry'&&Number.isInteger(value.attempt))onEvent({type:event,attempt:value.attempt});
   if(event==='done')onEvent({type:event});
   if(event==='failed')onEvent({type:event,code:value.code,failureNotice:value.failureNotice?.code?{code:value.failureNotice.code}:undefined});
  }
 }
 try{
  for(;;){
   const {done,value}=await reader.read();
   pending+=decoder.decode(value,{stream:!done});
   const blocks=pending.split(/\r?\n\r?\n/);
   pending=blocks.pop();
   for(const block of blocks)dispatch(block);
   if(pending.length>1024*1024)throw Error('事件过长');
   if(done)break;
  }
 }catch(error){await reader.cancel().catch(()=>{});throw error;}
 finally{reader.releaseLock();}
}
