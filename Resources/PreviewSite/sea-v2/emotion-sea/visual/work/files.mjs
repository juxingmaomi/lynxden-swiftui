import {el,button} from '../shared/dom.mjs';

const imageTypes=new Set(['image/png','image/jpeg','image/gif','image/webp','image/avif','image/bmp']);
const textTypes=new Set(['text/plain','text/markdown','application/json']);
const resultStates=new Set(['empty','failed','unavailable','unsupported']);
const matches=(a,b)=>['sessionId','taskId','path'].every(key=>a?.[key]===b?.[key]);

// A preview owns its request and object URL. Two boxes never share either one.
export function createWorkPreview({port={},urls=URL,onChange=()=>{}}={}){
 let state={status:'idle',query:null},serial=0,controller,objectUrl,disposed=false;
 const publish=next=>{state=next;if(!disposed)onChange(state);};
 function release(){if(objectUrl){urls.revokeObjectURL(objectUrl);objectUrl=null;}}
 function end(){serial++;controller?.abort();controller=null;release();}
 async function open(query){
  if(disposed)return;
  end();query={sessionId:query.sessionId,taskId:query.taskId,path:query.path};
  if(!query.sessionId||!query.taskId||!query.path){publish({status:'unavailable',query,reason:'请先选择工作任务'});return;}
  if(typeof port.preview!=='function'){publish({status:'unavailable',query,reason:'文件预览接口尚未接入'});return;}
  const token=serial;controller=new AbortController();const signal=controller.signal;
  publish({status:'loading',query});
  try{
   const result=await port.preview(query,{signal});
   if(disposed||token!==serial||signal.aborted)return;
   if(!matches(query,result))throw Error('文件预览身份未匹配，请重读原任务');
   if(resultStates.has(result.outcome)){publish({status:result.outcome,query,reason:result.reason});return;}
   if(result.outcome!=='ready')throw Error('文件预览返回状态不完整');
   if(textTypes.has(result.mime)){
    if(typeof result.text!=='string')throw Error('文件预览未提供文本');
    publish({status:result.text.length?'ready':'empty',query,mime:result.mime,text:result.text});
   }else if(imageTypes.has(result.mime)){
    if(!(result.bytes instanceof Uint8Array))throw Error('文件预览未提供图片字节');
    if(!result.bytes.length){publish({status:'empty',query});return;}
    objectUrl=urls.createObjectURL(new Blob([result.bytes],{type:result.mime}));
    publish({status:'ready',query,mime:result.mime,url:objectUrl});
   }else publish({status:'unsupported',query,reason:'这种文件暂不支持预览'});
  }catch(error){
   if(!disposed&&token===serial&&!signal.aborted)publish({status:error.name==='AbortError'?'cancelled':'failed',query,reason:error.message});
  }finally{if(token===serial)controller=null;}
 }
 return {snapshot:()=>state,open,
  imageFailed(url){if(disposed||state.url!==url)return;const query=state.query;end();publish({status:'failed',query,reason:'图片预览读取失败'});},
  cancel(){if(disposed)return;const query=state.query;end();publish({status:'cancelled',query});},
  close(){if(disposed)return;end();publish({status:'idle',query:null});},
  dispose(){if(disposed)return;end();disposed=true;state={status:'idle',query:null};}
 };
}

const labels={loading:'正在读取预览…',empty:'这个文件为空',failed:'文件预览失败',unavailable:'文件预览接口尚未接入',unsupported:'这种文件暂不支持预览',cancelled:'已取消预览'};

// The caller supplies a task snapshot. This component never lists local files.
export function mountWorkFiles({host,port={},sessionId,taskId,files=[]}){
 let context={sessionId,taskId,files},disposed=false;
 const root=el('section',{class:'sw-files','aria-label':'工作文件'}),list=el('div',{class:'sw-file-list'}),previews=el('div',{class:'sw-file-previews'});
 root.append(list,previews);host.append(root);
 const boxes=[0,1].map(index=>{
  const node=el('section',{class:'sw-file-preview','aria-label':`文件预览 ${index+1}`});previews.append(node);
  const owner=createWorkPreview({port,onChange:paint});
  function paint(state){
   node.hidden=state.status==='idle';node.replaceChildren();if(state.status==='idle')return;
   const query=state.query,heading=el('div',{class:'sw-preview-heading'},el('h3',{},context.files.find(file=>file.path===query?.path)?.name??query?.path??'文件预览'),button('关闭预览',()=>owner.close(),{'aria-label':`关闭预览 ${index+1}`}));node.append(heading);
   if(state.status==='ready'){
    if(state.url)node.append(el('img',{class:'sw-file-image',src:state.url,alt:query.path,onerror:()=>owner.imageFailed(state.url)}));
    else node.append(el('pre',{class:'sw-file-text'},state.text));
   }else{
    node.append(el('p',{class:'sw-notice',role:'status'},state.reason??labels[state.status]));
    if(state.status==='loading')node.append(button('取消预览',()=>owner.cancel(),{'aria-label':`取消预览 ${index+1}`}));
    else if(['failed','cancelled'].includes(state.status))node.append(button('重试预览',()=>owner.open(query),{'aria-label':`重试预览 ${index+1}`}));
   }
  }
  paint(owner.snapshot());return owner;
 });
 function paintList(){
  list.replaceChildren();
  if(!context.sessionId||!context.taskId){list.append(el('p',{class:'sw-notice',role:'status'},'请先选择工作任务'));return;}
  if(!context.files.length){list.append(el('p',{class:'sw-notice',role:'status'},'这个任务还没有文件'));return;}
  for(const file of context.files){const row=el('span',{class:'sw-file-row'});row.append(button(file.name??file.path,()=>{
   const owner=boxes.find(box=>box.snapshot().status==='idle')??boxes[0];
   owner.open({sessionId:context.sessionId,taskId:context.taskId,path:file.path});
  },{class:'sw-file','data-file':file.path}));
   if(typeof port.download==='function'){const status=el('span',{role:'status'}),download=button('下载',async()=>{
    const target={sessionId:context.sessionId,taskId:context.taskId,path:file.path};download.disabled=true;status.textContent='';
    try{const result=await port.download(target);if(disposed||!matches(result,target)||!(result.bytes instanceof Uint8Array))throw Error('下载结果未匹配当前文件');const url=URL.createObjectURL(new Blob([result.bytes],{type:'application/octet-stream'}));try{const link=el('a',{href:url,download:result.name??file.name??file.path});link.click();}finally{URL.revokeObjectURL(url);}}
    catch(error){if(!disposed)status.textContent=error.message??'文件下载失败';}finally{if(!disposed)download.disabled=false;}
   },{'aria-label':'下载 '+(file.name??file.path)});row.append(download,status);}
   list.append(row);
  }
 }
 function setContext(next){
  if(disposed)return;
  if(next.sessionId!==context.sessionId||next.taskId!==context.taskId)boxes.forEach(box=>box.close());
  context={sessionId:next.sessionId,taskId:next.taskId,files:next.files??[]};
  for(const owner of boxes)if(owner.snapshot().query&&!context.files.some(file=>file.path===owner.snapshot().query.path))owner.close();
  paintList();
 }
 paintList();return {setContext,dispose(){if(disposed)return;disposed=true;boxes.forEach(box=>box.dispose());root.remove();}};
}
