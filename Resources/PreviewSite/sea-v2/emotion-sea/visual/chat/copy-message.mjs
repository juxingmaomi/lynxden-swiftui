import {el,button} from '../shared/dom.mjs';

export function createMessageCopier({host,notify}){
 let dialog,disposed=false;
 async function copy(text){
  try{await navigator.clipboard.writeText(text);if(!disposed)notify('正文已复制。');}
  catch{
   if(disposed||dialog)return;
   const origin=document.activeElement,area=el('textarea',{class:'sea-copy-text',readonly:true,'aria-label':'待复制的正文'},text);
   dialog=el('dialog',{class:'sea-v2-dialog sea-copy-dialog','aria-label':'手动复制正文'},el('h2',{},'复制正文'),el('p',{},'浏览器未允许自动复制。文字已选中：电脑按 Ctrl+C，手机长按复制。'),area,button('全选正文',()=>{area.focus();area.select();}),button('关闭',()=>dialog.close()));
   const current=dialog;current.addEventListener('close',()=>{current.remove();dialog=null;if(origin?.isConnected)origin.focus({preventScroll:true});},{once:true});
   host.append(current);current.showModal();area.focus();area.select();
  }
 }
 return {copy,dispose(){disposed=true;dialog?.close();}};
}
