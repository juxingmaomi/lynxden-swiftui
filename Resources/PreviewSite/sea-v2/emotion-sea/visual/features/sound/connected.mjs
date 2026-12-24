import {begin,loadStyle,el,button,field,toggle,select,confirmation} from '../../shared/controls.mjs';
import {tabs,processGroups} from './model.mjs';
import {createMediaSession} from './media-session.mjs';
import {featureAudio} from './feature-audio.mjs';
import {mountPage as mountMusic} from '../music/page.mjs';
import {mountPage as mountCall} from '../call/page.mjs';

export function mountConnectedSound(ctx){
 const root=begin(ctx.host,'sound');loadStyle(new URL('./page.css',import.meta.url));
 const footer=el('div',{class:'so-footer'});let disposed=false,confirming=false,child=null,session,saveButton,actions=[];
 session=createMediaSession(ctx,'sound','soundId',render);const state=session.state;const audio=featureAudio(ctx.state??new Map(),'sound.audio',reason=>{if(!['timeupdate','durationchange'].includes(reason))render();});
 state.profileDrafts??=new Map();
 state.mode=tabs.some(([id])=>id===ctx.subsection)?ctx.subsection:state.mode??(ctx.device==='desktop'?'music':'');
 const row=(...items)=>el('div',{class:'so-actions'},...items),heading=(title,...items)=>el('section',{class:'so-section'},el('h3',{},title),...items);
 const value=()=>session.snapshot().value??{},draft=()=>state.draft??{};
 const currentProfile=()=>{const id=state.selectedProfile??draft().profile;return typeof id==='string'&&id.trim()?(value().catalog?.profiles??[]).find(item=>item.id===id):null;};
 function profileDraft(){const id=state.selectedProfile??draft().profile??'';if(!state.profileDrafts.has(id))state.profileDrafts.set(id,{name:'',apiKey:''});return state.profileDrafts.get(id);}
 function profileAudioReady(){const catalog=value().catalog??{},profile=currentProfile(),voice=draft().voice,model=draft().model;return !!profile&&catalog.profileId===profile.id&&typeof voice==='string'&&!!voice.trim()&&typeof model==='string'&&!!model.trim()&&(catalog.voices??[]).some(item=>item.id===voice)&&(catalog.models??[]).some(item=>item.id===model);}
 function canSaveSettings(){const settings=value().settings??{},unchangedAudio=['profile','voice','model'].every(key=>draft()[key]===settings[key]);return session.canSave('sound-settings')&&(unchangedAudio||profileAudioReady());}
 const profileEditable=()=>state.draft!==null&&Object.hasOwn(draft(),'profile')&&session.snapshot().capabilities['sound-profile-save']===true;
 const profileSelectable=()=>state.draft!==null&&Object.hasOwn(draft(),'profile')&&['sound-profile-save','sound-profile-activate'].some(kind=>session.snapshot().capabilities[kind]===true);
 async function ask(message){confirming=true;const approved=await confirmation(root,message);confirming=false;return approved;}
 function update(){if(saveButton)saveButton.disabled=!canSaveSettings();for(const item of actions)item.node.disabled=item.blocked();}
 function input(label,key,type='text',object=draft(),settings=true){
  const control=field(label,object[key]??'',type);control.input.disabled=settings&&(state.draft===null||!Object.hasOwn(object,key));
  control.input.oninput=()=>{object[key]=type==='number'?Number(control.input.value):control.input.value;update();};return control.root;
 }
 function check(label,key,object=draft()){
  const control=toggle(label,object[key]===true,v=>{object[key]=v;update();});control.querySelector('input').disabled=state.draft===null||typeof object[key]!=='boolean';return control;
 }
 function choice(label,key,items,object=draft(),settings=true){
  const allowed=()=>!settings||!['voice','model'].includes(key)||session.snapshot().capabilities['sound-settings']===true;
  const control=select(label,[['','请选择'],...items.map(item=>[item.id,item.label??item.name??item.id])],object[key]??'',v=>{if(!allowed())return;object[key]=v;update();});control.input.disabled=!allowed()||settings&&(state.draft===null||!Object.hasOwn(object,key))||!items.length;return control.root;
 }
 function action(label,kind,payload=()=>({}),options={}){
  const {target=()=>({}),generated=false,disabled=()=>false,...attrs}=options,blocked=()=>!session.can(kind)||Object.values(target()).some(id=>typeof id!=='string'||!id.trim())||generated&&session.dirty()||(typeof disabled==='function'?disabled():disabled);
  if(['voice-preview-play','sound-asset-play','sound-favorite-play'].includes(kind)){const t=target(),item=kind==='voice-preview-play'?value().preview:kind==='sound-asset-play'?value().assets?.find(a=>a.id===t.assetId):value().favorites?.find(a=>a.id===t.favoriteId),ready=()=>!!item?.url&&session.snapshot().status==='ready'&&!Object.values(t).some(id=>typeof id!=='string'||!id.trim())&&!disabled();return button(label,()=>{if(ready())void audio.player.play(item.url,item);},{'data-media-action':kind,...attrs,disabled:!ready()});}const node=button(label,()=>{if(kind==='voice-preview-stop')audio.player.stop();if(!blocked())void session.submit(kind,payload(),{target:target()});},{'data-media-action':kind,...attrs});actions.push({node,blocked});node.disabled=blocked();return node;
 }
 function status(){
  const s=session.snapshot(),partial=s.status==='ready'&&!profileSelectable()?'声音配置与试听尚未接入；'+(s.capabilities['sound-settings']===true?'可以保存已有播放偏好。':'已有偏好仅供查看。'):'',box=el('div',{class:'so-status',role:'status','data-media-status':'sound'},session.message()||audio.player.error||partial);
  if(s.pending)box.append(button('核对原请求',()=>session.check(),{'data-media-action':'check',disabled:s.working}));
  else if(['failed','expired','unavailable'].includes(s.status)||s.issue)box.append(button(s.issue==='saved-refresh'?'只重读':'重新读取',()=>session.load(),{'data-media-action':'read'}));
  if(session.conflict())box.append(el('p',{},'另一端设置或对象已变化，请核对最新设置。'),el('details',{},el('summary',{},'最新设置'),el('pre',{},JSON.stringify(value().settings,null,2))),button('核对好了，保留我的设置',()=>session.rebase(),{disabled:session.locked()}));
  return box;
 }
 function voice(){
  const catalog=value().catalog??{},profile=currentProfile(),editor=profileDraft(),ownsCatalog=!!profile&&catalog.profileId===profile.id;
  if(ownsCatalog)draft().profile=profile.id;
  const name=field('配置名称',editor.name),key=field('API Key',editor.apiKey,'password',{placeholder:profile?.hasCredential?'已配置；填写新密钥才替换':'填写新配置密钥',autocomplete:'off'});
  name.input.disabled=key.input.disabled=!profileEditable();name.input.oninput=()=>{if(!profileEditable())return;editor.name=name.input.value;update();};key.input.oninput=()=>{if(!profileEditable())return;editor.apiKey=key.input.value;update();};
  const profiles=select('已保存的 API',[['','新配置'],...(catalog.profiles??[]).map(item=>[item.id,item.name??item.id])],state.selectedProfile??draft().profile??'',id=>{if(!profileSelectable())return;state.selectedProfile=id;render();});profiles.input.disabled=!profileSelectable();
  const newProfile=button('新建',()=>{if(!session.can('sound-profile-save')||!profileEditable())return;state.selectedProfile='';render();},{disabled:!session.can('sound-profile-save')||!profileEditable(),'data-media-action':'sound-profile-new'});
  const saveProfile=button('保存配置',async()=>{
   if(profileSaveBlocked())return;const current=currentProfile(),name=editor.name,apiKey=editor.apiKey;
   const result=await session.submit('sound-profile-save',{name,...(apiKey?{apiKey}:{})},{target:current?{profileId:current.id}:{},clear:[{object:editor,key:'apiKey',value:apiKey}]});if(result.savedId)state.selectedProfile=result.savedId;render();
  },{'data-media-action':'sound-profile-save'}),profileSaveBlocked=()=>!session.can('sound-profile-save')||!profileEditable()||!editor.name?.trim()||!!(state.selectedProfile??draft().profile)&&!currentProfile();actions.push({node:saveProfile,blocked:profileSaveBlocked});saveProfile.disabled=profileSaveBlocked();
  const deleteProfile=button('删除',async()=>{
   const current=currentProfile(),s=session.snapshot();if(!session.can('sound-profile-delete')||!current)return;
   const target={soundId:s.value.soundId,profileId:current.id},version=s.version;
   if(!await ask('删除这份声音配置？')){render();return;}
   if(!session.can('sound-profile-delete')||session.snapshot().version!==version||value().soundId!==target.soundId||currentProfile()?.id!==target.profileId){state.notice='配置或版本已变化，请重新核对。';render();return;}
   await session.submit('sound-profile-delete',{}, {target:{profileId:target.profileId}});
  },{'data-media-action':'sound-profile-delete',disabled:!session.can('sound-profile-delete')||!profile});
  root.append(el('h2',{},'小克的声音'),heading('ElevenLabs 积分',action('刷新积分','sound-credits'),el('p',{class:'so-muted'},value().credits==null?'尚未读到积分。':'剩余 '+value().credits.remaining+' / '+value().credits.limit)),
   heading('ElevenLabs',check('开启语音','enabled'),profiles.root,row(newProfile,action('使用这份','sound-profile-activate',()=>({}),{target:()=>({profileId:currentProfile()?.id}),disabled:()=>!currentProfile()}),deleteProfile),
    name.root,key.root,row(saveProfile,button('读取最新列表',()=>session.load(),{'data-media-action':'read'})),
    action('读取我的音色','sound-voice-catalog',()=>({}),{target:()=>({profileId:currentProfile()?.id}),disabled:()=>!currentProfile()}),choice('音色','voice',ownsCatalog?catalog.voices??[]:[]),choice('语音模型','model',ownsCatalog?catalog.models??[]:[]),el('details',{class:'so-fold'},el('summary',{},'音色微调'),input('稳定度','stability','number'),input('相似度','similarity','number'),input('表达标签','tags'))),
   heading('播放方式',check('新回复自动朗读','autoRead'),choice('朗读范围','range',[{id:'voice',label:'只读语音标签'},{id:'body',label:'朗读回复正文'}]),input('人声音量','volume','number'),check('空间声音','spatial')),
   heading('试听',input('试听文字','previewText','textarea',state.form,false),row(action('生成试听','voice-preview',()=>({text:state.form.previewText,voiceId:draft().voice,modelId:draft().model}),{target:()=>({profileId:currentProfile()?.id}),generated:true,disabled:()=>!state.form.previewText?.trim()||!profileAudioReady()}),action('停止','voice-preview-stop',()=>({jobId:value().preview?.jobId}),{disabled:()=>!value().preview?.jobId})),el('p',{class:'so-muted'},value().preview?.status??'尚无试听；生成与播放都需要明确操作。'),action('播放试听','voice-preview-play',()=>({jobId:value().preview?.jobId}),{disabled:()=>!value().preview?.jobId})));
 }
 function process(){
  root.append(el('h2',{},'声音处理'));const values=draft().values??{};
  for(const [title,fields]of processGroups){const section=heading(title);for(const [label,key,type]of fields)section.append(type==='check'?check(label,key,values):input(label,key,type,values));
   if(title==='素材与混音')section.append(choice('气息素材','breathAsset',value().assets??[],values),choice('气息位置','breathPosition',[{id:'before',label:'开口前'},{id:'between',label:'句间停顿'}],values),choice('背景氛围','ambient',value().assets??[],values));
   if(title==='声音盒')section.append(action('开启场景音效','sound-scene-start',()=>({}),{generated:true}),action('停止场景音效','sound-scene-stop'));root.append(section);
  }
  const rules=draft().rules,fold=el('details',{class:'so-fold'},el('summary',{},'场景音效规则'),button('添加规则',()=>{rules.push({match:'',asset:''});render();},{disabled:!Array.isArray(rules)}));
  for(const rule of rules??[])fold.append(input('规则匹配文字','match','text',rule),choice('规则素材分类','asset',value().categories??[],rule),button('删除规则',()=>{rules.splice(rules.indexOf(rule),1);render();}));root.append(fold);
 }
 function assets(){
  const category=()=>choice('分类','category',[{id:'generic',label:'其他素材'},{id:'kiss',label:'亲盒 · 通用'},{id:'breath',label:'气息'},{id:'ambience',label:'背景氛围'},{id:'water',label:'水声'}],state.form,false);
  const file=field('上传录音或素材','','file',{accept:'audio/*'});file.input.onchange=()=>{state.form.assetFile=file.input.files[0]??null;state.form.fileSequence=(state.form.fileSequence??0)+1;state.notice=state.form.assetFile?'已选择素材，文件只保留在本页内存，尚未上传。':'未选择素材。';render();};
  const saveAsset=button('保存素材',()=>{
   if(!session.can('sound-asset-save')||session.snapshot().capabilities.upload!==true||!state.form.assetFile||!state.form.assetName?.trim())return;
   const file=state.form.assetFile,name=state.form.assetName;void session.submit('sound-asset-save',{file,name,category:state.form.category??'generic',fileName:file.name,size:file.size,type:file.type},{target:{fileSelectionId:state.form.fileSequence},clear:[{key:'assetFile',value:file},{key:'assetName',value:name}]});
  },{'data-media-action':'sound-asset-save'}),blocked=()=>!session.can('sound-asset-save')||session.snapshot().capabilities.upload!==true||!state.form.assetName?.trim()||!state.form.assetFile;actions.push({node:saveAsset,blocked});saveAsset.disabled=blocked();
  root.append(el('h2',{},'亲盒与声音素材'),el('details',{class:'so-fold'},el('summary',{},'上传录音或素材'),file.root,input('素材名称','assetName','text',state.form,false),category(),el('p',{class:'so-muted'},state.form.assetFile?.name??'尚未选择文件。'),button('取消选择',()=>{state.form.assetFile=null;state.form.fileSequence=(state.form.fileSequence??0)+1;state.notice='已取消本页素材选择；在途原请求仍按原编号核对。';render();},{'data-media-action':'sound-file-cancel',disabled:!state.form.assetFile}),saveAsset),
   heading('从录音收集',input('名称','collectionName','text',state.form,false),category(),choice('录音素材','sourceAssetId',value().assets??[],state.form,false),action('切片并检查','sound-collect',()=>({name:state.form.collectionName,category:state.form.category,sourceAssetId:state.form.sourceAssetId}),{generated:true,disabled:()=>!state.form.sourceAssetId})),
   el('details',{class:'so-fold'},el('summary',{},'用小克的音色制作声音盒'),input('生成素材名称','generationName','text',state.form,false),category(),input('生成次数','count','number',state.form,false),input('素材台词或声音标签','generationText','textarea',state.form,false),action('开始生成并收集','sound-box-generate',()=>({name:state.form.generationName,category:state.form.category,count:state.form.count,text:state.form.generationText,voiceId:draft().voice,modelId:draft().model}),{target:()=>({profileId:currentProfile()?.id}),generated:true,disabled:()=>!state.form.generationName?.trim()||!profileAudioReady()||!(state.form.count>0)||!state.form.generationText?.trim()})),
   heading('收集任务',button('刷新收集记录',()=>session.load(),{'data-media-action':'read'}),...(value().jobs??[]).map(job=>el('div',{class:'so-job'},(job.title??job.id)+' · '+job.status,action('取消任务','sound-job-cancel',()=>({}),{target:()=>({jobId:job.id}),disabled:!job.cancelable})))),
   el('details',{class:'so-fold'},el('summary',{},'生成背景与响动素材'),input('背景素材名称','backgroundName','text',state.form,false),input('背景素材描述','description','textarea',state.form,false),input('时长（秒）','duration','number',state.form,false),action('生成并保存','sound-background',()=>({name:state.form.backgroundName,description:state.form.description,duration:state.form.duration}),{generated:true,disabled:()=>!state.form.backgroundName?.trim()||!state.form.description?.trim()||!(state.form.duration>0)})),
   el('p',{class:'so-muted'},value().assets?.length?'声音素材 '+value().assets.length+' 项':'声音盒还是空的。'),assetFilters(),...(value().assets??[]).filter(asset=>(!state.form.assetFilter||asset.category===state.form.assetFilter)&&(!state.form.reviewFilter||(state.form.reviewFilter==='approved')===asset.approved)).map(asset=>assetEditor(asset)));
 }
 function assetFilters(){return row(select('筛选分类',[['','所有分类'],...(value().categories??[]).map(c=>[c.id,c.id])],state.form.assetFilter??'',v=>{state.form.assetFilter=v;render();}).root,select('筛选试听状态',[['','全部素材'],['pending','待试听'],['approved','可使用']],state.form.reviewFilter??'',v=>{state.form.reviewFilter=v;render();}).root);}
 function assetEditor(asset){state.assetDrafts??=new Map();let editor=state.assetDrafts.get(asset.id);if(!editor){editor={name:asset.name,category:asset.category};state.assetDrafts.set(asset.id,editor);}return el('div',{class:'so-job'},el('span',{},asset.name+' · '+(asset.approved?'可使用':'待试听')),action('播放素材','sound-asset-play',()=>({}),{target:()=>({assetId:asset.id})}),action(asset.approved?'移回待试听':'确认使用','sound-asset-update',()=>({approved:!asset.approved}),{target:()=>({assetId:asset.id})}),el('details',{},el('summary',{},'名称与分类'),input('素材名称 '+asset.id,'name','text',editor,false),choice('素材分类 '+asset.id,'category',[{id:'generic'},{id:'kiss'},{id:'breath'},{id:'ambience'},{id:'water'}],editor,false),action('保存名称与分类','sound-asset-update',()=>({name:editor.name,category:editor.category}),{target:()=>({assetId:asset.id})})),action('删除素材','sound-asset-delete',()=>({}),{target:()=>({assetId:asset.id})}));}
 function favorites(){root.append(el('h2',{},'语音收藏'),el('details',{class:'so-fold'},el('summary',{},'硬盘位置'),el('p',{class:'so-muted'},value().libraryLocation??'尚未读到硬盘位置。')),el('p',{class:'so-muted'},'播放生成后，点语音条旁的 ☆ 收藏。电话片段也能在记录里收藏。'),...(value().favorites??[]).map(item=>el('div',{class:'so-job'},item.title,action('播放','sound-favorite-play',()=>({}),{target:()=>({favoriteId:item.id})}),action('取消收藏','sound-favorite-remove',()=>({}),{target:()=>({favoriteId:item.id})}))));if(!value().favorites?.length)root.append(el('p',{class:'so-muted'},'还没有语音收藏。'));}
 function history(){root.append(el('h2',{},'声音记录'),button('刷新记录',()=>session.load(),{'data-media-action':'read'}),input('保留天数','days','number'),button('清理过期音频',async()=>{if(session.can('sound-history-clean')&&await ask('清理当前声音库的过期音频？'))await session.submit('sound-history-clean',{days:draft().days});else render();},{'data-media-action':'sound-history-clean',disabled:!session.can('sound-history-clean')}),...(value().history??[]).map(item=>el('div',{class:'so-job'},item.title+' · '+item.status,action('收藏','sound-history-favorite',()=>({}),{target:()=>({recordId:item.id})}))),el('details',{class:'so-fold'},el('summary',{},'接口记录'),el('pre',{},(value().requests??[]).map(item=>item.id+' · '+item.status).join('\n')||'尚无接口记录。')));}
 function show(mode){if(state.mode===mode)return;state.mode=mode;child?.dispose();child=null;render();}
 function render(){
  if(disposed||confirming||!session)return;session.sync();saveButton=null;actions=[];root.replaceChildren();footer.replaceChildren();
  const mode=state.mode;root.dataset.featureDepth=ctx.device==='phone'?(mode?'4':'3'):'2';root.dataset.pageTitle=mode&&ctx.device==='phone'?tabs.find(([id])=>id===mode)?.[1]??'声音':'声音';footer.hidden=ctx.device==='phone'&&!mode;
  if(ctx.device==='phone'&&!mode){root.append(el('div',{class:'so-menu'},...tabs.map(([id,title])=>button(title,()=>show(id),{class:'so-menu-row','data-sound-tab':id}))));if(session.message())root.append(status());ctx.onSlots?.({footer});return;}
  if(ctx.device==='desktop')root.append(el('nav',{class:'so-tabs','aria-label':'声音分类'},...tabs.map(([id,title])=>button(title,()=>show(id),{'data-sound-tab':id,'aria-pressed':String(mode===id)}))));
  if(mode==='music'||mode==='call'){
   const host=el('div',{class:'so-child'});root.append(host);child?.dispose();child=(mode==='music'?mountMusic:mountCall)({...ctx,host,onSlots:()=>{}});footer.replaceChildren(...(session.message()?[status()]:[]),child.footer);
  }else{
   if(mode==='voice')voice();if(mode==='process')process();if(mode==='assets')assets();if(mode==='favorites')favorites();if(mode==='history')history();
   saveButton=button('保存设置',()=>{if(canSaveSettings())void session.save('sound-settings');},{class:'sf-primary','data-media-action':'sound-settings',disabled:!canSaveSettings()});footer.replaceChildren(status(),saveButton);
  }
  if(!footer.isConnected)root.append(footer);ctx.onSlots?.({footer});
 }
 render();void session.load();return {footer,resource:session.resource,configure(){show('voice');},back(){if(ctx.device==='phone'&&state.mode){show('');return true;}return false;},async beforeClose(){if(child?.beforeClose&&!await child.beforeClose())return false;if(!session.dirty()&&![...state.profileDrafts.values()].some(editor=>editor.name||editor.apiKey)&&!state.form.assetFile&&!['previewText','assetName','collectionName','generationName','description'].some(key=>state.form[key]))return true;const approved=await ask('声音设置或草稿尚未保存，确定离开吗？本页草稿会保留。');render();return approved;},dispose(){disposed=true;for(const editor of state.profileDrafts.values())editor.apiKey='';child?.dispose();audio.dispose();session.dispose();root.querySelectorAll('dialog').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));root.remove();}};
}
