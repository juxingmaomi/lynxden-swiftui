import {el,button} from '../shared/dom.mjs';

const known=n=>Number.isSafeInteger(n)&&n>=0;
const exact=n=>known(n)?n.toLocaleString('zh-CN'):'—';
const compact=n=>known(n)?n<1000?String(n):(n/1000).toFixed(1).replace(/\.0$/,'')+'k':'—';
const localTime=value=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));

// These counters belong to this candidate or attempt, never chat totals.
export function cacheBreakdown(usage){
 const row=usage?.status==='unavailable'?{}:usage?.totals??{},requests=usage?.requests??[];
 let read=known(row.cacheRead)?row.cacheRead:null,write=known(row.cacheWrite)?row.cacheWrite:null;
 if(read===0&&requests.some(r=>!known(r.cacheRead)))read=null;
 if(write===0&&requests.some(r=>!known(r.cacheWrite)))write=null;
 const input=known(row.input)?row.input:null,uncached=input!==null&&write!==null?input+write:null,total=read!==null&&uncached!==null?read+uncached:null;
 return {read,write,uncached,rate:total>0&&(!known(row.totalInput)||row.totalInput===total)?read/total:null};
}
export function validWakeTimes(data){return (data.wakeTimes??[]).filter(item=>Number.isFinite(item.dueAt)&&['appointment','heartbeat'].includes(item.kind));}
export function createMessageDetails({host,data={},injectedRef,fetcher=fetch,onExpired=()=>{},foldState=new Set(),key='',outreachBody}){
 const usage=data.tokenUsage,totals=usage?.status==='unavailable'?{}:usage?.totals??{},cache=cacheBreakdown(usage),length=data.replyLength;
 function remember(details,suffix){const id=key+suffix;details.open=foldState.has(id);details.addEventListener('toggle',()=>details.open?foldState.add(id):foldState.delete(id));return details;}
 const rate=cache.rate===null?'—':(cache.rate*100).toLocaleString('zh-CN',{maximumFractionDigits:1})+'%',duration=Number.isFinite(data.generationDurationMs)&&data.generationDurationMs>=0?(data.generationDurationMs/1000).toFixed(1)+'s':'—';
 const primary=el('div',{class:'reply-usage-primary'},el('span',{class:'reply-usage-hit'},'缓存 '+rate));
 for(const text of [`读 ${compact(cache.read)} / 写 ${compact(cache.write)}`,`输出 ${compact(totals.output)}`,`耗时 ${duration}`])primary.append(el('span',{class:'reply-usage-separator'},'·'),el('span',{},text));
 if(usage?.status==='partial')primary.append(el('span',{class:'reply-usage-partial'},'部分统计'));
 const root=el('div',{class:'reply-usage','data-token-usage':usage?.status??'unavailable'},primary);
 if(length?.version===1)root.append(el('div',{class:'reply-usage-secondary'},[`正文 ${exact(length.bodyTokens)}`,length.hasHandwritten?`思考 ${exact(length.handwrittenTokens)}`:null,length.hasNative?`原生思考 ${exact(length.nativeTokens)}${length.nativeRedacted?'＋未公开部分':''}`:null].filter(Boolean).join(' · ')+' Token'));
 const details=remember(el('details',{class:'reply-usage-details'},el('summary',{},'详细用量')),'-usage'),grid=el('div',{class:'reply-usage-grid'});
 for(const [label,value]of [['总输入',totals.totalInput],['输出',totals.output],['缓存读取',cache.read],['新写缓存',cache.write],['普通输入',totals.input],['未缓存输入',cache.uncached]])grid.append(el('div',{class:'reply-usage-datum'},el('span',{},label),el('span',{},known(value)?exact(value)+' Token':'—')));
 const models=[...new Set([...(usage?.models??[]),...(usage?.requests??[])].map(item=>item.model).filter(Boolean))];
 details.append(grid,el('div',{class:'reply-usage-model'},`${models.join('、')||'模型未回报'} · 调用 ${known(usage?.requestCount)&&usage.requestCount>0?exact(usage.requestCount):'—'} 次`));
 if((usage?.requests??[]).length>1){const calls=el('div',{class:'reply-usage-calls'});usage.requests.forEach((row,index)=>calls.append(el('div',{},`第 ${index+1} 次${row.parentToolUseId?' · 子任务':''} · ${row.model||'模型未回报'} · 输入 ${exact(row.totalInput)} · 输出 ${exact(row.output)} · 读 ${exact(row.cacheRead)} / 写 ${exact(row.cacheWrite)}${row.complete===false?' · 未完成':''}`)));details.append(calls);}
 root.append(details);host.append(root);
 if(outreachBody!==undefined){
  const labels={state:'涨落变化',warm:'保温唤醒'},notification={sent:'已提交推送',pending:'等待推送',failed:'推送提交失败',unavailable:'推送未启用'};
  host.prepend(el('div',{class:'message-meta'},'主动消息 · '+(labels[data.reason]??'醒来')));
  host.append(remember(el('details',{class:'outreach-send-details'},el('summary',{},'发送详情'),el('pre',{},`模型返回正文：${known(data.returnedBodyChars)?exact(data.returnedBodyChars)+' 字':'当时未记录'}\n聊天保存正文：${[...outreachBody.replace(/\s/gu,'')].length} 字\n推送状态：${notification[data.notification]??'未记录'}`)),'-send'));
 }
 const injected=el('div',{class:'injected-panel'}),tags=el('div',{class:'injected-tags',role:'group','aria-label':'这一轮加进去的'},el('span',{class:'injected-wait'},'…')),text=el('pre',{class:'injected-text',hidden:true});
 if(injectedRef){injected.append(tags,text);host.append(injected);}
 for(const {kind,dueAt}of validWakeTimes(data))host.append(el('p',{class:'mi-wake-time'},el('span',{},kind==='appointment'?'这轮约的时间':'这轮约的心跳'),el('time',{datetime:new Date(dueAt).toISOString()},localTime(dueAt))));
 const controller=new AbortController();let loaded=false,disposed=false;
 function paint(value){
  const parts=(value.parts??[]).filter(p=>typeof p.title==='string'&&typeof p.text==='string'),extra=parts.filter(p=>!p.quiet),chips=[];
  function show(part,chip){
   const id=key+'-injected:'+part.key+part.title,same=!text.hidden&&text.dataset.key===id;
   for(const c of chips)c.setAttribute('aria-pressed','false');
   for(const saved of [...foldState])if(saved.startsWith(key+'-injected:'))foldState.delete(saved);
   text.hidden=same;if(same){delete text.dataset.key;return;}text.dataset.key=id;text.textContent=part.text;chip.setAttribute('aria-pressed','true');foldState.add(id);
  }
  for(const part of parts){const chip=button(part.title,()=>show(part,chip),{class:'injected-chip'+(part.quiet?' is-quiet':''),'aria-pressed':'false',...(part.key==='body_state'?{'data-message-body':''}:{}),...(part.title==='记忆'||part.key==='recall_miss'?{'data-message-memory':''}:{})});chips.push(chip);}
  tags.replaceChildren(...(!extra.length?[el('span',{class:'injected-none'},value.unavailable?'这一轮的记录读不到':'这一轮没有额外加东西')]:[]),...chips);
  const index=parts.findIndex(part=>foldState.has(key+'-injected:'+part.key+part.title));if(index>=0)show(parts[index],chips[index]);
 }
 async function load(){
  if(loaded||disposed||!injectedRef)return;loaded=true;tags.textContent='…';
  try{const response=await fetcher('/api/requests/injected?'+new URLSearchParams(injectedRef),{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:controller.signal});if(response.status===401)onExpired();if(!response.ok)throw Error('本轮注入记录暂未读到');const value=await response.json();if(!disposed)paint(value);}
  catch(error){if(!disposed){loaded=false;tags.replaceChildren(el('span',{class:'injected-none'},'读取失败：'+error.message),button('重新读取本轮记录',load));}}
 }
 return {load,dispose(){disposed=true;controller.abort();}};
}
