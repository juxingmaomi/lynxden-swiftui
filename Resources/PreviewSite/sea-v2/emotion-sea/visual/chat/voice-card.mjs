import {el,button} from '../shared/dom.mjs';
import {icon} from '../shared/icons.mjs';
import {textBlocks} from './text.mjs';
import {voiceTextTokens} from './reply-parts.mjs';
let activePlayback;
const active=job=>['queued','running'].includes(job?.status);
const clock=seconds=>Number.isFinite(seconds)&&seconds>=0?Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0'):'—:—';
function artwork(name){
  const svg=icon('more'),path=svg.firstChild;
  if(name==='play'){svg.setAttribute('fill','currentColor');svg.setAttribute('stroke','none');path.setAttribute('d','M8 5.5v13l11-6.5z');}
  else if(name==='pause'){svg.setAttribute('fill','currentColor');svg.setAttribute('stroke','none');path.setAttribute('d','M5 5h14v14H5z');}
  else if(name==='star'){svg.setAttribute('stroke-width','1.8');path.setAttribute('d','M12 3.6l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.5l-5.1 2.8L8 13.6 3.7 9.6l5.8-.7z');}
  else {svg.setAttribute('stroke-width','2');path.setAttribute('d',name==='text'?'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 13h6M9 17h4':'M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6');}
  return svg;
}

export function createVoiceCard({text,target,media,inline=true,notify=()=>{},transcriptOpen=false,onTranscript=()=>{}}){
  let job,busy=false,unknown=false,disposed=false,timer,audio,owned=false,favorite,favoriteUnknown=false,favoriteBusy=false,error='',playAfterGeneration=false,visible=Boolean(inline),visibilityCb=null;
  const card=el('div',{class:'voice-card sound-voice-bar','data-inline':String(Boolean(inline)),'data-message-id':target?.messageId??'','data-voice-key':target?target.messageId+'::speech:'+(target.speechIndex??'all'):'live',...(target?.speechIndex===undefined?{}:{'data-speech-index':String(target.speechIndex)})});
  card.hidden=!visible;
  const main=button('',()=>toggle(),{class:'voice-btn play','data-voice-action':'','aria-label':'生成小克语音'});
  const wave=el('span',{class:'voice-wave','aria-label':'播放进度',role:'progressbar','aria-valuemin':'0'},...[5,9,13,8,15,10,6,12,16,9,5,11,14,7,12,8,15,10,6,13,9,5,11,7].map((height,i)=>el('i',{style:`height:${height}px;animation-delay:${i%7*.09}s`})));
  const duration=el('span',{class:'voice-dur','data-voice-time':''},'—:—');
  const regen=button('',()=>active(job)?cancel():generate(true),{class:'voice-btn regen','data-voice-regenerate':'','aria-label':'重新生成语音'});regen.append(artwork('regen'));
  const star=button('',()=>toggleFavorite(),{class:'voice-btn fav','data-voice-favorite':'','aria-label':'收藏这条语音','aria-pressed':'false'});star.append(artwork('star'));
  const transcript=el('div',{class:'voice-transcript'+(transcriptOpen?' on':'')},el('span',{class:'voice-text'},...voiceTextTokens(text).flatMap(p=>p.kind==='tag'?[el('span',{class:'voice-tag'},p.text)]:textBlocks(p.text))));
  const toText=button('',()=>{transcriptOpen=!transcriptOpen;onTranscript(transcriptOpen);transcript.classList.toggle('on',transcriptOpen);paint();},{class:'voice-to-text','data-voice-transcript-toggle':'','aria-label':'转文字','aria-expanded':String(transcriptOpen)});toText.append(artwork('text'));
  const status=el('span',{class:'voice-status',role:'status',hidden:true});card.append(el('div',{class:'voice-row'},main,wave,duration,regen,star,toText),transcript,status);
  function setVisible(next){
    const flag=Boolean(inline||next);
    if(flag===visible)return;
    visible=flag;card.hidden=!visible;visibilityCb?.(visible);
  }
  let announcedPlaying=false;
  function announcePlaying(playing){if(announcedPlaying===playing)return;announcedPlaying=playing;document.dispatchEvent(new CustomEvent('sea-speech-state',{detail:{id:card,playing}}));}
  function paint(){
    if(disposed)return;
    const generating=active(job),playing=audio&&!audio.paused&&!audio.ended,paused=audio&&audio.paused&&!audio.ended,ready=Boolean(job&&media?.audioUrl?.(job));
    announcePlaying(Boolean(playing));card.classList.toggle('playing',Boolean(playing));card.classList.toggle('regenerating',generating||busy);
    main.disabled=!media||!target||busy;regen.disabled=!media||!target||unknown||busy;
    const label=unknown?'核对语音结果':generating?'取消语音生成':playing?'暂停小克语音':paused?'继续播放小克语音':ready?'播放小克语音':'生成小克语音';
    main.setAttribute('aria-label',label);main.title=error||label;main.setAttribute('aria-busy',String(busy||generating));main.replaceChildren(artwork(playing?'pause':'play'));
    regen.setAttribute('aria-label',generating?'取消生成语音':'重新生成语音');regen.title=regen.getAttribute('aria-label');
    star.disabled=!media||!target||busy||generating||favoriteBusy||(!ready&&!favorite);star.classList.toggle('on',!!favorite);star.setAttribute('aria-pressed',String(!!favorite));star.setAttribute('aria-label',favoriteUnknown?'核对语音收藏':favorite?'取消这段语音收藏':'收藏这条语音');star.title=favorite?'取消收藏':ready?'收藏':'先生成声音再收藏';
    toText.classList.toggle('on',transcriptOpen);toText.setAttribute('aria-expanded',String(transcriptOpen));toText.disabled=generating;
    const jobDur=Number.isFinite(job?.duration)?job.duration:(job?.parts||[]).reduce((sum,part)=>sum+(part.duration||0),0)||null;
    const seconds=Number.isFinite(audio?.duration)&&audio.duration>0?audio.duration:jobDur,current=audio?.currentTime??0;
    duration.textContent=clock(seconds);wave.setAttribute('aria-valuemax',String(seconds||0));wave.setAttribute('aria-valuenow',String(current));wave.setAttribute('aria-valuetext',clock(seconds));
    wave.style.setProperty('--voice-progress',String(seconds?Math.min(1,current/seconds):0));
    status.textContent=error||(unknown?'结果未确认，点击播放按钮核对。':generating?job.phase??'正在生成语音…':job?.silent?'这段语音是安静陪伴。':'');status.hidden=!status.textContent;
  }
  function stopPlayback(){announcePlaying(false);if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio=null;}if(activePlayback===stopPlayback)activePlayback=null;paint();}
  function accept(result){
    unknown=result.outcome!=='confirmed';if(result.job){job=result.job;owned=result.owned??owned;}
    if(unknown)error='';else if(job&&['failed','interrupted','cancelled','cleared'].includes(job.status))error=job.error??(job.status==='cancelled'?'已取消语音生成。':'语音没有完成，可手动重新生成。');
    if(job&&media?.audioUrl?.(job))setVisible(true);
    paint();if(!unknown&&active(job))schedule();
  }
  function schedule(){clearTimeout(timer);if(disposed||document.hidden||!active(job))return;timer=setTimeout(checkJob,500);}
  async function checkJob(){
    if(disposed||busy||document.hidden||!active(job))return;
    try{accept(await media.job(target,job.id));if(!disposed&&!unknown&&job?.status==='completed'&&playAfterGeneration){playAfterGeneration=false;await play();}}catch(failure){error=failure.message;unknown=true;paint();}
  }
  async function play(){
    const url=media.audioUrl(job);if(!url){error=job?.silent?'这段语音是安静陪伴。':'这段声音暂时不能播放，请核对声音记录。';paint();return;}
    activePlayback?.();activePlayback=stopPlayback;audio=new Audio();audio.preload='none';audio.src=url;
    for(const name of ['playing','pause','ended','timeupdate','loadedmetadata','durationchange'])audio.addEventListener(name,paint);
    audio.addEventListener('error',()=>{error='语音播放失败，请重试播放。';paint();});
    try{await audio.play();}catch{error='点击语音条继续播放。';paint();}
  }
  async function read(){const result=await media.read(target);accept(result);return result;}
  async function toggle(){
    if(disposed||busy||!media||!target)return;
    if(active(job)){await cancel();return;}
    if(audio&&!audio.ended&&!unknown){if(audio.paused){try{await audio.play();}catch{error='点击语音条继续播放。';}}else audio.pause();paint();return;}
    if(!unknown&&job?.status==='completed'&&media.audioUrl(job)){error='';await play();return;}
    busy=true;error='';paint();
    try{
      const result=await read();
      if(disposed||unknown||active(job))return;
      if(job?.status==='completed'){await play();return;}
      if(!result.state?.ready){notify('请在声音设置中开启语音并选择音色。');return;}
      playAfterGeneration=true;accept(await media.speak(target,{retry:!!job}));
      if(disposed){if(owned&&active(job))void media.cancel(target,job).catch(()=>{});return;}
      if(!unknown&&job?.status==='completed'){playAfterGeneration=false;await play();}
    }catch(failure){error=failure.message;}
    finally{busy=false;paint();schedule();}
  }
  async function generate(retry){
    if(disposed||busy||unknown||!media||!target)return;
    stopPlayback();busy=true;error='';paint();
    try{const result=await read();if(disposed||unknown||active(job))return;if(!result.state?.ready){notify('请在声音设置中开启语音并选择音色。');return;}playAfterGeneration=true;accept(await media.speak(target,{retry}));if(disposed&&owned&&active(job))void media.cancel(target,job).catch(()=>{});else if(!disposed&&!unknown&&job?.status==='completed'){playAfterGeneration=false;await play();}}
    catch(failure){error=failure.message;}finally{busy=false;paint();schedule();}
  }
  async function cancel(){
    if(disposed||busy||!active(job))return;
    clearTimeout(timer);playAfterGeneration=false;busy=true;error='';paint();
    try{accept(await media.cancel(target,job));}catch(failure){error=failure.message;unknown=true;}finally{busy=false;paint();}
  }
  const savedFor=items=>items.find(item=>item.jobId===job?.id||job?.favoriteSourceJobId&&item.jobId===job.favoriteSourceJobId);
  async function toggleFavorite(){
    if(disposed||favoriteBusy||(job?.status!=='completed'&&!favorite))return;
    favoriteBusy=true;error='';paint();
    try{
      favorite=savedFor(await media.favorites());
      if(favoriteUnknown){favoriteUnknown=false;return;}
      if(favorite)await media.unfavorite(favorite);else await media.favorite(job);
      favorite=savedFor(await media.favorites());
    }catch(failure){favoriteUnknown=!failure.status||failure.status>=500;error=favoriteUnknown?'收藏结果未确认，点击星星只核对结果。':failure.message;}
    finally{favoriteBusy=false;paint();}
  }
  if(media?.peek&&target){
    void media.peek(target).then(snap=>{
      if(disposed||!snap)return;
      if(snap.job&&!job)job=snap.job;
      if(snap.favorite&&!favorite)favorite=snap.favorite;
      if(!inline){
        const bodyMode=snap.state?.settings?.enabled&&snap.state?.settings?.readMode==='body';
        setVisible(Boolean(job&&media.audioUrl(job)||bodyMode));
      }
      paint();if(active(job))schedule();
    });
  }
  const onVisible=()=>{if(!document.hidden)schedule();};document.addEventListener('visibilitychange',onVisible);
  paint();
  return {node:card,onVisibility(cb){visibilityCb=cb;cb(visible);},dispose(){disposed=true;clearTimeout(timer);document.removeEventListener('visibilitychange',onVisible);stopPlayback();if(owned&&active(job))void media.cancel(target,job).catch(()=>{});}};
}
