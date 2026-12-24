import {el,button,timeText,dateText} from '../shared/dom.mjs';
import {loadStyle} from '../shared/controls.mjs';
import {renderMessageParts} from './render-parts.mjs';
import {waitingTrail} from './waiting.mjs';
import {visible,choices} from '../../../core/reading.mjs';
import {renderHistoryRecords} from './history-records.mjs';
import {failureSummary} from '../shared/notice.mjs';

export function createSystemNotice({title='回复未完成',detail='请查看详情。',tone='error',actions=[]}={}){
  loadStyle(new URL('./experience.css',import.meta.url));
  const box=el('div',{class:'sea-system-notice','data-tone':tone,role:'status'},
    el('div',{class:'sea-system-notice-head'},el('i',{class:'sea-system-notice-dot','aria-hidden':'true'}),el('span',{},title)),
    detail?el('p',{class:'sea-system-notice-body'},detail):null
  );
  if(actions.length){
    const bar=el('div',{class:'sea-system-notice-acts'});
    for(const item of actions){
      bar.append(button(item.label,item.onClick,{class:'sea-system-notice-btn'+(item.primary?' is-primary':''),disabled:item.disabled===true}));
    }
    box.append(bar);
  }
  return box;
}

// Supplemental rows have their own identities. No editable user or assistant version is synthesized.
export function contextRow(item,{source,snapshot,device,folio,expanded,notify,refresh,render,reader,viewState,decorateMessage,navigate}={}){
  let title,description;
  const failure=failureSummary(item.failureNotice??item.turn?.failedAttempt?.failureNotice,item.turn?.errorCode);
  if(item.kind==='outreach'){
    const iso=new Date(item.at).toISOString();
    title=device==='phone'?timeText(iso):`${dateText(iso)} ${timeText(iso)}`;
    description=item.text;
  }else if(item.kind==='call'){
    title=item.session?.status==='ended'?'通话已结束':item.session?.status==='active'?'通话中':'通话记录';
    description=item.session?.preview;
  }else{
    title=item.kind==='failed'?'回复未完成':item.kind==='unselected'?'尚未选择回复':'等待回复';
  }
  const row=el('article',{class:'row ai sea-context-row','data-context-kind':item.kind,
    'data-message-key':JSON.stringify(['context',item.kind,item.id])});
  const content=el('div',{class:'message-content'+(item.kind==='outreach'?' split-reply':'')});
  if(item.kind==='outreach'&&source){
    row.dataset.outreach=item.id;row.dataset.side='assistant';
    const version={...item,createdAt:new Date(item.at).toISOString()},media=renderMessageParts({row,content,version,key:row.dataset.messageKey,device,source,folio,expanded,notify});
    content.append(el('div',{class:'sea-meta-row'},el('time',{class:'sea-clock',datetime:version.createdAt},title),item.number!=null?el('span',{class:'sea-badge-msg',title:'消息序号'},String(item.number)):null));row.append(content);
    const actions=source.bindOutreachActions?.({row,item,version,source,snapshot,refresh,notify,viewState,device}),cleanup=decorateMessage?.(row,{side:'assistant',version,outreach:item,snapshot});
    row._dispose=()=>{media.dispose();actions?.dispose();cleanup?.();};row._sync=()=>actions?.sync();
    row.querySelector('.bubble')?.setAttribute('tabindex','0');
    return row;
  }
  if(item.turn&&!visible(item.turn).reply&&(item.kind!=='waiting'||choices(item.turn).length)){
    const turn=item.turn,key=row.dataset.messageKey,data=item.kind==='failed'?turn.failedAttempt??turn.inFlight:null;
    row.dataset.turn=turn.id;row.dataset.side='assistant';row.append(content);
    let media;
    if(data){media=renderMessageParts({row,content,version:{...data,id:turn.id},key,device,source,folio,expanded,notify});renderHistoryRecords({content,data,key,expanded});}
    if(item.kind==='failed')content.append(createSystemNotice({title:failure.title,detail:failure.detail,tone:'error',actions:navigate?[{label:'查看详情',onClick:()=>navigate('diagnostics')}]:[]}));else content.append(el('div',{class:'sea-meta-row'},title));
    const actions=source.bindMessageActions?.({row,turn,side:'assistant',snapshot,version:null,reader,source,refresh,render,notify,viewState});
    row._dispose=()=>{media?.dispose();actions?.dispose();};row._sync=()=>actions?.sync();return row;
  }
  if(item.kind==='failed')content.append(createSystemNotice({title:failure.title,detail:failure.detail,tone:'error',actions:navigate?[{label:'查看详情',onClick:()=>navigate('diagnostics')}]:[]}));else content.append(el('div',{class:'sea-meta-row'},title));
  if(description)content.append(el('div',{class:'bubble'},description));
  if(item.kind==='waiting'){content.replaceChildren(waitingTrail());}
  row.append(content);
  return row;
}
