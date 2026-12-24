// Provider-independent rules from the original sound contract.
export function musicTitle(value){
 const query=String(value||'').trim(),spaced=[...query.matchAll(/\s+[-—–~]\s+/g)],separator=spaced.at(-1)||[...query.matchAll(/[—–~]/g)].at(-1);
 return !separator||separator.index===0?{query,title:query,artist:''}:{query,title:query.slice(0,separator.index).trim(),artist:query.slice(separator.index+separator[0].length).trim()};
}
export function parseLyrics(text){
 const lines=[];for(const line of String(text||'').split(/\r?\n/)){const lyric=line.replace(/\[[^\]]*\]/g,'').trim();for(const match of line.matchAll(/\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g))lines.push({time:Number(match[1])*60+Number(match[2])+Number(`0.${match[3]||'0'}`),text:lyric});}return lines.sort((a,b)=>a.time-b.time);
}
export function musicRequests(value,thinkingTags=[]){
 let text=String(value||'').replace(/```[\s\S]*?(?:```|$)/g,'').replace(/`[^`\n]*`/g,'');
 for(const tag of new Set(['think','thinking','analysis','time','idle','message_coordinates','wake_outreach','context','past_tool_operations','short_term_memory','long_term_memory','inner',...thinkingTags]))if(/^[a-z][a-z0-9_-]{0,39}$/i.test(tag))text=text.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?(?:<\\/${tag}\\s*>|$)`,'gi'),'');
 return [...text.matchAll(/<music\s*>([^<>]{1,300})<\/music\s*>/gi)].map(m=>m[1].trim()).filter(Boolean).slice(0,6);
}
export function playlistTrack(value){
 if(!value||typeof value!=='object'||!['netease','tencent','kuwo'].includes(value.source)||!/^[a-zA-Z0-9_-]{1,120}$/.test(String(value.id||'')))throw Error('歌曲编号或来源不正确。');
 return {id:String(value.id),source:value.source,name:String(value.name||value.title||value.id).slice(0,200),artist:(Array.isArray(value.artist)?value.artist.join(' / '):String(value.artist||'')).slice(0,200),lyric_id:String(value.lyric_id||value.id).slice(0,120),pic_id:String(value.pic_id||'').slice(0,120)};
}
