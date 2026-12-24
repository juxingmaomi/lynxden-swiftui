import {el,button} from '../../shared/controls.mjs';

// The existing local-ASR host owns the process. Opening the phone page never
// probes, starts or stops it; these controls only submit explicit user actions.
export function dictationControls(port,report){
 let state=null,busy=false,disposed=false,controller;
 const describe=()=>state?.starting?'本机听写正在启动。':state?.running?state.managed?'本机听写已启动。':'听写服务正在运行，由其他程序管理。':state?.installed?'本机听写已安装，尚未启动。':'本机听写尚未安装。';
 async function perform(action){
  if(busy||disposed)return;
  busy=true;controller=new AbortController();report(action==='start'?'正在启动本机听写…':action==='stop'?'正在停止本机听写…':'正在读取本机听写状态…');
  try{
   const result=await port.dictation(action,{signal:controller.signal});
   if(disposed)return;
   state=result;report(describe());
  }catch{if(!disposed)report(action==='read'?'本机听写状态未能读取。':'本机听写操作未能确认，请读取状态核对。');}
  finally{busy=false;if(!disposed)report();}
 }
 return {
  controls(settings,dirty){
   const canStart=!dirty&&settings.service==='local'&&settings.endpoint==='http://127.0.0.1:8080/v1/audio/transcriptions';
   return el('div',{class:'ca-actions'},
    button('读取本机听写状态',()=>void perform('read'),{disabled:busy}),
    button('启动本机听写',()=>void perform('start'),{disabled:busy||!canStart||state?.running===true}),
    button('停止本机听写',()=>void perform('stop'),{disabled:busy||!(state?.managed||state?.starting)}),
    el('p',{class:'ca-note','data-call-dictation':''},state?describe():'本机听写状态尚未读取。'));
  },
  dispose(){disposed=true;controller?.abort();}
 };
}
