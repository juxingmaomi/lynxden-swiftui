import {node,button,style,icon} from './dom.mjs';
import {icon as sharedIcon} from '../shared/icons.mjs';
import {mountPage as mountNow} from '../pages/now/page.mjs';
import {mountPage as mountCalendar} from '../pages/calendar/page.mjs';
import {mountConnectedNow} from '../pages/now/connected.mjs';
import {mountConnectedCalendar} from '../pages/calendar/connected.mjs';
import {mountShellMaterial} from '../shared/glass/shell-material.mjs';
import {workTransport} from '../../../core/transport/work.mjs';
const tabs=[['home','海面','M3 9c3-4 5 4 9 0s6 4 9 0M3 15c3-4 5 4 9 0s6 4 9 0'],['chat','聊天','M20 11.5a8 8 0 0 1-8 8 9 9 0 0 1-4-.9L3 20l1.5-4.6A7.5 7.5 0 0 1 4 12a8 8 0 0 1 16-.5Z'],['now','此刻','M2 12h5l3-7 4 14 3-7h5'],['calendar','日历','M4 5h16v16H4ZM8 3v4m8-4v4M4 11h16m-12 4h.01m4 0h.01m4 0h.01'],['hub','更多','M5 12h.01M12 12h.01M19 12h.01']];
const phoneTabs=[tabs[0],tabs[2],tabs[1],tabs[3],tabs[4]];
export function mountShell({host,device,navigate,theme,onTheme,state=new Map(),glassMode='lens',features,onLocateMessage}){
 style(new URL('./shell.css',import.meta.url));if(features)style(new URL('./background.css',import.meta.url));
 const content=node('div',{class:'sea-v2-shell-content'}),chatHost=node('div',{class:'sea-v2-chat-host'}),pageHost=node('section',{class:'sea-v2-page-host',hidden:true});content.append(chatHost,pageHost);host.append(content);
 const controller=new AbortController(),nav=node('nav',{class:device==='phone'?'sea-dock sea-glass-shimmer':'sea-v2-skybar','aria-label':'情绪海导航'}),sidebar=node('aside',{class:'dj-sidebar','aria-label':'潮汐手札'}),mounted=[];
 let current='chat',noteLeaf,pureReturn,workFloat,workMount,workBtn,workState='closed';const journals={};
 const views=state.get('visual-desktop-views')??{now:true,calendar:true,chat:true,notes:true,pure:false};state.set('visual-desktop-views',views);
 if(device==='phone'){
  nav.append(node('span',{class:'sea-glass-glint-clip','aria-hidden':'true'},node('span',{class:'sea-glass-glint'})));
  nav.setAttribute('role','tablist');
  for(const [id,label,path] of phoneTabs){const b=button('',()=>navigate(id),{'aria-label':label,'data-route':id,role:'tab','aria-selected':id==='chat'});b.append(icon(path));nav.append(b);}
  nav.addEventListener('keydown',async e=>{const index=phoneTabs.findIndex(([id])=>id===e.target.closest('button')?.dataset.route);if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?4:(index+(e.key==='ArrowLeft'?-1:1)+5)%5;await navigate(phoneTabs[next][0]);nav.querySelector('[data-route="'+phoneTabs[next][0]+'"]').focus({preventScroll:true});},{signal:controller.signal});
 }else{
  const left=node('div',{class:'sea-v2-sky-left'}),right=node('div',{class:'sea-v2-sky-right'});
  for(const [id,label] of [['now',features?'此刻':'此刻 · 68 BPM'],['chat','对话'],['calendar',features?'水珠日历':'十二月 · 水珠'],['notes','便签'],['home','只看海']])left.append(button(label,()=>toggleView(id),{'data-view-toggle':id,class:'sea-v2-sky-tab'}));
  workBtn=button('',()=>toggleWorkFloat(),{class:'sea-v2-sky-work','data-work-state':'closed',hidden:true,'aria-label':'最小化或还原工作窗',title:'最小化或还原工作窗'});
  workBtn.append(sharedIcon('lynx'),node('span',{},'工作窗'));
  const usage=button('',()=>navigate(current==='usage'?'chat':'usage'),{class:'sea-v2-sky-usage','aria-label':features?'安心刻度明细':'安心刻度明细 · 合成'});
  for(const [key,label,percent]of [['context','本窗',11],['cache','缓存',null],['fiveHour','5h',38],['sevenDay','7d',24]]){const known=features?null:percent,fill=node('i'),bar=node('span',{class:'sea-v2-su-bar'+(key==='cache'?' is-sea':key==='sevenDay'?' is-amber':''), 'aria-hidden':true},fill);fill.style.width=(known??0)+'%';usage.append(node('span',{class:'sea-v2-su-item','data-sky-gauge':key},label+' ',node('strong',{},known==null?'—':known+'%'),bar));}
  const acts=node('div',{class:'sea-v2-sky-acts'}),themeButton=button('',()=>onTheme?.(document.documentElement.dataset.theme==='harbor'?'light':'harbor'),{'aria-label':'切换日夜'}),more=button('',()=>navigate('hub'),{'aria-label':'更多工具与设置','data-route':'hub'});
  const paintTheme=()=>{const night=document.documentElement.dataset.theme==='harbor';themeButton.replaceChildren(icon(night?'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4l1.4-1.4':'M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7Z'));themeButton.title=night?'切换到日间晴海':'切换到夜间月湾';};paintTheme();const themeObserver=new MutationObserver(paintTheme);themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});mounted.push({dispose:()=>themeObserver.disconnect()});more.append(icon('M5 12h.01M12 12h.01M19 12h.01'));acts.append(themeButton,more);right.append(workBtn,usage,acts);nav.append(left,right);
  const clock=node('div',{class:'sea-v2-clock',title:'按住可自由拖动时钟'},node('time',{},'08:30'),node('span',{},'十二月二十 · 星期日'));sidebar.append(clock);draggable(clock,clock,'clock');
  if(features){const time=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',weekday:'long'}),paintClock=()=>{const now=new Date();clock.querySelector('time').textContent=time.format(now);clock.querySelector('time').dateTime=now.toISOString();clock.querySelector('span').textContent=date.format(now);};paintClock();const timer=setInterval(paintClock,30000);mounted.push({dispose:()=>clearInterval(timer)});}
  for(const [kind,mount,connected] of [['now',mountNow,mountConnectedNow],['calendar',mountCalendar,mountConnectedCalendar]]){const leaf=node('section',{class:'sea-v2-journal-leaf','data-leaf':kind});sidebar.append(leaf);const context={host:leaf,device:'desktop',compact:true,navigate,state,features,locateMessage:onLocateMessage,onSnapshot:s=>{const value=s.value,label=kind==='now'?(value?.body?.heartRate==null?'此刻':'此刻 · '+value.body.heartRate+' BPM'):(value?.month?['一','二','三','四','五','六','七','八','九','十','十一','十二'][Number(value.month.slice(5))-1]+'月 · 水珠':'水珠日历');nav.querySelector('[data-view-toggle="'+kind+'"]').textContent=label;}};const journal=journals[kind]=features?connected(context):mount(context);mounted.push(journal);const grip=leaf.querySelector(kind==='now'?'.sea-v2-now-head':'.sea-v2-cal-head'),shrink=button('−',()=>{const collapsed=leaf.classList.toggle('is-collapsed');shrink.textContent=collapsed?'⌄':'−';shrink.setAttribute('aria-label',(collapsed?'展开':'缩小')+(kind==='now'?'此刻':'日历'));shrink.setAttribute('aria-expanded',String(!collapsed));state.set('visual-leaf-'+kind,collapsed);},{class:'sea-v2-leaf-shrink','aria-label':'缩小'+(kind==='now'?'此刻':'日历'),'aria-expanded':true});leaf.append(shrink);if(state.get('visual-leaf-'+kind))shrink.click();grip.title='按住标题可自由拖动';draggable(leaf,leaf,kind,kind==='now'?'.sea-v2-now-head':'.sea-v2-cal-head');if(kind==='now')resizableLeaf(leaf,'sea:pc-now-size',{minW:260,maxW:560,minH:156,maxH:380});}
  const notePreview=node('span'),summary=node('summary',{},node('strong',{},'✎ 随手便签'),notePreview),field=node('textarea',{'aria-label':features?'随手便签':'随手便签 · 合成',placeholder:'记下今晚的小事、给小克的话，或明天想做的事…'}),note=noteLeaf=node('details',{class:'sea-v2-note-leaf'},summary,field);field.value=state.get('visual-note')||'';const updateNote=()=>{notePreview.textContent=field.value.trim().replace(/\s+/g,' ').slice(0,18)||'记下今晚的小事';};updateNote();field.addEventListener('input',()=>{state.set('visual-note',field.value);updateNote();},{signal:controller.signal});note.open=state.get('visual-note-open')??false;note.addEventListener('toggle',()=>{state.set('visual-note-open',note.open);if(note.open)field.focus({preventScroll:true});},{signal:controller.signal});host.append(note);mounted.push({dispose:()=>note.remove()});host.append(sidebar);draggable(note,summary,'notes');
  pureReturn=button('回到对话',()=>{views.pure=false;syncViews();},{class:'sea-v2-pure-return',hidden:true});host.append(pureReturn);mounted.push({dispose:()=>pureReturn.remove()});
 }
 host.append(nav);
 const glass=device==='phone'?mountShellMaterial({dock:nav,mode:glassMode,signal:controller.signal,selected:current}):null;
 function setRoute(id,{activePrimary=id}={}){current=id;document.documentElement.dataset.surface=id;chatHost.hidden=id!=='chat';pageHost.hidden=id==='chat';if(device==='desktop')syncViews();for(const b of nav.querySelectorAll('[data-route]')){const on=b.dataset.route===activePrimary;b.setAttribute('aria-current',on?'page':'false');if(device==='phone')b.setAttribute('aria-selected',String(on));}nav.dataset.surface=activePrimary;glass?.setRoute(activePrimary);}
 function syncViews(){const journal=!['home','calendar','now'].includes(current);sidebar.hidden=!journal||views.pure;chatHost.hidden=!journal||views.pure||!views.chat;if(noteLeaf)noteLeaf.hidden=!journal||views.pure||!views.notes;if(pureReturn)pureReturn.hidden=!journal||!views.pure;for(const leaf of sidebar.querySelectorAll('[data-leaf]'))leaf.hidden=!views[leaf.dataset.leaf];document.documentElement.toggleAttribute('data-sea-v2-pure',journal&&(views.pure||!views.chat));for(const b of nav.querySelectorAll('[data-view-toggle]')){const id=b.dataset.viewToggle,on=id==='home'?views.pure:!views.pure&&views[id];b.setAttribute('aria-pressed',String(on));b.title=id==='home'?(views.pure?'退出只看海':'收起全部只看海'):(on?'点击隐藏':'点击显示')+({now:'此刻',calendar:'日历',chat:'对话',notes:'便签'})[id];}}
 async function toggleView(id){if(current!=='chat'){if(!await navigate('chat'))return;if(id==='chat'){views.pure=false;views.chat=true;syncViews();return;}}if(id==='home')views.pure=!views.pure;else{views.pure=false;views[id]=!views[id];}syncViews();}
 function draggable(leaf,grip,id,selector){const positions=state.get('visual-desktop-positions')??{};state.set('visual-desktop-positions',positions);let position=positions[id]??{x:0,y:0},start,moved=false;leaf.style.transform='translate('+position.x+'px,'+position.y+'px)';grip.addEventListener('pointerdown',e=>{if(e.button!==0||!e.isPrimary||e.target.closest('button,input,textarea')||(selector&&!e.target.closest(selector)))return;position=positions[id]??{x:0,y:0};const rect=leaf.getBoundingClientRect();start={id:e.pointerId,x:e.clientX,y:e.clientY,baseX:position.x,baseY:position.y,rect};moved=false;grip.setPointerCapture(e.pointerId);},{signal:controller.signal});grip.addEventListener('pointermove',e=>{if(!start||start.id!==e.pointerId)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(!moved&&Math.hypot(dx,dy)<6)return;moved=true;position={x:start.baseX+Math.max(-start.rect.left,Math.min(innerWidth-start.rect.right,dx)),y:start.baseY+Math.max(48-start.rect.top,Math.min(innerHeight-start.rect.bottom,dy))};positions[id]=position;leaf.style.transform='translate('+position.x+'px,'+position.y+'px)';e.preventDefault();},{signal:controller.signal});grip.addEventListener('lostpointercapture',()=>start=null,{signal:controller.signal});grip.addEventListener('pointerup',()=>start=null,{signal:controller.signal});grip.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopPropagation();moved=false;}},{signal:controller.signal});}
 function resizableLeaf(leaf,storageKey,{minW,maxW,minH,maxH}){
  const handle=button('',()=>{},{class:'sea-v2-leaf-resize','aria-label':'拖动右下角放大或缩小此刻卡片（双击复原）',title:'拖动右下角放大或缩小（双击复原）'});
  leaf.append(handle);
  const apply=(w,h,persist=false)=>{const cw=Math.round(Math.max(minW,Math.min(maxW,w))),ch=Math.round(Math.max(minH,Math.min(maxH,h)));leaf.style.width=cw+'px';leaf.style.height=ch+'px';if(persist)try{localStorage.setItem(storageKey,JSON.stringify({w:cw,h:ch}));}catch{}};
  try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved&&Number.isFinite(saved.w)&&Number.isFinite(saved.h))apply(saved.w,saved.h);}catch{}
  handle.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();leaf.style.removeProperty('width');leaf.style.removeProperty('height');try{localStorage.removeItem(storageKey);}catch{}},{signal:controller.signal});
  let drag=null;
  handle.addEventListener('pointerdown',e=>{if(e.button!==0||!e.isPrimary)return;e.preventDefault();e.stopPropagation();const r=leaf.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,w:r.width,h:r.height};leaf.classList.add('is-resizing');handle.setPointerCapture(e.pointerId);},{signal:controller.signal});
  handle.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;drag.last={w:drag.w+(e.clientX-drag.x),h:drag.h+(e.clientY-drag.y)};apply(drag.last.w,drag.last.h);},{signal:controller.signal});
  const end=e=>{if(!drag||(e&&drag.id!==e.pointerId))return;const d=drag;drag=null;leaf.classList.remove('is-resizing');if(d.last)apply(d.last.w,d.last.h,true);};
  handle.addEventListener('pointerup',end,{signal:controller.signal});handle.addEventListener('lostpointercapture',()=>end(),{signal:controller.signal});
 }
 function syncWorkBtn(){
  if(!workBtn)return;
  workBtn.hidden=workState==='closed';
  workBtn.dataset.workState=workState;
  workBtn.title=workState==='open'?'点击最小化工作窗':workState==='minimized'?'点击还原工作窗':'工作窗';
 }
 async function openWorkFloat(){
  if(device!=='desktop')return;
  if(workFloat&&workMount){workFloat.hidden=false;workMount.setVisible(true);workState='open';syncWorkBtn();return;}
  style(new URL('../work/work.css',import.meta.url));
  const {mountWorkWorkspace}=await import('../work/workspace.mjs');
  workFloat=node('section',{class:'sea-v2-work-float','aria-label':'平行工作窗'});
  const WORK_BOX_KEY='sea:pc-work-box',MIN_W=380,MIN_H=340,TOP_FLOOR=54,PAD=14;
  const applyWorkBox=(box,persist=false)=>{
   const width=Math.round(Math.max(MIN_W,Math.min(innerWidth-PAD*2,box.width)));
   const height=Math.round(Math.max(MIN_H,Math.min(innerHeight-TOP_FLOOR-PAD,box.height)));
   const left=Math.round(Math.max(PAD,Math.min(innerWidth-width-PAD,box.left)));
   const top=Math.round(Math.max(TOP_FLOOR,Math.min(innerHeight-height-PAD,box.top)));
   workFloat.style.left=left+'px';workFloat.style.top=top+'px';workFloat.style.width=width+'px';workFloat.style.height=height+'px';
   const saved={left,top,width,height};
   if(persist)try{localStorage.setItem(WORK_BOX_KEY,JSON.stringify(saved));}catch{}
   return saved;
  };
  let initial={width:Math.min(500,Math.max(400,Math.round(innerWidth*0.36))),height:innerHeight-82,left:0,top:60};
  initial.left=Math.max(PAD,innerWidth-initial.width-24);
  try{const saved=JSON.parse(localStorage.getItem(WORK_BOX_KEY)||'null');if(saved&&Number.isFinite(saved.width)&&Number.isFinite(saved.height))initial=saved;}catch{}
  applyWorkBox(initial);
  const port=workTransport();
  workMount=mountWorkWorkspace({
   host:workFloat,port,device:'desktop',state,
   windowControls:{
    onMinimize:()=>{workFloat.hidden=true;workMount.setVisible(false);workState='minimized';syncWorkBtn();},
    onMaximize:()=>workFloat.classList.toggle('is-maximized'),
    onClose:()=>{workMount?.dispose();workMount=null;workFloat?.remove();workFloat=null;workState='closed';syncWorkBtn();},
   },
  });
  const bindWorkDrag=(elTarget,mode)=>{
   let drag=null;
   elTarget.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||workFloat.classList.contains('is-maximized'))return;
    if(mode==='move'&&e.target.closest('button,a,select,input,textarea'))return;
    e.preventDefault();const r=workFloat.getBoundingClientRect();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,width:r.width,height:r.height,moved:false};
    workFloat.classList.add('is-manipulating');elTarget.setPointerCapture(e.pointerId);
   },{signal:controller.signal});
   elTarget.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<4)return;
    drag.moved=true;
    let {left,top,width,height}=drag;
    if(mode==='move'){left+=dx;top+=dy;}
    if(mode==='right'||mode==='br')width+=dx;
    if(mode==='left'||mode==='bl'){const nw=Math.max(MIN_W,width-dx);left+=width-nw;width=nw;}
    if(mode==='bottom'||mode==='bl'||mode==='br')height+=dy;
    if(mode==='top'){const nh=Math.max(MIN_H,height-dy);top+=height-nh;height=nh;}
    drag.last=applyWorkBox({left,top,width,height});
   },{signal:controller.signal});
   const done=e=>{if(!drag||(e&&drag.id!==e.pointerId))return;const d=drag;drag=null;workFloat.classList.remove('is-manipulating');if(d.moved&&d.last)applyWorkBox(d.last,true);};
   elTarget.addEventListener('pointerup',done,{signal:controller.signal});
   elTarget.addEventListener('lostpointercapture',()=>done(),{signal:controller.signal});
  };
  bindWorkDrag(workMount.header,'move');
  workMount.header.addEventListener('dblclick',e=>{if(e.target.closest('button,a,select'))return;workFloat.classList.toggle('is-maximized');},{signal:controller.signal});
  for(const [cls,mode] of [['is-left','left'],['is-right','right'],['is-top','top'],['is-bottom','bottom'],['is-bl','bl'],['is-br','br']]){
   const g=button('',()=>{},{class:'sw-float-grip '+cls,'aria-label':'调整工作窗大小'});workFloat.append(g);bindWorkDrag(g,mode);
  }
  host.append(workFloat);workState='open';syncWorkBtn();
 }
 function toggleWorkFloat(){
  if(workState==='open'&&workFloat){workFloat.hidden=true;workMount.setVisible(false);workState='minimized';syncWorkBtn();}
  else void openWorkFloat();
 }
 setRoute(current);
 function resetLayout({showAll=false}={}){const positions=state.get('visual-desktop-positions');if(positions)for(const id of Object.keys(positions))delete positions[id];for(const leaf of host.querySelectorAll('.sea-v2-journal-leaf,.sea-v2-note-leaf,.sea-v2-clock')){leaf.style.transform='translate(0px,0px)';leaf.style.removeProperty('width');leaf.style.removeProperty('height');}for(const prop of ['--sv-chat-left','--sv-chat-top','--sv-chat-width','--sv-chat-height'])document.documentElement.style.removeProperty(prop);try{localStorage.removeItem('sea:pc-chat-box');localStorage.removeItem('sea:pc-chat-width');localStorage.removeItem('sea:pc-now-size');localStorage.removeItem('sea:pc-work-box');}catch{}if(showAll){for(const id of ['now','calendar','chat','notes'])views[id]=true;views.pure=false;}syncViews();}
 return{content,chatHost,pageHost,setRoute,resetLayout,openWork:openWorkFloat,toggleWork:toggleWorkFloat,glass,journals,dispose(){controller.abort();workMount?.dispose();workFloat?.remove();glass?.dispose();mounted.forEach(x=>x?.dispose?.());nav.remove();sidebar.remove();content.remove();}};
}
