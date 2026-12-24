import {el,button,timeText} from '../shared/dom.mjs';
import {loadStyle} from '../shared/controls.mjs';
import {icon} from './icons.mjs';
import {mountInlineEditor} from './inline-editor.mjs';
import {createOperationStore} from './operation-store.mjs';
import {createMessageDetails,validWakeTimes} from './detail-view.mjs';
import {bindCreationActions} from './creation-actions.mjs';
import {replyCopyText} from './reply-parts.mjs';
import {createMessageCopier} from './copy-message.mjs';

// Independent outreach keeps its own original ID; no ordinary turn/candidate is invented.
export function bindProactiveActions({row,item,source,snapshot,refresh,notify,viewState}){
 loadStyle(new URL('./actions.css',import.meta.url));
 const port=source.proactiveActions,store=source.proactiveActionStore??=createOperationStore(port);
 const version={id:item.selectedTextVersionId||item.id,text:item.text,createdAt:new Date(item.at).toISOString()},target={chatId:snapshot.chatId,entryId:item.id,side:'assistant',candidateId:null,versionId:version.id,conversation:snapshot.conversation};
 const key=JSON.stringify(['outreach',item.id]),icons=el('span',{class:'msg-icons'}),bar=el('div',{class:'msg-bar'},icons),info=el('section',{class:'message-info',hidden:!viewState.infos.has(key),'aria-label':'消息明细'});
 function action(name,label,run){const b=button('',run,{class:'msg-ic act-'+name,'aria-label':label,title:label});b.append(icon(name));icons.append(b);return b;}
 const copier=createMessageCopier({host:row,notify}),body=replyCopyText(version,{thinkingTags:source.thinkingTags??['think']});
 if(item.text)action('copy','复制小克的正文',()=>copier.copy(body));
 function permitted(){return port?.permits(target)===true;}
 function open(initialText,session){if(!row._editor&&(permitted()||session))row._editor=mountInlineEditor({row,version,side:'assistant',target,operations:store,refresh,initialText,session:session&&!permitted()?{...session,conflict:true}:session,restricted:true});}
 row._openEditor=open;
 const edit=action('edit','编辑回复',()=>open());
 const creation=bindCreationActions({icons,target:{chatId:snapshot.chatId,replyId:item.id},text:item.text,features:source.features,notify});
 const more=action('more','更多信息',()=>{
  const willOpen=info.hidden;
  if(willOpen){
   viewState.infos.clear();
   for(const other of row.parentElement?.querySelectorAll('.message-info:not([hidden])')??[]){if(other!==info)other.hidden=true;}
   for(const btn of row.parentElement?.querySelectorAll('.act-more[aria-expanded="true"]')??[]){if(btn!==more)btn.setAttribute('aria-expanded','false');}
  }
  info.hidden=!willOpen;
  if(willOpen)viewState.infos.add(key);else viewState.infos.delete(key);
  more.setAttribute('aria-expanded',String(willOpen));
  if(willOpen)void details.load();
 });
 if(['slid','excluded'].includes(item.contextState))info.append(el('span',{class:'context-status',title:item.contextState==='slid'?'本地原文仍保留，但不再随聊天历史发送。':'故障说明不是小克的聊天正文，不会当作回复发送。'},item.contextState==='slid'?'原文已滑出':'未完成 · 不作为历史正文发送'));
 const details=createMessageDetails({host:info,data:item,injectedRef:{attemptId:item.attemptId||item.id},fetcher:source.fetcher??fetch,onExpired:source.onExpired,foldState:viewState.details??=new Set(),key:JSON.stringify(['outreach',item.id,version.id]),outreachBody:body});
 const wakes=validWakeTimes(item);more.classList.toggle('has-wake-time',wakes.length>0);more.setAttribute('aria-label',wakes.length?'更多信息 · 这轮有约醒':'更多信息');more.setAttribute('aria-expanded',String(!info.hidden));
 row.querySelector('.message-content').append(bar,info);if(!info.hidden)void details.load();
 function sync(){edit.hidden=!permitted();edit.disabled=!permitted();}
 sync();return {sync,dispose(){copier.dispose();row._editor?.dispose();creation.dispose();details.dispose();}};
}
