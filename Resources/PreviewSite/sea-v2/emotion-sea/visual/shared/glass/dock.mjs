import {getGlassEngine,stepSpring,SPRINGS,lerp} from './official/engine.mjs';

// Native-DOM adapter; the official shader and spring implementation stay unchanged.
// The caller owns its buttons, selected route and background. No transport or storage.
export function enhanceGlassDock({dock,image,scene=document.documentElement,selected=0,night=false,signal,forceFallback=false,includeBase=false,drawMarkers=false,refractIcons=false,backdropPainter,getTint,reducedMotion=false}={}) {
 const metrics={views:0,frames:0,paints:0,drawn:0,listeners:0,observers:0,disposed:false,engineReady:false,fallback:null};
 const empty={metrics,ready:Promise.resolve(false),select(){},resize(){},setNight(){},setEnabled(){},setNoBlur(){},setReducedMotion(){},dispose(){metrics.disposed=true;if(metrics.fallback!=='aborted'&&dock)delete dock.dataset.seaGlass;}};
 if(signal?.aborted){metrics.fallback='aborted';return empty;}
 dock.dataset.seaGlass='';
 const reducedTransparency=matchMedia('(prefers-reduced-transparency: reduce)'),noGlass=forceFallback||reducedTransparency.matches;
 if(noGlass){metrics.fallback='transparency';dock.dataset.glassMode='opaque';return empty;}
 let engine=null,disposed=false,ready=false,enabled=true,noBlur=false,attached=false,box=null,sceneBox=null,index=0;
 const buttons=[...dock.querySelectorAll('button')],canvases=[],views=[],removers=[];
 const resolve=next=>typeof next==='string'?buttons.findIndex(b=>b.dataset.route===next):Number(next);index=Math.max(0,resolve(selected));
 const x={x:0,v:0},w={x:0,v:0},press={x:0,v:0};let targetX=0,targetW=0,moving=false;
 dock.dataset.glassMode='light';
 const listen=(target,type,handler,options)=>{target.addEventListener(type,handler,options);metrics.listeners++;removers.push(()=>{target.removeEventListener(type,handler,options);metrics.listeners--;});};
 function measure(initial=false){box=dock.getBoundingClientRect();sceneBox=scene.getBoundingClientRect();const b=buttons[index]?.getBoundingClientRect();if(!b)return;targetX=b.left-box.left+b.width/2;targetW=b.width;if(initial||reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches){x.x=targetX;x.v=0;w.x=targetW;w.v=0;}for(const view of views)view.dirty=true;if(attached)engine.wake();}
 function paintBackdrop(ctx,padX,padTop){
  metrics.paints++;if(backdropPainter){backdropPainter(ctx,{dock,scene,image,box,sceneBox,padX,padTop,night});return;}const s=Math.max(sceneBox.width/image.naturalWidth,sceneBox.height/image.naturalHeight),iw=image.naturalWidth*s,ih=image.naturalHeight*s;
  ctx.save();ctx.translate(padX+sceneBox.left-box.left,padTop+sceneBox.top-box.top);ctx.drawImage(image,(sceneBox.width-iw)/2,(sceneBox.height-ih)/2,iw,ih);
  // The scene's own synthetic markers are also painted into the optical backdrop.
  if(drawMarkers){ctx.strokeStyle=night?'#cdeefc66':'#1c747266';ctx.lineWidth=1;for(let k=1;k<7;k++){ctx.beginPath();ctx.moveTo(0,k*sceneBox.height/7);ctx.lineTo(sceneBox.width,k*sceneBox.height/7);ctx.stroke();}}
  ctx.restore();
 }
 function paintIcons(ctx,padX,padTop){ctx.save();ctx.translate(padX,padTop);ctx.strokeStyle=night?'#efffff':'#273c43';ctx.lineWidth=1.6;ctx.lineCap='round';ctx.lineJoin='round';for(const button of buttons){const r=button.getBoundingClientRect(),svg=button.querySelector('svg');if(!svg)continue;ctx.save();ctx.translate(r.left-box.left+r.width/2-12,r.top-box.top+r.height/2-12);for(const path of svg.querySelectorAll('path'))ctx.stroke(new Path2D(path.getAttribute('d')));ctx.restore();}ctx.restore();}
 function tint(){const css=getTint?.(buttons[index],night,index)||getComputedStyle(buttons[index]).getPropertyValue('--dock-highlight').trim();if(css)return engine.resolveColor(css).slice(0,3);const value=(night?['#1d5174','#254b60','#563b14','#254b60','#254b60']:['#cde6f5','#e6f2f7','#f7e6c4','#e6f2f7','#e6f2f7'])[index];return engine.resolveColor(value).slice(0,3);}
 function makeView(kind){const canvas=document.createElement('canvas');canvas.className=`sea-glass-canvas sea-glass-${kind}`;canvas.setAttribute('aria-hidden','true');dock.prepend(canvas);canvases.push(canvas);const ctx=canvas.getContext('2d'),lens=kind==='selection';
  const view={canvas,ctx,dirty:true,visible:true,button:false,choices:false,
   step(dt,still){metrics.frames++;if(!lens)return false;const before=moving;if(still||reducedMotion){x.x=targetX;x.v=0;w.x=targetW;w.v=0;press.x=0;press.v=0;moving=false;return false;}const a=stepSpring(x,targetX,SPRINGS.slide,dt),b=stepSpring(w,targetW,SPRINGS.slide,dt),c=stepSpring(press,a||b?1:0,SPRINGS.press,dt);moving=a||b||c;if(before&&!moving)engine.light(view,{brief:true});return moving;},
   lens(){if(!box||!ready||disposed||!attached)return null;const padX=16,padTop=28,padBottom=70,tall=lens?53:65,unit=tall/120,pc=Math.max(0,Math.min(1,press.x)),hx=lens?w.x/2*(1+.12*pc):box.width/2,hy=tall/2*(lens?1+.35*pc:1),cx=padX+(lens?x.x:box.width/2),cy=padTop+box.height/2;const paint=refractIcons&&lens?(back,front)=>{paintBackdrop(back,padX,padTop);paintIcons(front,padX,padTop);}:back=>paintBackdrop(back,padX,padTop);
    return {left:-padX,top:-padTop,width:box.width+padX*2,height:box.height+padTop+padBottom,unit,cx,cy,hx,hy,radius:999,bodyX:0,bevel:lens?lerp(33.6,55.8,pc):46,shadow:lens?.12:.07,shadowSoftness:30,shadowOffset:18,strength:lens?Math.max(.45,pc):.8,color:lens?tint():night?[.14,.26,.34]:[.9,.97,1],surface:night?[.06,.11,.18]:[.9,.95,.96],edgeClear:0,borderAlpha:lens?.6:.38,
     refraction:{paint,refract:lens?lerp(10,37,pc):24,magnify:lens?.12:.02,dispersion:.12,blurCenter:lens?.35:1.8,blurEdge:lens?2.2:2,frost:lens?lerp(.72,.12,pc):.26},cursorLight:!reducedMotion,pointerLight:!reducedMotion,screenX:box.left+(lens?x.x:box.width/2),screenY:box.top+box.height/2};},
   drawn(){metrics.drawn++;if(disposed||!attached)return;dock.dataset.glassMode='mature';dock.dataset.glassMoving=String(moving);},lost(){metrics.fallback='webgl-lost';dock.dataset.glassMode='light';}};
  return view;
 }
 function syncEnabled(){if(!ready||disposed)return;const on=enabled&&!noBlur;if(on!==attached){for(const view of views){view.visible=on;if(on)engine.add(view);else engine.remove(view);}attached=on;metrics.views=on?views.length:0;}for(const canvas of canvases)canvas.hidden=!on;if(!on)dock.dataset.glassMode=noBlur?'opaque':'light';else{dock.dataset.glassMode='light';measure();}}
 const api={metrics,ready:null,select(next){next=resolve(next);if(disposed||next<0||next>=buttons.length)return;index=next;measure();moving=true;if(attached&&!reducedMotion)engine.light(views.at(-1),{on:buttons[index],brief:true});},resize(){if(!disposed)measure();},setNight(value){night=!!value;if(!disposed)measure();},setEnabled(value){enabled=!!value;syncEnabled();},setNoBlur(value){noBlur=!!value;syncEnabled();},setReducedMotion(value){reducedMotion=!!value;if(!disposed)measure(true);},dispose(){if(disposed)return;disposed=true;metrics.disposed=true;for(const remove of removers)remove();observer?.disconnect();metrics.observers=0;if(attached)for(const view of views)engine.remove(view);attached=false;metrics.views=0;for(const canvas of canvases)canvas.remove();dock.dataset.glassMode='light';delete dock.dataset.glassMoving;delete dock.dataset.seaGlass;}};
 let observer=null;
 api.ready=(async()=>{try{if(image)await image.decode();if(disposed||signal?.aborted){api.dispose();return false;}if(!image&&!backdropPainter)throw Error('A local image or backdrop painter is required');engine=getGlassEngine();metrics.engineReady=!!engine;if(!engine){metrics.fallback='no-webgl2';return false;}ready=true;measure(true);if(includeBase)views.push(makeView('base'));views.push(makeView('selection'));syncEnabled();listen(dock,'pointerdown',e=>{const button=e.target.closest('button');if(button&&attached&&!reducedMotion)engine.light(views.at(-1),{on:button,press:true});},{passive:true});listen(window,'resize',()=>measure(),{passive:true});observer=new ResizeObserver(()=>measure());observer.observe(dock);metrics.observers=1;if(signal)listen(signal,'abort',()=>api.dispose(),{once:true});return true;}catch(error){metrics.fallback='image-unavailable';api.dispose();return false;}})();
 return api;
}
