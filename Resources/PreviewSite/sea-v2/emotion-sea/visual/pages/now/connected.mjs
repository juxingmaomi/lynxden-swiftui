const readableState=v=>typeof v==='object'&&v!==null?([v.label,v.text,v.name,v.title,v.summary].find(x=>typeof x==='string')||''):v;
import {node,style} from '../../shell/dom.mjs';
import {button} from '../../shared/controls.mjs';
import {svgNode} from './curves.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';

const display=v=>v==null?'—':String(v);
const displayNote=v=>v==null?'尚未读到':String(v);
const fraction=v=>Number.isFinite(v)?v.toFixed(2):'—';
const clock=v=>v?new Date(v).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit'}):'尚未读到';
export function mountConnectedNow(ctx){
 style(new URL('./now.css',import.meta.url));const state=ctx.state??new Map(),saved=state.get('now.connected')??{hours:6};state.set('now.connected',saved);
 if(saved.source!==ctx.features){saved.source=ctx.features;saved.port=ctx.features?.read?{read:(_,options)=>ctx.features.read('now',{...options,hours:saved.hours})}:{};}
 const root=node('div',{class:'sea-v2-now'+(ctx.compact?' is-compact':''),'aria-label':'此刻'});ctx.host.append(root);let disposed=false;
 const resource=createFeatureResource({scope:'now',port:saved.port,onChange:render});
 function card(title,route,...children){const c=button('',()=>ctx.navigate?.(route),{class:'sea-v2-now-card','aria-label':title});c.append(node('div',{class:'sea-v2-now-card-title'},title,node('span',{},'↗')),...children);return c;}
 function render(){if(disposed)return;const s=resource.snapshot(),v=s.value,range=node('div',{class:'sea-v2-now-range',role:'group','aria-label':'曲线时长'}),top=node('section',{class:'sea-v2-now-card sea-v2-now-top'}),head=node('div',{class:'sea-v2-now-head'});
  for(const hours of [3,6,12])range.append(button(hours+'h',()=>{saved.hours=hours;void resource.load();},{'data-hours':hours,'aria-pressed':saved.hours===hours}));
  const feeling=[...new Set([readableState(v?.body?.trend),readableState(v?.body?.breathing)].filter(Boolean))].join(' · ')||'此刻';head.append(node('span',{class:'sea-v2-now-title-group'},node('strong',{title:ctx.compact?feeling:null},ctx.compact?feeling:'唤醒时间线'),ctx.compact?node('small',{},v?.body?.heartRate==null?'— BPM':v.body.heartRate+' BPM'):null,!ctx.compact||s.status!=='ready'?button('⟳',()=>resource.load(),{'aria-label':'刷新此刻',class:'sea-v2-now-refresh',disabled:s.status==='loading'}):null),range);top.append(head);
  const curve=svgNode('svg',{viewBox:'0 0 318 96',class:'sea-v2-now-curve',role:'img','aria-label':'思念曲线与唤醒时间线'});draw(curve,v?.curve);top.append(curve);
  const status=({unread:'此刻尚未读取。',loading:'正在读取此刻。',failed:'此刻读取失败，已有内容保留。',expired:'登录已过期，已有内容保留。',unavailable:'此刻接口尚未接入。'})[s.status]??'';if(status)top.append(node('p',{role:'status'},status));
  if(ctx.compact){
   const points=v?.curve?.points??[],last=points.at(-1);
   const timeTag=node('span',{class:'sea-v2-now-compact-at'},'');
   const longingVal=node('span',{},node('i'),`思念 ${last?fraction(last.longing):'—'}`);
   const nervousVal=node('span',{},node('i',{class:'is-warm'}),`焦 ${last?fraction(last.nervous):'—'}`);
   const legend=node('div',{class:'sea-v2-now-compact-legend'},timeTag,longingVal,nervousVal);
   const moreBtn=button('详细 ↗',()=>ctx.navigate?.('now'),{class:'sea-v2-now-compact-more','aria-label':'打开完整此刻页面'});
   top.append(node('div',{class:'sea-v2-now-compact-foot'},legend,moreBtn));
   const hoverLine=svgNode('line',{x1:0,y1:10,x2:0,y2:80,class:'sea-v2-curve-hover',visibility:'hidden'});
   curve.append(hoverLine);
   curve.onpointermove=e=>{
    if(!points.length)return;
    const rect=curve.getBoundingClientRect(),ratio=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
    const at=v.curve.from+ratio*(v.curve.now-v.curve.from),point=points.reduce((a,b)=>Math.abs(b.at-at)<Math.abs(a.at-at)?b:a);
    const px=(318*(point.at-v.curve.from)/Math.max(1,v.curve.now-v.curve.from)).toFixed(1);
    hoverLine.setAttribute('x1',px);hoverLine.setAttribute('x2',px);hoverLine.setAttribute('visibility','visible');
    timeTag.textContent=clock(point.at);
    longingVal.lastChild.textContent=`思念 ${fraction(point.longing)}`;
    nervousVal.lastChild.textContent=`焦 ${fraction(point.nervous)}`;
   };
   curve.onpointerleave=()=>{
    hoverLine.setAttribute('visibility','hidden');
    timeTag.textContent='';
    longingVal.lastChild.textContent=`思念 ${last?fraction(last.longing):'—'}`;
    nervousVal.lastChild.textContent=`焦 ${last?fraction(last.nervous):'—'}`;
   };
  }
  if(!ctx.compact){const list=node('div',{class:'sea-v2-now-mini-list'});list.append(mini('最近醒来',v?.wake?.did?.join(' · ')??'尚未读到',clock(v?.wake?.at),'wake:log'));top.append(list);}root.replaceChildren(top);
  if(!ctx.compact){const points=v?.curve?.points??[],last=points.at(-1),readout=node('span',{class:'sea-v2-now-readout'},last?'想念 '+fraction(last.longing)+' · 焦 '+fraction(last.nervous):'曲线尚未读到');
   const trendText=readableState(v?.body?.trend)?String(v.body.trend):'暂无状态';
   const hrText=v?.body?.heartRate==null?'—':String(v.body.heartRate);
   root.append(card('涨落','body',node('div',{class:'sea-v2-now-fluct-main'},node('strong',{class:readableState(v?.body?.trend)?'':'is-empty'},trendText),node('span',{class:'sea-v2-now-bpm'},node('b',{},hrText),node('small',{},'BPM'))),node('div',{class:'sea-v2-now-fluct-foot'},node('span',{},displayNote(readableState(v?.body?.breathing))),readout)),
    card('念头','thought',node('p',{},v?.thought?.text??'尚未读到念头。')));
   const foot=node('div',{class:'sea-v2-now-card sea-v2-now-foot'});
   const concernsVal=v?.concerns||v?.appointments?[v?.concerns?`${v.concerns.length} 件心事`:null,v?.appointments?`${v.appointments.length} 项约定`:null].filter(Boolean).join(' · '):'尚未读到';
   const organizeVal=v?.organize?.at?'上次 '+clock(v.organize.at):(v?.organize?.report??'尚未读到');
   foot.append(footCell('心事与约定',concernsVal,'wake:concerns'),footCell('整理记忆',organizeVal,'wake:organize'));root.append(foot);
   const health=v?.health??[],latest=health.at(-1),mine=node('section',{class:'sea-v2-now-card sea-v2-now-mine','aria-label':'我的此刻'}),stats=node('div',{class:'sea-v2-now-my-stats'});
   mine.append(node('div',{class:'sea-v2-now-head'},node('strong',{},'我的此刻')),node('div',{class:'sea-v2-now-my-chart'},node('div',{class:'sea-v2-now-my-bpm'},node('strong',{},latest?.hr==null?'—':String(latest.hr)),node('small',{},latest?.hr==null?'BPM · 暂未接入':'BPM'))));
   for(const[label,value]of [['睡眠',v?.presence?.confirmedSleep?'已确认睡眠':'尚未确认'],['HRV',latest?.hrv==null?'—':latest.hrv+' ms'],['今日步数',latest?.steps==null?'—':Number(latest.steps).toLocaleString('en-US')]])stats.append(node('div',{},node('small',{},label),node('strong',{},value)));
   mine.append(stats,mini('最近动静',v?.presence?.last?.kind??'尚未读到',clock(v?.presence?.last?.at),'presence'));root.append(mine);
   curve.onpointermove=e=>{if(!points.length)return;const rect=curve.getBoundingClientRect(),at=v.curve.from+Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))*(v.curve.now-v.curve.from),point=points.reduce((a,b)=>Math.abs(b.at-at)<Math.abs(a.at-at)?b:a);readout.textContent=clock(point.at)+' · 想念 '+display(point.longing)+' · 焦 '+display(point.nervous);};
  }
  ctx.onSnapshot?.(s);
 }
 function footCell(title,detail,route){const b=button('',()=>ctx.navigate?.(route),{class:'sea-v2-now-foot-cell'});b.append(node('span',{class:'sea-v2-now-foot-k'},node('span',{},title),node('span',{class:'sea-v2-now-foot-arr'},'↗')),node('strong',{},detail));return b;}
 function mini(title,detail,time,route){const b=button('',()=>ctx.navigate?.(route),{class:'sea-v2-now-mini-row'});b.append(node('span',{class:'sea-v2-now-mini-left'},node('i'),node('strong',{},title),node('em',{},detail)),node('time',{},time+' ↗'));return b;}
 render();void resource.load();return {resource,dispose(){disposed=true;resource.dispose();root.remove();}};
}
 function draw(svg,curve){
  for(const y of [14,44,74])svg.append(svgNode('path',{d:'M0 '+y+'H318',class:'sea-v2-curve-grid'}));
  if(!curve?.points?.length)return;
  const x=at=>318*(at-curve.from)/Math.max(1,curve.now-curve.from),y=v=>74-60*v;
  for(const[key,cls]of [['longing','sea-v2-curve-longing'],['nervous','sea-v2-curve-nervous']]){
   const points=curve.points.filter(p=>Number.isFinite(p[key])&&Number.isFinite(p.at));if(!points.length)continue;
   const path=points.map((p,i)=>(i?'L':'M')+x(p.at).toFixed(1)+' '+y(p[key]).toFixed(1)).join(' ');
   if(key==='longing'&&points.length>1){
    const area=path+` L${x(points.at(-1).at).toFixed(1)} 74 L${x(points[0].at).toFixed(1)} 74 Z`;
    svg.append(svgNode('path',{d:area,class:'sea-v2-curve-area'}));
   }
   svg.append(svgNode('path',{d:path,class:cls}));
   const last=points.at(-1);
   if(key==='longing'&&last)svg.append(svgNode('circle',{cx:x(last.at).toFixed(1),cy:y(last[key]).toFixed(1),r:'2.6',class:'sea-v2-curve-orb'}));
  }
  let lastDotX=-99;
  for(const at of [...(curve.her??[])].sort((a,b)=>a-b)){
   const cx=x(at);
   if(cx<1||cx>317||cx-lastDotX<5.5)continue;
   lastDotX=cx;
   svg.append(svgNode('circle',{cx:cx.toFixed(1),cy:'81',r:'1.7',class:'sea-v2-curve-her-dot'}));
  }
  for(const[at,anchor]of [[curve.from,'start'],[curve.now,'end']])svg.append(svgNode('text',{x:anchor==='start'?2:316,y:95,'text-anchor':anchor,class:'sea-v2-curve-tick'},clock(at)));
 }
