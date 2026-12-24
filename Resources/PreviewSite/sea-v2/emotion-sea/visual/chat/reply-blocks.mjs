// Display-only semantic boundaries, reused from the public original chat-values replyBlocks.
const blockAtom = /```[\s\S]*?(?:```|$)|`+[^`\n]*`+|<([a-z][\w-]*)\b[^>]*>[\s\S]*?<\/\1\s*>/iy;
const blockPairs = { '（': '）', '(': ')' };
function blockClose(text, start) {
  const open = text[start];
  if (open === '*') {
    if (text[start + 1] === '*' || /\s/.test(text[start + 1] || ' ') || text[start - 1] === '*') return -1;
    for (let i = start + 1; i < text.length; i++) {
      if (text[i] === '*') return text[i + 1] === '*' ? -1 : i + 1;
      if (text[i] === '\n' && text[i + 1] === '\n') return -1;
    }
    return -1;
  }
  const close = blockPairs[open]; let depth = 0;
  for (let i = start; i < text.length; i++) {
    blockAtom.lastIndex = i; const atom = blockAtom.exec(text);
    if (atom) { i += atom[0].length - 1; continue; }
    if (text[i] === open) depth++;
    else if (text[i] === close && !--depth) return i + 1;
    else if (text[i] === '\n' && text[i + 1] === '\n') return -1;
  }
  return -1;
}
export function replyBlocks(value = '') {
  const text = String(value), blocks = []; let current = '';
  const flush = () => { if (current.trim()) blocks.push(current.trim()); current = ''; };
  for (let i = 0; i < text.length;) {
    blockAtom.lastIndex = i; const atom = blockAtom.exec(text);
    if (atom) { current += atom[0]; i += atom[0].length; continue; }
    const gap = /\n[ \t]*\n\s*/y; gap.lastIndex = i;
    if (gap.exec(text)) { flush(); i = gap.lastIndex; continue; }
    if ('（(*'.includes(text[i]) && (!current.trim() || /[\n。！？!?…~～」』”"]\s*$/.test(current))) {
      const end = blockClose(text, i);
      if (end > 0) { flush(); current = text.slice(i, end); flush(); i = end; continue; }
    }
    current += text[i++];
  }
  flush();
  return blocks.length ? blocks : [text];
}

