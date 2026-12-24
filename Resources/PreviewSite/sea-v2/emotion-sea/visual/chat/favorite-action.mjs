import {el,button} from '../shared/dom.mjs';
import {createFeatureResource} from '../shared/feature-resource.mjs';
import {icon} from './icons.mjs';

export function createMessageFavorites({features,notify}){
 const controls=new Set();const resource=createFeatureResource({scope:'favorites',port:features,onChange:()=>controls.forEach(paint=>paint())});
 void resource.load();
 function bind(row,{target,text,createdAt}){
  const existing=row.querySelector('.msg-icons'),bar=existing??el('div',{class:'sea-meta-row sea-favorite-action'}),control=button('',run,{class:'msg-ic act-favorite','aria-label':'收藏回复'});control.append(icon('star'));bar.append(control);if(!existing)row.querySelector('.message-content').append(bar);
  function current(){return resource.snapshot().value?.items?.find(item=>item.target?.chatId===target.chatId&&item.target?.entryId===target.entryId&&item.target?.turnId===target.turnId&&item.target?.candidateId===target.candidateId&&item.target?.versionId===target.versionId);}
  function ownsPending(){const pending=resource.snapshot().pending;return !!pending&&['chatId','entryId','turnId','side','candidateId','versionId'].every(key=>pending.target[key]===target[key]);}
  function paint(){const s=resource.snapshot(),saved=current(),checking=ownsPending(),label=checking?'核对收藏结果':saved?'取消收藏回复':'收藏回复';control.setAttribute('aria-pressed',String(!!saved));control.setAttribute('aria-label',label);control.disabled=checking?false:s.status!=='ready'||!!s.pending||(saved?s.capabilities.delete!==true:s.capabilities.save!==true);control.title=s.status==='unavailable'?'收藏接口尚未接入':s.status!=='ready'?'收藏尚未读到，请打开收藏页重新读取':label;}
  let working=false;
  async function run(){
   if(working||control.disabled)return;working=true;control.disabled=true;
   try{
    const saved=current(),result=ownsPending()?await resource.check():await resource.submit({kind:saved?'favorite-remove':'favorite-add',target:{...target,...(saved?{id:saved.id}:{})},payload:saved?{}:{text,createdAt}});
    notify(result.outcome==='confirmed'?resource.snapshot().status==='ready'?'收藏已更新。':'收藏已保存，列表未读回，请只重新读取。':result.outcome==='rejected'?'收藏操作失败，原消息保留。':'收藏结果待核对，请勿重复提交。');
   }finally{working=false;paint();}
  }
  controls.add(paint);paint();return ()=>{controls.delete(paint);if(existing)control.remove();else bar.remove();};
 }
 return {bind,resource,dispose(){resource.dispose();controls.clear();}};
}
