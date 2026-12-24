import {begin,loadStyle,el,button} from '../appearance/ui.mjs';
import {getVisualPage} from '../../registry.mjs';
const available=new Set(['appearance','connection','cleanup','memory','summary','photos','thought','wake','presence','watch','body','scene','body:controls','wake:controls','fluctuation','prompt','worldbook','usage']);

const disabledTitle='这项功能尚未接入。';
export function mountConnectedSettings(ctx,groups){
 const enabled=id=>available.has(id.split(':')[0])||!!ctx.features?.supports?.(id);
 const root=begin(ctx.host,'settings');loadStyle(new URL('./page.css',import.meta.url));
 if(ctx.device==='phone'){
  const search=el('input',{type:'search','aria-label':'搜索设置',placeholder:'搜索'}),list=el('div'),empty=el('p',{class:'sf-note',hidden:true},'没有找到相应设置。');root.append(el('h1',{class:'sea-settings-large'},'设置',el('small',{class:'sea-app-version'},'情绪海 v2.1')),el('label',{class:'sea-settings-search'},'⌕',search),list,empty);
  function paint(){
   list.replaceChildren();let count=0;
   for(const [title,rows]of groups){
    const matches=rows.filter(([text])=>text.includes(search.value.trim()));if(!matches.length)continue;count+=matches.length;
    list.append(el('section',{class:'sea-settings-group'},el('h2',{},title),el('div',{class:'sea-settings-list'},...matches.map(([text,id])=>button('',()=>ctx.navigate(id),{class:'sea-settings-link','data-feature-route':id,'aria-label':text,disabled:!enabled(id),title:enabled(id)?text:disabledTitle}).appendChild(el('span',{},text)).parentNode))));
   }
   list.querySelectorAll('button').forEach(node=>node.append(el('span',{class:'sea-settings-arrow','aria-hidden':'true'},'›')));empty.hidden=count>0;
  }
  search.addEventListener('input',paint);paint();return {dispose(){root.remove();}};
 }
 const tabs=[['body','涨落'],['wake','唤醒'],['thought','念头池'],['night-ferry','夜航船'],['co-reading','共读'],['worldbook','世界书'],['devices','啵啵贝'],['sound','声音'],['theater','小剧场'],['illustration','生图'],['appearance','显示'],['more','更多']],nav=el('nav',{class:'sea-desktop-settings-tabs','aria-label':'聊天设置分类'}),body=el('div',{class:'sea-desktop-settings-body'});
 const selected=ctx.initialTab??ctx.state.get('visual-settings-tab')??'body';
 let current,active=enabled(selected)?selected:'appearance',serial=0,disposed=false,configurePending=ctx.subsection==='controls';
 root.dataset.pageTitle='聊天设置';
 const utilities=el('div',{class:'sea-desktop-settings-utilities'},button('⌗ 诊断',()=>ctx.navigate('diagnostics'),{disabled:!enabled('diagnostics'),title:enabled('diagnostics')?'诊断':disabledTitle}),button('↻ 刷新',()=>void change(active,true)),button('配色',()=>ctx.onTheme?.()),button('▤ 便笺',()=>ctx.navigate('notes')),button('↺ 布局复位',()=>ctx.resetLayout?.({showAll:false}),{disabled:typeof ctx.resetLayout!=='function'}));
 for(const [id,label]of tabs)nav.append(button(label,()=>void change(id),{'data-settings-tab':id,'aria-pressed':String(id===active),disabled:!enabled(id),title:enabled(id)?label:disabledTitle}));root.append(utilities,nav,body);
 async function change(id,refresh=false){
  if(disposed||!enabled(id)||current&&id===active&&!refresh||current?.beforeClose&&await current.beforeClose()===false)return;
  const token=++serial;current?.dispose?.();current=null;active=id;ctx.state.set('visual-settings-tab',id);nav.querySelectorAll('button').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.settingsTab===id)));body.textContent='正在读取…';
  try{const mount=await getVisualPage(id);if(disposed||token!==serial)return;body.replaceChildren();current=mount({...ctx,host:body,settingsContainer:true,featureMode:'settings',onSlots:slots=>ctx.onSlots?.({footer:slots.footer})});if(configurePending){configurePending=false;current.configure?.();}ctx.onSlots?.({footer:current.footer});}
  catch{if(!disposed&&token===serial)body.textContent='这项设置暂时无法打开，请重新读取。';}
 }
 void change(active);
 return {headerTools:utilities,tabs:nav,beforeClose(){return current?.beforeClose?.()??true;},back(){return current?.back?.()??false;},dispose(){disposed=true;serial++;current?.dispose?.();root.remove();}};
}
