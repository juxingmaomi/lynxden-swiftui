import {node,button,style} from '../../shell/dom.mjs';
export function mountDesktopMenu({host,navigate,state=new Map(),resetLayout,notify=()=>{},features}){
 style(new URL('./desktop.css',import.meta.url));const menu=node('div',{class:'dj-more-menu',role:'menu','aria-label':'更多工具与设置'}),controller=new AbortController(),views=state.get('visual-desktop-views')??{},opener=document.querySelector('.sea-v2-skybar [data-route=hub]');
 menu.append(node('div',{class:'sea-v2-more-cap'},'界面布局'));
 if(views.pure||Object.entries(views).some(([id,on])=>id!=='pure'&&!on)){const show=button('',()=>{resetLayout?.({showAll:true});show.hidden=true;},{class:'sea-v2-more-item',role:'menuitem','data-layout-reset':'show'});show.append(node('span',{},'显示全部界面'),node('span',{},'◎'));show.disabled=!resetLayout;menu.append(show);}
 const reset=button('',()=>resetLayout?.({showAll:false}),{class:'sea-v2-more-item',role:'menuitem','data-layout-reset':'reset'});reset.append(node('span',{},'恢复默认摆放'),node('span',{},'↺'));reset.disabled=!resetLayout;menu.append(reset,node('div',{class:'sea-v2-more-separator'}),node('div',{class:'sea-v2-more-cap'},'偏好与管理'));
 if(features&&location.pathname==='/sea-v2/emotion-sea/visual/app.html'){
  const work=button('',()=>window.open(document.documentElement.dataset.theme==='harbor'?'work-live.html?night':'work-live.html','_blank','noopener'),{class:'sea-v2-more-item',role:'menuitem','data-destination':'work'});
  work.append(node('span',{},'独立工作窗'));menu.append(work);
 }
 for(const [label,id]of [...(features?.supports?[['檐廊','engawa'],['夜航船','night-ferry'],['音乐','music'],['电话','call'],['存储','storage'],['备份','backup'],['恢复','restore'],['来源与许可','licenses']]:[]),['提示词','prompt'],['API / 聊天连接','connection'],['短期记忆','memory'],['请求记录','requests'],['手动剪切','cleanup'],['全部设置','settings']]){const unavailable=features&&!features.supports?.(id)&&!['prompt','connection','settings','cleanup','memory'].includes(id);const b=button('',()=>navigate(id),{class:'sea-v2-more-item',role:'menuitem','data-destination':id,'aria-label':label,disabled:unavailable?true:undefined,title:unavailable?'这项功能尚未接入。':label});b.append(node('span',{},label),node('span',{},'›'));menu.append(b);}
 host.append(menu);menu.querySelector('button:not(:disabled):not([hidden])')?.focus({preventScroll:true});
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!e.target.closest('nav'))navigate('chat');},{signal:controller.signal});
 menu.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;const buttons=[...menu.querySelectorAll('button:not(:disabled):not([hidden])')],current=buttons.indexOf(document.activeElement),index=e.key==='Home'?0:e.key==='End'?buttons.length-1:(current+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;e.preventDefault();buttons[index]?.focus({preventScroll:true});buttons[index]?.scrollIntoView({block:'nearest',inline:'nearest'});},{signal:controller.signal});
 return{dispose(){const restore=menu.contains(document.activeElement);controller.abort();menu.remove();if(restore&&opener?.isConnected)opener.focus({preventScroll:true});}};
}
