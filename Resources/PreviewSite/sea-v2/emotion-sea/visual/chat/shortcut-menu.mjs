import {el,button} from '../shared/dom.mjs';
import {loadStyle} from '../shared/controls.mjs';

export function mountShortcutMenu({trigger,navigate,notify=()=>{},fetcher=fetch,entries=[],onOpenWork=null}){
 loadStyle(new URL('./shortcuts.css',import.meta.url));
 const events=new AbortController();let menu,permission,disposed=false;
 trigger.setAttribute('aria-label','猞猁快捷菜单');trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');
 function close(focus=false){permission?.abort();menu?.remove();menu=null;trigger.setAttribute('aria-expanded','false');if(focus)trigger.focus({preventScroll:true});}
 function place(){if(!menu)return;const box=trigger.getBoundingClientRect();menu.style.top=Math.min(innerHeight-menu.offsetHeight-8,box.bottom+8)+'px';menu.style.right=Math.max(8,innerWidth-box.right)+'px';}
 async function open(){
  if(menu){close();return;}menu=el('div',{class:'sea-lynx-menu',role:'menu','aria-label':'猞猁快捷菜单'});document.body.append(menu);trigger.setAttribute('aria-expanded','true');
  const openWork=()=>{
   close();
   if(onOpenWork){void onOpenWork();return;}
   void navigate('work');
  };
  const work=button('工作窗',openWork,{role:'menuitem',disabled:true,title:'正在核对工作窗权限'});
  menu.append(work,...[['提示词','prompt'],['移出旧上下文','cleanup'],...entries].map(([label,id])=>button(label,()=>{close();void navigate(id);},{role:'menuitem'})));place();menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  const current=menu;permission=new AbortController();
  try{const response=await fetcher('/api/sea/work/read',{credentials:'same-origin',cache:'no-store',redirect:'error',signal:permission.signal});if(disposed||current!==menu)return;work.disabled=!response.ok;work.title=response.ok?'切换到工作窗':response.status===403?'工作窗当前未开放':response.status===401?'登录已过期':'工作窗暂时无法读取';if(!response.ok){work.textContent=response.status===403?'工作窗 · 未开放':'工作窗 · 暂不可用';work.setAttribute('aria-label','工作窗，'+work.title);}}
  catch(error){if(!permission.signal.aborted&&current===menu)work.title='工作窗暂时无法读取';}
 }
 trigger.addEventListener('click',open,{signal:events.signal});
 document.addEventListener('pointerdown',e=>{if(menu&&!menu.contains(e.target)&&!trigger.contains(e.target))close();},{signal:events.signal});
 document.addEventListener('keydown',e=>{if(!menu)return;if(e.key==='Escape'){e.preventDefault();close(true);return;}if(!menu.contains(e.target)||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;const options=[...menu.querySelectorAll('button:not(:disabled)')],i=options.indexOf(document.activeElement);e.preventDefault();options[e.key==='Home'?0:e.key==='End'?options.length-1:(i+(e.key==='ArrowUp'?-1:1)+options.length)%options.length]?.focus();},{signal:events.signal});
 window.addEventListener('resize',place,{signal:events.signal});
 return {open,close,dispose(){disposed=true;events.abort();close();}};
}
