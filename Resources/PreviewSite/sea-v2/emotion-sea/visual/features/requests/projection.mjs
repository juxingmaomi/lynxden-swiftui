const omitted='工具结果正文已省略';
const toolResult=part=>[part.kind,part.type].some(tag=>tag==='tool-result'||tag==='tool_result');
function projectBlocks(blocks=[]){return blocks.map(block=>{
 const isTool=toolResult(block);
 const items=isTool?[]:(block.items??[]).map(item=>{
  const hidden=toolResult(item);
  return {title:item.title??'',text:hidden?omitted:item.text??'',toolResultOmitted:hidden||item.toolResultOmitted===true};
 });
 return {kind:block.kind,title:block.title??'',text:isTool?omitted:block.text??'',items,toolResultOmitted:isTool||['history','prompt','current'].includes(block.kind)||block.toolResultOmitted===true};
});}
export function projectRequest(record){
 return {id:record.id,category:record.category??'sent',time:record.time??'',mode:record.mode??'',model:record.model??'',lead:record.lead??'',failed:record.failed===true,source:['actual','assembled'].includes(record.source)?record.source:null,recordRevision:record.recordRevision,
  tokens:Number.isFinite(record.tokens)?record.tokens:null,recall:Number.isSafeInteger(record.recall)?record.recall:null,
  runtime:(record.runtime??[]).map(row=>({title:row.title??'',text:row.text??''})),
  actualRequests:(record.actualRequests??[]).map(row=>({sequence:row.sequence,format:row.format??'',status:row.status,state:row.state??'',model:row.model??'',blocks:projectBlocks(row.blocks)})),blocks:projectBlocks(record.blocks)};
}
export function requestSourceLabel(source){return source==='actual'?'实际请求记录':source==='assembled'?'宿主组装记录 · 不代表完整实际请求':'请求来源尚未确认';}
