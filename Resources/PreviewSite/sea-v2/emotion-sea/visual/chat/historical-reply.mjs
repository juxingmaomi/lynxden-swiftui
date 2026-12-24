import {historicalReplies} from '../../../core/transport/history.mjs';
import {el,button,dateText} from '../shared/dom.mjs';
import {bubbleBlocks} from './text.mjs';

export function savedReplyLocator({host,onExpired,notify}){
 const history=historicalReplies({onExpired});
 return async target=>{
  const row=await history.locate(target.versionId);
  if(!row){notify('历史存档中未找到原回复，收藏正文仍保留。');return false;}
  const dialog=el('dialog',{class:'sea-v2-dialog sea-media-dialog','aria-label':'历史原消息'},el('h2',{},'历史原消息'),el('time',{},dateText(row.createdAt)),el('article',{class:'row ai'},el('div',{class:'message-content'},...bubbleBlocks(row.body))),button('关闭',()=>dialog.close()));
  host.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();return true;
 };
}
