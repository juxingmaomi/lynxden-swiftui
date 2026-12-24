import {el,button,confirmation,loadStyle} from '../shared/controls.mjs';
import {createFeatureResource} from '../shared/feature-resource.mjs';
import {strictFeaturePort,resourceMessage,closeConfirmations} from '../features/engawa/port.mjs';

// Use the same versioned commands and receipt store as the theater settings page.
export function mountTheaterActions({source,host,notify,refresh}){
 let disposed=false;
 const resource=createFeatureResource({scope:'theater',port:strictFeaturePort(source.features),onChange:sync});
 loadStyle(new URL('../shared/controls.css',import.meta.url));
 function sync(){
  if(disposed)return;const x=resource.snapshot();
  for(const control of host.querySelectorAll('[data-theater-command]')){
   control.disabled=x.status!=='ready'||!!x.pending||x.capabilities[control.dataset.theaterCapability]!==true;
   control.title=x.status==='ready'?'':resourceMessage(x);
  }
  for(const detail of host.querySelectorAll('.theater-episode')){
   detail.querySelector('.theater-operation')?.remove();
   const owns=x.pending?.target.episodeId===detail.dataset.episode;
   if(owns||x.issue==='saved-refresh')detail.append(el('div',{class:'theater-operation theater-actions'},el('span',{role:'status'},resourceMessage(x)),button(owns?'核对原请求':'只重读',async()=>{if(owns)await resource.check();else await resource.load();if(!disposed)await refresh();},{disabled:owns?x.working:x.status==='loading'})));
  }
 }
 function bind(detail,{replyId,episode}){
  const key=episode.key,revision=episode.readRevision;
  const controls=el('footer',{class:'theater-actions'});
  function add(label,kind,capability,payload,attrs={}){controls.append(button(label,()=>run(kind,payload),{'data-theater-command':kind,'data-theater-capability':capability,...attrs}));}
  async function run(kind,payload){
   if(disposed||!detail.isConnected||resource.snapshot().pending)return;
   if(!await resource.load()||disposed||!detail.isConnected)return;
   const x=resource.snapshot(),current=x.value?.episodes?.find(e=>e.id===key&&e.replyId===replyId&&e.readingRevision===revision);
   if(!current||x.capabilities[{'theater-read':'read','theater-delete':'delete','theater-regenerate':'regenerate'}[kind]]!==true){notify('这篇小剧场或权限已变化，请重新查看。');await refresh();return;}
   const target={theaterId:x.value.theaterId,episodeId:key,replyId,readingRevision:revision};
   if(kind==='theater-delete'){
    if(!await confirmation(host,'删除这篇小剧场？原聊天不会改变。')||disposed)return;
    if(!detail.isConnected||resource.snapshot().version!==x.version){notify('剧集已变化，请重新确认。');return;}
   }
   if(disposed||!detail.isConnected||resource.snapshot().pending)return;
   const result=await resource.submit({kind,target,payload});
   if(disposed)return;
   notify(result.outcome==='confirmed'?resource.snapshot().issue==='saved-refresh'?'操作已确认，资料未读回，请只重新读取。':kind==='theater-regenerate'?'开始生成，完成后替换这篇小剧场。':kind==='theater-delete'?'这篇小剧场已删除。':payload.read?'已标为已读。':'已标为未读。':result.outcome==='rejected'?'操作未完成，原小剧场保留，请重新读取。':'结果待核对，请勿重复提交。');
   await refresh();sync();
  }
  add('重新生成','theater-regenerate','regenerate',{episodeId:key});
  add('删除这篇','theater-delete','delete',{episodeId:key});
  add(episode.read?'✓ 已读':'标为已读','theater-read','read',{read:!episode.read},{'aria-pressed':String(episode.read===true),'aria-label':episode.read?'已读，点击标为未读':'标为已读'});
  detail.append(controls);
 }
 void resource.load();
 return {bind,sync,resource,dispose(){disposed=true;closeConfirmations(host);resource.dispose();}};
}
