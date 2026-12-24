import {button} from '../shared/dom.mjs';
import {requestId} from '../../../core/request-id.mjs';
import {icon} from './icons.mjs';

// Redraws keep the original command; the transport persists reload recovery.
const operations=new WeakMap();
const definitions={illustration:{label:'为这条回复配图',capability:'illustration-prompt-create',kind:'illustration-prompt-create'},theater:{label:'为这条回复生成小剧场',capability:'generate',kind:'theater-generate'}};
export function bindCreationActions({icons,target,features,notify=()=>{},selected=true}){
 let disposed=false;
 const controls=[],subscriptions=[];
 let records=features&&operations.get(features);
 if(features&&!records){records=new Map();operations.set(features,records);}
 for(const [scope,config]of Object.entries(definitions)){
  const key=JSON.stringify([scope,target.chatId,target.replyId]);
  const recovered=features?.recover?.(scope);
  let record=records?.get(key);
  if(features&&!record){record={working:false,command:recovered?.target.replyId===target.replyId&&recovered.target.chatId===target.chatId?recovered:null,listeners:new Set()};records.set(key,record);}
  const control=button('',()=>void run(),{class:'msg-ic act-'+scope,'aria-label':config.label,title:config.label});control.append(icon(scope));icons.append(control);controls.push(control);
  function paint(){if(disposed)return;const archiveImage=scope==='illustration'&&target.historicalIndex!==undefined;control.disabled=!features||!selected||archiveImage||record.working;control.setAttribute('aria-busy',String(!!record?.working));control.title=archiveImage?'原配图服务尚不支持迁移历史回复':!selected?'请先采用这个候选再生成':record?.command?'核对原生成':config.label;}
  if(record){record.listeners.add(paint);subscriptions.push(()=>record.listeners.delete(paint));}
  const emit=()=>record.listeners.forEach(fn=>fn());
  async function run(){
   if(disposed||!selected||!features||record.working)return;
   record.working=true;emit();
   try{
    let result;
    if(record.command)result=await features.check(record.command);
    else{
     const state=await features.read(scope,target.historicalIndex!==undefined?{replyId:target.replyId,historicalIndex:target.historicalIndex}:{}),v=state.value;
     if(state.capabilities?.[config.capability]!==true||!v?.replyIds?.includes(target.replyId)||target.chatId!==(v.theaterId??v.studioId)){notify('当前消息或生成提供方尚未允许这项操作。');return;}
     if(v.jobs?.some(j=>j.replyId===target.replyId&&['running','queued','planning','generating'].includes(j.status))){notify(scope==='theater'?'这条回复的小剧场正在生成。':'这条回复正在配图。');return;}
     const binding=scope==='theater'?{theaterId:v.theaterId,...target,readingRevision:v.readingRevision}:{studioId:v.studioId,...target};
     record.command={scope,kind:config.kind,target:binding,expectedVersion:state.version,requestId:requestId(),payload:scope==='theater'?{replyId:target.replyId,readingRevision:v.readingRevision,fiveTurns:true}:{render:true}};
     result=await features.perform(record.command);
    }
    if(['confirmed','rejected','closed'].includes(result.outcome))record.command=null;
    if(scope==='theater')control.dispatchEvent(new Event('sea-theater-refresh',{bubbles:true}));
    if(scope==='illustration')control.dispatchEvent(new Event('sea-illustration-refresh',{bubbles:true}));
    notify(result.outcome==='confirmed'?(scope==='theater'?'已开始生成小剧场，完成后会出现在这条回复里。':'已开始配图，完成后会出现在这条回复里。'):result.reason??'生成结果待核对，再点原按钮只核对，不重复生成。');
   }catch(error){notify(error.message??'生成结果尚未确认。');}
   finally{record.working=false;emit();}
  }
  paint();
 }
 return {dispose(){disposed=true;subscriptions.forEach(unsubscribe=>unsubscribe());controls.forEach(control=>control.remove());}};
}
