// Page gestures belong to this document; embedded work windows keep their own input.
export function protectPage({device}){
 const controller=new AbortController(),root=document.documentElement,signal=controller.signal;
 root.dataset.focusModality='pointer';
 document.addEventListener('pointerdown',()=>{root.dataset.focusModality='pointer';},{signal,passive:true});
 document.addEventListener('keydown',event=>{if(event.key==='Tab')root.dataset.focusModality='keyboard';},{signal});
 if(device==='phone'){
  const prevent=event=>{if(event.cancelable)event.preventDefault();};
  document.addEventListener('gesturestart',prevent,{signal,passive:false});
  document.addEventListener('gesturechange',prevent,{signal,passive:false});
  document.addEventListener('touchmove',event=>{if(event.touches.length>1)prevent(event);},{signal,passive:false});
  document.addEventListener('dblclick',event=>{if(!event.target.closest('input,textarea,select,[contenteditable]'))prevent(event);},{signal,passive:false});
  let last;
  document.addEventListener('touchend',event=>{
   if(event.touches.length||event.changedTouches.length!==1||event.target.closest('button,a,input,textarea,select,[contenteditable],iframe')){last=null;return;}
   const point=event.changedTouches[0],now=performance.now();
   if(last&&now-last.at<300&&Math.hypot(point.clientX-last.x,point.clientY-last.y)<24)prevent(event);
   last={at:now,x:point.clientX,y:point.clientY};
  },{signal,passive:false});
 }
 return {dispose(){controller.abort();delete root.dataset.focusModality;}};
}
