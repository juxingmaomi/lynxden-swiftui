export const appearanceSlots=[['dayDesktop','日间 · 桌面'],['dayMobile','日间 · 手机'],['nightDesktop','夜间 · 桌面'],['nightMobile','夜间 · 手机']];
export const appearanceCapability=(snapshot,name)=>snapshot.status==='ready'&&!snapshot.pending&&snapshot.capabilities?.[name]===true;
export function localAppearanceUrl(value){
 if(typeof value!=='string'||!value)return null;
 try{const url=new URL(value,location.href);return url.origin===location.origin&&/^\/(?:(?:sea-v2\/)?emotion-sea\/assets|api\/(?:assets|images|appearance\/images))\//.test(url.pathname)?url.href:null;}catch{return null;}
}
export function appearanceStatus(snapshot){
 if(snapshot.pending)return '更改结果待核对，当前选择保留。';
 return {unread:'尚未读取外观。',loading:'正在读取外观…',failed:'外观读取失败，当前选择保留。',expired:'登录已过期，请重新登录后再读取。',unavailable:'外观暂未接入。',ready:''}[snapshot.status]??'';
}
