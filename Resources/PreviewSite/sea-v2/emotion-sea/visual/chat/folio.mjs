import {el,button} from '../shared/dom.mjs';
import {toolState} from '../../../core/reading.mjs';
const labels={running:'运行中',succeeded:'成功',failed:'失败',cancelled:'已取消',unknown:'未知'};
export function createFolio(host) {
  const panel=el('aside',{class:'dj-thought-folio',hidden:true,'aria-label':'阅读笺'}),tabs=el('div',{class:'dj-folio-tabs'}),body=el('pre',{class:'dj-folio-body'}),tools=el('div',{class:'dj-folio-tools dj-folio-foot'});
  const close=button('×',()=>hide(),{class:'dj-folio-close','aria-label':'收起阅读笺'}),head=el('div',{class:'dj-folio-head'},tabs,close);
  panel.append(head,body,tools);host.append(panel);
  let selection=null,entries=[],selected=null,returnFocus=null;
  function hide(){
    const row=[...host.querySelectorAll('[data-message-key]')].find(n=>n.dataset.messageKey===selection);
    const focus=returnFocus?.isConnected?returnFocus:[...row?.querySelectorAll('.dj-mg-trigger')??[]].find(n=>n.dataset.part===returnFocus?.dataset.part);
    panel.hidden=true;selection=selected=null;focus?.focus({preventScroll:true});
  }
  function select(id) {
    selected=id;const entry=entries.find(p=>p.id===id);if(!entry)return;
    body.textContent=entry.kind==='tool'?`${entry.text} · ${labels[toolState(entry.status)]}\n\n${entry.detail??'没有更多明细 · 合成'}`:entry.text;
    tabs.querySelectorAll('button').forEach(b=>{b.classList.toggle('is-on',b.dataset.part===id);b.setAttribute('aria-selected',String(b.dataset.part===id));});
    tools.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.part===id)));
    tabs.querySelector('.dj-folio-count').textContent=`约 ${Array.from(entry.text).length} 字`;
  }
  function navigation(){
    tabs.replaceChildren(...entries.filter(p=>p.kind==='thinking').map(p=>button(p.label??'思索',()=>selected===p.id?hide():select(p.id),{class:'dj-folio-tab',role:'tab','data-part':p.id})),el('span',{class:'dj-folio-count'}));
    tools.replaceChildren(...entries.filter(p=>p.kind==='tool').map(p=>button(`${p.text} · ${labels[toolState(p.status)]}`,()=>select(p.id),{'data-part':p.id,'data-tool-state':toolState(p.status)})));
  }
  function show(key,parts,trigger,partId) {
    const requested=partId??parts.find(p=>p.kind==='thinking')?.id??parts[0]?.id;
    if(selection===key&&!panel.hidden&&selected===requested){hide();return;}
    selection=key;entries=parts.filter(p=>['thinking','tool'].includes(p.kind));returnFocus=trigger;
    navigation();
    panel.hidden=false;select(requested);
    const rect=trigger.getBoundingClientRect();panel.style.left=Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,rect.left-panel.offsetWidth-16))+'px';panel.style.top=Math.max(8,Math.min(innerHeight-panel.offsetHeight-8,rect.top))+'px';
  }
  let drag=null;
  head.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;drag={id:e.pointerId,x:e.clientX-panel.offsetLeft,y:e.clientY-panel.offsetTop};head.setPointerCapture(e.pointerId);});
  head.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;panel.style.left=Math.max(0,Math.min(innerWidth-panel.offsetWidth,e.clientX-drag.x))+'px';panel.style.top=Math.max(0,Math.min(innerHeight-panel.offsetHeight,e.clientY-drag.y))+'px';});
  head.addEventListener('lostpointercapture',()=>drag=null);
  const onKey=e=>{if(e.key==='Escape'&&!panel.hidden)hide();},onOutside=e=>{if(!panel.hidden&&!panel.contains(e.target)&&!e.target.closest('.dj-mg-trigger')){panel.hidden=true;selection=selected=null;}};
  document.addEventListener('keydown',onKey);document.addEventListener('pointerdown',onOutside);
  return {show,hide,panel,isShowing:key=>!panel.hidden&&selection===key,update(key,parts){if(!panel.hidden&&selection===key){entries=parts.filter(p=>['thinking','tool'].includes(p.kind));if(!entries.some(p=>p.id===selected)){hide();return;}navigation();select(selected);}},dispose(){document.removeEventListener('keydown',onKey);document.removeEventListener('pointerdown',onOutside);panel.remove();}};
}
