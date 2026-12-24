import {el} from '../shared/dom.mjs';
import {loadStyle} from '../shared/controls.mjs';

const PHASE_LABELS={
  recall:'正在读取记忆',
  memory:'正在读取记忆',
  context:'正在整理上下文',
  prompt:'正在整理上下文',
  model:'正在等待模型响应',
  waiting:'正在等待模型响应',
  waiting_model:'正在等待模型响应',
  thinking:'小克正在思索',
  tool:'正在调用工具',
};

export function resolveWaitLabel(phase='',label=''){
  const clean=String(label||'').trim();
  if(clean)return clean;
  return PHASE_LABELS[String(phase||'').trim()]||'正在等待模型响应';
}

// Original preview's ten amber footprints, with the same 3.4s walking rhythm.
export function waitingTrail(){
  loadStyle(new URL('./experience.css',import.meta.url));
  return el('div',{class:'sea-wait-trail',role:'status','aria-label':'小克正在回复'},...Array.from({length:10},(_,i)=>el('i',{'aria-hidden':'true',style:`--paw-i:${i};--paw-y:${i%2?4:-4}px;--paw-rot:${i%2?100:80}deg`})));
}

export function createWaitingStatus({delaySeconds=20}={}){
  loadStyle(new URL('./experience.css',import.meta.url));
  const trail=waitingTrail();
  const dot=el('i',{class:'sea-wait-dot','aria-hidden':'true'});
  const stageNode=el('span',{class:'sea-wait-stage'},'正在等待模型响应');
  const sep=el('span',{class:'sea-wait-sep','aria-hidden':'true'},'·');
  const secNode=el('span',{class:'sea-wait-sec'},'已等待 0 秒');
  const pill=el('div',{class:'sea-wait-pill',role:'status',hidden:true},dot,stageNode,sep,secNode);
  const node=el('div',{class:'sea-wait-wrap'},trail,pill);
  let startedAt=0,timer=0,explicitPhase=false,currentLabel='正在等待模型响应',active=false;

  function render(){
    if(!active)return;
    const secs=Math.max(0,Math.floor((Date.now()-startedAt)/1000));
    stageNode.textContent=currentLabel;
    secNode.textContent=`已等待 ${secs} 秒`;
    const showTime=secs>=1;
    sep.hidden=!showTime;
    secNode.hidden=!showTime;
    pill.hidden=!(explicitPhase||secs>=delaySeconds);
  }
  function start({phase='',label='',elapsedSeconds=0,immediate=false}={}){
    stop();
    active=true;
    explicitPhase=Boolean(immediate||phase||label);
    currentLabel=resolveWaitLabel(phase,label);
    startedAt=Date.now()-Math.max(0,elapsedSeconds)*1000;
    node.hidden=false;
    render();
    timer=setInterval(render,1000);
  }
  function setPhase(phase,label){
    if(!active)start({phase,label,immediate:true});
    else{
      explicitPhase=true;
      currentLabel=resolveWaitLabel(phase,label);
      render();
    }
  }
  function stop(){
    active=false;
    clearInterval(timer);timer=0;
    pill.hidden=true;
  }
  function setHidden(hidden){
    node.hidden=Boolean(hidden);
    if(hidden)stop();
  }
  return {node,trail,pill,start,setPhase,stop,setHidden,dispose(){stop();node.remove();}};
}
