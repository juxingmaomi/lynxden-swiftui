import {sameTarget} from '../../../core/feature-identity.mjs';

export function readingDraft(field,chatId){
 let revision=0,disposed=false;
 const changed=()=>revision++;
 field?.addEventListener('input',changed);
 function read(){
  const id=chatId();
  if(disposed||!id||!field?.isConnected||field.disabled||field.readOnly)return null;
  return {target:{chatId:id,draftId:'composer'},text:field.value,revision};
 }
 return {read,fill({target,previousDraft,text}){
  const current=read();
  if(!current)return {outcome:'unavailable'};
  if(!sameTarget(current.target,target)||!sameTarget(current,previousDraft)||typeof text!=='string')return {outcome:'changed'};
  field.value=text;
  field.dispatchEvent(new Event('input',{bubbles:true}));
  return {outcome:'filled'};
 },dispose(){disposed=true;field?.removeEventListener('input',changed);}};
}
