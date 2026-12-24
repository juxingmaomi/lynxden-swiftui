import {requestId as createDraftId} from '../../../core/request-id.mjs';

// Text only, scoped to this tab's authenticated conversation. No durable store.
export function mountComposerDraft({field,chatId,scope,storage,pendingRequestId,onIssue=()=>{}}){
 const key='sea:draft',enabled=!!scope;
 let record=null,reported=false,released=false;
 function access(work){
  try{return work();}catch{if(!reported){reported=true;onIssue('浏览器暂时无法保留刷新后的草稿，当前输入仍可继续。');}return false;}
 }
 function save(next,onlyOwned=false){
  return access(()=>{
   if(onlyOwned&&storage.getItem(key)!==(record?JSON.stringify(record):null))return false;
   storage.setItem(key,JSON.stringify(next));record=next;released=false;return true;
  });
 }
 function remove(expected){return access(()=>{if(storage.getItem(key)===expected)storage.removeItem(key);return true;});}
 function forget(){const expected=!released&&record?JSON.stringify(record):null;record=null;return expected?remove(expected):true;}
 function nextDraft(requestId=null,draftId=createDraftId()){return {chatId,scope,text:field.value,requestId,draftId};}
 if(enabled)access(()=>{
  const raw=storage.getItem(key),saved=JSON.parse(raw||'null');
  if(!saved)return;
  if(saved.chatId!==chatId||saved.scope!==scope||typeof saved.text!=='string'||
    saved.requestId&&saved.requestId!==pendingRequestId){remove(raw);return;}
  if(!field.value){record=saved;field.value=saved.text;}
 });
 return {enabled,get requiresEdit(){return enabled&&released;},
  ownsPending(requestId){return !released&&record?.requestId===requestId;},
  input(){
   if(!enabled)return;
   // A deliberate edit takes ownership again, including an empty edit after leaving.
   if(field.value||released)save(nextDraft());else forget();
  },
  sent(requestId){
   if(!enabled)return true;
   if(released)return false;
   return save(nextDraft(requestId,record?.draftId),true);
  },
  rejected(requestId){if(!released&&record?.requestId===requestId)save({...record,requestId:null},true);},
  confirmed(requestId,changed=false){
   if(record?.requestId!==requestId)return false;
   if(changed||field.value!==record.text){if(!released){if(field.value)save(nextDraft(),true);else forget();}return false;}
   field.value='';forget();return true;
  },
  // A cached old document can still read its frozen storage snapshot.
  release(){released=true;},forget
 };
}
