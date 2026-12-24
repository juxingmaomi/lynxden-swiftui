import {createFeatureResource} from '../shared/feature-resource.mjs';
import {localAppearanceUrl} from '../features/appearance/model.mjs';
import {loadStyle} from '../shared/controls.mjs';
import {wallpaperUrl,wallpaperSlot,isDefaultWallpaper,sectionWallpaper} from '../features/appearance/wallpapers.mjs';

// Apply only an accepted appearance. The existing shell owns layout and glass.
export function mountAppearanceView({features}){
 loadStyle(new URL('./appearance.css',import.meta.url));
 const root=document.documentElement,original={wall:root.style.getPropertyValue('--sv-wall'),avatar:root.style.getPropertyValue('--sv-avatar'),ink:root.dataset.ink,src:root.dataset.wallSrc,custom:root.dataset.wallCustom};
 const resource=createFeatureResource({scope:'appearance',port:features,onChange:paint});
 function paint(){
  const snapshot=resource.snapshot(),value=snapshot.value??{},slot=wallpaperSlot(root.dataset.theme,root.dataset.device),selected=value.backgrounds?.[slot]?.selected;
  const phone=root.dataset.device==='phone',surface=root.dataset.surface||'chat';
  const wall=phone&&surface!=='home'&&isDefaultWallpaper(selected)?sectionWallpaper(root.dataset.theme):wallpaperUrl(selected,slot,localAppearanceUrl),avatar=localAppearanceUrl(value.avatar?.url);
  root.dataset.wallCustom=String(!isDefaultWallpaper(selected));
  if(wall){root.style.setProperty('--sv-wall',`url("${wall}")`);root.dataset.wallSrc=wall;}
  else{root.style.removeProperty('--sv-wall');delete root.dataset.wallSrc;}
  if(avatar)root.style.setProperty('--sv-avatar',`url("${avatar}")`);else root.style.removeProperty('--sv-avatar');
  if(typeof value.ink==='boolean')root.dataset.ink=value.ink?'on':'off';
 }
 const observer=new MutationObserver(paint);observer.observe(root,{attributes:true,attributeFilter:['data-theme','data-device','data-surface']});
 paint();void resource.load();
 return {resource,dispose(){observer.disconnect();resource.dispose();for(const [key,value]of [['--sv-wall',original.wall],['--sv-avatar',original.avatar]]){if(value)root.style.setProperty(key,value);else root.style.removeProperty(key);}for(const [key,value]of [['ink',original.ink],['wallSrc',original.src],['wallCustom',original.custom]]){if(value===undefined)delete root.dataset[key];else root.dataset[key]=value;}}};
}
