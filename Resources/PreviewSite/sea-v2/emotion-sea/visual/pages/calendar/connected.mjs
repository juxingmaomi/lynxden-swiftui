import {node,style,icon} from '../../shell/dom.mjs';
import {button} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {projectReplyParts} from '../../chat/reply-parts.mjs';
import {calendarKinds,calendarGroups,calendarDates,calendarClock,calendarTotals} from './archive.mjs';

export function calendarRecordText(item,text=item.body??item.text??item.title??'',thinkingTags=['think']){
 return item.who==='小克'?projectReplyParts({text},{thinkingTags}).filter(p=>!['thinking','tool'].includes(p.kind)).map(p=>p.text).join('\n\n'):text;
}

export function calendarRecordPreview(item,thinkingTags=['think']){
 const text=calendarRecordText(item,item.title,thinkingTags).replace(/\s+/gu,' ').trim(),characters=Array.from(text);
 return characters.length>80?characters.slice(0,80).join('')+'…':text;
}

export function mountConnectedCalendar(ctx){
 style(new URL('./calendar.css',import.meta.url));
 const state=ctx.state??new Map(),key='calendar.connected';
 const saved=state.get(key)??{month:null,date:null,cursor:null,items:[],message:'',port:null,week:false,byType:false,filter:'all',excerpts:2,expanded:new Set(),scrollTop:0,editing:false};state.set(key,saved);
 if(saved.source!==ctx.features){saved.source=ctx.features;saved.port={
  ...(ctx.features?.read?{read:(_,options)=>ctx.features.read('calendar',{...options,...(saved.month?{month:saved.month,date:saved.date}:{}),...(saved.cursor?{cursor:saved.cursor}:{})})}:{}),
  perform:c=>ctx.features.perform(c),check:c=>ctx.features.check(c)
 };}
 const wrap=node('div',{class:'sea-v2-calendar-wrap'+(ctx.compact?' is-compact':'')}),root=node('article',{class:'sea-v2-calendar is-connected'+(ctx.compact?' is-compact':''),'aria-label':'水珠日历'});wrap.append(root);ctx.host.append(wrap);
 let disposed=false,adopted;
 const resource=createFeatureResource({scope:'calendar',port:saved.port,onChange(){adopt();render();}}),snapshot=()=>resource.snapshot();
 function adopt(){const v=snapshot().value;if(!v||v===adopted)return;adopted=v;saved.month=v.month;saved.date=v.day.date;
  saved.items=saved.cursor?[...new Map([...saved.items,...v.day.items].map(x=>[x.id,x])).values()]:v.day.items;
 }
 function render(){if(disposed)return;const s=snapshot(),v=s.value,head=node('header',{class:'sea-v2-cal-head'}),nav=node('span',{class:'sea-v2-cal-nav'});
  const heading=ctx.compact?node('strong',{},v?Number(v.month.slice(5))+' 月':'日历'):button(v?Number(v.month.slice(5))+' 月':'日历',()=>{saved.week=!saved.week;render();},{class:'sea-v2-cal-month','aria-label':saved.week?'展开月历':'收成一周','aria-expanded':!saved.week,disabled:!v});
  head.append(node('span',{},heading,node('span',{},v?.month.slice(0,4)??'')),nav);
  if(!ctx.compact)nav.append(button('今天',()=>selectDate(v.today),{class:'sea-v2-cal-today',disabled:!v||!!s.pending||s.status==='loading'}));
  nav.append(button('‹',()=>step(-1),{'aria-label':'上月',disabled:!v||!!s.pending||s.status==='loading'}),button('›',()=>step(1),{'aria-label':'下月',disabled:!v||v.month>=v.today.slice(0,7)||!!s.pending||s.status==='loading'}));
  const grid=node('div',{class:'sea-v2-cal-grid','aria-label':'日期'});for(const text of '一二三四五六日')grid.append(node('span',{class:'sea-v2-cal-week'},text));
  if(v){const days=new Map(v.days.map(d=>[d.date,d])),max=Math.max(1,...v.days.map(x=>x.messageCount??0));for(const date of calendarDates(saved.date,!ctx.compact&&saved.week)){
    if(!date){grid.append(node('span',{'aria-hidden':true}));continue;}
    const d=days.get(date),count=d?.messageCount??null,level=count===null?0:count===0?0:Math.min(5,Math.ceil(5*count/max)),marks=v.marks?.[date]??0;
    const b=button(String(Number(date.slice(-2))),()=>selectDate(date),{'data-day':date,'data-level':level,'aria-pressed':saved.date===date,'aria-current':date===v.today?'date':null,'aria-label':date+(count===null?'，聊天记录未完整读取':'，聊了'+count+'条')+(marks?'，手动标记 '+marks+' 次':''),disabled:!!s.pending||date>v.today});
    b.style.setProperty('--amount',count?Math.max(.15,count/max):0);if(marks)b.append(node('i',{'aria-hidden':true},'♥'));grid.append(b);
   }
  }
  const journal=node('aside',{class:'sea-v2-cal-journal'}),line=node('section',{class:'sea-v2-cal-date-line'}),marked=v?.marks?.[saved.date]??0;
  const canMark=s.status==='ready'&&!s.pending&&s.capabilities.heart===true&&v?.marks!=null&&saved.date<=v?.today;
  const heart=button('',()=>{saved.editing=!saved.editing;render();},{'aria-label':'爱心','title':'手动标记 · '+marked+' 次','aria-expanded':saved.editing,'aria-pressed':marked>0,'data-heart':'',disabled:!canMark});heart.append(icon('M12 21 3 12C-3 4 7 0 12 6 17 0 27 4 21 12Z'));line.append(node('time',{},ctx.compact&&saved.date?Number(saved.date.slice(5,7))+'/'+Number(saved.date.slice(8)):saved.date??''),heart);journal.append(line);
  if(saved.editing)journal.append(node('div',{class:'sea-v2-cal-mark'},button('−',()=>mark(-1),{'aria-label':'减一次',disabled:!canMark||marked===0}),node('output',{'aria-live':'polite','data-mark-count':''},marked+' 次'),button('+',()=>mark(1),{'aria-label':'加一次',disabled:!canMark||marked>=99999}),button('收起',()=>{saved.editing=false;render();root.querySelector('[data-heart]')?.focus({preventScroll:true});})));
  if(v){const current=v.day.date===saved.date;if(ctx.compact&&current&&saved.items.length){const item=saved.items[0],text=calendarRecordText(item,undefined,ctx.source?.thinkingTags),origin=item.target&&ctx.locateMessage;journal.append(node('blockquote',{'data-calendar-record':item.id},button(text,()=>origin?ctx.locateMessage(item.target):ctx.navigate?.('calendar'),{'aria-label':origin?'回到原消息':'查看当天记录',class:'sea-v2-cal-excerpt',title:text})));}
   else if(current&&!ctx.compact){
    journal.append(node('p',{class:'sea-v2-cal-totals','data-calendar-totals':''},calendarTotals(v.day,saved.items)));
    const options=node('div',{class:'sea-v2-cal-options'}),excerpts=node('select',{'aria-label':'折叠时显示几句聊天原话'});
    for(const [value,label]of ['隐藏原话','摘一句','摘两句'].entries())excerpts.append(node('option',{value},label));excerpts.value=String(saved.excerpts);excerpts.onchange=()=>{saved.excerpts=Number(excerpts.value);render();};
    options.append(button('按时间',()=>{saved.byType=false;render();},{'aria-pressed':!saved.byType}),button('按类别',()=>{saved.byType=true;render();},{'aria-pressed':saved.byType}),excerpts);journal.append(options);
    const groups=calendarGroups(saved.items,!!v.day.nextCursor),list=node('div',{'data-calendar-order':saved.byType?'category':'time'});
    if(saved.byType){const filters=node('div',{class:'sea-v2-cal-filters'});for(const[kind,label]of Object.entries({all:'全部',...calendarKinds}))filters.append(button(label,()=>{saved.filter=kind;render();},{'data-calendar-filter':kind,'aria-pressed':saved.filter===kind}));journal.append(filters);}
    const visible=saved.byType&&saved.filter!=='all'?groups.filter(g=>g.kind===saved.filter):groups;
    if(saved.byType&&saved.filter==='all')for(const[kind,label]of Object.entries(calendarKinds)){const section=visible.filter(g=>g.kind===kind);if(section.length)list.append(node('h3',{},label),...section.map(groupRow));}
    else list.append(...visible.map(groupRow));
    if(!visible.length)list.append(node('blockquote',{},v.day.nextCursor?'继续读取这一天，查找更多记录。':v.day.coverage==='complete'||v.day.coverageByKind?.[saved.filter]==='complete'?'这一天没有'+(saved.byType&&saved.filter!=='all'?'这类':'')+'记录。':'这一天尚未读到记录。'));journal.append(list);
   }else if(!current||!saved.items.length)journal.append(node('blockquote',{},v.day.coverage==='complete'?'这一天没有记录。':'这一天尚未读到记录。'));
   if(!ctx.compact&&v.day.note)journal.append(node('span',{},v.day.note));if(!ctx.compact&&v.day.nextCursor)journal.append(button('继续读取',()=>{saved.cursor=v.day.nextCursor;void resource.load();},{disabled:s.status!=='ready'||!!s.pending,'data-calendar-more':''}));
  }
  const resultMessage=s.result?.outcome==='confirmed'?'爱心已保存。':s.result?.outcome==='closed'?'原操作已封存，请核对当前爱心。':saved.message;
  const status=({unread:'日历尚未读取。',loading:'正在读取日历。',failed:s.issue==='saved-refresh'?'爱心已保存，页面尚未读回。':'日历读取失败，已有记录保留。',expired:'登录已过期，已有记录保留。',unavailable:'日历接口尚未接入。'})[s.status]??resultMessage;
  journal.append(node('p',{role:'status'},s.pending?'结果待核对，不会重复保存。':status));
  if(s.pending)journal.append(button('核对爱心结果',()=>resource.check(),{disabled:s.working}));else if(!ctx.compact||s.status!=='ready'||s.issue)journal.append(button(s.issue==='saved-refresh'?'只重新读取':'刷新日历',()=>{saved.cursor=null;void resource.load();},{disabled:s.status==='loading'}));
  root.replaceChildren(head,grid,journal);
  if(!ctx.compact){journal.scrollTop=saved.scrollTop;journal.addEventListener('scroll',()=>{saved.scrollTop=journal.scrollTop;},{passive:true});}
  ctx.onSnapshot?.(s);
 }
 function groupRow(group){const first=group.items[0],last=group.items.at(-1),clock=calendarClock(first,saved.date),end=calendarClock(last,saved.date),count=(group.pending?'已载入 ':'')+group.items.length;
  const title=group.type==='quiet'?'安静醒来 · '+count+' 次':group.type==='outreach'?'小克主动来找你':group.type==='chat'?'聊天 · '+count+' 条':calendarKinds[group.kind]??first.title;
  const summary=node('summary',{},node('span',{},title),node('time',{},clock+(clock===end?'':' – '+end))),row=node('details',{'data-calendar-group':group.id,'data-kind':group.kind,'data-type':group.type,open:saved.expanded.has(group.id)},summary);
  if(group.type==='event')summary.append(node('span',{class:'sea-v2-cal-quote'},first.title));
  if(['chat','outreach'].includes(group.type))for(const item of group.items.filter(x=>calendarRecordPreview(x,ctx.source?.thinkingTags)).slice(0,saved.excerpts))summary.append(node('span',{class:'sea-v2-cal-quote'},[item.who,calendarRecordPreview(item,ctx.source?.thinkingTags)].filter(Boolean).join(' · ')));
  for(const item of group.items){const body=node('section',{'data-calendar-record':item.id},node('small',{},calendarClock(item,saved.date)+' '+(item.who??'')),node('blockquote',{},item.locked?'正文尚未解封。':calendarRecordText(item,undefined,ctx.source?.thinkingTags)));
   if(!item.locked&&item.target&&ctx.locateMessage)body.append(button('回到原消息',()=>ctx.locateMessage(item.target)));row.append(body);}
  row.addEventListener('toggle',()=>{if(row.open)saved.expanded.add(group.id);else saved.expanded.delete(group.id);});return row;
 }
 function selectDate(date){if(snapshot().pending)return;saved.date=date;saved.month=date.slice(0,7);saved.cursor=null;saved.items=[];saved.expanded.clear();saved.scrollTop=0;saved.editing=false;void resource.load();}
 function step(delta){const d=new Date(saved.month+'-01');d.setUTCMonth(d.getUTCMonth()+delta);saved.month=d.toISOString().slice(0,7);selectDate(saved.month+'-01');}
 async function mark(delta){const s=snapshot(),v=s.value;if(s.status!=='ready'||s.pending||s.capabilities.heart!==true||v.marks===null)return;const date=v.day.date,expected=v.marks[date]??0,value=expected+delta;if(value<0||value>99999)return;
  const result=await resource.submit({kind:'calendar-heart',target:{calendarId:v.calendarId,date},payload:{date,expected,value,cursor:saved.cursor}});if(disposed)return;saved.message=result.outcome==='confirmed'?'爱心已保存。':result.outcome==='rejected'?'爱心未保存，请核对最新记录。':'爱心结果待核对。';render();
 }
 render();void resource.load();return {resource,dispose(){disposed=true;resource.dispose();wrap.remove();}};
}
