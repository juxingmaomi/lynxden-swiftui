import {el,button,note,select} from '../../shared/controls.mjs';

const labels={included:'本轮会携带',budget:'超出额度，仅保留总提醒',expired:'已到期，不再携带',acknowledged:'已移出，不再携带',queued:'等待整理'};
export function promptReceiptPane({state,receipts,capabilities,locked,onRead,onChange,submit,optionField,options}){
 const ready=receipts?.status==='ready',items=receipts?.items??[],selected=state.selected;
 const filtered=items.filter(item=>state.filter==='active'?['included','budget'].includes(item.state):state.filter==='removed'?item.state==='acknowledged':state.filter==='expired'?item.state==='expired':true);
 const visible=filtered.slice(0,state.visible),details=el('details',{class:'sf-fold','data-prompt-receipts':'',open:state.open},el('summary',{},'工具回执 · 保留期限与待核实事项'));
 details.ontoggle=()=>{state.open=details.open;};
 if('receiptTurns'in options)details.append(optionField('普通回执保留几轮','receiptTurns'),optionField('回执总额度（估算 tokens）','receiptTokens'));
 details.append(note('移出后不再放入上下文，可在“已移出”里恢复；原工具记录和实际操作结果保留。'),note(ready?`携带 ${receipts.included} 项 · 待核实 ${receipts.pending} 项 · 已到期 ${receipts.expired} 项 · 约 ${receipts.tokens}/${receipts.maxTokens} tokens`:receipts?.status==='failed'?'工具回执读取失败，重新读取即可。':'工具回执接口尚未接入。'));
 const filter=select('筛选工具回执',[['active','正在参与上下文'],['removed','已移出（可恢复）'],['expired','已到期'],['all','全部记录']],state.filter,value=>{state.filter=value;state.visible=50;selected.clear();onChange();});
 filter.input.disabled=locked()||!ready;
 const remove=button('移出所选',()=>submit({kind:'prompt-receipt-remove',target:{},payload:{ids:[...selected]}}),{'data-receipts-remove-selected':''}),restore=button('恢复所选',()=>submit({kind:'prompt-receipt-restore',target:{},payload:{ids:[...selected]}}),{'data-receipts-restore-selected':''}),count=el('span');
 const selectAll=el('input',{type:'checkbox','aria-label':'全选已加载回执'});
 const update=()=>{count.textContent='已选 '+selected.size+' 项';remove.disabled=locked()||capabilities?.receiptsDelete!==true||!selected.size;restore.disabled=locked()||capabilities?.receiptsRestore!==true||!selected.size;selectAll.checked=visible.length>0&&visible.every(item=>selected.has(item.id));selectAll.indeterminate=selected.size>0&&!selectAll.checked;};
 selectAll.disabled=locked()||!ready||!visible.length;selectAll.onchange=()=>{for(const item of visible)selectAll.checked?selected.add(item.id):selected.delete(item.id);onChange();};
 details.append(filter.root,button('刷新工具回执',onRead,{disabled:locked()}),el('label',{},selectAll,'全选已加载'),count,state.filter==='removed'?restore:remove);
 for(const receipt of visible){
  const checkbox=el('input',{type:'checkbox','aria-label':'选择 '+receipt.title,checked:selected.has(receipt.id),disabled:locked()});checkbox.onchange=()=>{checkbox.checked?selected.add(receipt.id):selected.delete(receipt.id);update();};
  const removed=receipt.state==='acknowledged';details.append(el('div',{class:'sf-section','data-receipt-id':receipt.id},el('label',{},checkbox,receipt.title+' · '+(labels[receipt.state]??receipt.state)),el('p',{},receipt.text),button(removed?'恢复到上下文':'移出上下文',()=>submit({kind:removed?'prompt-receipt-restore':'prompt-receipt-remove',target:{id:receipt.id},payload:{}}),{'data-receipt-change':receipt.id,disabled:locked()||capabilities?.[removed?'receiptsRestore':'receiptsDelete']!==true}),el('details',{},el('summary',{},'查看回执编号'),note(receipt.id))));
 }
 if(ready&&!visible.length)details.append(note('这个分类下没有工具回执。'));
 if(filtered.length>visible.length)details.append(button('加载更多工具回执',()=>{state.visible+=50;onChange();},{disabled:locked(),'data-receipts-more':''}));
 for(const id of selected)if(!items.some(item=>item.id===id))selected.delete(id);
 update();return details;
}
