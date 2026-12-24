import {el,button} from '../shared/dom.mjs';

export function paintWorkContext(host,session){
 const context=session.context,count=value=>value===null?'未知':value.toLocaleString('zh-CN');
 host.append(el('p',{class:'sw-context-rate'},context.rate===null?'--%':(context.rate*100).toLocaleString('zh-CN',{maximumFractionDigits:1})+'%'),
  el('p',{class:'sw-empty'},context.rate===null?'还没有可计算命中率的用量记录。':'最近一轮的缓存命中率，只算这个工作会话，和小克分开。'));
 const engine=session.engine==='codex'?'Codex':'Claude Code';
 for(const [label,value]of [['缓存读取',count(context.read)],['未缓存输入',count(context.uncached)],['当前上下文占用','未知'],['工作会话',session.title],['上下文整理',context.compacted?'已由 '+engine+' 整理':'未收到整理记录']])host.append(el('p',{class:'sw-context-row'},el('span',{},label),el('span',{},value)));
 host.append(el('details',{class:'sw-thinking'},el('summary',{},'?'),el('p',{},'命中率取自最近一轮答复的 Token 用量。工作上下文由 '+engine+' 管理，当前占用没有可靠数据；累计用量不会当作当前占用。')));
}

export function paintWorkPermissions({host,resource,session,perform}){
 const value=resource.snapshot().value,choices=value.permissionModes;
 if(!choices?.length)return;
 if(session){
  host.append(el('p',{class:'sw-empty'},'运行中的任务保持原权限，修改从下一轮生效。'));
  for(const choice of choices){const action=button(choice.name,()=>perform('work-select-permission',{sessionId:session.id},{permissionMode:choice.id}),{'aria-pressed':String(session.permissionMode===choice.id),disabled:session.archived||!resource.can('work-select-permission',{sessionId:session.id})});host.append(action);}
 }
 const defaults=el('select',{'aria-label':'新会话默认权限'},...choices.map(choice=>el('option',{value:choice.id},choice.name)));
 defaults.value=value.defaultPermissionMode;defaults.disabled=!resource.can('work-default-permission');defaults.onchange=()=>perform('work-default-permission',{}, {permissionMode:defaults.value});host.append(el('label',{},'新会话默认权限',defaults));
}
