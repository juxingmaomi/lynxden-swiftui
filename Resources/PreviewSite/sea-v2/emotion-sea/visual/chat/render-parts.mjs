import {el,button} from '../shared/dom.mjs';
import {toolState} from '../../../core/reading.mjs';
import {bubbleBlocks,textBlocks} from './text.mjs';
import {projectReplyParts} from './reply-parts.mjs';
import {createVoiceCard} from './voice-card.mjs';
import {loadStyle} from '../shared/controls.mjs';
const labels={running:'运行中',succeeded:'成功',failed:'失败',cancelled:'已取消',unknown:'未知'};

export function renderMessageParts({row,content,side='assistant',version,nativeThinking,key,device,source,folio,expanded,notify}){
 loadStyle(new URL('./experience.css',import.meta.url));
  const parts=side==='user'?[{id:'user',kind:'text',text:version.text}]:projectReplyParts(version,{thinkingTags:source.thinkingTags??['think'],nativeThinking:nativeThinking??version.nativeThinking??[]});
  row._parts=parts;const mediaCards=[];
  function voice(part,{inline=true}={}){
    const partKey=JSON.stringify([key,part.id]);
    const card=createVoiceCard({text:part.text,inline,target:source.messageMedia?{messageId:version.id,...(part.speechIndex===undefined?{}:{speechIndex:part.speechIndex})}:null,media:source.messageMedia,notify,transcriptOpen:expanded.get(partKey)??false,onTranscript:open=>expanded.set(partKey,open)});
    mediaCards.push(card);const wrap=el('div',{class:'sea-voice-block','data-block':'voice'},card.node);
    if(!inline){wrap.hidden=true;card.onVisibility?.(shown=>{wrap.hidden=!shown;});}
    content.append(wrap);
  }
  const thoughts=parts.filter(p=>['thinking','tool'].includes(p.kind));
  if(device==='desktop'&&side==='assistant') {
    const marginalia=el('div',{class:'dj-marginalia'+(thoughts.length?'':' is-empty')});
    const thinking=thoughts.filter(p=>p.kind==='thinking');
    for(const item of thinking){
      const title=item.label??(item.id==='native'?'深思':'思索');
      const trigger=button('',e=>folio.show(key,thoughts,e.currentTarget,item.id),{class:'dj-mg-trigger','data-part':item.id,'aria-label':title});
      trigger.append(el('span',{class:'dj-mg-head-line'},el('i',{class:'dj-orb','aria-hidden':'true'}),title),el('span',{class:'dj-mg-snippet'},item.text));
      marginalia.append(trigger);
    }
    const tools=thoughts.filter(p=>p.kind==='tool');
    if(tools.length)marginalia.append(el('div',{class:'dj-mg-tools'},...tools.map(p=>{
      const state=toolState(p.status),marker={running:'paw',succeeded:'check',failed:'failed',cancelled:'cancelled',unknown:'unknown'}[state];
      const tool=button('',e=>folio.show(key,thoughts,e.currentTarget,p.id),{class:'dj-mg-tool-btn','data-part':p.id,'data-tool-state':state});
      tool.append(el('i',{class:'dj-mg-ico is-'+marker,'aria-hidden':'true'},({failed:'×',cancelled:'−',unknown:'?'})[state]??''),el('span',{},`${p.text} · ${labels[state]}`));return tool;
    })));
    if(!thoughts.length)marginalia.append(el('span',{class:'dj-marginalia-stamp'},'小克'));
    content.append(marginalia);
    requestAnimationFrame(()=>{if(row.isConnected){const height=Math.ceil(marginalia.offsetHeight);content.style.minHeight=height>20?height+6+'px':'';}});
  }
  for(const p of parts) {
    if(['thinking','tool'].includes(p.kind)) {
      if(device==='desktop')continue;
      const partKey=JSON.stringify([key,p.id]),label=p.kind==='tool'?`${p.text} · ${labels[toolState(p.status)]}`:p.label??'思索';
      const nativeTag=p.id==='native';
      const excerptText=p.kind==='tool'?label:nativeTag?`深思 · ${p.text}`:p.text;
      const details=el('details',{class:'fold','data-part':p.id,'data-sea-thought':nativeTag?'thinking':'think',...(p.kind==='tool'?{'data-tool-state':toolState(p.status)}:{})}),summary=el('summary',{},el('span',{class:'sea-fold-ui'},el('i',{class:'sea-fold-accent'}),el('span',{class:'sea-fold-excerpt'},excerptText)));
      details.open=expanded.get(partKey)??false;details.append(summary,el('pre',{},p.kind==='tool'?`${label}\n${p.detail??'没有更多明细 · 合成'}`:p.text));details.addEventListener('toggle',()=>expanded.set(partKey,details.open));content.append(details);continue;
    }
    if(p.kind==='theater') {
      const detail=el('details',{class:'theater-episode','data-read':'false'},el('summary',{},p.label??'小剧场 · 合成'),el('div',{class:'theater-body'},el('div',{class:'chat-md'},...textBlocks(p.text))),source.readOnly?el('footer',{class:'theater-actions'},button('打开小剧场',()=>source.openTheater?source.openTheater():notify('小剧场页面尚未接入。'))):el('footer',{class:'theater-actions'},button('重新生成',()=>notify('小剧场重新生成 · 模拟，未请求模型')),button('删除这篇',()=>notify('删除仅展示模拟，未执行')),button('标为已读',e=>{detail.dataset.read='true';e.currentTarget.setAttribute('aria-pressed','true');})));content.append(el('div',{class:'theater-host'},detail));continue;
    }
    if(p.kind==='voice') {
      voice(p);continue;
    }
    if(p.kind==='music'){
      content.append(el('div',{class:'bubble','data-block':'music'},button('♫ '+p.text,()=>source.openMusic?source.openMusic(p.text):notify('音乐播放尚未接入。'),{class:'sound-music-card','aria-label':'听歌 '+p.text})));continue;
    }
    if(side==='user'){
      content.append(el('div',{class:'bubble','data-block':'speech','data-sea-sculpt':'single'},el('div',{class:'chat-md'},...textBlocks(p.text))));continue;
    }
    content.append(...bubbleBlocks(p.text,p.kind==='action'?'action':p.kind==='aside'?'aside':'speech'));
  }
  if(side==='assistant'&&source.messageMedia&&!parts.some(p=>p.kind==='voice')&&parts.some(p=>p.kind==='text'&&p.text.trim()))voice({id:'whole-voice',text:parts.filter(p=>p.kind==='text').map(p=>p.text).join('\n')},{inline:false});
 return {parts,dispose(){mediaCards.forEach(card=>card.dispose());}};
}
