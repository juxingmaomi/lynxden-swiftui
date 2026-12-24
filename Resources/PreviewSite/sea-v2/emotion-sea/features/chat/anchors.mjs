export function captureAnchor(scroller) {
  const top=scroller.getBoundingClientRect().top;
  const items=[...scroller.querySelectorAll('[data-message-key]')];
  const node=items.find(n=>n.getBoundingClientRect().bottom>top);
  const locked=!!(scroller.querySelector('.fold[open]')||document.querySelector('.dj-thought-folio:not([hidden])'));
  return {key:node?.dataset.messageKey,offset:node?node.getBoundingClientRect().top-top:0,atBottom:!locked&&scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop<8,scroll:scroller.scrollTop};
}
export function restoreAnchor(scroller,anchor) {
  if(anchor.atBottom){scroller.scrollTop=scroller.scrollHeight;return;}
  const node=[...scroller.querySelectorAll('[data-message-key]')].find(n=>n.dataset.messageKey===anchor.key);
  if(node)scroller.scrollTop+=node.getBoundingClientRect().top-scroller.getBoundingClientRect().top-anchor.offset;
  else scroller.scrollTop=anchor.scroll;
}
