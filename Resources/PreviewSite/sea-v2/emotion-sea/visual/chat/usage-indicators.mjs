import {createFeatureResource} from '../shared/feature-resource.mjs';
import {usageGauges,usageModelText} from '../features/usage/model.mjs';
import {el,button} from '../shared/dom.mjs';
import {loadStyle} from '../shared/controls.mjs';

const pct=value=>Number.isFinite(value)&&value>=0?value.toLocaleString('zh-CN',{maximumFractionDigits:1})+'%':'—';
const compact=value=>Number.isFinite(value)&&value>=0?value<1000?String(Math.round(value)):(value/1000).toFixed(1).replace(/\.0$/,'')+'k':'—';
const resetTime=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function resetCountdown(remainingMs){const hours=Math.floor(remainingMs/3600000),days=Math.floor(hours/24),extra=hours%24;return hours===0?'不到 1 小时':days===0?`还剩 ${hours} 小时`:extra?`还剩 ${days} 天 ${extra} 小时`:`还剩 ${days} 天`;}

export function mountUsageIndicators({app,shell,features}){
 loadStyle(new URL('./actions.css',import.meta.url));
 const events=new AbortController(),panel=el('div',{id:'sea-mobile-quota',class:'mobile-quota-details',hidden:true,'aria-label':'本窗和订阅用量'});
 app.querySelector('.sea-composer')?.append(panel);
 const resource=createFeatureResource({scope:'usage',port:features,onChange:paint});
 const pearl=()=>app.querySelector('.sea-work-pearl');
 function close(focus=false){panel.hidden=true;pearl()?.setAttribute('aria-expanded','false');if(focus)pearl()?.focus({preventScroll:true});}
 function toggle(){if(!panel.hidden){close();return;}panel.hidden=false;paint();const snapshot=resource.snapshot();if(snapshot.status!=='loading'&&!snapshot.pending)void resource.load();}
 app.addEventListener('sea-usage-toggle',toggle,{signal:events.signal});
 app.addEventListener('sea-usage-close',()=>close(),{signal:events.signal});
 document.addEventListener('click',event=>{const path=event.composedPath();if(!panel.hidden&&!path.includes(panel)&&!path.includes(pearl()))close();},{signal:events.signal});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){event.preventDefault();close(true);}},{signal:events.signal});
 function paintPanel(snapshot){
  if(panel.hidden)return;
  const value=snapshot.status==='ready'?snapshot.value:null,context=value?.contextStatus==='ready',cache=value?.cacheStatus==='ready';
  const section=(label,percent,...nodes)=>el('section',{},el('strong',{},label),el('progress',{max:100,value:percent??0,'aria-label':label+'已用比例'}),...nodes);
  const stats=(...texts)=>el('div',{class:'mobile-quota-stats'},...texts.map(text=>el('span',{},text)));
  const rows=[section('本窗',context?value.contextPercent:null,stats('已用 '+(context?(value.contextApproximate?'约 ':'')+compact(value.contextUsed)+' / '+compact(value.contextLimit):'—'),'剩余 '+(context?(value.contextApproximate?'约 ':'')+compact(Math.max(0,value.contextLimit-value.contextUsed)):'—')))];
  for(const [key,label]of [['fiveHour','5 小时额度'],['sevenDay','7 天额度']]){
   const reset=value?.[key+'ResetsAt'],stamp=reset?Date.parse(reset):NaN,expired=Number.isFinite(stamp)&&stamp<=Date.now(),known=value?.[key+'Status']==='ready'&&!expired;
   const time=expired?'等待新回执':Number.isFinite(stamp)?resetTime.format(stamp)+(key==='sevenDay'?' · '+resetCountdown(stamp-Date.now()):''):'—';
   rows.push(section(label,known?value[key+'Percent']:null,stats('已用 '+pct(known?value[key+'Percent']:null),'剩余 '+pct(known?value[key+'RemainingPercent']:null),'重置 '+time),!known&&value?.connectionMode==='api'?el('small',{},'当前 API 连接不提供订阅额度'):null));
  }
  rows.push(el('section',{},el('strong',{},'最近缓存命中 ',el('b',{'data-mobile-cache-percent':''},pct(cache?value.cachePercent:null))),stats(value?.cacheDetail??'暂无用量回执')));
  if(snapshot.status==='loading')rows.push(el('p',{role:'status'},'正在读取用量…'));
  else if(['failed','expired','unavailable'].includes(snapshot.status))rows.push(el('p',{role:'status'},snapshot.status==='expired'?'登录已过期，请重新登录。':snapshot.status==='unavailable'?'当前未接入用量。':'用量读取失败。'),button('重新读取用量',()=>resource.load()));
  panel.replaceChildren(...rows);
 }
 function paint(){
  const snapshot=resource.snapshot(),gauges=usageGauges(snapshot),value=snapshot.status==='ready'?snapshot.value:null;
  const sky=shell.content.parentElement.querySelector('.sea-v2-sky-usage');
  if(sky){for(const g of gauges){const item=sky.querySelector('[data-sky-gauge="'+g.key+'"]');if(!item)continue;item.querySelector('strong').textContent=g.text;item.querySelector('i').style.width=(g.percent??0)+'%';}sky.title=gauges.map(g=>g.label+' '+g.text+' · '+g.detail).join(' · ');}
  const model=app.querySelector('[aria-label="查看模型"]'),effort=app.querySelector('[aria-label="推理设置"]');
  if(model)model.textContent=usageModelText(value);
  if(effort)effort.textContent=value?.effort?'think · '+value.effort:'think · 未知';
  const fills=app.querySelectorAll('.sea-fil-fill');[gauges[0],gauges[2],gauges[3],gauges[1]].forEach((g,i)=>{if(fills[i])fills[i].style.width=(g.percent??0)+'%';});
  const trigger=pearl();if(trigger){trigger.title=usageModelText(value)+' · 力度 '+(value?.effort||'未知')+' · '+gauges.map(g=>g.label+' '+g.text+' · '+g.detail).join(' · ');trigger.setAttribute('aria-controls',panel.id);trigger.setAttribute('aria-expanded',String(!panel.hidden));}
  paintPanel(snapshot);
 }
 const tools=app.querySelector('.sea-composer-tools'),observer=new MutationObserver(paint);if(tools)observer.observe(tools,{childList:true});
 paint();void resource.load();return {resource,close,dispose(){events.abort();observer.disconnect();panel.remove();resource.dispose();}};
}
