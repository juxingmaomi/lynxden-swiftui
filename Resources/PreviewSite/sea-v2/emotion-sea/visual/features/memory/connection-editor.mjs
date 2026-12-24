import {el,button,note,section,field,select,toggle,confirmation} from '../../shared/controls.mjs';

// The original API profile service owns configuration and credentials.
export function paintMemoryConnections(ctx,{host,snapshot,state,submit,busy,feedback,refresh}){
 const s=snapshot(),services=s.value?.connections??[];
 if(!services.length)host.append(note(s.value?.connections?'当前没有记忆服务连接。':'记忆服务连接尚未接入。'));
 for(const service of services){
  let held=state.connections.get(service.id);
  if(!held){held={version:s.version,base:JSON.stringify(service.settings),value:structuredClone(service.settings)};state.connections.set(service.id,held);}
  if(held.version!==s.version&&JSON.stringify(held.value)===held.base){held.version=s.version;held.base=JSON.stringify(service.settings);held.value=structuredClone(service.settings);}
  const draft=held.value,profile=service.profile,ready=()=>snapshot().status==='ready'&&!busy()&&held.version===snapshot().version;
  const connection=section(service.title,toggle('使用此服务 · '+service.title,draft.enabled===true,value=>draft.enabled=value));
  if(service.id==='serein')for(const [key,label]of [['dashboardUrl','Serein 管理网页'],['sessionId','会话标识'],['windowId','窗口标识']]){
   const f=field(label,draft[key]??'');f.input.oninput=()=>draft[key]=f.input.value;connection.append(f.root);
  }
  else connection.append(note('当前模型：'+(profile?.current.config.model??service.settings.model??'未选择')));
  connection.append(button('保存 '+service.title+' 设置',()=>submit('memory-connection-save',{service:service.id},draft),{disabled:!ready()||s.capabilities.saveConnection!==true}));
  if(held.version!==s.version)connection.append(note('服务连接已更新，修改保留。'),el('details',{},el('summary',{},'最新连接设置'),el('pre',{},JSON.stringify(service.settings,null,2))),button('核对好了，保留连接修改',()=>{held.version=s.version;held.base=JSON.stringify(service.settings);refresh();},{disabled:busy()}));
  if(profile){
   const editor=held.editor??={id:'',name:'',config:structuredClone(profile.current.config),apiKey:'',models:[],sequence:0},rows=profile.profiles;
   function choose(id){editor.sequence++;const item=rows.find(item=>item.id===id);editor.id=id;editor.name=item?.name??'';editor.config=structuredClone(item?.config??profile.current.config);editor.apiKey='';editor.models=[];refresh();}
   const fold=el('details',{class:'memory-advanced','data-memory-fold':'profile:'+service.id},el('summary',{},'管理连接档案'));
   fold.append(select('已保存档案',[['','新建档案'],...rows.map(row=>[row.id,row.name+(row.id===profile.activeId?' · 当前使用':'' )])],editor.id,choose).root);
   for(const [key,label,type]of [['name','档案名称','text'],['apiKey','Key（留空保留原 Key）','password']]){const f=field(label,editor[key],type);f.input.autocomplete='off';f.input.oninput=()=>{editor[key]=f.input.value;if(key==='apiKey')editor.sequence++;};fold.append(f.root);}
   for(const key of Object.keys(profile.current.config)){const f=field(key==='endpoint'?'API 地址':'模型',editor.config[key]??'');f.input.oninput=()=>{editor.config[key]=f.input.value;editor.sequence++;};fold.append(f.root);}
   const modelList=el('div');
   if(service.id!=='serein'){
    modelList.append(select('模型列表',[['','选择模型'],...editor.models.map(id=>[id,id])],editor.config.model??'',id=>{editor.config.model=id;refresh();}).root);
    fold.append(button('拉取模型列表',async()=>{
     if(!ready()||!ctx.features.catalog)return;const own=++editor.sequence,version=snapshot().version;state.status='正在读取模型列表…';feedback();
     try{const result=await ctx.features.catalog({scope:'memory',service:service.id,profileId:editor.id,profileVersion:profile.version,expectedVersion:version,config:editor.config,apiKey:editor.apiKey,sequence:own});
      if(own!==editor.sequence||version!==snapshot().version||result.service!==service.id||result.profileId!==editor.id)return;
      editor.models=result.models;state.status='';refresh();feedback();
     }catch(error){if(own!==editor.sequence||version!==snapshot().version)return;state.status=error.message;feedback();}
    },{disabled:!ready()||s.capabilities.catalog!==true}),modelList);
   }
   const send=action=>submit('memory-profile-'+action,{service:service.id,...(editor.id?{profileId:editor.id}:{})},{profileVersion:profile.version,...(action==='save'?{name:editor.name,config:editor.config,apiKey:editor.apiKey}:{})});
   fold.append(button('保存档案',()=>send('save'),{disabled:!ready()||s.capabilities.profileSave!==true}),button('使用这份档案',()=>send('apply'),{disabled:!ready()||!editor.id||s.capabilities.profileApply!==true}),button('删除档案',async()=>{const id=editor.id,version=snapshot().version;if(await confirmation(host,'删除这份连接档案？当前运行连接仍保留。')&&id===editor.id&&version===snapshot().version)await send('delete');},{disabled:!ready()||!editor.id||s.capabilities.profileDelete!==true}));
   if(!ready())fold.querySelectorAll('input,select').forEach(input=>input.disabled=true);connection.append(fold);
  }
  if(s.capabilities.saveConnection!==true)connection.querySelectorAll(':scope > label input').forEach(input=>input.disabled=true);
  host.append(connection);
 }
}
