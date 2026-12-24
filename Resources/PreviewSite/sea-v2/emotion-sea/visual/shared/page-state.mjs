import {node,button,style} from '../shell/dom.mjs';
const descriptions={normal:'',unread:'合成：尚未读到资料。',empty:'合成：已成功读到，没有资料。',waiting:'合成：正在等待资料，已有内容保留。',failed:'合成：读取失败，已有内容保留。',expired:'合成：资料已过期，已有内容保留。'};
export function mountPageState({host,content,id,state=new Map(),notify=()=>{}}){
 style(new URL('./page-state.css',import.meta.url));const controls=node('details',{class:'sea-v2-page-state-controls'},node('summary',{},'模拟资料状态')),select=node('select',{'aria-label':'模拟资料状态'}),status=node('div',{class:'sea-v2-page-state-status',role:'status',hidden:true}),message=node('span',{}),retry=button('重读',()=>{select.value='normal';apply();notify('合成资料已重新读到。');},{'data-page-retry':''}),wasHidden=content.hidden;
 for(const [value,label]of [['normal','已读到'],['unread','未读到'],['empty','已读空'],['waiting','等待中'],['failed','读取失败'],['expired','已过期']])select.append(node('option',{value},label));controls.append(select);status.append(message,retry);host.append(status);document.body.append(controls);select.value=state.get('visual-page-state:'+id)||'normal';
 function apply(){const value=select.value;state.set('visual-page-state:'+id,value);content.classList.toggle('sea-v2-page-state-hidden',['unread','empty'].includes(value));message.textContent=descriptions[value];status.hidden=value==='normal';retry.hidden=!['failed','expired'].includes(value);}
 select.addEventListener('change',apply);apply();return{dispose(){content.classList.remove('sea-v2-page-state-hidden');content.hidden=wasHidden;controls.remove();status.remove();}};
}
