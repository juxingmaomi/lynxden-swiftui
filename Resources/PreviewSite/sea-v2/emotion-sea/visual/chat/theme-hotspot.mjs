import {button} from '../shared/dom.mjs';
import {loadStyle} from '../shared/controls.mjs';

export function coverPoint({width,height,imageWidth,imageHeight,x,y,positionX=.5,positionY=.5}){
 const scale=Math.max(width/imageWidth,height/imageHeight);
 return {x:(width-imageWidth*scale)*positionX+x*scale,y:(height-imageHeight*scale)*positionY+y*scale};
}
export function restoreTheme(storage=localStorage){try{const saved=storage.getItem('sea:theme');if(['light','harbor'].includes(saved))document.documentElement.dataset.theme=saved;}catch{}}
export function mountThemeHotspot({onTheme,host=document.body,storage=localStorage}){
 loadStyle(new URL('./shortcuts.css',import.meta.url));
 const root=document.documentElement,events=new AbortController(),control=button('',()=>onTheme(),{class:'sea-theme-hotspot','aria-label':'点击太阳或月亮切换日夜'});host.append(control);let point;
 function paint(){
  const phone=root.dataset.device==='phone',isHome=root.dataset.surface==='home',wall=root.dataset.wallSrc;
  try{storage.setItem('sea:theme',root.dataset.theme);}catch{}
  if(!phone){control.hidden=true;return;}
  control.hidden=!!wall&&!/\/(coast-(day|night)\.png|desktop-bay-(day|night)\.webp|lighthouse-(day|night)\.webp)(?:[?#]|$)/.test(wall);
  const useCoast=phone&&isHome,useLighthouse=phone&&!isHome;
  const imageWidth=useCoast?852:useLighthouse?1344:1920,imageHeight=useCoast?1846:useLighthouse?2912:1200;
  point=coverPoint({width:innerWidth,height:innerHeight,imageWidth,imageHeight,x:useCoast?451:useLighthouse?711:1590,y:useCoast?199:useLighthouse?314:131,positionY:useLighthouse?0:.5});
  control.style.left=point.x+'px';control.style.top=point.y+'px';control.hidden||=(point.x<0||point.y<0||point.x>innerWidth||point.y>innerHeight);
 }
 // Let the existing message, gesture and scrolling layers receive their events.
 // A click on the empty sky still toggles; clicks on text or controls never do.
 document.addEventListener('click',e=>{if(control.hidden||e.defaultPrevented||e.target.closest('.row,button,a,input,textarea,select,summary,dialog,.sea-v2-journal-leaf,.sea-v2-note-leaf'))return;if(Math.hypot(e.clientX-point.x,e.clientY-point.y)<=22)onTheme();},{signal:events.signal});
 const observer=new MutationObserver(paint);observer.observe(root,{attributes:true,attributeFilter:['data-theme','data-device','data-surface','data-wall-src']});
 window.addEventListener('resize',paint,{signal:events.signal});paint();
 return {control,paint,dispose(){events.abort();observer.disconnect();control.remove();}};
}
