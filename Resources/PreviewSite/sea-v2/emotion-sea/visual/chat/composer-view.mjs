import {el,button} from '../shared/dom.mjs';
import {icon} from '../shared/icons.mjs';
import {loadStyle} from '../shared/controls.mjs';

const SYMBOLS=[
 {label:'、',open:'、'},
 {label:'‘’',open:'‘',close:'’'},
 {label:'“”',open:'“',close:'”'},
 {label:'……',open:'……'},
 {label:'（）',open:'（',close:'）'},
];

// One presentation for the synthetic preview and the injected generation port.
export function createComposerView({host,device,onSend,onDraft=()=>{},onAttach=()=>{},onVoice=()=>{},sendLabel='发送'}){
 loadStyle(new URL('./composer.css',import.meta.url));
 let currentDevice=device,composing=false,stopAction=null;
 const events=new AbortController(),composer=el('footer',{class:'sea-composer'}),tools=el('div',{class:'sea-composer-tools'});
 const status=el('section',{class:'sea-send-status',hidden:true,'aria-label':'发送与生成状态'}),message=el('p',{role:'status'}),actions=el('div',{class:'sea-send-actions'}),original=el('pre',{class:'sea-pending-original',hidden:true});
 status.append(message,original,actions);
 const field=el('textarea',{id:'input',rows:1,'aria-label':'给小克写点什么'});
 const voice=button('',onVoice,{class:'sea-voice-button','aria-label':'语音输入'});voice.append(icon('voice'));
 const form=el('form',{class:'input-box'},field,voice),attach=button('',onAttach,{class:'plus-btn','aria-label':'附件与更多'});attach.append(icon('attach'));
 const send=button('',()=>submit(),{class:'sea-send-button','aria-label':sendLabel});
 const symbols=el('div',{class:'composer-symbols',role:'group','aria-label':'快捷输入符号'});
 for(const sym of SYMBOLS){
  const b=button(sym.label,()=>{
   if(field.disabled||field.readOnly||composing)return;
   const start=field.selectionStart??field.value.length,end=field.selectionEnd??start,sel=field.value.slice(start,end);
   const rep=sym.open+(sym.close?sel+sym.close:''),caret=start+sym.open.length;
   field.focus({preventScroll:true});
   field.setRangeText(rep,start,end,'end');
   field.setSelectionRange(sym.close?caret:start+rep.length,sym.close?caret+sel.length:start+rep.length);
   field.dispatchEvent(new Event('input',{bubbles:true}));
  },{class:'composer-symbol','aria-label':`插入${sym.label}${sym.close?'，光标放在中间':''}`});
  b.addEventListener('pointerdown',e=>{if(e.button===0)e.preventDefault();},{signal:events.signal});
  b.addEventListener('mousedown',e=>{if(e.button===0)e.preventDefault();},{signal:events.signal});
  symbols.append(b);
 }
 const syncInputFocus=()=>{
  const active=document.activeElement;
  const open=currentDevice==='phone'&&(active===field||symbols.contains(active));
  composer.classList.toggle('is-input-open',open);
 };
 composer.append(status,tools,el('div',{class:'input-row'},attach,form,send),symbols);host.append(composer);
 function renderSendButton(){
  send.classList.toggle('is-stopping',!!stopAction);
  if(stopAction){
   send.setAttribute('aria-label',stopAction.label||'停止回复');
   send.title=stopAction.label||'停止回复';
   if(currentDevice==='phone')send.replaceChildren(icon('stop'));
   else send.replaceChildren(icon('stop'),el('span',{},stopAction.label||'停止'));
  }else{
   send.setAttribute('aria-label',sendLabel);
   send.title=currentDevice==='phone'?sendLabel:'Enter 发送 · Ctrl+Enter 换行';
   send.replaceChildren(currentDevice==='phone'?icon('send'):el('span',{},'寄出 ↵'));
  }
 }
 function setStop(fn,{disabled=false,label='停止'}={}){
  if(!fn&&!stopAction)return;
  send.toggleAttribute('data-generation-stop',!!fn);
  stopAction=typeof fn==='function'?{fn,label}:null;
  renderSendButton();
  if(stopAction)send.disabled=!!disabled;
 }
 function submit(){
  if(stopAction){if(!send.disabled)void stopAction.fn();return;}
  if(!composing&&!send.disabled)void onSend();
 }
 function resize(){field.style.height='auto';field.style.height=Math.min(field.scrollHeight,180)+'px';}
 function listen(target,type,fn){target?.addEventListener(type,fn,{signal:events.signal});}
 // Focusing the button collapses the mobile keyboard strip between down and up.
 for(const control of [send,attach,voice,symbols,actions])listen(control,'pointerdown',e=>{
  if(currentDevice==='phone'&&document.activeElement===field&&e.button===0)e.preventDefault();
 });
 listen(form,'submit',e=>{e.preventDefault();submit();});
 listen(field,'compositionstart',()=>composing=true);listen(field,'compositionend',()=>composing=false);
 listen(field,'input',()=>{resize();onDraft();});
 listen(field,'focus',syncInputFocus);
 listen(field,'blur',()=>queueMicrotask(syncInputFocus));
 listen(field,'keydown',e=>{
  if(e.key!=='Enter'||e.isComposing||composing||e.keyCode===229)return;
  if(currentDevice==='desktop'){
   if(e.ctrlKey||e.metaKey){
    e.preventDefault();
    const start=field.selectionStart??field.value.length,end=field.selectionEnd??start;
    field.setRangeText('\n',start,end,'end');
    field.dispatchEvent(new Event('input',{bubbles:true}));
    return;
   }
   if(!e.shiftKey&&!e.altKey){
    e.preventDefault();
    submit();
   }
  }
 });
 function viewport(){
  const v=visualViewport;if(!v)return;
  const root=document.documentElement,inset=Math.max(0,innerHeight-v.height-v.offsetTop);
  root.style.setProperty('--sv-viewport',v.height+v.offsetTop+'px');
  root.style.setProperty('--sv-keyboard-inset',inset+'px');
  root.dataset.keyboard=String(currentDevice==='phone'&&inset>80);
 }
 listen(visualViewport,'resize',viewport);listen(visualViewport,'scroll',viewport);
 const observer=new ResizeObserver(()=>{const scroll=host.querySelector('.sea-scroll'),locked=!!(scroll?.querySelector('.fold[open]')||document.querySelector('.dj-thought-folio:not([hidden])')),follow=scroll&&!locked&&scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<48;host.style.setProperty('--sv-compose-clearance',composer.offsetHeight+26+'px');if(follow)scroll.scrollTop=scroll.scrollHeight;});observer.observe(composer);
 function setDevice(next){currentDevice=next;renderSendButton();resize();viewport();syncInputFocus();}
 function paintTools({synthetic=false,attachments=[],onRemove=()=>{},onUsage=()=>{},onModel=()=>{},onThink=()=>{}}={}){
  tools.replaceChildren();
  if(currentDevice==='phone'){
   const pearl=button('',onUsage,{class:'sea-work-pearl','aria-label':synthetic?'查看用量与模型 · 合成':'查看用量与模型'});
   pearl.addEventListener('pointerdown',e=>{if(document.activeElement===field&&e.button===0)e.preventDefault();});
   pearl.append(el('span',{class:'sea-filament-view','aria-hidden':'true'},...['context','five','seven','cache'].map((kind,i)=>el('i',{class:'sea-fil-seg sea-kind-'+kind},el('b',{class:'sea-fil-fill',style:`width:${synthetic?[11,38,24,0][i]:0}%`},el('span',{class:'sea-fil-sheen'}))))));tools.append(pearl);
  }else tools.append(button(synthetic?'订阅 · 默认模型':'连接与模型待接入',onModel,{class:'sea-model-label','aria-label':synthetic?'查看模拟模型':'查看模型'}),button('think · 不可用',onThink,{class:'sea-model-label','aria-label':synthetic?'模拟推理设置':'推理设置'}));
  for(const attachment of attachments)tools.append(el('span',{class:'sea-attachment-chip'},attachment.name,button('×',()=>onRemove(attachment),{'aria-label':'移除'+attachment.name})));
 }
 setDevice(device);
 return {composer,tools,symbols,status,message,actions,original,field,send,attach,form,resize,paintTools,setDevice,setStop,
  dispose(){events.abort();observer.disconnect();composer.remove();host.style.removeProperty('--sv-compose-clearance');document.documentElement.style.removeProperty('--sv-viewport');document.documentElement.style.removeProperty('--sv-keyboard-inset');delete document.documentElement.dataset.keyboard;}
 };
}
