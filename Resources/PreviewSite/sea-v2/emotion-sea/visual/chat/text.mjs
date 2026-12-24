import {el} from '../shared/dom.mjs';
import {replyBlocks} from './reply-blocks.mjs';
function inline(node,text) {
  for(const value of String(text).split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/)) {
    const tag=value.startsWith('**')&&value.endsWith('**')?'strong':value.startsWith('*')&&value.endsWith('*')?'em':value.startsWith('`')&&value.endsWith('`')?'code':null;
    node.append(tag?el(tag,{},value.slice(tag==='strong'?2:1,tag==='strong'?-2:-1)):document.createTextNode(value));
  }
  return node;
}
// Small safe Markdown projection. HTML, media and URL syntax remain text.
export function textBlocks(text='') {
  const lines=String(text).split('\n'),blocks=[];
  for(let i=0;i<lines.length;i++) {
    const line=lines[i];if(!line.trim())continue;
    if(line.startsWith('```')) {const code=[];while(++i<lines.length&&!lines[i].startsWith('```'))code.push(lines[i]);blocks.push(el('pre',{},el('code',{},code.join('\n'))));continue;}
    if(line.startsWith('|')&&/^\|[ :|-]+\|$/.test(lines[i+1]??'')) {
      const rows=[line];i++;while(lines[i+1]?.startsWith('|'))rows.push(lines[++i]);
      const table=el('table'),head=el('thead'),body=el('tbody');
      rows.forEach((row,n)=>{const tr=el('tr');row.split('|').slice(1,-1).forEach(cell=>tr.append(inline(el(n?'td':'th'),cell.trim())));(n?body:head).append(tr);});
      table.append(head,body);blocks.push(el('div',{class:'chat-table',role:'region',tabindex:0,'aria-label':'表格，可横向滚动'},table));continue;
    }
    if(/^[-*] /.test(line)) {const list=el('ul');do{list.append(inline(el('li'),lines[i].slice(2)));i++;}while(/^[-*] /.test(lines[i]??''));i--;blocks.push(list);continue;}
    const heading=/^(#{1,3})\s+(.+)$/.exec(line);
    if(heading){blocks.push(inline(el('h'+heading[1].length),heading[2]));continue;}
    if(line.startsWith('> ')){blocks.push(el('blockquote',{},inline(el('p'),line.slice(2))));continue;}
    const paragraph=[line];while(lines[i+1]?.trim()&&!/^(?:#|>|[-*] |\||```)/.test(lines[i+1]))paragraph.push(lines[++i]);
    blocks.push(inline(el('p'),paragraph.join('\n')));
  }
  return blocks;
}
export function bubbleBlocks(text,kind='speech') {
  return replyBlocks(text).filter(block=>block.trim()).map((block,i,all)=>el('div',{class:'bubble','data-block':kind==='speech'?/^[（(]/.test(block)?'action':/^\*[^*]/.test(block)?'aside':kind:kind,'data-sea-sculpt':all.length===1?'single':i===0?'first':i===all.length-1?'last':'mid'},el('div',{class:'chat-md'},...textBlocks(block))));
}
