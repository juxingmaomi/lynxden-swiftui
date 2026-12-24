import {begin,loadStyle,el,button} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {fixedTime} from '../../../shared/dom.mjs';
import {favoriteRows} from './model.mjs';

export function mountConnectedFavorites(ctx){
 const root=begin(ctx.host,'favorites');loadStyle(new URL('./page.css',import.meta.url));root.dataset.pageTitle='收藏';
 const state=ctx.state.get('connected-favorites')??{query:'',filter:'all',sort:'new',selected:null,status:''};ctx.state.set('connected-favorites',state);
 let disposed=false,working=false,resource;
 resource=createFeatureResource({scope:'favorites',port:ctx.features,onChange:()=>resource&&render()});
 const snapshot=()=>resource.snapshot(),items=()=>snapshot().value?.items??[],locked=()=>working||!!snapshot().pending;
 function render(){
  if(disposed)return;const s=snapshot();root.dataset.featureDepth=state.selected?'3':'2';root.dataset.view=state.selected?'detail':'list';
  const layout=el('div',{class:'fv-layout'}),sidebar=el('aside',{class:'fv-sidebar'}),reader=el('section',{class:'fv-reader'}),list=el('div',{class:'fv-list'});
  const search=el('input',{type:'search','aria-label':'搜索收藏摘要或日期',placeholder:'搜索摘要或收藏日期'});search.value=state.query;search.oninput=()=>{state.query=search.value;paintList(list);};
  const filters=el('div',{class:'fv-filters',role:'group','aria-label':'收藏范围'});for(const [id,title]of [['all','全部'],['episodes','小剧场'],['unread','未读']])filters.append(button(title,()=>{state.filter=id;render();},{'aria-pressed':state.filter===id}));
  const sort=el('select',{'aria-label':'收藏排序'},el('option',{value:'new'},'最新'),el('option',{value:'old'},'最早'));sort.value=state.sort;sort.onchange=()=>{state.sort=sort.value;render();};
  sidebar.append(el('div',{class:'fv-search'},search));if(ctx.device==='phone')sidebar.append(el('div',{class:'fv-tools'},filters,sort));
  sidebar.append(el('div',{class:'fv-label'},'收藏的片段',el('span',{},s.value?items().length+' 段':'— 段')),list);paintList(list);
  const item=items().find(x=>x.id===state.selected);
  if(!item)reader.append(el('div',{class:'fv-welcome'},el('span',{},'❝'),el('h3',{},'留着，慢慢看'),el('p',{},'挑一段喜欢的话，再读一遍。')));
  else{
   reader.append(el('div',{class:'fv-reader-tools'},button('‹ 收藏列表',()=>{state.selected=null;render();}),button('刷新',()=>load(),{disabled:locked()}),button('复制正文',()=>copy(item.text)),
    button('回到原消息',()=>locate(item),{disabled:working}),button('取消收藏',()=>remove(item),{disabled:locked()||!!state.confirmed||s.status!=='ready'||s.capabilities?.delete!==true})),
    el('article',{class:'fv-page'},el('small',{},fixedTime(item.createdAt)),el('h3',{},'小克的回复'),el('p',{class:'fv-saved'},'收藏于 '+fixedTime(item.savedAt)),el('div',{class:'fv-text'},item.text)));
   if(item.episodes?.length){const episodes=el('section',{class:'fv-theaters'},el('h4',{},'一起收藏的小剧场'),el('small',{},'已读 '+item.episodes.filter(e=>e.read).length+' / '+item.episodes.length+' 篇'));
    for(const episode of item.episodes)episodes.append(el('details',{class:'fv-episode'},el('summary',{},episode.title,episode.read?' ✓ 已读':''),el('p',{},episode.text),button(episode.read?'✓ 已读':'标为已读',()=>mark(item,episode),{'aria-pressed':episode.read,disabled:locked()||!!state.confirmed||s.status!=='ready'||s.capabilities?.markRead!==true})));reader.append(episodes);}
  }
  const labels={unread:'尚未读取收藏。',loading:'正在读取收藏，已有内容保留。',failed:'收藏读取失败，已有内容保留。',expired:'登录已过期，已有收藏保留。',unavailable:'收藏接口尚未接入。'};
  layout.append(sidebar,reader);root.replaceChildren(layout,el('p',{class:'fv-status',role:'status'},state.status||labels[s.status]||''));
  if(s.pending)root.append(el('p',{class:'fv-status'},'操作结果待核对，收藏保留，不自动重复提交。'),button('核对收藏结果',()=>check(),{'data-favorites-check':'',disabled:working}));
  else if(['failed','expired','unavailable'].includes(s.status))root.append(button('重新读取',()=>load(),{'data-favorites-reload':'',disabled:working}));
 }
 function paintList(list){
  list.replaceChildren();const rows=favoriteRows({...state,items:items().map(item=>({...item,episodes:item.episodes??[]}))}).sort((a,b)=>state.sort==='old'?a.savedAt.localeCompare(b.savedAt):b.savedAt.localeCompare(a.savedAt));
  let month;for(const item of rows){const current=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long'}).format(new Date(item.savedAt));if(current!==month){list.append(el('p',{class:'fv-month'},current));month=current;}
   const entry=button('',()=>{state.selected=item.id;render();},{class:'fv-entry','data-favorite-id':item.id,'aria-pressed':state.selected===item.id,'aria-label':'查看收藏：'+item.text.slice(0,40)});
   entry.append(el('span',{class:'fv-item-meta'},el('time',{datetime:item.savedAt},fixedTime(item.savedAt)),el('span',{},'已读 '+(item.episodes??[]).filter(e=>e.read).length+' / '+(item.episodes??[]).length+' 篇')),el('strong',{class:'fv-title'},item.text.slice(0,28)),el('span',{class:'fv-preview'},item.text.slice(0,40)),el('span',{class:'fv-arrow','aria-hidden':true},'›'));list.append(entry);
  }
  if(!rows.length&&snapshot().status==='ready')list.append(el('p',{class:'fv-empty'},items().length?'没有匹配的小剧场或片段':'还没有收藏，遇到喜欢的话可以留在这里。'));
 }
 async function load(){if(disposed||working||snapshot().pending)return;state.status='';await resource.load();if(disposed)return;if(snapshot().status==='ready'){const submitted=state.confirmed??(snapshot().result?.outcome==='confirmed'?state.submitted:null);if(submitted)finish(submitted);state.confirmed=null;}render();}
 function finish(command){state.status=command.kind==='favorite-remove'?'已取消收藏。':'已更新阅读标记。';if(command.kind==='favorite-remove'&&!items().some(x=>x.id===command.target.id))state.selected=null;state.submitted=null;}
 function accept(result,command){
  if(disposed)return;
  if(result?.outcome==='confirmed'){if(snapshot().status==='ready')finish(command);else{state.confirmed=command;state.status='操作已确认，列表重读失败；只重新读取，不重复提交。';}}
  else if(result?.outcome==='closed'){state.submitted=null;state.status=result.reason;}else if(result?.outcome==='rejected'){state.submitted=null;state.status='操作明确失败，收藏和阅读标记保留。'+(result.reason?' '+result.reason:'');}
  else state.status='结果尚未确认，收藏和阅读标记保留，请核对。';
 }
 async function submit(command){if(disposed||locked()||state.confirmed)return;working=true;state.submitted=command;state.status='正在处理…';render();try{accept(await resource.submit(command),command);}finally{working=false;if(!disposed)render();}}
 async function mark(item,episode){if(snapshot().status!=='ready'||snapshot().capabilities?.markRead!==true)return;await submit({kind:'favorite-read',target:{id:item.id,episodeId:episode.id,readRevision:episode.readRevision},payload:{read:!episode.read}});}
 async function remove(item){
  if(disposed||locked()||snapshot().status!=='ready'||snapshot().capabilities?.delete!==true||state.confirmed)return;
  await submit({kind:'favorite-remove',target:{id:item.id,...item.target},payload:{}});
 }
 async function check(){if(disposed||working||!snapshot().pending)return;working=true;render();try{const result=await resource.check();if(state.submitted)accept(result,state.submitted);}finally{working=false;if(!disposed)render();}}
 async function locate(item){
  if(disposed||working)return;
  if(!ctx.onLocateMessage||!item.target){state.status='原消息定位尚未接入，收藏正文仍可阅读。';render();return;}
  working=true;render();try{if(await ctx.onLocateMessage({...item.target})!==true&&!disposed)state.status='未能定位这条原消息，收藏正文仍可阅读。';}
  catch{if(!disposed)state.status='原消息读取失败，收藏正文仍可阅读。';}finally{working=false;if(!disposed)render();}
 }
 async function copy(text){
  try{if(ctx.onCopyText)await ctx.onCopyText(text);else await navigator.clipboard.writeText(text);if(!disposed){state.status='正文已复制。';render();}}
  catch{if(disposed)return;const field=el('textarea',{readonly:true,'aria-label':'可复制收藏正文'});field.value=text;const d=el('dialog',{class:'sea-v2-dialog'},field,button('关闭',()=>d.close()));root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();field.focus();field.select();}
 }
 render();void load();
 return {resource,modal:ctx.device==='desktop',chrome:true,panelWidth:760,panelHeight:'calc(100dvh - 94px)',headerHeight:103,
  back(){if(state.selected){state.selected=null;render();return true;}return false;},beforeClose(){return true;},dispose(){disposed=true;resource.dispose();root.querySelectorAll('dialog').forEach(d=>d.close());root.remove();}};
}
