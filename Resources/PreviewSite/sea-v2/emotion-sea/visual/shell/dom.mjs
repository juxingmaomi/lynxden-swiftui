export function node(tag,attrs={},...children){
 const n=document.createElement(tag);
 for(const [key,value] of Object.entries(attrs))if(value!==undefined&&value!==null){if(key==='class')n.className=value;else if(typeof value==='boolean'&&key in n)n[key]=value;else n.setAttribute(key,String(value));}
 for(const child of children.flat())if(child!==null&&child!==undefined)n.append(child instanceof Node?child:String(child));
 return n;
}
export function button(label,handler,attrs={}){const n=node('button',{type:'button',...attrs},label);if(handler)n.addEventListener('click',handler);return n;}
export function style(url){if(![...document.querySelectorAll('link[rel=stylesheet]')].some(n=>n.href===String(url)))document.head.append(node('link',{rel:'stylesheet',href:String(url)}));}
export const asset=file=>new URL('../../assets/'+file,import.meta.url).href;
export function icon(path){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);return svg;}
