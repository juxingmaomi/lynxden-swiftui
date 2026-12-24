const asset=name=>new URL('../../../assets/'+name,import.meta.url).href;
export function defaultWallpaper(slot){
 const night=slot.startsWith('night'),mobile=slot.endsWith('Mobile');
 return asset(mobile?'coast-'+(night?'night':'day')+'.png':'desktop-bay-'+(night?'night':'day')+'.webp');
}
export function sectionWallpaper(theme){return asset('lighthouse-'+(theme==='harbor'?'night':'day')+'.webp');}
const oldDefaults=new Set(['muse-day-desktop.webp','muse-day-mobile.webp','muse-night-desktop.webp','muse-night-mobile.webp']);
// Only known built-in resources map to the new default. Uploaded hashes stay intact.
export function isDefaultWallpaper(selected){
 if(!selected||selected.id==='default')return true;
 const url=String(selected.url??'').split(/[?#]/)[0];
 return /\/(?:api\/assets|(?:sea-v2\/)?emotion-sea\/assets)\//.test(url)&&oldDefaults.has(url.split('/').at(-1));
}
export function wallpaperUrl(selected,slot,localUrl){return isDefaultWallpaper(selected)?defaultWallpaper(slot):localUrl(selected?.url);}
export function wallpaperSlot(theme,device){return (theme==='harbor'?'night':'day')+(device==='phone'?'Mobile':'Desktop');}
