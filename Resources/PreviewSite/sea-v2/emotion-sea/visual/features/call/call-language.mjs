export function userSaidGoodbye(text){
 return !/(?:别|不要|不想|不准|不许|不急着|先不).{0,5}(?:挂|结束|走)|还没.{0,4}(?:说完|聊完)/.test(text)&&/(?:再见|拜拜|晚安|挂了|挂电话|挂掉|结束通话|先聊到这|先这样吧|我去睡了|bye)\s*[吧啦了哦呀呢~～！!。.…]*$/i.test(text.trim());
}

export function silenceDue({enabled,active,muted,busy,speaking,pending,used,lastActivity,now,seconds}){
 return Boolean(enabled&&active&&!muted&&!busy&&!speaking&&!pending&&!used&&now-lastActivity>=seconds*1000);
}

export function observation(result){
 const events=Array.isArray(result?.events)?result.events.filter(value=>typeof value==='string'&&value.trim()):[];
 const analysisEvents=Array.isArray(result?.analysis?.events)?result.analysis.events.filter(value=>typeof value==='string'&&value.trim()):[];
 const description=typeof result?.analysis?.description==='string'?result.analysis.description.trim():'';
 const lines=[];
 if(events.length)lines.push('声音识别：'+events.join('、'));
 if(description)lines.push('情绪与声音分析：'+description);
 if(analysisEvents.length)lines.push('分析标签：'+analysisEvents.join('、'));
 if(result?.analysisUnavailable===true)lines.push('本轮声音情绪分析不可用。');
 if(!lines.length)lines.push('听写服务本轮未提供声音事件或情绪分析结果。');
 return lines.join(' ').slice(0,1200);
}
