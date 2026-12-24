// P edge-back behavior, implemented against this new UI's owner identity.
// Transient previews clone only new V nodes; never P DOM or a screenshot.
export function bindVisualEdgeBack({host,getOwner,getPreview,onBack}) {
  const controller=new AbortController();let touch=null,gesture=null,timer=null;
  const root=document.documentElement,skip='button,input,textarea,select,summary,[contenteditable],[role=slider],canvas,video,audio,iframe,[data-no-edge]';
  function strip(node){node.inert=true;node.setAttribute('aria-hidden','true');for(const n of [node,...node.querySelectorAll('[id]')])n.removeAttribute('id');node.querySelectorAll('dialog').forEach(d=>d.remove());return node;}
  function valid(owner){const current=getOwner();return current?.id===owner.id&&current?.serial===owner.serial&&current?.element===owner.element;}
  function clean(){clearTimeout(timer);if(gesture){gesture.preview?.remove();gesture.exit?.remove();gesture.owner.element.style.removeProperty('transform');gesture.owner.element.classList.remove('sea-edge-moving');}gesture=null;touch=null;delete root.dataset.dragging;}
  function cancel(){if(!gesture){touch=null;return;}const current=gesture;current.owner.element.classList.add('sea-edge-returning');current.owner.element.style.transform='translate3d(0,0,0)';current.preview?.classList.add('sea-edge-returning');if(current.preview)current.preview.style.transform=`translate3d(${-current.dir*innerWidth*.28}px,0,0)`;timer=setTimeout(()=>{current.owner.element.classList.remove('sea-edge-returning');if(gesture===current)clean();},200);touch=null;}
  function sideways(target,layer){for(let n=target;n&&n!==layer;n=n.parentElement)if(n.scrollWidth>n.clientWidth+2&&/auto|scroll/.test(getComputedStyle(n).overflowX))return true;return false;}
  host.addEventListener('pointerdown',e=>{
    if(touch||gesture){cancel();return;}
    if(e.button!==0||e.isPrimary===false||e.target.closest(skip)||root.dataset.keyboard==='true'||document.querySelector('dialog:modal')||getSelection()?.toString())return;
    const owner=getOwner();if(!owner?.canBack)return;
    const x=e.clientX,w=innerWidth;touch={id:e.pointerId,x,y:e.clientY,owner,target:e.target,left:x<=24,right:x>=w-24,samples:[[x,performance.now()]]};
  },{signal:controller.signal});
  host.addEventListener('pointermove',e=>{
    if(!touch)return;if(e.pointerId!==touch.id||!valid(touch.owner)){cancel();return;}
    const raw=e.clientX-touch.x,dy=Math.abs(e.clientY-touch.y),dir=touch.right&&raw<0?-1:1,dx=raw*dir;
    touch.samples.push([e.clientX,performance.now()]);if(touch.samples.length>6)touch.samples.shift();
    if(!gesture){if(dx< -6||dy>10&&dy>Math.abs(raw)){cancel();return;}if(dx<(touch.left||touch.right?6:12)||dx<dy*1.25)return;if(sideways(touch.target,touch.owner.element)){cancel();return;}
      const preview=getPreview?.();if(preview){strip(preview);preview.classList.add('sea-edge-underlay');host.prepend(preview);}
      gesture={owner:touch.owner,dir,preview,dx:0};gesture.owner.element.classList.add('sea-edge-moving');root.dataset.dragging='true';try{host.setPointerCapture(e.pointerId);}catch{}
    }
    if(e.cancelable)e.preventDefault();gesture.dx=Math.max(0,Math.min(innerWidth,dx));gesture.owner.element.style.transform=`translate3d(${dir*gesture.dx}px,0,0)`;
    if(gesture.preview){gesture.preview.style.transform=`translate3d(${dir*(-innerWidth*.28+gesture.dx*.28)}px,0,0)`;gesture.preview.style.opacity=String(.65+.35*gesture.dx/innerWidth);}
  },{signal:controller.signal});
  host.addEventListener('pointerup',async e=>{
    if(!touch||touch.id!==e.pointerId)return;if(!gesture){touch=null;return;}const current=gesture,samples=touch.samples,first=samples[0],last=samples.at(-1),speed=last[1]-first[1]<8?0:(last[0]-first[0])*current.dir/(last[1]-first[1]),go=speed>.32||current.dx>Math.min(innerWidth*.33,104)&&speed>-.12;touch=null;
    if(!go||!valid(current.owner)){cancel();return;}
    const exit=strip(current.owner.element.cloneNode(true));exit.classList.add('sea-edge-exit');exit.classList.remove('sea-edge-moving');exit.style.transform=`translate3d(${current.dir*current.dx}px,0,0)`;host.append(exit);current.exit=exit;
    try{const accepted=await onBack();if(!accepted){exit.remove();current.exit=null;cancel();return;}current.preview?.remove();current.preview=null;exit.getBoundingClientRect();exit.style.transform=`translate3d(${current.dir*innerWidth}px,0,0)`;timer=setTimeout(()=>{if(gesture===current)clean();else exit.remove();},460);}catch{exit.remove();cancel();}
  },{signal:controller.signal});
  for(const event of ['pointercancel','lostpointercapture'])host.addEventListener(event,e=>{if(touch?.id===e.pointerId)cancel();},{signal:controller.signal});
  return {cancel,dispose(){controller.abort();clean();}};
}
