import {el,button,begin,loadStyle,section} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {usageGauges,usageCapability,usageStatus,usageModelText} from './model.mjs';

export function mountConnectedUsage(ctx){
 loadStyle(new URL('./usage.css',import.meta.url));const root=begin(ctx.host,'usage');root.setAttribute('aria-label','安心刻度');
 const gauges=el('div',{class:'sv-usage-gauges'}),modelControls=el('div',{class:'sv-usage-model-controls'}),menu=el('section',{class:'sv-usage-model-menu',hidden:true,'aria-label':'模型与力度选择'}),status=el('div',{class:'sf-status',role:'status'});
 root.append(gauges,modelControls,menu,status);
 let disposed=false,menuOpen=false,sequence=0,catalogController,notice='';
 const resource=createFeatureResource({scope:'usage',port:ctx.features,onChange:paint});
 function can(name){return usageCapability(resource.snapshot(),name);}
 function closeMenu(){menuOpen=false;sequence++;catalogController?.abort();menu.hidden=true;menu.replaceChildren();}
 function accept(result){if(disposed)return;notice=result.outcome==='closed'?result.reason:result.outcome==='confirmed'?'模型设置已保存。':result.outcome==='rejected'?'未保存，当前模型保留。':'更改结果待核对，当前模型保留。';paint();}
 async function select(kind,key,id,routeVersion){
  if(resource.snapshot().value?.routeVersion!==routeVersion){closeMenu();notice='连接已变化，请重新读取可选模型。';paint();return;}
  if(!can(key==='model'?'selectModel':'selectEffort'))return;
  closeMenu();accept(await resource.submit({kind,target:{routeVersion},payload:{[key]:id}}));
 }
 async function openMenu(){
  if(menuOpen){closeMenu();return;}
  if(typeof ctx.features.catalog!=='function'||!can('selectModel')&&!can('selectEffort'))return;
  menuOpen=true;const token=++sequence,value=resource.snapshot().value??{},routeVersion=value.routeVersion;
  catalogController?.abort();catalogController=new AbortController();const signal=catalogController.signal;
  menu.hidden=false;menu.replaceChildren(el('p',{role:'status'},'正在读取可选模型…'),button('关闭选择',closeMenu));
  try{
   const result=await ctx.features.catalog({scope:'usage',routeVersion,model:value.model,effort:value.effort},{signal});
   if(disposed||!menuOpen||token!==sequence)return;
   if(resource.snapshot().value?.routeVersion!==routeVersion){menu.replaceChildren(el('p',{role:'status'},'连接已变化，请关闭后重新读取。'),button('关闭选择',closeMenu));return;}
   const choices=el('div',{class:'sv-usage-model-options'});
   if(can('selectModel'))choices.append(section('模型',...(result.models??[]).filter(item=>typeof item.id==='string'&&item.id).map(item=>button(item.label??item.id,()=>void select('usage-select-model','model',item.id,routeVersion),{'data-model-id':item.id,'aria-pressed':String(item.id===value.model)}))));
   if(can('selectEffort'))choices.append(section('力度',...(result.efforts??[]).filter(item=>typeof item.id==='string'&&item.id).map(item=>button(item.label??item.id,()=>void select('usage-select-effort','effort',item.id,routeVersion),{'data-effort-id':item.id,'aria-pressed':String(item.id===value.effort)}))));
   menu.replaceChildren(choices.querySelector('button')?choices:el('p',{},'当前连接没有可选模型或力度。'),button('关闭选择',closeMenu));
  }catch{
   if(disposed||!menuOpen||token!==sequence||signal.aborted)return;
   menu.replaceChildren(el('p',{role:'status'},'模型读取失败，关闭后可以重新打开。'),button('关闭选择',closeMenu));
  }
 }
 function paint(){
  if(disposed)return;
  const snapshot=resource.snapshot(),value=snapshot.status==='ready'?snapshot.value??{}:{};
  gauges.replaceChildren(...usageGauges(snapshot).map(gauge=>{
   const fill=el('div',{class:'sv-usage-fill'+(gauge.amber?' is-amber':''),hidden:gauge.percent==null});if(gauge.percent!=null)fill.style.width=gauge.percent+'%';
   return el('div',{class:'sv-usage-gauge','data-gauge':gauge.key},el('div',{class:'sv-usage-top'},el('span',{},gauge.label),el('span',{class:'sv-usage-value'},el('strong',{},gauge.text),el('small',{},gauge.detail))),el('div',{class:'sv-usage-track'},fill));
  }));
  const catalogAvailable=typeof ctx.features.catalog==='function';
  modelControls.replaceChildren(button(usageModelText(value),()=>void openMenu(),{'data-usage-model-menu':'',disabled:!catalogAvailable||!can('selectModel')&&!can('selectEffort')}),el('span',{},'力度 · '+(value.effort||'未知')));
  status.replaceChildren(snapshot.issue==='saved-refresh'?'已保存，用量读取失败，请重新读取。':notice||usageStatus(snapshot));
  if(snapshot.pending)status.append(button('核对模型更改',async()=>accept(await resource.check())));
  else if(['unread','failed'].includes(snapshot.status)||snapshot.issue)status.append(button('重新读取用量',()=>{notice='';void resource.load();}));
 }
 paint();void resource.load();
 return {resource,chrome:ctx.device==='desktop'?false:undefined,dismissOutside:ctx.device==='desktop',dispose(){disposed=true;closeMenu();resource.dispose();root.remove();}};
}
