// A display-only projection. Saved source and model input are never rewritten.
const hiddenTags=['think','thinking','analysis','time','idle','message_coordinates','wake_outreach','context','past_tool_operations','short_term_memory','long_term_memory','inner'];
const code='```[\\s\\S]*?(?:```|$)|`+[^`\\n]*`+';
const validTag=tag=>typeof tag==='string'&&/^[a-z][a-z0-9_-]{0,39}$/i.test(tag);
function controls(text){return text.replace(/\[(?:左耳|右耳|脑后|面前|贴近|退开|挂断)\]|【(?:左耳|右耳|脑后|面前|贴近|退开|挂断)】|⟪挂断⟫|<position>\w+<\/position>/g,'');}

function handwritten(text,tags){
  if(!tags.length)return {body:text,thoughts:[]};
  const pattern=new RegExp(code+'|<('+tags.join('|')+')\\s*>([\\s\\S]*?)(?:<\\/\\1\\s*>|$)','gi');
  const thoughts=[];let body='',offset=0;
  for(const match of text.matchAll(pattern)){
    body+=text.slice(offset,match.index);
    if(match[1])thoughts.push({id:'think-'+thoughts.length,kind:'thinking',label:'思索',text:match[2]});
    else body+=match[0];
    offset=match.index+match[0].length;
  }
  return {body:body+text.slice(offset),thoughts};
}

// Copy keeps speech tags and original formatting; display has different rules.
function displaySource(version){
  let text=String(version.text??'');
  const note='\n[本轮已停止或失败；以上是已收到的部分回复。工具操作可能已生效，未自动重复执行。]';
  if(version.source==='interrupted_reply'&&text.endsWith(note))text=text.slice(0,-note.length);
  return text;
}
export function replyCopyText(version,{thinkingTags=['think'],side='assistant'}={}){
  if(side==='user')return String(version.text??'');
  const text=displaySource(version);
  return handwritten(text,[...new Set(thinkingTags.filter(validTag))].slice(0,10)).body.trim();
}

function speechParts(text){
  const parts=[];
  function append(value,literal=false){
    value=literal?value:controls(value).replace(/<\/?(?:speak|phone)\b[^>]*>/gi,'').replace(/<sfx\s*>([^<>]{1,80})<\/sfx\s*>/gi,'〔$1〕');
    if(!value)return;
    if(parts.at(-1)?.kind==='text')parts.at(-1).text+=value;
    else parts.push({kind:'text',text:value});
  }
  const tokens=new RegExp(code+'|<('+hiddenTags.join('|')+')\\b[^>]*>[\\s\\S]*?(?:<\\/\\1\\s*>|$)|<music\\s*>([^<>]{1,300})<\\/music\\s*>|<(speak|phone)\\b[^>]*>([\\s\\S]*?)<\\/\\3\\s*>','gi');
  let offset=0;
  for(const match of text.matchAll(tokens)){
    append(text.slice(offset,match.index));
    if(match[0].startsWith('`'))append(match[0],true);
    else if(match[2]?.trim())parts.push({kind:'music',text:match[2].trim()});
    else if(match[3]){
      for(const part of speechParts(match[4])){
        if(part.kind==='text'&&part.text.trim())parts.push({kind:'voice',text:part.text});
        else if(part.kind!=='text')parts.push(part);
      }
    }
    offset=match.index+match[0].length;
  }
  append(text.slice(offset));
  return parts;
}

export function projectReplyParts(version,{thinkingTags=['think'],nativeThinking=version.nativeThinking??[]}={}){
  if(Array.isArray(version.parts))return version.parts;
  const tags=[...new Set(thinkingTags.filter(validTag))].slice(0,10);
  const {body,thoughts}=handwritten(displaySource(version),tags);
  for(const [i,item] of (version.thoughts??[]).entries())if(typeof item?.text==='string'&&item.text.trim())thoughts.push({id:'saved-thought-'+i,kind:'thinking',label:'思索',text:item.text});
  const native=nativeThinking.map(item=>item.redacted?'模型未公开此思考块。':item.text??'').filter(Boolean).join('\n\n');
  if(native)thoughts.push({id:'native',kind:'thinking',label:'深思',text:native});
  let speechIndex=0;
  return [...thoughts,...speechParts(body).filter(p=>p.text.trim()).map((part,i)=>({...part,id:'body-'+i,...(part.kind==='voice'?{speechIndex:speechIndex++}:{})}))];
}

export function voiceTextTokens(text){
  const tokens=[];let offset=0;
  for(const match of String(text).matchAll(new RegExp(code+'|\\[([^\\]\\n]{1,160})\\](?!\\()|【([^】\\n]{1,160})】','g'))){
    if(match.index>offset)tokens.push({kind:'text',text:text.slice(offset,match.index)});
    tokens.push({kind:match[1]||match[2]?'tag':'text',text:(match[1]??match[2]??match[0]).trim()});
    offset=match.index+match[0].length;
  }
  if(offset<text.length)tokens.push({kind:'text',text:text.slice(offset)});
  return tokens;
}
