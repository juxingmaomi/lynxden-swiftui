import {el,button,timeText,dateText} from '../shared/dom.mjs';
import {renderMessageParts} from './render-parts.mjs';
import {replyCopyText} from './reply-parts.mjs';
import {createMessageCopier} from './copy-message.mjs';
import {bindCreationActions} from './creation-actions.mjs';
import {icon} from './icons.mjs';

export function historicalProjection(row){
 const {thinking,...archival}=row.archival??{};
 return {body:row.body,thoughts:(Array.isArray(thinking)?thinking:[]).filter(item=>typeof item?.text==='string'&&item.text.trim()).map(item=>({...item,text:item.text.replace(/^\s*<(think|thinking|for_vivi|给薇薇的自述)(?=[\s>])[^>]*>\s*([\s\S]*?)\s*<\/\1\s*>\s*$/i,'$2')})),archival};
}
export function createHistoricalReader({port,onChange}){
 let binding,items=[],nextBefore=null,loaded=false,pending=false,issue='',disposed=false,serial=0;
 const snapshot=()=>({binding,items,nextBefore,loaded,pending,issue,hasMore:!!binding&&(!loaded||nextBefore!==null)});
 function bind(value){if(binding?.id===value?.id&&binding?.messageCount===value?.messageCount)return;serial++;binding=value;items=[];loaded=pending=false;issue='';nextBefore=null;}
 async function load(){
  if(disposed||pending||!binding||loaded&&nextBefore===null||!port?.page)return false;
  const expected=binding,before=nextBefore,ticket=++serial;pending=true;issue='';onChange();
  try{
   const value=await port.page({before,limit:100});if(disposed||ticket!==serial)return false;
   if(value.id!==expected.id||value.messageCount!==expected.messageCount||value.items.some((row,index)=>!row.id||!['user','assistant'].includes(row.role)||typeof row.body!=='string'||row.displayMessageIndex!==(value.nextBefore??0)+index)||value.hasMore!==(value.nextBefore!==null)||value.items.length!==(before??expected.messageCount)-(value.nextBefore??0))throw Error('历史分页已变化，请重新读取聊天。');
   items=value.items.concat(items);nextBefore=value.nextBefore;loaded=true;return true;
  }catch(error){if(ticket===serial&&!disposed)issue=error.message;return false;}
  finally{if(ticket===serial&&!disposed){pending=false;onChange();}}
 }
 return {bind,load,snapshot,dispose(){disposed=true;serial++;}};
}
export function historicalMessageNode({item,device,source,folio,expanded,notify,viewState}){
 const key=JSON.stringify(['history',item.id,item.displayMessageIndex]),projection=historicalProjection(item),version={id:item.id,text:projection.body,thoughts:projection.thoughts,createdAt:item.createdAt};
 const row=el('article',{class:'row '+(item.role==='user'?'human':'ai'),'data-message-key':key,'data-version':item.id,'data-historical-index':String(item.displayMessageIndex),'data-side':item.role==='user'?'user':'assistant'}),content=el('div',{class:'message-content'+(item.role==='assistant'?' split-reply':'')});row.append(content);
 const media=renderMessageParts({row,content,side:item.role==='user'?'user':'assistant',version,key,device,source,folio,expanded,notify});
 content.append(el('div',{class:'sea-meta-row'},el('time',{datetime:item.createdAt},device==='phone'?timeText(item.createdAt):dateText(item.createdAt)+' '+timeText(item.createdAt)),el('span',{},`第 ${item.displayMessageIndex} 条 · 历史原文`)));
 const icons=el('span',{class:'msg-icons'}),bar=el('div',{class:'msg-bar'},icons),copier=createMessageCopier({host:row,notify}),copy=button('',()=>copier.copy(replyCopyText(version,{side:item.role==='user'?'user':'assistant',thinkingTags:source.thinkingTags??['think']})),{class:'msg-ic act-copy','aria-label':item.role==='user'?'复制我的正文':'复制小克的正文'});copy.append(icon('copy'));icons.append(copy);
 const creation=item.role==='assistant'?bindCreationActions({icons,target:{chatId:source.chatId,replyId:item.id,historicalIndex:item.displayMessageIndex},text:item.body,features:source.features,notify}):null;
 const hasArchive=Object.values(projection.archival).some(value=>Array.isArray(value)?value.length:Boolean(value));
 if(hasArchive){const info=el('section',{class:'message-info',hidden:!viewState.infos.has(key)},el('details',{},el('summary',{},'仅留档内容'),el('pre',{},JSON.stringify(projection.archival,null,2)))),more=button('',()=>{info.hidden=!info.hidden;info.hidden?viewState.infos.delete(key):viewState.infos.add(key);more.setAttribute('aria-expanded',String(!info.hidden));},{class:'msg-ic act-more','aria-label':'更多信息','aria-expanded':String(!info.hidden)});more.append(icon('more'));icons.append(more);content.append(info);}
 content.append(bar);const favorite=item.role==='assistant'?source.messageFavorites?.bind(row,{target:{chatId:source.chatId,versionId:item.id,side:'assistant',historicalIndex:item.displayMessageIndex},text:item.body,createdAt:item.createdAt}):null;row.querySelector('.bubble')?.setAttribute('tabindex','0');row._dispose=()=>{favorite?.();media.dispose();copier.dispose();creation?.dispose();};return row;
}
