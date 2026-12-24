import {el,button} from '../shared/dom.mjs';
import {theaterBody} from '../shared/theater-body.mjs';
import {mountTheaterActions} from './theater-actions.mjs';

// The original theater records stay separate from chat versions and model input.
export function mountTheaterMessages({list,host,source,notify}){
 const fetcher=source.fetcher??fetch,pages=new Map(),lifecycle=new AbortController();
 let disposed=false,busy=false,timer,controller,records=[],lastIds='';
 const actions=mountTheaterActions({source,host,notify,refresh:load});
 const rows=()=>[...list.querySelectorAll('.row.ai')].filter(row=>row.dataset.outreach||row.dataset.version&&row.dataset.theaterPreview!=='true');
 const replyId=row=>row.dataset.outreach||row.dataset.version;
 const visible=()=>!disposed&&!document.hidden&&host.isConnected&&!host.hidden&&!!host.getClientRects().length;
 function schedule(delay=records.some(job=>job.status==='running')?2000:8000){clearTimeout(timer);if(visible())timer=setTimeout(()=>void load(),delay);}
 function paint(){
  for(const row of rows()){
   const related=records.filter(job=>job.replyId===replyId(row)&&!job.deleted&&!job.superseded&&!job.previewOnly&&!(job.status==='done'&&!job.episodes.length&&job.hiddenEpisodes?.length)),items=related.filter(job=>job.status==='done');
   const running=related.some(job=>job.status==='running'),failure=related.find(job=>['error','interrupted','stopped'].includes(job.status));
   const content=row.querySelector('.message-content');let display=content.querySelector('[data-theater-display-only]');
   if(!items.length&&!running&&!failure){display?.remove();continue;}
   if(!display){display=el('div',{class:'theater-host','data-theater-display-only':''});content.insertBefore(display,content.querySelector('.msg-bar'));}
   const signature=JSON.stringify(related);if(display._signature===signature)continue;
   const opened=new Set([...display.querySelectorAll('details[open]')].map(detail=>detail.dataset.episode));
   const nodes=items.flatMap(job=>job.episodes.map(episode=>{
    const key=episode.key??`${job.id}:${episode.index}`,detail=el('details',{class:'theater-episode','data-episode':key,'data-read':String(episode.read===true)},el('summary',{},episode.title||'小剧场',episode.read?el('span',{class:'theater-read-badge'},' · ✓ 已读'):''),theaterBody(episode.body??episode.text??''));
    actions.bind(detail,{replyId:replyId(row),episode:{...episode,key}});
    detail.open=opened.has(key);return detail;
   }));
   if(running)nodes.push(el('p',{class:'th-note',role:'status'},'小剧场正在生成，完成后会显示在这里。'));
   else if(failure)nodes.push(el('p',{class:'th-note',role:'status'},failure.error||({error:'小剧场生成失败。',interrupted:'小剧场生成已中断。',stopped:'小剧场生成已停止。'})[failure.status]));
   else if(items.length&&!nodes.length)nodes.push(el('p',{class:'th-note',role:'status'},'任务已完成，但没有可显示的篇目。请打开小剧场查看记录。'),button('打开小剧场',()=>source.openTheater?.()));
   display.replaceChildren(...nodes);display._signature=signature;
  }
  actions.sync();
 }
 async function load(){
  if(!visible()||busy)return;busy=true;controller=new AbortController();
  const ids=[...new Set(rows().map(replyId))],groups=[];
  for(let i=0;i<ids.length;i+=100)groups.push(ids.slice(i,i+100).join(','));
  try{
   const responses=await Promise.all(groups.map(async key=>{
    const previous=pages.get(key),query=new URLSearchParams({replyIds:key,since:previous?.token??''});
    const response=await fetcher('/api/theater/records?'+query,{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),headers:{Accept:'application/json'}});
    if(response.status===401){disposed=true;source.onExpired?.();throw Error('expired');}
    if(!response.ok)throw Error('小剧场结果读取失败');
    const value=await response.json();return [key,value.unchanged?previous:value];
   }));
   if(!visible())return;
   pages.clear();for(const [key,value]of responses)pages.set(key,value);
   records=responses.flatMap(([,value])=>value.records);paint();
  }catch(error){if(!disposed&&!controller.signal.aborted&&records.some(job=>job.status==='running'))notify('小剧场结果暂未读到，已显示的内容保留。');}
  finally{busy=false;schedule();}
 }
 function sync(){
  paint();const ids=JSON.stringify(rows().map(replyId));if(ids!==lastIds){lastIds=ids;schedule(0);}
 }
 const observer=new MutationObserver(sync);observer.observe(list,{childList:true});
 const visibility=new MutationObserver(()=>{if(visible())schedule(0);else{clearTimeout(timer);controller?.abort();}});visibility.observe(host,{attributes:true,attributeFilter:['hidden','style']});
 document.addEventListener('visibilitychange',()=>{if(visible())schedule(0);else{clearTimeout(timer);controller?.abort();}},{signal:lifecycle.signal});
 host.addEventListener('sea-theater-refresh',()=>schedule(0),{signal:lifecycle.signal});
 addEventListener('online',()=>schedule(0),{signal:lifecycle.signal});
 addEventListener('pagehide',()=>{clearTimeout(timer);controller?.abort();},{signal:lifecycle.signal});
 addEventListener('pageshow',()=>schedule(0),{signal:lifecycle.signal});
 sync();return {load,dispose(){disposed=true;clearTimeout(timer);controller?.abort();observer.disconnect();visibility.disconnect();lifecycle.abort();actions.dispose();}};
}
