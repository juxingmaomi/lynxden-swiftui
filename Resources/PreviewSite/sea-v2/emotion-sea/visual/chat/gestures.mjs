export function bindMessageGestures(list,device){
 const abort=new AbortController(),skip='button,summary,textarea,input,select,a,details,.message-info,.sea-inline-editor,.voice-card,.theater-episode';let point=null,timer=null,held=false;
 const clear=()=>{clearTimeout(timer);timer=point=null;};
 function reveal(row){if(row&&!row.isConnected)return;for(const other of list.querySelectorAll('.row')){const on=other===row;other.dataset.seaActive=on?'1':'0';other.classList.toggle('is-sea-active',on);}}
 list.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&!e.isPrimary){clear();return;}if(point&&point.id!==e.pointerId){clear();return;}if(e.button!==0||e.target.closest(skip))return;const row=e.target.closest('.row');if(!row||!e.target.closest('.bubble,.sea-meta-row,.message-photos'))return;held=false;point={id:e.pointerId,x:e.clientX,y:e.clientY,row};timer=setTimeout(()=>{held=true;reveal(row);},480);},{signal:abort.signal});
 document.addEventListener('pointerdown',e=>{if(point&&point.id!==e.pointerId)clear();},{capture:true,signal:abort.signal});
 list.addEventListener('pointermove',e=>{if(point&&(point.id!==e.pointerId||Math.hypot(e.clientX-point.x,e.clientY-point.y)>9))clear();},{signal:abort.signal});
 for(const name of ['pointerup','pointercancel','pointerleave'])list.addEventListener(name,clear,{signal:abort.signal});
 list.addEventListener('click',e=>{if(device!=='phone'||e.target.closest(skip)||getSelection()?.toString())return;if(held){held=false;return;}const row=e.target.closest('.row');if(!row){reveal(null);return;}if(e.target.closest('.bubble,.sea-meta-row,.message-photos')){const active=row.dataset.seaActive==='1';reveal(active?null:row);if(active){row.dataset.seaActive='0';row.classList.remove('is-sea-active');}}},{signal:abort.signal});
 list.addEventListener('contextmenu',e=>{if(e.target.closest(skip)||!e.target.closest('.bubble'))return;e.preventDefault();reveal(e.target.closest('.row'));},{signal:abort.signal});
 list.addEventListener('keydown',e=>{if(e.target.closest(skip)||!e.target.closest('.bubble'))return;if(e.key==='Enter'||e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey){e.preventDefault();reveal(e.target.closest('.row'));e.target.closest('.row').querySelector('.msg-icons button')?.focus();}},{signal:abort.signal});
 return ()=>{clear();abort.abort();};
}
