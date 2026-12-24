import {el,button,timeText,dateText} from '../shared/dom.mjs';
import {loadStyle} from '../shared/controls.mjs';
import {visible,choices} from '../../../core/reading.mjs';
import {createOperationStore} from './operation-store.mjs';
import {icon} from './icons.mjs';
import {createMessageDetails,validWakeTimes} from './detail-view.mjs';
import {bindCreationActions} from './creation-actions.mjs';
import {createReplyNavigation} from './reply-navigation.mjs';
import {replyCopyText} from './reply-parts.mjs';
import {createMessageCopier} from './copy-message.mjs';

export function bindConnectedActions({row,turn,side,snapshot,version,reader,source,refresh,render,notify,viewState}){
 loadStyle(new URL('./actions.css',import.meta.url));
 loadStyle(new URL('./experience.css',import.meta.url));
 const port=source.messageActions,store=source.messageActionStore??=createOperationStore(port);
 const actual=visible(turn),target={chatId:snapshot.chatId,turnId:turn.id,side,candidateId:turn.selectedCandidateId??null,
  versionId:side==='user'?actual.user?.id:actual.reply?.id??null,conversation:snapshot.conversation};
 const displayed=visible(turn,snapshot.previews.get(turn.id)),previewing=snapshot.previews.has(turn.id)&&displayed.candidate?.id!==actual.candidate?.id;
 const key=JSON.stringify([turn.id,side]),bar=el('div',{class:'msg-bar'}),icons=el('span',{class:'msg-icons'}),info=el('section',{class:'message-info',hidden:!viewState.infos.has(key),'aria-label':'消息明细'}),controls=[];
 let disposed=false;const copier=createMessageCopier({host:row,notify});
 function action(name,label,run,kind){const control=button('',run,{class:'msg-ic act-'+name,'aria-label':label,title:label});control.append(icon(name));icons.append(control);if(kind)controls.push({control,kind});return control;}
 async function perform(kind,payload={}){
  if(previewing&&kind!=='select-candidate')return {result:{outcome:'rejected',reason:'请先采用或退出这个候选预览。'}};
  const operationTarget=['regenerate','select-candidate'].includes(kind)?{...target,side:'assistant',versionId:actual.reply?.id??null}:target;
  const record=await store.attempt({kind,target:operationTarget,expectedVersion:operationTarget.versionId,payload},{newCommand:kind==='select-candidate'});
  if(disposed)return record;
  if(record.result.outcome==='confirmed'){if(kind!=='select-candidate')notify('操作已确认。');reader.preview(turn.id,null);if(kind==='select-candidate')viewState.infos.add(key);else viewState.infos.delete(key);await refresh();}
  else if(['pending','unknown'].includes(record.result.outcome)){
   info.hidden=false;more.hidden=false;more.setAttribute('aria-expanded','true');viewState.infos.add(key);info.append(el('p',{},'结果尚未确认，请核对原操作，不会自动重发。'),button('核对操作结果',async()=>{await store.check(record);if(record.result.outcome==='confirmed')await refresh();else notify('原操作结果尚未确认。');}));
   if(kind==='regenerate')info.append(button('停止这次重生成',async()=>{notify(await port.stop(record)?'已请求停止，请核对结果。':'未找到这次活动生成，请核对结果。');}));
  }else notify(record.result.reason??'操作未完成，请重新读取后核对。');
  sync();return record;
 }
 if(version?.text)action('copy',side==='user'?'复制我的正文':'复制小克的正文',()=>copier.copy(replyCopyText(version,{side,thinkingTags:source.thinkingTags??['think']})));
 const latest=turn.id===snapshot.turns.at(-1)?.id;
 if(latest&&side==='assistant'&&actual.reply)action('regen','重生成',()=>perform('regenerate'), 'regenerate');
 if(latest)action('delete',side==='user'?'删除提问':'删除回复',()=>{
  if(row.querySelector('.msg-confirm'))return;
  const kind=side==='user'?'delete-user':'delete-assistant';
  const prompt=el('div',{class:'msg-confirm'},el('p',{},side==='user'?'删除最新提问和这一轮回复？其他轮次保留。':'移除当前回复选择？提问与候选原文保留，可重新选择或重生成。'));
  const yes=button(side==='user'?'确认删除这一轮':'确认删除回复',async()=>{yes.disabled=true;const result=await perform(kind);if(result.result.outcome==='confirmed')prompt.remove();else yes.disabled=['unknown','pending'].includes(result.result.outcome);});
  prompt.append(yes,button('取消',()=>prompt.remove()));row.querySelector('.message-content').append(prompt);
 },side==='user'?'delete-user':'delete-assistant').classList.add('danger');
 const creation=side==='assistant'&&version?bindCreationActions({icons,target:{chatId:snapshot.chatId,replyId:version.id},text:version.text,features:source.features,notify,selected:!previewing}):null;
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
  if(willOpen)void details?.load();
 });
 const data=displayed.candidate??turn.failedAttempt??{};
 if(turn.slidToSummaryId||turn.contextExcluded)info.append(el('span',{class:'context-status',title:'本地原文仍保留，但不再随聊天历史发送。'},'原文已滑出'));
 else if(side==='assistant'&&turn.status==='failed')info.append(el('span',{class:'context-status'},'未完成 · 不作为历史正文发送'));
 else if(side==='assistant'&&version?.source==='interrupted_reply')info.append(el('span',{class:'context-status'},'曾停止或失败 · 当前保留版本'));
 let navigation;
 if(side==='assistant'&&latest&&choices(turn).length&&(choices(turn).length>1||!actual.reply)){
  navigation=createReplyNavigation(choices(turn),turn.selectedCandidateId,{disabled:()=>!port.permits('select-candidate',{...target,side:'assistant',versionId:actual.reply?.id??null}),onSelect:candidateId=>perform('select-candidate',{candidateId})});info.append(navigation.node);
 }
 const details=side==='assistant'&&(displayed.candidate||turn.failedAttempt)?createMessageDetails({host:info,data,injectedRef:displayed.candidate?{turnId:turn.id,candidateId:displayed.candidate.id}:null,fetcher:source.fetcher??fetch,onExpired:source.onExpired,foldState:viewState.details??=new Set(),key:JSON.stringify([turn.id,side,data.id])}):null;
 const wakes=validWakeTimes(data);more.classList.toggle('has-wake-time',wakes.length>0);more.setAttribute('aria-label',wakes.length?'更多信息 · 这轮有约醒':'更多信息');more.setAttribute('aria-expanded',String(!info.hidden));
 more.hidden=!info.childNodes.length;
 const edit=row.querySelector('.act-edit');if(edit){const old=edit.parentElement;icons.prepend(edit);if(!old.children.length)old.remove();}
 bar.append(icons);row.querySelector('.message-content').append(bar,info);
 if(!info.hidden)void details?.load();
 function sync(){navigation?.sync();for(const {control,kind}of controls)control.disabled=(previewing&&kind!=='select-candidate')||!port.permits(kind,['regenerate','select-candidate'].includes(kind)?{...target,side:'assistant',versionId:actual.reply?.id??null}:target);}
 sync();return {sync,dispose(){disposed=true;copier.dispose();creation?.dispose();details?.dispose();}};
}
