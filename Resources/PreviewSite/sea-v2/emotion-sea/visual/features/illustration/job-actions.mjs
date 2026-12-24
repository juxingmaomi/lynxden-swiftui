import {requestId} from '../../../../core/request-id.mjs';
import {errorMessage} from '../../shared/notice.mjs';
const active=new Set(['queued','planning','generating']);
export {active as activeIllustrations};
// All writes go through the existing feature receipt and the original service.
export function createIllustrationActions({features,host,notify=()=>{},refresh=()=>{}}){
 let command=features?.recover?.('illustration')??null,working=false;
 async function run(kind,item,payload={}){
  if(working)return {outcome:'pending'};
  working=true;
  try{
   if(command&&(command.kind!==kind||(command.target.imageId??command.target.jobId)!==item.id)){notify('上一项操作尚未完成。',{kind:'error',action:{label:'查看结果',run:()=>run(command.kind,{id:command.target.imageId??command.target.jobId},command.payload)}});return {outcome:'pending'};}
   if(!command){
    const state=await features.read('illustration',{imageId:item.id});
    if(state.capabilities?.[kind]!==true||state.value.selectedJob?.id!==item.id){notify('这张图片暂时无法操作。',{kind:'error'});return {outcome:'rejected',reason:'这张图片暂时无法操作。'};}
    const key=kind.startsWith('illustration-gallery-')?'imageId':'jobId';
    command={scope:'illustration',kind,target:{studioId:state.value.studioId,[key]:item.id},payload,expectedVersion:state.version,requestId:requestId()};
   }
   const result=features.recover?.('illustration')?await features.check(command):await features.perform(command);
   if(['confirmed','rejected','closed'].includes(result.outcome))command=null;
   if(result.outcome==='confirmed'){
    host.dispatchEvent(new Event('sea-illustration-refresh',{bubbles:true}));
    try{await refresh();notify(kind==='illustration-gallery-delete'?'图片已删除。':kind==='illustration-job-delete'?'配图已移除。':'操作已完成。',{kind:'info',replace:true});}
    catch{notify('操作已完成，刷新失败。',{kind:'error',action:{label:'重新读取',run:refresh}});}
   }else if(['unknown','pending'].includes(result.outcome))notify('操作结果未确认。',{kind:'error',action:{label:'查看结果',run:()=>run(kind,item,payload)}});
   else notify(errorMessage(result,'操作失败，请重试。'),{kind:'error',action:{label:'重试',run:()=>run(kind,item,payload)}});
   return result;
  }catch(error){const outcome=command?'unknown':'rejected',reason=command?'操作结果未确认。':errorMessage(error);notify(reason,{kind:'error',action:{label:command?'查看结果':'重试',run:()=>run(kind,item,payload)}});return {outcome,reason};}
  finally{working=false;}
 }
 return {run};
}
