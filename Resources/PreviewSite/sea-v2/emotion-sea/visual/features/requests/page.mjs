import {el,button,begin,loadStyle,field,note,segmented} from '../../shared/controls.mjs';
import {records,categories} from './model.mjs';
import {mountConnectedRequests} from './connected.mjs';
export function mountPage(ctx) {
  if(ctx.features!==undefined)return mountConnectedRequests(ctx);
  loadStyle(new URL('./requests.css',import.meta.url));const root=begin(ctx.host,'requests'),search=field('搜索请求记录','','search'),list=el('div',{class:'sv-request-list'});let mode='sent',page=0;
  const directory=ctx.device==='phone'&&ctx.subsection==='categories';
  const menu=el('div',{class:'sv-request-menu'});
  const body=el('div',{class:'sv-request-body'});
  const title=el('h2',{});
  const tabs=segmented('请求记录页签',categories,mode,select);
  function select(id){
    mode=id;
    page=0;
    search.input.value='';
    title.textContent=categories.find(([key])=>key===id)[1];
    menu.hidden=true;
    body.hidden=false;
    paint();
    if(directory)title.focus({preventScroll:true});
  }
  if(directory){
    title.tabIndex=-1;
    for(const [id,label] of categories)menu.append(button(label,()=>select(id),{'data-category':id,'aria-label':label}));
    root.append(menu);
    body.hidden=true;
  }
  const debug=el('input',{type:'checkbox'});
  debug.addEventListener('change',paint);
  body.append(directory?title:tabs,search.root,el('label',{},debug,' 排查用 · 显示合成 JSON'),list);
  root.append(body);
  search.input.addEventListener('input',()=>{page=0;paint();});
  function paint(){list.replaceChildren();const values=records.filter(r=>(mode==='diagnostics'?r.failed:(r.category??'sent')===mode)&&`${r.lead} ${r.model}`.includes(search.input.value.trim()));
    if(!values.length){list.append(note('没有找到请求记录 · 合成'));return;}
    for(const record of values.slice(0,(page+1)*2)) {
      const detail=el('details',{class:'sv-request-record','data-record':record.id}),summary=el('summary',{},el('span',{class:'sv-request-when'},record.time),el('span',{class:'sv-request-chip'},record.mode),record.failed?el('span',{class:'sv-request-failed'},'失败'):null,el('span',{class:'sv-request-lead'},record.lead));detail.append(summary);let loaded=false;
      detail.addEventListener('toggle',()=>{if(!detail.open||loaded)return;loaded=true;detail.append(note(`${record.model} · 合成记录`));
        for(const [title,text] of record.blocks){const isCurrent=title==='这一轮我说的',block=el('details',{class:'sv-request-block',open:isCurrent},el('summary',{},title),el('pre',{},text));detail.append(block);}
        if(debug.checked)detail.append(el('details',{class:'sv-request-raw'},el('summary',{},'本次请求 JSON · 合成'),el('pre',{},JSON.stringify({id:record.id,synthetic:true,tools:['memory_search'],messages:[{role:'user',content:record.lead}]},null,2))));
      });list.append(detail);
    }
    if(values.length>(page+1)*2)list.append(button('加载更早记录',()=>{page++;paint();}));
  }
  if(!directory)paint();
  return {
    back(){
      if(!directory||body.hidden)return false;
      body.hidden=true;
      menu.hidden=false;
      menu.querySelector('[data-category='+mode+']').focus();
      return true;
    },
    getBackPreview(){if(!directory||body.hidden)return null;const preview=menu.cloneNode(true);preview.hidden=false;return preview;},
    dispose(){root.remove();}
  };
}
