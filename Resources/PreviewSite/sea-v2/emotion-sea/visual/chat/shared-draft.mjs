import {requestId} from '../../../core/request-id.mjs';
import {createSharedDraftPort} from '../../../core/transport/shared-draft.mjs';
import {el,button} from '../shared/dom.mjs';

export function mountSharedDraft({app,field,source,storage=sessionStorage,onIssue=()=>{},onExpired=()=>{},pendingRequestId}){
 const writerKey='sea:shared-writer',writerId=storage.getItem(writerKey)||requestId();storage.setItem(writerKey,writerId);
 const port=createSharedDraftPort({chatId:source.chatId,storage,onExpired});
 let value,ready=false,conflict=false,released=false,disposed=false,applying=false,dirty=false,timer,dialog,queue=Promise.resolve(),message='正在读取共用草稿。';
 function report(text){message=text;paint();if(text)onIssue(text);}
 function restore(){if(!value||value.requestId&&!value.submitted)return;applying=true;field.value=value.text;field.dispatchEvent(new Event('input',{bubbles:true}));applying=false;dirty=false;conflict=false;report(value.submitted?'这条草稿已提交，不回填已发送文字。':'已恢复共用草稿，发送仍由你手动操作。');}
 async function read(initial=false){try{
  if(port.pending()){const result=await port.check();if(result.outcome==='unknown'){report('共用草稿结果待核对，不会重复保存。');return false;}}
  const current=await port.read();if(disposed)return false;value=current;ready=true;
  if(initial&&!pendingRequestId&&!field.value&&current.text&&!current.requestId)restore();
  else if(field.value!==current.text&&current.text||current.requestId&&!current.submitted){conflict=true;report(current.requestId?'上次发送尚未确认，请先核对原发送。':'另一端有草稿，请打开共用草稿选择保留哪一份。');}
  else {conflict=false;report('');}
  paint();return true;
 }catch{report('共用草稿读取失败，当前文字保留，请重新读取。');return false;}}
 async function change(kind,text=field.value,request=null){
  if(!ready||!value||port.pending())return false;
  const draftId=kind==='save'?requestId():value.draftId;
  const result=await port.change({kind,baseRevision:value.revision,draftId,writerId,text,requestId:request});
  if(result.value)value=result.value;
  if(result.outcome==='confirmed'){conflict=false;report('');return true;}
  if(result.outcome==='conflict'){conflict=true;report('另一端刚保存了新草稿，当前文字保留，请选择后再发送。');}
  else report(result.reason??'共用草稿保存结果待核对，不会重复保存。');return false;
 }
 function flush(){clearTimeout(timer);const text=field.value;queue=queue.then(async()=>{if(disposed||released||conflict||!dirty)return !conflict;const saved=await change('save',text);if(saved&&field.value===text)dirty=false;return saved;});return queue;}
 const initial=read(true);
 async function beforeSend(request){await initial;await queue;
  if(released){report('返回的旧页面尚未发送，请刷新或重新编辑。');return false;}
  if(conflict||port.pending()||!ready){report('共用草稿尚未核对，文字未发送。');return false;}
  if(dirty&&!await flush())return false;
  if(value.requestId){report('原发送尚未核对，请打开共用草稿检查。');return false;}
  if(value.text!==field.value||value.writerId!==writerId)if(!await change('save'))return false;
  if(!await change('claim',field.value,request))return false;
  return {revision:value.revision,draftId:value.draftId,writerId,requestId:request};
 }
 function finish(ticket,kind){queue=queue.then(async()=>{if(!ticket||!ready)return;const result=await port.change({kind,baseRevision:ticket.revision,draftId:ticket.draftId,writerId,text:kind==='clear'?'':field.value,requestId:ticket.requestId});if(result.value&&(!value||result.value.revision>=value.revision))value=result.value;if(result.outcome==='unknown')report('共用草稿清理待核对，后来稿不会被清除。');paint();});return queue;}
 function paint(){if(!dialog)return;dialog.querySelector('[role=status]').textContent=message;dialog.querySelector('[data-shared-remote]').textContent=value?.submitted?'这条文字已提交。':value?.text??'尚未读到。';dialog.querySelector('[data-shared-local]').textContent=field.value;dialog.querySelector('[data-shared-restore]').disabled=!ready||!!port.pending()||!!value?.requestId&&!value.submitted;dialog.querySelector('[data-shared-save]').disabled=!ready||!!port.pending();const check=dialog.querySelector('[data-shared-send-check]');check.hidden=!value?.requestId;dialog.querySelector('[data-shared-retry]').hidden=!port.pending();}
 function open(){if(dialog){dialog.showModal();return;}dialog=el('dialog',{class:'sea-v2-dialog sea-media-dialog','aria-label':'共用草稿'},el('h2',{},'共用草稿'),el('p',{role:'status'}),el('h3',{},'当前文字'),el('pre',{'data-shared-local':''}),el('h3',{},'另一端保存的文字'),el('pre',{'data-shared-remote':''}),button('恢复共用草稿',restore,{'data-shared-restore':''}),button('保留当前文字',async()=>{await queue;dirty=false;await change('save');paint();},{'data-shared-save':''}),button('重新读取与核对',()=>read(),{}),button('重试原草稿操作',async()=>{const result=await port.retry();if(result.outcome==='unknown')report('原草稿操作仍待核对，未发送聊天。');else await read();paint();},{'data-shared-retry':''}),button('核对原发送',async()=>{if(!value?.requestId)return;const receipt=await source.sharedDraftGeneration.check({requestId:value.requestId,turnId:value.turnId});report(['confirmed','reply-incomplete'].includes(receipt.outcome)?'原消息已保存，未重复发送。':receipt.outcome==='pending'?'原回复仍在进行。':'原发送尚未确认，不会自动重发。');await read();},{'data-shared-send-check':''}),button('关闭',()=>dialog.close()));app.append(dialog);dialog.addEventListener('close',()=>{dialog.remove();dialog=null;field.focus();},{once:true});paint();dialog.showModal();}
 return {open,ready:initial,beforeSend,confirmed:ticket=>finish(ticket,'clear'),rejected:ticket=>finish(ticket,'release'),
  input(){if(applying)return;released=false;dirty=true;timer&&clearTimeout(timer);timer=setTimeout(()=>void initial.then(()=>flush()),500);paint();},
  release(){released=true;clearTimeout(timer);},reread:()=>read(),
  dispose(){disposed=true;clearTimeout(timer);dialog?.remove();dialog=null;}
 };
}
