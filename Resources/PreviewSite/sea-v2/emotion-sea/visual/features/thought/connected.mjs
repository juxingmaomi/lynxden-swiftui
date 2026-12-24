import {begin,loadStyle,el,button,note} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';

const states={growing:'在想',resting:'搁着',settled:'想通了',discarded:'放下了'};
export function mountConnectedThought(ctx){
 const root=begin(ctx.host,'thought');loadStyle(new URL('./page.css',import.meta.url));root.dataset.featureDepth='2';
 const store=ctx.state??new Map(),state=store.get('thought.connected')??{selected:'',query:'',filter:'',message:''};store.set('thought.connected',state);
 let resource,disposed=false,working=false;const quiet=text=>el('p',{class:'thought-muted'},text),snapshot=()=>resource.snapshot(),locked=()=>working||!!snapshot().pending||snapshot().issue==='saved-refresh';
 resource=createFeatureResource({scope:'thought',port:ctx.features,onChange:()=>render()});
 function status(){const s=snapshot();if(s.pending)return '开关保存结果待核对，不会重复提交。';if(s.issue==='saved-refresh')return '开关已确认，念头池尚未读回；只重新读取，不重复保存。';if(state.message)return state.message;return ({unread:'尚未读取念头池。',loading:'正在读取念头池…',failed:'念头池读取失败，已读内容仍保留。',expired:'登录已过期，已读内容仍保留。',unavailable:'念头池接口尚未接入。'})[s.status]??'';}
 function render(){
  if(disposed)return;const s=snapshot(),value=s.value,items=value?.items??[],pocket=value?.pocket??[],selected=items.find(item=>item.id===state.selected),toggle=el('input',{type:'checkbox',role:'switch','aria-label':'开启念头池',disabled:locked()||s.status!=='ready'||s.capabilities.save!==true||typeof value?.enabled!=='boolean'||value?.poolId==null});toggle.checked=(s.pending?.kind==='thought-settings'?s.pending.payload.enabled:value?.enabled)===true;toggle.onchange=()=>save(toggle.checked);
  const search=el('input',{type:'search',placeholder:'找一个念头…','aria-label':'搜索念头',maxlength:200}),filter=el('select',{'aria-label':'筛选状态'},el('option',{value:''},'所有状态'),...Object.entries(states).map(([id,title])=>el('option',{value:id},title)));search.value=state.query;filter.value=state.filter;
  const form=el('form',{class:'thought-filters'},search,filter,el('button',{type:'submit'},'查找'));form.onsubmit=e=>{e.preventDefault();state.query=search.value.trim();render();};filter.onchange=()=>{state.filter=filter.value;render();};
  const matches=items.filter(item=>(!state.query||(item.title+' '+item.text).includes(state.query))&&(!state.filter||item.status===state.filter)),list=el('div',{class:'thought-list'}),detail=el('section',{class:'thought-detail','aria-label':'念头详情'}),pocketItems=el('div',{class:'thought-pocket-items'});
  for(const id of pocket){const item=items.find(item=>item.id===id);pocketItems.append(button(item?.title??id,()=>show(id),{class:'thought-pocket-item'}));}
  if(!pocket.length)pocketItems.append(quiet(value?'口袋空着。小克可以选最多三个念头。':'口袋尚未读到。'));
  for(const item of matches)list.append(button('',()=>show(item.id),{class:'thought-row','data-thought-id':item.id,'aria-pressed':String(item.id===state.selected)}));matches.forEach((item,index)=>list.children[index].append(el('div',{class:'thought-section-title'},el('strong',{},item.title),el('span',{class:'thought-badge'},states[item.status]??item.status)),el('p',{class:'thought-excerpt'},item.text),quiet(`${item.updatedAt??'更新时间未读到'} · ${item.history?.length??item.historyCount??'未知'} 次变化`)));
  if(!matches.length)list.append(quiet(state.query||state.filter?'没有找到匹配的念头。':value?'第一颗念头，还在路上。':'念头尚未读到。'));
  if(selected)paintDetail(detail,selected,items);else detail.append(el('div',{class:'thought-empty'},el('span',{class:'thought-seed','aria-hidden':'true'},'✧'),el('h3',{},state.selected?'这个念头已不在当前列表':'选一个念头，看看它的变化'),quiet('正文、旧版本、连线和来源，都会在这里。')));
  root.replaceChildren(el('div',{class:'thought-view'},el('div',{class:'thought-top'},el('div',{},el('span',{class:'thought-eyebrow'},'留一点余地，给还在长大的想法'),el('h2',{},'念头池'),quiet('一个念头，可以慢慢变成另一个样子。')),el('label',{class:'thought-switch'},toggle,el('span',{},'念头池'))),el('p',{class:'thought-notice',role:'status'},status()),el('details',{class:'thought-help'},el('summary',{},'它会带给小克什么？'),quiet('只自动带入口袋标题；正文、旧版本与来源按需读取。打开查看不会消耗口袋。'),quiet('关闭后停止保存和带入，已有内容仍可查看。'),button('查看固定提示词',()=>ctx.navigate?.('prompt'))),el('section',{class:'thought-pocket','aria-label':'口袋'},el('div',{class:'thought-section-title'},el('h3',{},'口袋'),el('span',{class:'thought-count'},value?pocket.length+' / 3':'尚未读到')),quiet('下次聊天或醒来，先带上这些标题。'),pocketItems,quiet('成功交付一次后从口袋取出，念头本身会留下。')),el('div',{class:'thought-columns'},el('section',{class:'thought-library'},el('div',{class:'thought-section-title'},el('h3',{},'慢慢想'),el('span',{class:'thought-count'},value?matches.length:'未知'),button('刷新',()=>load(),{class:'thought-refresh',disabled:working||!!s.pending})),form,list),detail)));
  if(s.pending)root.append(button('核对开关结果',()=>check(),{disabled:working,'data-thought-check':''}));else if(s.status!=='ready')root.append(button('重新读取',()=>load(),{disabled:working,'data-thought-reload':''}));
 }
 function paintDetail(detail,item,items){
  detail.append(el('div',{class:'thought-section-title'},el('span',{class:'thought-badge'},states[item.status]??item.status),quiet(item.version==null?'版本尚未读到':'第 '+item.version+' 版')),el('h2',{},item.title),quiet('更新于 '+(item.updatedAt??'尚未读到')+' · '+item.id),el('div',{class:'thought-prose'},item.text));
  const history=el('details',{},el('summary',{},'一路怎么想过来 · '+(item.history?.length??item.historyCount??'未知')));for(const old of item.history??[])history.append(el('details',{class:'thought-version'},el('summary',{},'第 '+old.version+' 版 · '+(old.updatedAt??'')),el('strong',{},old.title??item.title),el('div',{class:'thought-prose'},old.text),quiet(old.reason??'')));if(!item.history?.length)history.append(quiet(item.history?'还没有更早的变化。':'旧版本尚未读到。'));
  const links=el('details',{},el('summary',{},'连线 · '+(item.links?.length??0)));for(const link of item.links??[])links.append(button(link.title??items.find(other=>other.id===link.id)?.title??link.id,()=>show(link.id),{class:'thought-link'}),quiet(link.note??''));if(!item.links?.length)links.append(quiet('还没有和其他念头连起来。'));
  const refs=el('details',{},el('summary',{},'回忆与原话 · '+(item.references?.length??0)));for(const ref of item.references??[]){const material=el('div');refs.append(el('section',{class:'thought-reference'},el('strong',{},ref.title),quiet(ref.id+' · '+(ref.at??'读取时间未读到')),button('按需展开原文',async event=>{
   if(!snapshot().capabilities.material||!ctx.features.material){
    material.replaceChildren(ref.text==null?quiet(ref.reason??'原文尚未读到。'):el('pre',{class:'thought-source'},ref.text));return;
   }
   const control=event.currentTarget,{value,version}=snapshot();
   control.disabled=true;material.replaceChildren(quiet('正在读取原文…'));
   try{
    const data=await ctx.features.material({poolId:value.poolId,itemId:item.id,referenceId:ref.id,version});
    if(disposed||!material.isConnected)return;
    if(data.itemId!==item.id||data.referenceId!==ref.id||data.version!==snapshot().version)throw Error('stale');
    material.replaceChildren(quiet(data.changed?'材料与引用时不同，以下是当前内容。':'当前材料'),el('pre',{class:'thought-source'},JSON.stringify(data.material,null,2)));
   }catch(e){material.replaceChildren(quiet(e.status===423?'材料尚未解封。':'材料读取失败，请刷新后核对。'));}
   finally{control.disabled=false;}
  }),material));}if(!item.references?.length)refs.append(quiet('还没有引用材料。'));
  const concerns=el('details',{},el('summary',{},'关联线头与约定 · '+(item.schedules?.length??0)));for(const entry of item.schedules??[])concerns.append(el('strong',{},(entry.completed?'✓ ':'')+entry.title),quiet(entry.dueAt??''));if(!item.schedules?.length)concerns.append(quiet('这个念头暂时没有预约。'));detail.append(history,links,refs,concerns);
 }
 function show(id){state.selected=id;render();if(ctx.device==='phone')root.querySelector('.thought-detail')?.scrollIntoView({block:'start',behavior:'instant'});}
 function accept(result){if(disposed)return;if(result.outcome==='confirmed')state.message='开关已确认。';else if(result.outcome==='closed')state.message='原请求已封存；请核对最新开关。';else if(result.outcome==='rejected')state.message='开关明确失败，原开关和记录仍保留。'+(result.reason?' '+result.reason:'');else state.message='开关保存结果待核对，不会重复提交。';}
 async function save(enabled){const s=snapshot();if(locked()||s.status!=='ready'||s.capabilities.save!==true||s.value?.poolId==null)return;working=true;state.message='正在保存开关…';render();try{accept(await resource.submit({kind:'thought-settings',target:{poolId:s.value.poolId},payload:{enabled}}));}finally{working=false;render();}}
 async function check(){if(working||!snapshot().pending)return;working=true;render();try{accept(await resource.check());}finally{working=false;render();}}
 async function load(){if(disposed||working||snapshot().pending)return;state.message='';await resource.load();render();}
 render();void load();return {resource,beforeClose:()=>true,back(){if(state.selected){state.selected='';render();return true;}return false;},dispose(){disposed=true;resource.dispose();root.remove();}};
}
