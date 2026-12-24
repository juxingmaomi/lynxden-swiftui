import {el,button} from '../shared/dom.mjs';
import {bubbleBlocks} from './text.mjs';
import {replyBlocks} from './reply-blocks.mjs';
import {projectReplyParts} from './reply-parts.mjs';
import {createVoiceCard} from './voice-card.mjs';
import {createWaitingStatus} from './waiting.mjs';

// Only body deltas enter this view. Thinking and tool events stay separate.
export function createReplyView(scroll,{source,folio}={}){
 const own=el('article',{class:'row human sea-pending-user',hidden:true,'data-pending-user':''},el('div',{class:'message-content'}));
 const card=el('article',{class:'row ai sea-live-reply',hidden:true,'data-live-reply':'','data-message-key':'live-reply','aria-label':'进行中的回复'}),content=el('div',{class:'message-content split-reply'}),label=el('p',{class:'sea-live-status',role:'status'}),body=el('div',{'data-partial':'',class:'split-reply'}),wait=createWaitingStatus();
 content.append(wait.node,label,body);card.append(content);scroll.append(own,card);
 let text='',rendered=new Map();const expanded=new Map();
 function readingLocked(){
  if(scroll.querySelector('.fold[open]'))return true;
  if(document.querySelector('.dj-thought-folio:not([hidden])'))return true;
  if(getSelection?.()?.toString?.())return true;
  return false;
 }
 function update(fn){
  const follow=!readingLocked()&&scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<48;
  const foldScrolls=new Map([...body.querySelectorAll('.fold[open]')].map(f=>[f.dataset.part,f.querySelector('pre')?.scrollTop??0]));
  fn();
  for(const [partId,top] of foldScrolls){
   const pre=body.querySelector(`.fold[data-part="${partId}"][open] > pre`);
   if(pre&&top>0)pre.scrollTop=top;
  }
  if(follow)scroll.scrollTop=scroll.scrollHeight;
 }
 function paint(){
  const parts=projectReplyParts({text},{thinkingTags:source?.thinkingTags??['think']}),thoughts=parts.filter(p=>p.kind==='thinking'),desktop=document.documentElement.dataset.device==='desktop';
  const next=new Map();
  function put(key,signature,create){
   const old=rendered.get(key);let entry=old;
   if(!old||old.signature!==signature){old?.dispose?.();old?.node.remove();entry={signature,...create()};}
   const at=body.children[next.size];if(at!==entry.node)body.insertBefore(entry.node,at??null);next.set(key,entry);return entry.node;
  }
  if(desktop&&thoughts.length&&folio)put('folio',JSON.stringify(thoughts),()=>{const first=thoughts[0],trigger=button('',e=>folio.show('live-reply',thoughts,e.currentTarget,first.id),{class:'dj-mg-trigger','data-part':first.id,'aria-label':'思索阅读笺'});trigger.append(el('span',{class:'dj-mg-head-line'},el('i',{class:'dj-orb'}),'思索'),el('span',{class:'dj-mg-snippet'},first.text));return {node:el('div',{class:'dj-marginalia'},trigger)};});
  for(const part of parts){
   if(part.kind==='thinking'){
    if(desktop&&folio)continue;
    put(part.id,part.text,()=>{const fold=el('details',{class:'fold','data-sea-thought':'think','data-part':part.id},el('summary',{},el('span',{class:'sea-fold-ui'},el('i',{class:'sea-fold-accent'}),el('span',{class:'sea-fold-excerpt'},part.text))),el('pre',{},part.text));fold.open=expanded.get(part.id)??false;fold.addEventListener('toggle',()=>expanded.set(part.id,fold.open));return {node:fold};});
   }else if(part.kind==='voice')put(part.id,part.kind+part.text,()=>{const voice=createVoiceCard({text:part.text,transcriptOpen:expanded.get(part.id)??false,onTranscript:open=>expanded.set(part.id,open)});return {node:el('div',{class:'sea-voice-block','data-block':'voice'},voice.node),dispose:()=>voice.dispose()};});
   else if(part.kind==='music')put(part.id,part.kind+part.text,()=>({node:el('div',{class:'bubble','data-block':'music'},'♫ '+part.text)}));
   else{
    const blocks=replyBlocks(part.text).filter(block=>block.trim());
    blocks.forEach((block,i)=>{const node=put(part.id+'/'+i,block,()=>({node:bubbleBlocks(block)[0]})),sculpt=blocks.length===1?'single':i===0?'first':i===blocks.length-1?'last':'mid';if(node.dataset.seaSculpt!==sculpt)node.dataset.seaSculpt=sculpt;});
   }
  }
  for(const [key,entry]of rendered)if(!next.has(key)){entry.dispose?.();entry.node.remove();}rendered=next;
  folio?.update('live-reply',thoughts);
  if(parts.some(part=>part.text?.trim()))wait.setHidden(true);
 }
 function clearParts(){for(const entry of rendered.values())entry.dispose?.();rendered.clear();body.replaceChildren();}
 return {
  submitted(ticket){update(()=>{own.dataset.request=ticket.requestId;own.hidden=false;const content=own.firstElementChild;content.replaceChildren(...bubbleBlocks(ticket.text));for(const item of [...(ticket.images??[]),...(ticket.files??[])])content.append(el('span',{class:'sea-attachment-chip'},item.name??'附件'));card.hidden=false;label.textContent='';text='';wait.start();paint();});requestAnimationFrame(()=>scroll.scrollTop=scroll.scrollHeight);},
  persisted(){wait.setHidden(true);own.hidden=true;card.hidden=true;},
  start(){update(()=>{card.hidden=false;label.textContent='';text='';wait.start();paint();});requestAnimationFrame(()=>{if(!readingLocked()&&scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<120)scroll.scrollTop=scroll.scrollHeight;});},
  phase(phase,phaseLabel){if(!card.hidden&&!text.trim())wait.setPhase(phase,phaseLabel);},
  append(delta){update(()=>{text+=delta;paint();});},
  status(text){label.textContent=text;wait.setHidden(true);},
  clear(){wait.setHidden(true);own.hidden=true;card.hidden=true;text='';clearParts();if(folio?.isShowing('live-reply'))folio.hide();},
  dispose(){wait.dispose();clearParts();if(folio?.isShowing('live-reply'))folio.hide();own.remove();card.remove();}
 };
}
