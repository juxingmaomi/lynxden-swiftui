import {el,button} from '../shared/dom.mjs';
import {loadStyle,confirmation} from '../shared/controls.mjs';
import {createIllustrationEditor} from '../features/illustration/job-editor.mjs';
import {activeIllustrations} from '../features/illustration/job-actions.mjs';
const names={queued:'等待队列',planning:'正在规划',ready:'提示词已就绪',generating:'正在绘图',done:'已生成',failed:'生成失败',cancelled:'已取消',interrupted:'已中断',skipped:'本轮跳过'};
export function mountIllustrationMessages({list,host,source,notify}){
 loadStyle(new URL('./illustration-messages.css',import.meta.url));
 const features=source.features,events=new AbortController(),pages=new Map(),editor=createIllustrationEditor({features,host,notify,refresh:load});
 let records=[],settings,busy=false,queued=false,disposed=false,timer,controller,lastIds='';
 const rows=()=>[...list.querySelectorAll('.row.ai')].filter(row=>(row.dataset.outreach||row.dataset.version)&&row.dataset.theaterPreview!=='true');
 const id=row=>row.dataset.outreach||row.dataset.version,visible=()=>!disposed&&!document.hidden&&host.isConnected&&!host.hidden&&!!host.getClientRects().length;
 function schedule(delay=records.some(item=>activeIllustrations.has(item.status))?2000:15000){clearTimeout(timer);if(visible())timer=setTimeout(()=>void load(),delay);}
 function controls(item){const actions=el('div',{class:'il-actions'});
  if(activeIllustrations.has(item.status))actions.append(button('取消生成',()=>editor.actions.run('illustration-job-cancel',item)));
  else{if(item.status==='ready')actions.append(button('查看提示词并出图',()=>editor.edit(item)));else if(item.status!=='skipped')actions.append(button('修改提示词重画',()=>editor.edit(item,{replay:true})));
   actions.append(button('查看配方与记录',()=>editor.details(item)),button('AI 重写这一张',()=>editor.actions.run('illustration-gallery-replay',item,{mode:'rewrite'})),button('移除配图',async()=>{if(await confirmation(host,'移除这张配图？图片文件仍保留。'))await editor.actions.run('illustration-job-delete',item);}));}
  return actions;
 }
 function card(item,opened){const node=el('section',{'data-illustration-id':item.id,class:'sea-illustration-card'});
  if(item.status==='done'){
   const picture=el('details',{class:'sea-illustration-picture',open:opened,'data-size':settings?.displaySize??'medium'},el('summary',{},'配图',item.stale?' · 对应修改前的回复':''));
   const image=el('img',{alt:'聊天配图',decoding:'async'});image.onerror=()=>{image.replaceWith(el('p',{role:'status'},'图片读取失败，可以重新打开查看。'));};
   const reveal=()=>{if(picture.open&&!image.hasAttribute('src'))image.src='/api/illustrations/images/'+item.id;};picture.addEventListener('toggle',reveal);if(opened)reveal();
   const zoom=button('',()=>editor.image(item,settings),{'aria-label':'放大配图',class:'sea-illustration-zoom'});zoom.append(image);picture.append(zoom,el('details',{class:'sea-illustration-menu'},el('summary',{'aria-label':'配图操作'},'⋯'),el('a',{href:'/api/illustrations/images/'+item.id+'?download=1'+(settings?.saveFormat==='jpeg'?'&variant=jpeg':''),download:settings?.saveFormat==='jpeg'?'配图.jpg':'配图'},'保存'),controls(item)));node.append(picture);
  }else node.append(el('p',{class:'il-note',role:'status'},names[item.status]??item.status),el('p',{class:'il-note'},item.progress||item.error||item.reason||''),controls(item));
  return node;
 }
 function paint(){for(const row of rows()){
  const content=row.querySelector('.message-content'),items=records.filter(item=>item.replyId===id(row)&&!item.deleted),wanted=new Set(items.map(item=>item.id));
  for(const old of content.querySelectorAll('[data-illustration-id]'))if(!wanted.has(old.dataset.illustrationId))old.remove();
  for(const item of items){const old=[...content.querySelectorAll('[data-illustration-id]')].find(node=>node.dataset.illustrationId===item.id),signature=JSON.stringify([item,settings?.displaySize,settings?.saveFormat]);if(old?._signature===signature)continue;
   const text=item.stale?null:item.anchor?.text?.trim(),matches=text?[...content.querySelectorAll(':scope > .bubble:not(.is-editing)')].filter(bubble=>bubble.replyBlock?.split(/\r\n|\r|\n/).some(line=>line.trim()===text)):[];
   const next=card(item,old?.querySelector('details')?.open??false);next._signature=signature;if(old)old.replaceWith(next);else if(matches.length===1)matches[0].after(next);else content.insertBefore(next,content.querySelector('.msg-bar'));
  }
 }}
 async function load(){if(!visible()||!features?.images)return;if(busy){queued=true;return;}busy=true;controller=new AbortController();
  const ids=[...new Set(rows().map(id))],groups=[];for(let i=0;i<ids.length;i+=75)groups.push(ids.slice(i,i+75).join(','));
  try{if(!settings)settings=(await features.images.settings(controller.signal)).settings;const results=await Promise.all(groups.map(async key=>{const previous=pages.get(key),result=await features.images.records({replyIds:key,since:previous?.token??''},controller.signal);return [key,result.unchanged?previous:result];}));if(!visible())return;pages.clear();for(const[key,value]of results)pages.set(key,value);records=results.flatMap(([,value])=>value.records);paint();}
  catch(error){if(error.status===401)disposed=true;else if(!controller.signal.aborted&&records.some(item=>activeIllustrations.has(item.status)))notify('配图结果暂未读到，已显示的内容保留。');}
  finally{busy=false;if(queued){queued=false;schedule(0);}else schedule();}
 }
 function sync(){paint();const next=JSON.stringify(rows().map(id));if(next!==lastIds){lastIds=next;schedule(0);}}
 const observer=new MutationObserver(sync);observer.observe(list,{childList:true});
 const visibility=new MutationObserver(()=>{if(visible())schedule(0);else{clearTimeout(timer);controller?.abort();}});visibility.observe(host,{attributes:true,attributeFilter:['hidden','style']});
 document.addEventListener('visibilitychange',()=>{if(visible())schedule(0);else{clearTimeout(timer);controller?.abort();}},{signal:events.signal});
 document.addEventListener('sea-illustration-settings',()=>{settings=null;schedule(0);},{signal:events.signal});
 host.addEventListener('sea-illustration-refresh',()=>schedule(0),{signal:events.signal});
 addEventListener('online',()=>schedule(0),{signal:events.signal});addEventListener('pageshow',()=>schedule(0),{signal:events.signal});addEventListener('pagehide',()=>{clearTimeout(timer);controller?.abort();},{signal:events.signal});
 sync();return {load,dispose(){disposed=true;clearTimeout(timer);controller?.abort();observer.disconnect();visibility.disconnect();events.abort();editor.dispose();}};
}
