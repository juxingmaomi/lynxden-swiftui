import {bindLimitedEditor} from './limited-editor.mjs';
import {visible,readingKey,toolState} from '../../../core/reading.mjs';
import {el,button,timeText,dateText} from '../shared/dom.mjs';
import {renderMessageParts} from './render-parts.mjs';
import {createActions} from './actions.mjs';
import {toyControlView} from './toy-control-view.mjs';
import {renderHistoryRecords} from './history-records.mjs';
export function messageNode({turn,side,snapshot,device,folio,expanded,reader,source,refresh,render,notify,index,operations,viewState,isChatBusy=()=>false}) {
  const preview=snapshot.previews.get(turn.id),{user,reply,candidate}=visible(turn,preview),version=side==='user'?user:reply;
  if(!version)return null;
  const key=readingKey(snapshot.chatId,turn,preview,side),row=el('article',{class:'row '+(side==='user'?'human':'ai'),'data-message-key':key,'data-turn':turn.id,'data-side':side,'data-sea-active':'0','data-sea-same-day':'1'});
  const content=el('div',{class:'message-content'+(side==='assistant'?' split-reply':'')});row.append(content);
  if(side==='user'&&source.featureApi)for(const image of version.images??[]){
    if(!/^[a-f0-9]{64}$/.test(image.id))continue;
    const photo=el('img',{src:'/api/images/'+image.id,alt:image.name||'图片',loading:'lazy','data-sent-image':''});
    Object.assign(photo.style,{maxWidth:'100%',maxHeight:'35vh',borderRadius:'14px',objectFit:'contain'});
    content.append(photo);
  }
  if(side==='user'&&source.featureApi)for(const file of version.files??[]){
    if(!/^[a-f0-9]{64}$/.test(file.id))continue;
    const link=el('a',{href:'/api/sea/files/'+file.id,download:file.name,class:'sea-attachment-chip'},file.name+' · 下载');
    content.append(el('div',{class:'bubble','data-sent-file':''},link,file.readable?el('a',{href:'/api/sea/files/'+file.id+'?view=1',target:'_blank',rel:'noopener'},'查看文字'):el('span',{},'正文尚未解析'),file.truncated?el('span',{},'小克可读前 64000 字'):null));
  }
  const media=renderMessageParts({row,content,side,version,nativeThinking:candidate?.nativeThinking,key,device,source,folio,expanded,notify});
  const historical=side==='assistant'?renderHistoryRecords({content,data:candidate,key,expanded,notify,toolReference:source.toolReferences&&candidate?.id===turn.selectedCandidateId?{disabled:()=>isChatBusy()||!source.toolReferences.permits(),perform:async call=>{await source.toolReferences.set({turnId:turn.id,callId:call.id,keep:!call.contextReference,version:source.generation().version});notify('后续引用已更新');await refresh();}}:null}):null;
  const toy=side==='assistant'?toyControlView(candidate?.toyControl):null;
  if(toy){
    const foldKey=JSON.stringify([key,'toy-control']),details=el('details',{class:'fold sea-toy-control','data-toy-control':''},el('summary',{},toy.title),el('pre',{},toy.text));
    details.open=expanded.get(foldKey)??false;details.addEventListener('toggle',()=>expanded.set(foldKey,details.open));content.append(details);
  }
  for(const correction of (side==='user'?turn.userCorrections:turn.assistantCorrections)??[])content.append(el('div',{class:'correction'},'更正说明：'+correction.text));
  const wake=source.readOnly?turn.wakeNumbers?.[side]:index>=2?index-1:null;
  const number=source.readOnly?turn.messageNumbers?.[side]:index+1;
  const meta=el('div',{class:'sea-meta-row'},
    el('time',{class:'sea-clock',datetime:version.createdAt},device==='phone'?timeText(version.createdAt):dateText(version.createdAt)+' '+timeText(version.createdAt)),
    wake!=null?el('span',{class:'sea-badge-wake',title:'醒来后序号 · 合成'},String(wake)):null,
    number!=null?el('span',{class:'sea-badge-msg',title:'消息序号 · 合成'},String(number)):null);
  content.append(meta);
  row.querySelector('.bubble')&&(row.querySelector('.bubble').tabIndex=0);
  const attachments=version.attachments??[];if(attachments.length)content.prepend(el('div',{class:'message-photos'},...attachments.map(a=>el('span',{class:'sea-attachment-chip'},a.name??'合成附件'))));
  if(source.readOnly){
    bindLimitedEditor({row,source,turn,side,snapshot,version,operations,refresh});
    const editorDispose=row._dispose,actions=source.bindMessageActions?.({row,turn,side,snapshot,version,reader,source,refresh,render,notify,device,viewState});
    row._sync=()=>{actions?.sync();historical?.sync();};row._dispose=()=>{editorDispose?.();actions?.dispose();historical?.dispose();media.dispose();};
    return row;
  }
  const actions=createActions({row,turn,side,reader,source,refresh,render,notify,device,operations,viewState});row._sync=()=>{actions.sync();historical?.sync();};row._dispose=()=>{actions.dispose();historical?.dispose();media.dispose();};return row;
}
