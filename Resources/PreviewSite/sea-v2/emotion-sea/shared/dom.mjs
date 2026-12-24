export function el(tag,attributes={},...children) {
  const node=document.createElement(tag);
  for(const [name,value] of Object.entries(attributes)) {
    if(value===undefined||value===null)continue;
    if(name==='class')node.className=value;
    else if(name.startsWith('on'))node.addEventListener(name.slice(2),value);
    else if(name==='text')node.textContent=value;
    else if(['disabled','hidden','checked','open','required','multiple'].includes(name)&&typeof value==='boolean')node[name]=value;
    else node.setAttribute(name,String(value));
  }
  node.append(...children.flat().filter(v=>v!=null));return node;
}
export const button=(text,onclick,attrs={})=>el('button',{type:'button',onclick,...attrs},text);
export function fixedTime(value) {return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));}
