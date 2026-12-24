import {requestId as freshId} from '../../../../core/request-id.mjs';
import {begin,loadStyle,el,button,section,confirmation} from './ui.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {appearanceSlots,appearanceCapability,appearanceStatus,localAppearanceUrl} from './model.mjs';
import {defaultWallpaper,wallpaperUrl,isDefaultWallpaper} from './wallpapers.mjs';
import {prepare} from './prepare.mjs';

export function mountConnectedAppearance(ctx){
 const root=begin(ctx.host,'appearance');loadStyle(new URL('./page.css',import.meta.url));
 const body=el('div'),status=el('div',{class:'sf-status',role:'status'});root.append(body,status);
 let disposed=false,selectedFile=null,notice='',preparing=false;
 const resource=createFeatureResource({scope:'appearance',port:ctx.features,onChange:paint});
 function can(name){return !preparing&&appearanceCapability(resource.snapshot(),name);}
 function accept(result){
  if(disposed)return;
  notice=result.outcome==='closed'?result.reason:result.outcome==='confirmed'?'外观已保存。':result.outcome==='rejected'?'未保存，当前选择保留。':'更改结果待核对，当前选择保留。';
  if(result.outcome==='confirmed'&&result.command?.kind==='appearance-upload'&&result.command.target.fileIdentity===selectedFile?.identity)selectedFile=null;
  paint();
 }
 async function submit(kind,target,payload){accept(await resource.submit({kind,target,payload}));}
 async function upload(){
  if(!selectedFile||!can('upload'))return;const selected=selectedFile;preparing=true;notice='正在处理图片…';paint();
  try{const dataUrl=await prepare(selected.file,selected.slot==='avatar');if(disposed||selectedFile?.identity!==selected.identity)return;preparing=false;await submit('appearance-upload',{slot:selected.slot,fileIdentity:selected.identity},{dataUrl});}
  catch(error){if(!disposed&&selectedFile?.identity===selected.identity)notice='未保存，当前选择保留。'+error.message;}
  finally{preparing=false;paint();}
 }
 async function confirm(text,version){
  if(!await confirmation(root,text)||disposed)return false;
  if(resource.snapshot().version!==version){notice='外观已变化，请重新选择后确认。';paint();return false;}
  return true;
 }
 function selectFile(slot){
  const input=el('input',{type:'file',accept:'image/*','aria-label':'选择'+(slot==='avatar'?'头像':appearanceSlots.find(([key])=>key===slot)?.[1])});
  input.hidden=true;root.append(input);input.addEventListener('change',()=>{const file=input.files?.[0];if(file)selectedFile={slot,file,identity:freshId()};input.remove();paint();},{once:true});input.addEventListener('cancel',()=>input.remove(),{once:true});input.click();
 }
 function paint(){
  if(disposed)return;
  const snapshot=resource.snapshot(),value=snapshot.value??{},backgrounds=value.backgrounds??{};
  body.replaceChildren();
  const localInk=snapshot.capabilities?.ink===false;
  const motion=el('input',{type:'checkbox','aria-label':'淡墨 + 气泡渐现',disabled:!localInk&&!can('save')});motion.checked=localInk?(ctx.state.get('appearance.ink')??false):value.ink===true;
  motion.addEventListener('change',()=>{if(localInk){ctx.state.set('appearance.ink',motion.checked);document.documentElement.dataset.ink=motion.checked?'on':'off';}else void submit('appearance-save',{slot:'ink'},{value:motion.checked});});
  body.append(section('回复动效',el('label',{class:'sf-check'},motion,el('span',{},'淡墨 + 气泡渐现'))));
  if(localInk||snapshot.status==='ready'&&typeof value.ink==='boolean')document.documentElement.dataset.ink=motion.checked?'on':'off';
  const avatar=el('div',{class:'sea-appearance-avatar'}),avatarUrl=localAppearanceUrl(value.avatar?.url);
  avatar.append(avatarUrl?el('img',{src:avatarUrl,alt:'小克当前头像'}):el('span',{class:'sea-appearance-placeholder'},snapshot.status==='ready'?'尚未设置头像':'头像尚未读取'),
   button('更换头像',()=>selectFile('avatar'),{disabled:!can('avatar')||!can('upload')}),
   button('清除头像',()=>void submit('appearance-save',{slot:'avatar'},{value:'default'}),{disabled:!can('avatar')||!can('reset')}));
  body.append(section('头像',avatar));
  const grid=el('div',{class:'sea-appearance-grid'}),now=(document.documentElement.dataset.theme==='harbor'?'night':'day')+(ctx.device==='phone'?'Mobile':'Desktop');
  for(const [slot,title]of appearanceSlots){
   const data=backgrounds[slot]??{},defaultImage={id:'default',url:defaultWallpaper(slot)},url=snapshot.status==='ready'?wallpaperUrl(data.selected,slot,localAppearanceUrl):null,thumb=el('div',{class:'sea-appearance-thumb'}),library=el('div',{class:'sea-appearance-library'});
   if(url)thumb.style.backgroundImage='url("'+url+'")';else thumb.append(el('span',{class:'sea-appearance-placeholder'},'背景尚未读取'));
   if(slot===now)thumb.append(el('span',{class:'sea-appearance-now'},'当前显示'));
   function option(item,label){
    const image=wallpaperUrl(item,slot,localAppearanceUrl),control=button(label,()=>void submit('appearance-save',{slot},item.id==='default'?{value:'default'}:{id:item.id}),{class:'sea-appearance-option','aria-label':title+' · '+label,'aria-pressed':String(item?.id==='default'?isDefaultWallpaper(data.selected):item?.id===data.selected?.id),disabled:!can('save')||!item?.id});
    if(image){control.textContent='';control.style.backgroundImage='url("'+image+'")';}return control;
   }
   library.append(option(defaultImage,'使用默认图'));
   for(const [index,item]of (data.library??[]).entries())library.append(el('div',{class:'sea-appearance-cell'},option(item,'使用图库第'+(index+1)+'张'),button('×',async()=>{
    if(await confirm('从“'+title+'”图库删除第'+(index+1)+'张图？',snapshot.version))void submit('appearance-remove',{slot},{id:item.id});
   },{class:'sea-appearance-remove','aria-label':title+' · 删除图库第'+(index+1)+'张',disabled:!can('save')})));
   grid.append(el('section',{class:'sea-appearance-slot'},thumb,el('div',{class:'sea-appearance-meta'},el('strong',{},title),el('span',{},Array.isArray(data.library)?'图库 '+data.library.length:'图库尚未读取')),library,
    button('上传新图',()=>selectFile(slot),{disabled:!can('upload')})));
  }
  body.append(section('更改背景图',grid,button('全部恢复默认',async()=>{if(await confirm('恢复四个背景的默认选择？',snapshot.version))void submit('appearance-reset',{},{});},{disabled:!can('reset')})));
  if(selectedFile)body.append(el('div',{class:'sea-appearance-selection'},el('span',{},'待上传：'+selectedFile.file.name),button('取消选择',()=>{selectedFile=null;notice='';paint();}),button('确认上传',()=>void upload(),{disabled:!can('upload')||selectedFile.slot==='avatar'&&!can('avatar')})));
  status.replaceChildren(snapshot.issue==='saved-refresh'?'已保存，外观读取失败，请重新读取。':notice||appearanceStatus(snapshot));
  if(snapshot.pending)status.append(button('核对更改结果',async()=>accept(await resource.check())));
  else if(['failed','unread'].includes(snapshot.status)||snapshot.issue)status.append(button('重新读取外观',()=>{notice='';void resource.load();}));
 }
 paint();void resource.load();
 return {resource,dispose(){disposed=true;resource.dispose();root.remove();}};
}
