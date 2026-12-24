import {begin,loadStyle,el,button,note,section,toggle,saveAction,confirmation} from './ui.mjs';
import {mountConnectedAppearance} from './connected.mjs';
const slots=[['dayDesktop','日间 · 桌面','muse-day-desktop.webp'],['dayMobile','日间 · 手机','muse-day-mobile.webp'],['nightDesktop','夜间 · 桌面','muse-night-desktop.webp'],['nightMobile','夜间 · 手机','muse-night-mobile.webp']];
const asset=name=>new URL('../../../assets/'+name,import.meta.url).href;
export function mountPage(ctx){
 if(ctx.features)return mountConnectedAppearance(ctx);
 const root=begin(ctx.host,'appearance');loadStyle(new URL('./page.css',import.meta.url));const state=ctx.state??new Map(),libraries=structuredClone(state.get('appearance.libraries')??Object.fromEntries(slots.map(([key])=>[key,[]]))),active=structuredClone(state.get('appearance.active')??{}),saves=[];
 const status=el('div',{class:'sf-status',role:'status'}),motion=toggle('淡墨 + 气泡渐现',state.get('appearance.ink')??false,value=>{state.set('appearance.ink',value);document.documentElement.dataset.ink=value?'on':'off';});
 root.append(section('回复动效',motion,note('文字由淡变清，气泡跟着显现的文字慢慢长大。遵循系统的减少动态效果设置。 · 模拟')));
 const avatar=el('img',{src:asset('avatar-sea.png'),alt:'小克当前头像'});root.append(section('头像',el('div',{class:'sea-appearance-avatar'},avatar,button('更换头像',()=>{status.textContent='更换头像 · 模拟，仅预览本工程默认头像，不打开真实文件。';}),button('恢复默认头像',()=>save({slot:'avatar',value:'default'},()=>avatar.src=asset('avatar-sea.png'))))));
 const grid=el('div',{class:'sea-appearance-grid'});
 function save(payload,confirmed){const action=saveAction({...ctx,state},{kind:'appearance-save',target:{slot:payload.slot},payload:()=>payload,confirmed,label:'确认模拟更改'});saves.push(action);status.replaceChildren(action.root);action.save.click();}
 function paint(){grid.replaceChildren();for(const [key,title,file]of slots){
  const thumb=el('div',{class:'sea-appearance-thumb',style:`background-image:url("${asset(active[key]??file)}")`});const now=(document.documentElement.dataset.theme==='harbor'?'night':'day')+(ctx.device==='phone'?'Mobile':'Desktop');if(key===now)thumb.append(el('span',{class:'sea-appearance-now'},'当前显示'));
  const library=el('div',{class:'sea-appearance-library'}),choose=(file,label,on)=>button('',()=>save({slot:key,file},()=>{active[key]=file;state.set('appearance.active',structuredClone(active));paint();}),{class:'sea-appearance-option',style:`background-image:url("${asset(file)}")`,'aria-label':title+' · '+label,'aria-pressed':String(on),title:label});
  library.append(choose(file,'使用默认图',!active[key]||active[key]===file));libraries[key].forEach((item,index)=>library.append(el('div',{class:'sea-appearance-cell'},choose(item,'使用图库第'+(index+1)+'张',active[key]===item),button('×',async()=>{if(await confirmation(root,'从“'+title+'”图库删除第'+(index+1)+'张图？此操作只影响模拟图库。'))save({slot:key,remove:index},()=>{libraries[key].splice(index,1);if(active[key]===item)delete active[key];state.set('appearance.libraries',structuredClone(libraries));paint();});},{class:'sea-appearance-remove','aria-label':title+' · 删除图库第'+(index+1)+'张'}))));
  const upload=button('上传新图',()=>save({slot:key,synthetic:true},()=>{libraries[key].push(file);state.set('appearance.libraries',structuredClone(libraries));paint();}),{disabled:libraries[key].length>=24});
  grid.append(el('section',{class:'sea-appearance-slot'},thumb,el('div',{class:'sea-appearance-meta'},el('strong',{},title),el('span',{},`${active[key]?'正在用自己的图':'正在用默认图'} · 图库 ${libraries[key].length}/24`)),library,upload));
 }}paint();root.append(section('更改背景图',note('日间、夜间各有电脑和手机两张。图库和更改均为本页模拟；未上传真实图片。'),grid,el('div',{class:'sf-actions'},button('全部恢复默认',async()=>{if(await confirmation(root,'恢复四个背景的默认选择？仅影响模拟外观。'))save({resetBackgrounds:true},()=>{for(const key of Object.keys(active))delete active[key];state.set('appearance.active',{});paint();});}))),status);
 return {dispose(){saves.forEach(s=>s.dispose());root.remove();}};
}
