// Application-shell binding: local image + owning static sea gradients only.
// Routes, buttons, focus and ARIA remain owned by shell.mjs.
export function mountShellMaterial({dock,mode='light',signal,selected='chat'}={}) {
 const stats={mode,wrapperListeners:0,wrapperObservers:0,cacheBytes:0,cacheBuilds:0,disposed:false};
 let primitive=null,disposed=false,serial=0,queued=false,route=selected,cacheKey='',night=false,resolveReady,lastMotion;
 const fallback={views:0,frames:0,paints:0,drawn:0,listeners:0,observers:0,engineReady:false,fallback:mode==='lens'?'pending':'light',disposed:false};
 const api={ready:Promise.resolve(false),get metrics(){return {...(primitive?.metrics??fallback),...stats};},setRoute(id){if(route===id)return;route=id;if(mode==='lens')schedule();},resize(){if(mode==='lens')schedule();},dispose(){if(disposed)return;disposed=true;serial++;resolveReady?.(false);stats.disposed=true;fallback.disposed=true;observer?.disconnect();stats.wrapperObservers=0;for(const remove of removers)remove();primitive?.dispose();cache.width=cache.height=depth.width=depth.height=0;stats.cacheBytes=0;image.removeAttribute('src');}};
 const removers=[],image=new Image(),cache=document.createElement('canvas'),depth=document.createElement('canvas');let observer=null;
 if(mode!=='lens'||signal?.aborted){fallback.fallback=signal?.aborted?'aborted':'light';return api;}
 api.ready=new Promise(resolve=>resolveReady=resolve);
 const stylesheet=new URL('./material.css',import.meta.url).href;if(![...document.querySelectorAll('link[rel=stylesheet]')].some(n=>n.href===stylesheet)){const link=document.createElement('link');link.rel='stylesheet';link.href=stylesheet;document.head.append(link);}
 const root=document.documentElement,transparency=matchMedia('(prefers-reduced-transparency: reduce)'),motion=matchMedia('(prefers-reduced-motion: reduce)');
 const listen=(target,type,handler,options)=>{target.addEventListener(type,handler,options);stats.wrapperListeners++;removers.push(()=>{target.removeEventListener(type,handler,options);stats.wrapperListeners--;});};
 function preferences(){return {noBlur:root.dataset.noBlur==='true'||root.dataset.glass==='off',transparency:transparency.matches,motion:motion.matches,eligible:dock.getClientRects().length>0&&!!dock.querySelector('[data-route="'+route+'"]')};}
 function schedule(){if(queued||disposed)return;queued=true;queueMicrotask(()=>{queued=false;void sync();});}
 function imageCover(ctx,w,h,topAligned=false){const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight),iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;ctx.drawImage(image,(w-iw)/2,topAligned?0:(h-ih)/2,iw,ih);}
 function radial(ctx,w,h,{x,y,rx,ry,color,end}){ctx.save();ctx.translate(w*x,h*y);ctx.scale(w*rx,h*ry);const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(end,'transparent');ctx.fillStyle=g;ctx.fillRect(-x/rx,-y/ry,1/rx,1/ry);ctx.restore();}
 function linear(ctx,w,h,colors,middle){const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,colors[0]);g.addColorStop(middle,colors[1]);g.addColorStop(1,colors[2]);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);}
 function sea(ctx,w,h,{deep=false,topAligned=false}={}){
  imageCover(ctx,w,h,topAligned);
  if(night){linear(ctx,w,h,deep?['rgba(9,21,34,.36)','rgba(11,26,42,.18)','rgba(8,19,31,.44)']:['rgba(9,21,34,.48)','rgba(11,26,42,.30)','rgba(8,19,31,.56)'],deep?.48:.5);radial(ctx,w,h,{x:.78,y:.82,rx:.78,ry:.54,color:'rgba(210,162,104,.10)',end:.65});radial(ctx,w,h,{x:.28,y:.18,rx:.80,ry:.52,color:deep?'rgba(122,178,216,.14)':'rgba(122,178,216,.16)',end:.68});}
  else{linear(ctx,w,h,deep?['rgba(226,238,245,.40)','rgba(214,230,240,.14)','rgba(204,222,235,.32)']:['rgba(226,238,245,.46)','rgba(214,230,240,.24)','rgba(204,222,235,.44)'],.48);radial(ctx,w,h,{x:.80,y:.78,rx:.75,ry:.55,color:deep?'rgba(168,212,232,.24)':'rgba(168,212,232,.34)',end:.66});radial(ctx,w,h,{x:.24,y:.16,rx:.85,ry:.58,color:deep?'rgba(255,252,244,.44)':'rgba(255,252,244,.42)',end:.68});}
  if(deep)return;
  // The phone sea-wall::before is a static mist layer at inset -18%, translate(-2%,-1.5%).
  ctx.save();ctx.globalAlpha=.72;ctx.translate(-w*.18-w*1.36*.02,-h*.18-h*1.36*.015);
  radial(ctx,w*1.36,h*1.36,night?{x:.74,y:.68,rx:.48,ry:.38,color:'rgba(226,176,118,.08)',end:.74}:{x:.72,y:.66,rx:.48,ry:.36,color:'rgba(144,198,226,.22)',end:.74});
  radial(ctx,w*1.36,h*1.36,night?{x:.30,y:.34,rx:.46,ry:.36,color:'rgba(116,178,220,.14)',end:.72}:{x:.32,y:.36,rx:.46,ry:.34,color:'rgba(255,252,244,.28)',end:.72});ctx.restore();
 }
 function rebuild(){
  const wall=document.querySelector('.sea-wall'),box=wall?.getBoundingClientRect()??{width:innerWidth,height:innerHeight},w=Math.max(1,Math.round(box.width)),h=Math.max(1,Math.round(box.height)),level=Number(root.dataset.depth)||1,isHome=route==='home',topAligned=!isHome&&!root.dataset.wallSrc,key=[w,h,night,level,isHome,image.src].join('/');
  if(cacheKey===key)return;cacheKey=key;cache.width=w;cache.height=h;const ctx=cache.getContext('2d');
  if(isHome)imageCover(ctx,w,h,false);else sea(ctx,w,h,{topAligned});
  if(!isHome&&level>=2){depth.width=w;depth.height=h;sea(depth.getContext('2d'),w,h,{deep:true,topAligned});ctx.save();ctx.globalAlpha=level===2?.78:level===3?.96:1;ctx.filter='blur(14px) saturate(1.12)';ctx.drawImage(depth,-w*.05,-h*.05,w*1.1,h*1.1);ctx.restore();ctx.fillStyle=night?`rgba(6,16,28,${.66*(level===2?.36:level===3?.68:1)})`:`rgba(242,248,252,${.66*(level===2?.36:level===3?.68:1)})`;ctx.fillRect(0,0,w,h);}else depth.width=depth.height=0;
  stats.cacheBytes=(cache.width*cache.height+depth.width*depth.height)*4;stats.cacheBuilds++;
 }
 function paint(ctx,{box,padX,padTop}){ctx.save();ctx.translate(padX-box.left,padTop-box.top);ctx.drawImage(cache,0,0,cache.width,cache.height);ctx.restore();}
 async function sync(){
  if(disposed)return false;const own=++serial;night=root.dataset.theme==='harbor';const isHome=route==='home'||root.dataset.surface==='home';const src=root.dataset.wallSrc||new URL(`../../../assets/${isHome?'coast':'lighthouse'}-${night?'night':'day'}.${isHome?'png':'webp'}`,import.meta.url).href;
  if(image.src!==src)image.src=src;try{await image.decode();}catch{if(own===serial)resolveReady(false);return false;}if(disposed||own!==serial||signal?.aborted)return false;
  rebuild();const prefs=preferences();
  if(!primitive&&prefs.eligible&&!prefs.noBlur&&!prefs.transparency){const {enhanceGlassDock}=await import('./dock.mjs');if(disposed||own!==serial||signal?.aborted)return false;primitive=enhanceGlassDock({dock,image,scene:document.querySelector('.sea-wall')??root,selected:route,night,signal,includeBase:false,drawMarkers:false,refractIcons:false,backdropPainter:paint,getTint:(_,dark,index)=>(dark?['#1d5174','#254b60','#563b14','#254b60','#254b60']:['#cde6f5','#e6f2f7','#f7e6c4','#e6f2f7','#e6f2f7'])[index]});await primitive.ready;}
  if(disposed||own!==serial)return false;if(!primitive){fallback.fallback=prefs.noBlur||prefs.transparency?'preference':'no-selected-route';resolveReady(false);return false;}
  if(lastMotion!==prefs.motion){primitive.setReducedMotion(prefs.motion);lastMotion=prefs.motion;}primitive.setNight(night);primitive.setNoBlur(prefs.transparency);primitive.setEnabled(prefs.eligible&&!prefs.noBlur);if(prefs.eligible)primitive.select(route);primitive.resize();resolveReady(primitive.metrics.engineReady);return primitive.metrics.engineReady;
 }
 observer=new MutationObserver(schedule);observer.observe(root,{attributes:true,attributeFilter:['data-theme','data-depth','data-surface','data-no-blur','data-glass','data-device','data-fullscreen','data-wall-src']});stats.wrapperObservers=1;
 listen(window,'resize',schedule,{passive:true});listen(transparency,'change',schedule);listen(motion,'change',schedule);if(signal)listen(signal,'abort',()=>api.dispose(),{once:true});
 void sync();return api;
}
