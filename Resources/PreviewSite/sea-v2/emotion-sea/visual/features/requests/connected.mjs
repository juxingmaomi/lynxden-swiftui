import {el,button,begin,loadStyle,field,note,segmented} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {categories} from './model.mjs';
import {projectRequest,requestSourceLabel} from './projection.mjs';
import {strictFeaturePort,resourceMessage,resourceActions} from '../engawa/port.mjs';

export function mountConnectedRequests(ctx){
 loadStyle(new URL('./requests.css',import.meta.url));const root=begin(ctx.host,'requests');root.dataset.pageTitle='请求记录';root.dataset.featureDepth='2';
 const directory=ctx.device==='phone'&&ctx.subsection==='categories',s=ctx.state.get('connected-requests')??{mode:'sent',page:0,search:'',debug:false,showBody:!directory,open:new Set()};ctx.state.set('connected-requests',s);let disposed=false;
 const resource=createFeatureResource({scope:'requests',port:strictFeaturePort(ctx.features),onChange:render});
 function select(id){s.mode=id;s.page=0;s.search='';s.showBody=true;render();}
 function render(){if(disposed)return;root.replaceChildren();const x=resource.snapshot(),menu=el('div',{class:'sv-request-menu',hidden:s.showBody}),body=el('div',{class:'sv-request-body',hidden:!s.showBody});
  if(directory){for(const[id,label]of categories)menu.append(button(label,()=>select(id),{'data-category':id,'aria-label':label}));root.append(menu);}
  const title=el('h2',{tabIndex:-1},categories.find(([key])=>key===s.mode)?.[1]??'请求记录'),search=field('搜索请求记录',s.search,'search');search.input.oninput=()=>{s.search=search.input.value;s.page=0;paintList(list,x);};
  const debug=el('input',{type:'checkbox','aria-label':'显示请求 JSON'});debug.checked=s.debug;debug.onchange=()=>{s.debug=debug.checked;paintList(list,x);};const list=el('div',{class:'sv-request-list'});body.append(directory?title:segmented('请求记录页签',categories,s.mode,select),search.root,el('label',{},debug,' 排查用 · 显示 JSON'),list);root.append(body);paintList(list,x);root.append(el('p',{class:'sf-status',role:'status'},resourceMessage(x)));resourceActions(root,resource,button,el);
 }
 function paintList(list,x){if(disposed)return;list.replaceChildren();const records=(x.value?.records??[]).map(projectRequest),values=records.filter(r=>(s.mode==='diagnostics'?r.failed:r.category===s.mode)&&`${r.lead} ${r.model}`.includes(s.search.trim()));
  if(!values.length&&x.status==='ready'&&x.value)list.append(note('没有找到请求记录'));
  for(const record of values.slice(0,(s.page+1)*2)){const detail=el('details',{class:'sv-request-record','data-record':record.id,open:s.open.has(record.id)}),summary=el('summary',{},el('span',{class:'sv-request-when'},record.time),el('span',{class:'sv-request-chip'},record.mode),record.failed?el('span',{class:'sv-request-failed'},'失败'):null,el('span',{class:'sv-request-lead'},record.lead));detail.append(summary);let loaded=false;
   const fill=()=>{if(!detail.open||loaded||disposed)return;loaded=true;s.open.add(record.id);detail.append(note(record.model+' · '+requestSourceLabel(record.source)));if(x.capabilities.details!==true){detail.append(note('请求详情尚未接入或没有查看权限'));return;}
    if(record.tokens!=null)detail.append(note('估算 '+record.tokens+' Token'));if(record.recall!=null)detail.append(note('找回记忆 '+record.recall+' 条'));
    if(record.actualRequests.length)for(const request of record.actualRequests){const section=el('details',{class:'sv-request-outbound','data-request-sequence':request.sequence,open:record.actualRequests.length===1},el('summary',{},'实际请求 '+request.sequence+' · '+[request.format,request.status,request.state].filter(v=>v!=null&&v!=='').join(' · ')),note(request.model));appendBlocks(section,request.blocks);detail.append(section);}
    else appendBlocks(detail,record.blocks);
    if(record.runtime.length)detail.append(el('details',{class:'sv-request-runtime'},el('summary',{},'运行信息 · 非发送正文'),...record.runtime.map(row=>el('p',{},row.title+'：'+row.text))));
    if(s.debug)detail.append(el('details',{class:'sv-request-raw'},el('summary',{},'本次请求 JSON · 安全展示字段'),el('pre',{},JSON.stringify(record,null,2))));
   };detail.addEventListener('toggle',()=>{if(detail.open)fill();else s.open.delete(record.id);});list.append(detail);if(detail.open)fill();
  }
  if(values.length>(s.page+1)*2)list.append(button('加载更早记录',()=>{s.page++;paintList(list,resource.snapshot());}));else if(x.value?.nextCursor)list.append(button('读取更早记录',()=>resource.submit({kind:'requests-more',target:{catalogId:x.value.catalogId,cursor:x.value.nextCursor},payload:{category:s.mode,cursor:x.value.nextCursor}}),{disabled:x.status!=='ready'||!!x.pending||x.capabilities.more!==true||!x.value.catalogId}));
 }
 function appendBlocks(host,blocks){if(!blocks.length)host.append(note('这条记录没有可查看的正文'));for(const block of blocks){const section=el('details',{class:'sv-request-block',open:block.kind==='current'},el('summary',{},block.title));if(block.toolResultOmitted)section.append(note('工具结果正文已省略'));if(block.text)section.append(el('pre',{},block.text));for(const item of block.items)section.append(el('details',{class:'sv-request-block'},el('summary',{},item.title||'片段'),el('pre',{},item.text)));host.append(section);}}
 render();if(['unread','loading'].includes(resource.snapshot().status)&&!resource.snapshot().pending)resource.load();return{resource,back(){if(!directory||!s.showBody)return false;s.showBody=false;render();root.querySelector('[data-category="'+s.mode+'"]').focus();return true;},getBackPreview(){if(!directory||!s.showBody)return null;const menu=el('div',{class:'sv-request-menu'});for(const[id,label]of categories)menu.append(button(label,()=>{},{'data-category':id}));return menu;},beforeClose(){return true;},dispose(){disposed=true;resource.dispose();root.remove();}};
}
