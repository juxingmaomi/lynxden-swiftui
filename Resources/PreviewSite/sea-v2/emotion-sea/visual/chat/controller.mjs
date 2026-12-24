import {timeline} from '../../../core/transport/timeline.mjs';
import {contextRow} from './context-row.mjs';
import {createReader,visible,readingKey} from '../../../core/reading.mjs';
import {readPage} from '../../../core/page.mjs';
import {el,button} from '../shared/dom.mjs';
import {icon} from '../shared/icons.mjs';
import {captureAnchor,restoreAnchor} from '../../features/chat/anchors.mjs';
import {messageNode} from './message.mjs';
import {createFolio} from './folio.mjs';
import {createComposer} from './composer.mjs';
import {mountSendComposer} from './send-composer.mjs';
import {createOperationStore} from './operation-store.mjs';
import {bindMessageGestures} from './gestures.mjs';
import {toolState} from '../../../core/reading.mjs';
import {mountShortcutMenu} from './shortcut-menu.mjs';
import {mountTheaterMessages} from './theater-messages.mjs';
import {mountIllustrationMessages} from './illustration-messages.mjs';
import {createHistoricalReader,historicalMessageNode} from './historical-reader.mjs';
export function mountVisualChat({host,device,source,onTheme,notify,navigate,send,decorateMessage,onRead,onOpenWork}) {
  const operations=createOperationStore(source.edits??source),viewState={infos:new Set()};
  const reader=createReader();reader.open(source.chatId??'synthetic-sea');
  const app=el('section',{class:'sea-app','aria-label':(send?'情绪海聊天':'情绪海合成聊天')}),header=el('header',{class:device==='phone'?'sea-chat-header':'dj-chat-head'}),avatar=el('span',{class:device==='phone'?'sea-chat-avatar':'dj-avatar',role:'img','aria-label':'小克'}),lynx=button('',()=>{},{class:device==='phone'?'sea-lynx-shortcut':'dj-lynx-btn','aria-label':'猞猁快捷菜单'});lynx.append(icon('lynx'));
  const shortcut=mountShortcutMenu({trigger:lynx,navigate,notify,onOpenWork});
  if(device==='phone')header.append(avatar,lynx);else header.append(el('div',{class:'dj-ch-left'},avatar,el('div',{class:'dj-ch-meta'},el('span',{class:'dj-ch-name'},'小克'),el('span',{class:'dj-ch-sub'},(send?'':'下一次心跳 · 08:30 · 合成')))),el('div',{class:'dj-ch-right'},lynx));
  const status=el('p',{class:'sea-read-status',role:'status'}),older=button('加载更早一页',()=>reader.snapshot().nextBefore?load('older'):history.load(),{class:'sea-older','data-action':'older'}),list=el('div',{class:'sea-messages'}),scroll=el('main',{class:'sea-scroll',tabindex:0,'aria-label':(send?'聊天记录':'合成聊天记录')},status,older,list);
  app.append(header,scroll);host.append(app);
  const BOX_KEY='sea:pc-chat-box',MIN_W=460,MIN_H=360,TOP_FLOOR=50,PAD=12;
  const rails=el('div',{class:'dj-width-rails','aria-hidden':'false'});
  const grips=[
    ['is-left','left','拖动左边线调宽（双击复原）'],
    ['is-right','right','拖动右边线调宽（双击复原）'],
    ['is-top','top','拖动上边线调高（双击复原）'],
    ['is-bottom','bottom','拖动下边线调高（双击复原）'],
    ['is-bl','bl','拖动左下角调整大小（双击复原）'],
    ['is-br','br','拖动右下角调整大小（双击复原）'],
  ].map(([cls,edge,tip])=>({edge,node:button('',()=>{},{class:'dj-width-grip '+cls,'aria-label':tip,title:tip})}));
  const widthBadge=el('span',{class:'dj-width-badge',hidden:true});
  rails.append(...grips.map(g=>g.node),widthBadge);app.append(rails);
  header.title='按住标题栏可自由拖动聊天区（双击复原）';
  const widthAbort=new AbortController();let badgeTimer=0;
  function showBoxBadge(text){widthBadge.textContent=text;widthBadge.hidden=false;clearTimeout(badgeTimer);badgeTimer=setTimeout(()=>widthBadge.hidden=true,1300);}
  function clampChatBox(box){
    const maxW=Math.max(MIN_W,innerWidth-PAD*2),maxH=Math.max(MIN_H,innerHeight-TOP_FLOOR-PAD);
    const width=Math.round(Math.max(MIN_W,Math.min(maxW,box.width)));
    const height=Math.round(Math.max(MIN_H,Math.min(maxH,box.height)));
    const left=Math.round(Math.max(PAD,Math.min(innerWidth-width-PAD,box.left)));
    const top=Math.round(Math.max(TOP_FLOOR,Math.min(innerHeight-height-PAD,box.top)));
    return {left,top,width,height};
  }
  function applyChatBox(box,{persist=false,showBadge=false}={}){
    const next=clampChatBox(box);
    const {left,top,width,height}=next;
    const root=document.documentElement.style;
    root.setProperty('--sv-chat-left',left+'px');root.setProperty('--sv-chat-top',top+'px');
    root.setProperty('--sv-chat-width',width+'px');root.setProperty('--sv-chat-height',height+'px');
    if(persist)try{localStorage.setItem(BOX_KEY,JSON.stringify(next));localStorage.removeItem('sea:pc-chat-width');}catch{}
    if(showBadge)showBoxBadge(`对话窗口 ${width} × ${height} · 双击复原`);
    return next;
  }
  function resetChatW(){
    const root=document.documentElement.style;
    for(const prop of ['--sv-chat-left','--sv-chat-top','--sv-chat-width','--sv-chat-height'])root.removeProperty(prop);
    try{localStorage.removeItem(BOX_KEY);localStorage.removeItem('sea:pc-chat-width');}catch{}
    showBoxBadge('已恢复默认位置与大小');
  }
  try{
    const saved=JSON.parse(localStorage.getItem(BOX_KEY)||'null');
    if(saved&&Number.isFinite(saved.width)&&Number.isFinite(saved.height)&&Number.isFinite(saved.left)&&Number.isFinite(saved.top))applyChatBox(saved);
    else{const legacyW=Number(localStorage.getItem('sea:pc-chat-width'));if(Number.isFinite(legacyW)&&legacyW>=MIN_W)document.documentElement.style.setProperty('--sv-chat-width',Math.round(legacyW)+'px');}
  }catch{}
  function bindBoxDrag(target,mode){
    let drag=null;
    target.addEventListener('dblclick',e=>{if(device!=='desktop'||e.target.closest('button:not(.dj-width-grip)'))return;e.preventDefault();resetChatW();},{signal:widthAbort.signal});
    target.addEventListener('pointerdown',e=>{
      if(device!=='desktop'||e.button!==0||!e.isPrimary)return;
      if(mode==='move'&&e.target.closest('button,input,textarea,a'))return;
      e.preventDefault();
      const r=app.getBoundingClientRect();
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,width:r.width,height:r.height,moved:false};
      target.classList.add('is-dragging');app.classList.add('is-manipulating');target.setPointerCapture(e.pointerId);
    },{signal:widthAbort.signal});
    target.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<4)return;
      drag.moved=true;
      let {left,top,width,height}=drag;
      if(mode==='move'){
        const current=drag;
        current.last=clampChatBox({left:left+dx,top:top+dy,width,height});
        if(!current.frame)current.frame=requestAnimationFrame(()=>{
          current.frame=0;
          if(drag!==current)return;
          app.style.translate=(current.last.left-left)+'px '+(current.last.top-top)+'px';
        });
        return;
      }
      if(mode==='right'||mode==='br'){width+=dx;}
      if(mode==='left'||mode==='bl'){const nw=Math.max(MIN_W,width-dx);left+=width-nw;width=nw;}
      if(mode==='bottom'||mode==='bl'||mode==='br'){height+=dy;}
      if(mode==='top'){const nh=Math.max(MIN_H,height-dy);top+=height-nh;height=nh;}
      drag.last=applyChatBox({left,top,width,height},{showBadge:true});
    },{signal:widthAbort.signal});
    const finish=e=>{
      if(!drag||(e&&drag.id!==e.pointerId))return;
      const done=drag;drag=null;target.classList.remove('is-dragging');app.classList.remove('is-manipulating');
      if(done.frame)cancelAnimationFrame(done.frame);
      if(mode==='move')app.style.removeProperty('translate');
      if(done.moved&&done.last)applyChatBox(done.last,{persist:true,showBadge:true});
    };
    target.addEventListener('pointerup',finish,{signal:widthAbort.signal});
    target.addEventListener('lostpointercapture',()=>finish(),{signal:widthAbort.signal});
  }
  bindBoxDrag(header,'move');
  for(const g of grips)bindBoxDrag(g.node,g.edge);
  const syncNarrow=()=>{
    if(device==='desktop'&&app.clientWidth>0&&app.clientWidth<640)app.dataset.narrow='1';
    else delete app.dataset.narrow;
  };
  const boxResizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(syncNarrow):null;
  boxResizeObserver?.observe(app);syncNarrow();
  const theater=source.featureApi?mountTheaterMessages({list,host,source,notify}):null;const illustrations=source.featureApi?mountIllustrationMessages({list,host,source,notify}):null;const folio=createFolio(app),composer=send?mountSendComposer({...send,app,device,scroll,source,refresh,folio}):source.readOnly?null:createComposer({host:app,device,notify,source,operations,refresh,navigate});const expanded=new Map();let disposed=false;
  const progress=el('section',{class:'sea-generation-card',hidden:true,'aria-label':'合成进行中回复'});scroll.append(progress);let disposeGestures=bindMessageGestures(list,device);
  const editDrafts=el('section',{class:'sea-edit-drafts',hidden:true,'aria-label':'保留的旧编辑草稿'});scroll.append(editDrafts);
  editDrafts.addEventListener('sea-editor-close',e=>{e.target.closest('.row')?.remove();editDrafts.hidden=!editDrafts.children.length;});
  let context={sessions:[],outreach:[]};
  const history=createHistoricalReader({port:source.history,onChange:render});
  function accept(token,raw){
    if(disposed||!reader.accept(token,readPage(raw)))return false;
    if(raw.context){
      if(token.kind!=='older'){source.edits?.update(raw.context.edit);source.proactiveActions?.update(raw.context.outreachEdit);source.messageActions?.update(raw.context.messageActions);source.thinkingTags=raw.context.thinkingTags;}
      context=token.kind==='older'
        ? {...context,sessions:[...raw.context.sessions,...context.sessions]}
        : raw.context;
      if(token.kind!=='older'){history.bind(context.historicalChat);onRead?.({snapshot:reader.snapshot(),outreach:context.outreach});}
    }
    return true;
  }
  function render() {
    if(disposed)return;
    const snapshot=reader.snapshot(),anchor=captureAnchor(scroll),existing=new Map([...list.children].map(n=>[n.dataset.messageKey,n])),active=[];
    const revealed=[...list.children].find(n=>n.dataset.seaActive==='1');
    const editors=[...list.children,...editDrafts.children].map(row=>({row,turn:row.dataset.turn,outreach:row.dataset.outreach,side:row.dataset.side,session:row._editor?.snapshot()})).filter(e=>e.session);
    if(source.edits||source.messageActions||source.proactiveActions)snapshot.conversation=context.edit?.conversation??context.messageActions?.conversation??context.outreachEdit?.conversation;
    const items=timeline(snapshot,context),archived=history.snapshot();
    const loadingOlder=snapshot.pending?.kind==='older';
    status.hidden=snapshot.loaded&&(!snapshot.pending||loadingOlder)&&!snapshot.issue&&(items.length+archived.items.length)>0&&!archived.issue&&!archived.pending;
    status.replaceChildren(snapshot.pending?(send?'正在读取，已读内容保留':'正在读取 · 合成，已读内容保留'):snapshot.issue==='expired'?'读取已过期，已读内容保留':snapshot.issue?'读取失败，已读内容保留':!snapshot.loaded?(send?'尚未读到记录':'尚未读到记录 · 合成'):(send?'当前聊天还没有记录':'已读到：没有记录 · 合成'));
    if(snapshot.issue)status.append(button('重读',()=>refresh(),{'data-action':'reload'}));
    if(archived.pending)status.textContent='正在读取历史原文，已读内容保留。';
    if(archived.issue)status.replaceChildren(archived.issue,button('重新读取历史原文',()=>history.load()));
    const recovered=source.messageActions?.pending?.()??[];
    if(recovered.length){status.hidden=false;status.append(el('p',{},'操作结果待核对，不会自动重发。'),...recovered.map(record=>button('核对原操作',async()=>{const result=await source.messageActions.checkReceipt({requestId:record.command.requestId});if(['confirmed','reply-incomplete'].includes(result.outcome))await refresh();else notify('原操作尚未确认，请稍后核对。');render();})),...recovered.filter(record=>record.generation).map(record=>button('停止原重生成',async()=>notify(await source.messageActions.stop(record)?'已请求停止，请核对原操作。':'停止未确认，请核对原操作。'))));}
    older.hidden=!snapshot.nextBefore&&!archived.hasMore;older.disabled=!!snapshot.pending||archived.pending;
    older.textContent=loadingOlder||archived.pending?'正在读取更早一页':'加载更早一页';
    if(archived.items.length){
      active.push(el('div',{class:'context-boundary',role:'note','data-message-key':'historical-boundary'},`历史原文 · 共 ${archived.binding.messageCount} 条`));existing.delete('historical-boundary');
      for(const item of archived.items){const key=JSON.stringify(['history',item.id,item.displayMessageIndex]),signature=JSON.stringify([item,device]),previous=existing.get(key);let node=previous;if(!node||node._signature!==signature){previous?._dispose?.();node=historicalMessageNode({item,device,source,folio,expanded,notify,viewState});node._signature=signature;}existing.delete(key);active.push(node);folio.update(key,node._parts??[]);}
    }
    for(const item of items){
      if(item.kind!=='turn'){
        const key=JSON.stringify(['context',item.kind,item.id]),signature=JSON.stringify([item,device,item.kind==='outreach'?context.outreachEdit:null]),previous=existing.get(key);
        let node=previous;
        if(!node||node._signature!==signature){previous?._dispose?.();node=contextRow(item,{source,snapshot,device,folio,expanded,notify,refresh,render,reader,viewState,decorateMessage,navigate});node._signature=signature;}
        if(revealed&&node.dataset.outreach===revealed.dataset.outreach&&node.dataset.outreach){node.dataset.seaActive='1';node.classList.add('is-sea-active');}
        existing.delete(key);active.push(node);node._sync?.();folio.update(key,node._parts??[]);
        continue;
      }
      const {turn,index:i}=item;
      for(const side of ['user','assistant']) {
      const preview=snapshot.previews.get(turn.id),projection=visible(turn,preview),version=side==='user'?projection.user:projection.reply;if(!version)continue;
      const key=readingKey(snapshot.chatId,turn,preview,side),signature=JSON.stringify([version,projection.candidate,turn.status,turn.slidToSummaryId,turn.contextExcluded,source.messageActions&&turn.id===snapshot.turns.at(-1)?.id?context.messageActions:null,source.edits&&turn.id===snapshot.turns.at(-1)?.id?context.edit:null,turn.messageNumbers,turn.wakeNumbers,turn.candidates.map(c=>c.id),turn.id===snapshot.turns.at(-1)?.id,device]);let node=existing.get(key);
      if(!node||node._signature!==signature){node?._dispose?.();node=messageNode({turn,side,snapshot,device,folio,expanded,reader,source,refresh,render,notify,index:i*2+(side==='assistant'?1:0),operations,viewState,isChatBusy:()=>!!composer?.snapshot?.().busy||!!composer?.snapshot?.().pending});node._signature=signature;node.dataset.version=version.id;node.dataset.candidate=projection.candidate?.id??'';const cleanup=decorateMessage?.(node,{turn,side,version,candidate:projection.candidate,snapshot});if(cleanup){const dispose=node._dispose;node._dispose=()=>{cleanup();dispose?.();};}}
      node.dataset.theaterPreview=String(preview!=null&&projection.candidate?.id!==turn.selectedCandidateId);
      if(revealed&&node.dataset.turn===revealed.dataset.turn&&node.dataset.side===revealed.dataset.side){node.dataset.seaActive='1';node.classList.add('is-sea-active');}
      existing.delete(key);active.push(node);node._sync?.();folio.update(key,node._parts??version.parts??[]);
    }
    }
    const detached=[];
    for(const editor of editors){
      const row=active.find(n=>(editor.outreach?n.dataset.outreach===editor.outreach:!n.dataset.outreach&&n.dataset.turn===editor.turn)&&n.dataset.side===editor.side);
      if(!row){existing.delete(editor.row.dataset.messageKey);editor.row._editor.markConflict('消息已移除或当前候选已变化，旧原文和草稿保留');editor.row.querySelector('.message-content').replaceChildren(editor.row._editor.form.parentElement);detached.push(editor.row);}
    }
    existing.forEach(n=>n._dispose?.());list.replaceChildren(...active);editDrafts.replaceChildren(...detached);editDrafts.hidden=!detached.length;
    for(const editor of editors){const row=active.find(n=>(editor.outreach?n.dataset.outreach===editor.outreach:!n.dataset.outreach&&n.dataset.turn===editor.turn)&&n.dataset.side===editor.side);if(row&&!row._editor)row._openEditor?.(editor.session.text,editor.session);if(row&&editor.row!==row)editor.row._dispose?.();}
    const generation=source.getRuntime().generation;progress.hidden=!generation||generation.status==='completed';progress.replaceChildren();if(!progress.hidden){progress.append(el('p',{role:'status'},generation.label+' · 合成，尚非成功候选'));for(const part of generation.parts)progress.append(el('p',{class:'sea-generation-tool','data-tool-state':toolState(part.status)},part.text+' · '+toolState(part.status)));if(generation.text)progress.append(el('pre',{},generation.text));}restoreAnchor(scroll,anchor);
    composer?.readState?.(snapshot);
  }
  async function load(kind) {
    const token=reader.begin(kind);if(!token)return false;render();
    try{
      const raw=await source.read({chatId:token.chatId,before:token.before});
      return accept(token,raw);
    }catch(e){
      reader.fail(token,e.message);
      return false;
    }finally{if(!disposed)render();}
  }
  async function refresh() {
    const old=reader.snapshot(),token=reader.begin('head');render();
    try{
      const raw=await source.refresh({chatId:old.chatId,ids:old.turns.map(t=>t.id),nextBefore:old.nextBefore});
      // accept() keeps still-valid previews, including choices made during the request.
      return accept(token,raw);
    }catch(e){
      reader.fail(token,e.message);
      return false;
    }finally{if(!disposed)render();}
  }
  app.addEventListener('sea-chat-activity',()=>{for(const node of list.children)node._sync?.();});
  const unsubscribe=source.subscribe(event=>{if(disposed)return;if(['completed','failed'].includes(event.type))void refresh();else render();});
  const ready=load('head').then(async()=>{if(!disposed&&!reader.snapshot().nextBefore&&context.historicalChat)await history.load();await document.fonts.ready;if(!disposed)scroll.scrollTop=scroll.scrollHeight;});
  async function setDevice(next){if(!['phone','desktop'].includes(next)||next===device)return;const anchor=captureAnchor(scroll);device=next;document.documentElement.dataset.device=next;header.className=next==='phone'?'sea-chat-header':'dj-chat-head';avatar.className=next==='phone'?'sea-chat-avatar':'dj-avatar';lynx.className=next==='phone'?'sea-lynx-shortcut':'dj-lynx-btn';header.replaceChildren(...(next==='phone'?[avatar,lynx]:[el('div',{class:'dj-ch-left'},avatar,el('div',{class:'dj-ch-meta'},el('span',{class:'dj-ch-name'},'小克'),el('span',{class:'dj-ch-sub'},(send?'':'下一次心跳 · 08:30 · 合成')))),el('div',{class:'dj-ch-right'},lynx)]));if(next==='phone')folio.hide();composer?.setDevice(next);disposeGestures();disposeGestures=bindMessageGestures(list,next);render();await new Promise(r=>requestAnimationFrame(r));restoreAnchor(scroll,anchor);}
  function locate(target){if(target.chatId!==source.chatId)return false;const row=[...list.children].find(node=>target.entryId?node.dataset.outreach===target.entryId:node.dataset.turn===target.turnId&&node.dataset.side===(target.side??'assistant')&&node.dataset.version===target.versionId&&(!target.candidateId||node.dataset.candidate===target.candidateId));if(!row)return false;row.scrollIntoView({block:'center'});row.querySelector('.bubble')?.focus({preventScroll:true});return true;}
  return {reader,history,source,operations,render,load,refresh,ready,scroll,app,composer,setDevice,locate,resetChatWidth:resetChatW,dispose(){disposed=true;history.dispose();clearTimeout(badgeTimer);widthAbort.abort();boxResizeObserver?.disconnect();theater?.dispose();illustrations?.dispose();unsubscribe();disposeGestures();shortcut.dispose();app.querySelectorAll('.row').forEach(n=>n._dispose?.());folio.dispose();composer?.dispose();app.remove();}};
}
