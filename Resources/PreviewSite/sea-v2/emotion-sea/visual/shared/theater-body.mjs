import {el} from './dom.mjs';
import {textBlocks} from '../chat/text.mjs';

// Reuse the old theater's HTML allowlist; no attributes or embedded media survive.
export function theaterBody(text){
 const body=el('div',{class:'theater-body chat-md'});
 if(!/<(?:p|strong|em|h[1-6]|ul|ol|li|blockquote|pre|code|br|table)\b/i.test(text)){body.append(...textBlocks(text));return body;}
 const allowed=new Set(['P','STRONG','B','EM','I','H1','H2','H3','H4','H5','H6','UL','OL','LI','BLOCKQUOTE','PRE','CODE','BR','HR','TABLE','THEAD','TBODY','TR','TH','TD']);
 function copy(source,parent){for(const child of source.childNodes){if(child.nodeType===3)parent.append(document.createTextNode(child.textContent));else if(child.nodeType===1&&!['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','IMG','VIDEO','AUDIO','LINK','META'].includes(child.tagName)){if(allowed.has(child.tagName)){const clean=document.createElement(child.tagName.toLowerCase());copy(child,clean);parent.append(clean);}else copy(child,parent);}}}
 copy(new DOMParser().parseFromString(text,'text/html').body,body);return body;
}
