import {begin,loadStyle,el,button,note,section} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';

export function photoPreviewUrl(value,base=location.href){
 if(typeof value!=='string'||!value)return null;
 try{const url=new URL(value,base),origin=new URL(base).origin;return ['http:','https:'].includes(url.protocol)&&url.origin===origin?url.href:null;}catch{return null;}
}

export function mountConnectedPhotos(ctx){
 const root=begin(ctx.host,'photos');root.dataset.featureDepth='4';root.dataset.nested=String(!!ctx.nested);loadStyle(new URL('./page.css',import.meta.url));
 const state=ctx.state.get('connected-photos')??{status:'',submitted:null};ctx.state.set('connected-photos',state);
 const list=el('div',{class:'photo-records'}),feedback=el('div'),dialogs=new Set(),failedPreviews=new Set();let disposed=false,working=false,resource;
 root.append(note('照片转录可能存在误差。这里只重试图片转录，不会重新生成回复或自动滑出聊天。'),button('刷新照片转录',()=>load(),{'data-photos-refresh':''}),feedback,list);
 resource=createFeatureResource({scope:'photos',port:ctx.features,onChange:()=>resource&&render()});
 const snap=()=>resource.snapshot(),busy=()=>working||!!snap().pending;
 function render(){
  if(disposed)return;const s=snap(),labels={unread:'尚未读取照片转录。',loading:'正在读取照片转录，已有内容保留。',failed:'照片转录读取失败，已有内容保留。',expired:'登录已过期，照片转录保留。',unavailable:'照片转录接口尚未接入。'};
  if(state.submitted&&s.status==='loading'&&s.result?.outcome==='confirmed'&&!s.pending)state.submitted.readStarted=true;
  if(state.submitted&&!busy()&&['confirmed','rejected','closed'].includes(s.result?.outcome)){
   if(s.result.outcome==='confirmed'&&s.status==='ready'&&state.submitted.readStarted){state.status='图片转录操作已确认。';state.submitted=null;}
   else if(s.result.outcome!=='confirmed'){state.status=s.result.outcome==='closed'?'原转录请求已封存，没有确认完成。':'转录操作明确失败，原内容保留。'+(s.result.reason?' '+s.result.reason:'');state.submitted=null;}
  }
  let status=labels[s.status]??state.status;if(s.issue==='saved-refresh')status='图片转录已确认，列表尚未读回；只重新读取，不重复识图。';else if(s.pending)status=s.working?'正在提交或核对转录操作。':'转录结果待核对，保留原请求，不重复识图。';
  feedback.replaceChildren(el('p',{class:'sf-status',role:'status'},status));
  if(s.pending)feedback.append(button('核对转录结果',()=>check(),{'data-photos-check':'',disabled:working||s.working}));
  else if(['failed','expired','unavailable'].includes(s.status))feedback.append(button(s.issue==='saved-refresh'?'只重新读取':'重新读取照片转录',()=>load(),{'data-photos-reload':'',disabled:working}));
  root.querySelector('[data-photos-refresh]').disabled=busy()||s.status==='loading';
  list.replaceChildren(...(s.value?.items??[]).map(record=>section(record.name??'照片',
   photoButton(record),note(record.status==='completed'?'已转录'+(record.model?' · '+record.model:''):record.status==='failed'?'转录失败：'+(record.error??'原因尚未提供'):record.status==='pending'?'转录等待中':'尚未确认完成'),
   record.text?el('pre',{class:'photo-transcript'},record.text):note('暂无转录正文。'),
   record.status!=='completed'?button('重试图片转录',()=>retry(record),{disabled:s.status!=='ready'||s.capabilities.retry!==true||busy()||record.status!=='failed'||!record.imageId}):null,
   el('details',{class:'photo-request'},el('summary',{},'查看识图请求与结果'),el('pre',{},JSON.stringify(record.requestResult??{imageId:record.imageId,status:record.status,model:record.model,text:record.text},null,2)))
  )));
  if(!list.children.length&&s.status==='ready')list.append(note('当前没有照片转录记录。'));
 }
 function placeholder(label){return el('span',{class:'photo-placeholder',role:'img','aria-label':label},'◇',el('small',{class:'sf-note'},label));}
 function image(record){const url=photoPreviewUrl(record.previewUrl);if(!url)return placeholder(record.previewUrl?'图片预览不可用':'图片尚未提供');if(failedPreviews.has(url))return placeholder('图片预览读取失败');
  const img=el('img',{src:url,alt:record.name??'照片',style:'width:100%;height:100%;object-fit:contain'});img.addEventListener('error',()=>{failedPreviews.add(url);img.replaceWith(placeholder('图片预览读取失败'));},{once:true});return img;
 }
 function photoButton(record){const control=button('',()=>preview(record),{class:'photo-open','aria-label':'打开 '+(record.name??'照片'),'data-photo-id':record.imageId});control.append(image(record));return control;}
 function preview(record){
  const d=el('dialog',{class:'photo-preview','aria-label':'照片详情'},el('div',{class:'photo-placeholder'},image(record)),el('h2',{},record.name??'照片'),record.createdAt?note(record.createdAt):null,!record.previewUrl?note('图片预览尚未提供。'):null,button('关闭',()=>d.close()));
  dialogs.add(d);root.append(d);d.showModal();d.addEventListener('close',()=>{dialogs.delete(d);d.remove();},{once:true});
 }
 async function retry(record){
  const s=snap();if(busy()||s.status!=='ready'||s.capabilities.retry!==true||record.status!=='failed'||!record.imageId)return;
  state.submitted={imageId:record.imageId};working=true;state.status='正在重试图片转录…';render();
  try{await resource.submit({kind:'photo-retry',target:{imageId:record.imageId},payload:{}});}finally{working=false;render();}
 }
 async function check(){if(working||snap().working)return;working=true;render();try{await resource.check();}finally{working=false;render();}}
 async function load(){if(busy())return;state.status='';await resource.load();render();}
 render();void resource.load();
 return {resource,beforeClose:()=>true,dispose(){disposed=true;dialogs.forEach(dialog=>dialog.remove());resource.dispose();root.remove();}};
}
