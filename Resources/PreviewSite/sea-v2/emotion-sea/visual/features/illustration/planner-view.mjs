import {el,button,field,select,toggle,confirmation} from '../../shared/controls.mjs';
import {requestId} from '../../../../core/request-id.mjs';
// Edit the same planner assignments and connections as 1.0; saving remains on the settings receipt.
export function plannerSettings({host,features,settings,revision,keys,hasKeys,change,render,notify}){
 const connections=settings.plannerConnections??[],assignment=settings.tagSource==='aux'?'aux':settings.tagConnectionId||'legacy';
 const root=el('section',{class:'il-section'},el('h3',{},'副 API'),select('生成 tag 使用的 API 渠道',[['aux','使用小克的副 LLM'],['legacy','原有独立接口'],...connections.map(row=>[row.id,row.name])],assignment,id=>{change('settings.tagSource',id==='aux'?'aux':'custom');change('settings.tagConnectionId',['aux','legacy'].includes(id)?'':id);}).root);
 root.append(button('原有独立接口 · '+(settings.tagModel||'未设模型'),()=>edit('legacy')), ...connections.map(row=>button(row.name+' · '+(row.model||'未设模型'),()=>edit(row.id))),button('添加渠道',()=>edit(null)));
 function edit(id){
  const legacy=id==='legacy',existing=connections.find(row=>row.id===id),keyId=legacy?'description':id||'planner_'+requestId();
  const values=legacy?{name:'原有独立接口',endpoint:settings.tagEndpoint,model:settings.tagModel,protocol:settings.tagProtocol,temperature:settings.tagTemperature,maxTokens:settings.tagMaxTokens,reasoningEffort:settings.tagReasoningEffort,timeoutSec:settings.tagTimeoutSec,stream:settings.tagStream,excludeParams:settings.tagExcludeParams}:{name:'新渠道',endpoint:'',model:'',temperature:1,maxTokens:65535,timeoutSec:180,reasoningEffort:'',stream:false,excludeParams:[],...structuredClone(existing)};
  const status=el('p',{role:'status'}),dialog=el('dialog',{class:'sea-v2-dialog il-editor','aria-label':'编辑副 API 渠道','data-planner-editor':''}),catalog=select('拉取的提示词模型',[['','请先拉取模型']],'',value=>{values.model=value;model.input.value=value;});let sequence=0;
  const control=(label,key,type='text')=>{const f=field(label,values[key]??'',type);f.input.oninput=()=>{values[key]=type==='number'?(f.input.value===''?null:Number(f.input.value)):f.input.value;if(key==='endpoint'){sequence++;catalog.input.replaceChildren(el('option',{value:''},'请先拉取模型'));}};return f;};
  const endpoint=control('接口地址','endpoint','url'),model=control('模型','model'),secret=field('副 API 密钥',keys[keyId]??'','password',{autocomplete:'new-password',placeholder:hasKeys?.[legacy?'planner':keyId]?'已保存，留空保留':'尚未设置'});
  const payload=()=>({revision,connectionId:legacy?'':keyId,endpoint:values.endpoint,...(secret.input.value.trim()?{apiKey:secret.input.value.trim()}:{})});
  const task=(label,run)=>button(label,async event=>{const current=++sequence,control=event.currentTarget;control.disabled=true;try{await run(current);}catch(error){if(current===sequence&&dialog.open)status.textContent=error.message;}finally{control.disabled=false;}});
  const load=task('拉取模型',async current=>{const result=await features.images.models(payload());if(current!==sequence||!dialog.open)return;catalog.input.replaceChildren(el('option',{value:''},'请选择模型'),...result.models.map(value=>el('option',{value},value)));status.textContent=result.models.length?'已拉取 '+result.models.length+' 个模型。':'没有获取到模型，可以手动填写。';});
  const test=task('测试渠道',async current=>{await features.images.test({...payload(),options:values});if(current===sequence&&dialog.open)status.textContent='渠道测试通过。';});
  const excluded=field('排除参数',(values.excludeParams??[]).join(', '));excluded.input.oninput=()=>values.excludeParams=excluded.input.value.split(/[\s,，]+/).filter(Boolean);
  const close=()=>{sequence++;dialog.close();dialog.remove();};
  dialog.append(el('h2',{},'副 API 渠道'),control('渠道名称','name').root,endpoint.root,...(legacy?[select('提示词协议',[['xiaoke','小克'],['baibai','原版规划']],values.protocol??'baibai',value=>values.protocol=value).root]:[]),secret.root,model.root,catalog.root,control('温度','temperature','number').root,control('最大输出 Token','maxTokens','number').root,control('超时（秒）','timeoutSec','number').root,control('思考强度','reasoningEffort').root,toggle('流式传输',values.stream,value=>values.stream=value),excluded.root,load,test,status,button('完成',()=>{
   if(legacy)for(const [key,name]of Object.entries({endpoint:'tagEndpoint',model:'tagModel',protocol:'tagProtocol',temperature:'tagTemperature',maxTokens:'tagMaxTokens',reasoningEffort:'tagReasoningEffort',timeoutSec:'tagTimeoutSec',stream:'tagStream',excludeParams:'tagExcludeParams'}))change('settings.'+name,values[key]);
   else change('settings.plannerConnections',existing?connections.map(row=>row.id===id?{...row,...values}:row):[...connections,{...values,id:keyId}]);
   if(secret.input.value.trim())keys[keyId]=secret.input.value.trim();else delete keys[keyId];close();render();
  }),button('取消',close));
  if(id&&!legacy)dialog.append(button('删除渠道',async()=>{if(!await confirmation(dialog,'删除渠道「'+values.name+'」？'))return;change('settings.plannerConnections',connections.filter(row=>row.id!==id));if(settings.tagConnectionId===id){change('settings.tagConnectionId','');change('settings.tagSource','aux');}delete keys[keyId];close();render();}));
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});host.append(dialog);dialog.showModal();
 }
 return root;
}
