import {el,button,field,select,confirmation} from '../../shared/controls.mjs';
import {errorMessage} from '../../shared/notice.mjs';
const labels={queued:'等待队列',planning:'正在规划',ready:'提示词已就绪',generating:'正在绘图',done:'已生成',failed:'生成失败',cancelled:'已取消',interrupted:'已中断',skipped:'本轮跳过'};
export function createIllustrationGallery({features,host,editor,state,chatId,notify}){
 state.galleryFilters??={chatId:'',backend:'',search:''};
 let root,list,pager,controller,disposed=false;const deleting=new Set();
 async function load(append=false){
  if(disposed||!root?.isConnected)return;controller?.abort();const current=controller=new AbortController();
  const filters={...state.galleryFilters,limit:24,...(append?{before:state.galleryNext}:{})};
  try{const page=await features.images.gallery(filters,current.signal);if(disposed||current!==controller)return;state.galleryRows=append?[...state.galleryRows,...page.records]:page.records;state.galleryNext=page.next;state.galleryLoaded=true;state.galleryIssue='';paint();}
  catch(error){if(!disposed&&current===controller&&!current.signal.aborted){state.galleryIssue=errorMessage(error,'图库读取失败，请重试。');paint();}}
 }
 function paint(){if(!list?.isConnected)return;list.replaceChildren();
  if(state.galleryIssue)list.append(el('div',{class:'il-note',role:'alert'},state.galleryIssue,button('重新读取',()=>load())));
  else if(!state.galleryRows?.length)list.append(el('p',{class:'il-note'},state.galleryLoaded?'这里还没有图片。':'正在读取图库…'));
  for(const item of state.galleryRows??[]){
   const title=item.title||item.reason||item.id,tile=el('article',{class:'il-tile','data-gallery-id':item.id},el('p',{},title),el('p',{class:'il-note'},labels[item.status]??item.status));
   if(item.status==='done'){const image=el('img',{class:'il-preview',src:'/api/illustrations/images/'+item.id,alt:title,loading:'lazy',decoding:'async'});image.onerror=()=>image.replaceWith(el('p',{class:'il-note'},'图片读取失败'));tile.prepend(image);}
   tile.append(button('查看详情',()=>editor.details(item)),button('删除',async()=>{
    if(deleting.has(item.id))return;deleting.add(item.id);paint();
    try{if(disposed||!await confirmation(host,'删除这张图片？原聊天会保留。')||disposed)return;const result=await editor.actions.run('illustration-gallery-delete',item);if(result?.outcome==='confirmed'&&!disposed){state.galleryRows=state.galleryRows.filter(row=>row.id!==item.id);paint();await load();}}
    finally{deleting.delete(item.id);if(!disposed)paint();}
   },{disabled:!item.id||deleting.has(item.id)}));list.append(tile);
  }
  pager.replaceChildren(...(state.galleryNext?[button('加载更多',()=>load(true))]:[]));
 }
 function mount(){
  const query=field('搜索图库',state.galleryFilters.search);query.input.oninput=()=>state.galleryFilters.search=query.input.value;query.input.onkeydown=event=>{if(event.key==='Enter')void load();};
  root=el('div',{},select('图库范围',[['','所有聊天'],[chatId(),'当前聊天']],state.galleryFilters.chatId,value=>{state.galleryFilters.chatId=value;void load();}).root,select('图库渠道',[['','全部渠道'],['nai','NovelAI'],['comfy','ComfyUI']],state.galleryFilters.backend,value=>{state.galleryFilters.backend=value;void load();}).root,query.root,button('搜索',()=>load()),list=el('div',{class:'il-gallery'}),pager=el('div',{class:'il-actions'}));
  paint();queueMicrotask(()=>void load());return root;
 }
 return {mount,load,dispose(){disposed=true;controller?.abort();}};
}
