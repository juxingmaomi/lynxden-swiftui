// Calendar records already come from the existing reader. Group before filtering,
// so a hidden event still separates two conversations (the original 30 minute rule).
export const calendarKinds={chat:'聊天',wake:'醒来',diary:'日记',thought:'念头',organize:'整理',engawa:'檐廊'};
const stamp=item=>typeof item.at==='number'?item.at:Date.parse(item.at);
export function calendarClock(item,date){
 const ms=stamp(item);if(!Number.isFinite(ms))return '当日';
 const local=new Date(ms+480*60000).toISOString();return local.startsWith(date)?local.slice(11,16):'当日';
}
export function calendarGroups(items,more=false){
 const groups=[];
 for(const item of [...items].sort((a,b)=>(stamp(a)||0)-(stamp(b)||0)||a.id.localeCompare(b.id))){
  const previous=groups.at(-1),last=previous?.items.at(-1);
  const type=item.quiet&&!item.locked?'quiet':item.outreach&&!item.locked?'outreach':item.kind==='chat'&&!item.locked?'chat':'event';
  const same=last?.target?.scope===item.target?.scope&&last?.target?.chatId===item.target?.chatId;
  if(previous?.type===type&&(type==='quiet'||type==='chat'&&same&&Number.isFinite(stamp(item))&&stamp(item)-stamp(last)<30*60000))previous.items.push(item);
  else groups.push({id:item.id,kind:item.kind,type,items:[item],pending:false});
 }
 const tail=groups.at(-1);if(more&&['chat','quiet'].includes(tail?.type))tail.pending=true;return groups;
}
export function calendarDates(date,week){
 const first=new Date(date.slice(0,7)+'-01'),pad=n=>String(n).padStart(2,'0');
 if(!week){const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();return [...Array((first.getUTCDay()+6)%7).fill(null),...Array.from({length:days},(_,i)=>date.slice(0,7)+'-'+pad(i+1))];}
 const start=new Date(date);start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
 return Array.from({length:7},(_,i)=>{const day=new Date(start);day.setUTCDate(day.getUTCDate()+i);return day.toISOString().slice(0,10);});
}
export function calendarTotals(day,items){
 const counts=day.counts??Object.fromEntries(Object.keys(calendarKinds).map(kind=>[kind,items.filter(item=>item.kind===kind).length]));
 return Object.entries(calendarKinds).flatMap(([kind,label])=>{
  const count=counts[kind],coverage=day.coverageByKind?.[kind]??day.coverage;
  if(!Number.isSafeInteger(count)||coverage!=='complete'&&count===0)return kind==='chat'?['聊天条数未知']:[];
  return count||kind==='chat'?[label+' '+(coverage==='complete'?'':'至少 ')+count+({chat:' 条',wake:' 次',diary:' 篇'}[kind]??' 条')]:[];
 }).join(' · ');
}
