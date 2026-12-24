import {el} from '../../shared/controls.mjs';
const reasons={warm:'保温',state:'感受变重了',heartbeat:'自己约的心跳',appointment:'答应她的钟点',thread:'留下的线头',phone:'她的手机亮了',organize:'整理记忆'};
const channels={day:'白天 · 订阅',night:'夜里 · API',organize:'夜里 · 整理（订阅）'};
export function wakeTime(at){
 const ms=typeof at==='number'?at:Date.parse(at);
 return Number.isFinite(ms)?new Date(ms+8*3600000).toISOString().slice(0,16).replace('T',' '):'时间未知';
}
const fold=(title,text)=>el('details',{class:'wake-fold'},el('summary',{},title),el('pre',{},text));
export function wakeRecordNode(entry){
 const chip=el('span',{class:'wake-chip','data-channel':entry.channel??'day'},reasons[entry.trigger]??entry.trigger??'醒来');
 const row=el('details',{class:'wake-log-row','data-wake-record':entry.id},el('summary',{},chip,el('span',{},wakeTime(entry.at).slice(5)),el('span',{class:'wake-log-result'},entry.text||({message:'发到聊天',none:'静默',diary:'日记',scene:'Scene'})[entry.status]||entry.status||'')),el('p',{class:'wake-line'},channels[entry.channel]??channels.day));
 for(const item of entry.entries??[]){
  const title=[`${item.action==='scene'?'Scene':'日记'}《${item.title||'无题'}》`,item.mood,item.cues?.length?'提示词：'+item.cues.join('、'):null].filter(Boolean).join(' · ');
  row.append(el('p',{class:'wake-entry-head'},title),el('pre',{class:'wake-prose'},item.text??''));
 }
 for(const round of entry.rounds??[]){
  const prefix=entry.rounds.length>1?(round.label??'这一轮')+' · ':'';
  const thoughts=(round.thoughts??[]).map(item=>item.text).filter(Boolean).join('\n\n'),native=(round.nativeThinking??[]).map(item=>item.redacted?'（模型隐藏的思考）':item.text??'').filter(Boolean).join('\n\n');
  if(round.unsentText)row.append(fold(prefix+'未发到聊天',round.unsentText));
  if(thoughts)row.append(fold(prefix+'think',thoughts));
  if(native)row.append(fold(prefix+'thinking',native));
  if(!thoughts&&!native)row.append(el('p',{class:'wake-prose'},prefix+'这一轮没有留下 think。'));
 }
 if(!entry.rounds?.length&&entry.thinking!=null)row.append(fold('思考',entry.thinking));
 return row;
}
