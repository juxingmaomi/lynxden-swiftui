import {begin,loadStyle,el,button,field,toggle,select,confirmation} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {strictFeaturePort,resourceMessage} from '../engawa/port.mjs';
import {formState,editForm,adoptForm,acknowledgeForm} from '../illustration/connected-model.mjs';
import {hasFerryId,validFerryTarget} from './model.mjs';

export function mountConnectedFerry(ctx){
 const root=begin(ctx.host,'night-ferry');loadStyle(new URL('./page.css',import.meta.url));
 const port=strictFeaturePort(ctx.features),key='connected-night-ferry';let state=ctx.state.get(key);
 if(!state||state.port!==port){state={port,form:formState({settings:{enabled:false,imageModel:{endpoint:'',model:'',apiFormat:''}},customization:{}}),apiKey:'',reader:false,entryId:'',page:0,topic:'',journal:'',comment:'',status:'',submitted:null};ctx.state.set(key,state);}
 let settings=ctx.settingsContainer===true||ctx.featureMode==='settings'||ctx.subsection==='settings'||(ctx.featureMode!=='cover'&&state.settings===true),disposed=false,confirming=false,resource;const feedback=el('div',{class:'nf-feedback'}),gates=new WeakMap();
 resource=createFeatureResource({scope:'night-ferry',port,onChange(){if(resource&&!disposed){adopt();render();}}});
 const snap=()=>resource.snapshot(),busy=()=>!!snap().pending,can=kind=>snap().status==='ready'&&hasFerryId(snap().value?.ferryId)&&snap().capabilities[kind]===true&&!busy()&&!state.form.needsReview&&snap().issue!=='saved-refresh',allowed=(kind,target={})=>can(kind)&&validFerryTarget(snap().value,kind,target);
 function adopt(){const s=snap(),sent=state.submitted;if(sent&&s.status==='loading'&&s.result?.outcome==='confirmed')sent.readStarted=true;if(s.status!=='ready'||!s.value)return;
  const confirmed=sent?.readStarted&&s.result?.outcome==='confirmed'&&!s.pending;
  adoptForm(state.form,{settings:s.value.settings??{},customization:s.value.customization??{}},s.version,confirmed?sent.form:undefined);
  if(confirmed){if(sent.apiKey!==undefined&&state.apiKey===sent.apiKey)state.apiKey='';for(const name of ['topic','journal','comment','theme'])if(sent[name]!==undefined&&state[name]===sent[name])state[name]='';state.status='夜航船操作已确认。';state.submitted=null;}
  else if(sent&&!s.pending&&['rejected','closed'].includes(s.result?.outcome)){state.status=s.result.outcome==='closed'?'原操作已封存，没有确认完成。':'操作明确失败，输入保留。'+(s.result.reason?' '+s.result.reason:'');state.submitted=null;}
 }
 function change(path,value){editForm(state.form,path,value);state.status='';update();}
 function input(label,path,type='text',options={}){const value=path.split('.').reduce((o,k)=>o?.[k],state.form.draft),f=field(label,value??'',type,options);f.input.oninput=()=>change(path,type==='number'?(f.input.value===''?'':Number(f.input.value)):f.input.value);return f.root;}
 function action(label,kind,payload={},extra={},options={}){const control=button(label,()=>submit(kind,extra,typeof payload==='function'?payload():payload),{'data-ferry-action':kind,...options,disabled:!allowed(kind,extra)});gates.set(control,()=>allowed(kind,extra));return control;}
 function update(){root.querySelectorAll('[data-ferry-action]').forEach(node=>node.disabled=!(gates.get(node)?.()??can(node.dataset.ferryAction)));root.querySelectorAll('[data-ferry-save]').forEach(node=>node.disabled=!can('night-ferry-settings-save'));}
 function status(){const s=snap();feedback.hidden=!settings&&s.status==='ready'&&!s.pending&&!state.status&&!state.form.needsReview;feedback.replaceChildren(el('p',{class:'nf-hint',role:'status'},resourceMessage(s)||state.status));
  if(s.pending)feedback.append(button('核对夜航船结果',()=>resource.check(),{'data-ferry-check':'',disabled:s.working}));else feedback.append(button(s.issue==='saved-refresh'?'只重新读取':'重新读取',()=>resource.load(),{'data-ferry-reload':'',disabled:s.status==='loading'}));
  if(state.form.needsReview)feedback.append(el('p',{class:'nf-hint'},'设置版本已变化，修改保留。请核对最新设置。'),el('details',{},el('summary',{},'最新夜航船设置'),el('pre',{},JSON.stringify(s.value?.settings,null,2))),button('核对好了，保留我的修改',()=>{acknowledgeForm(state.form);render();},{disabled:s.status!=='ready'||busy(),'data-ferry-review':''}));
 }
 function render(){if(disposed||confirming)return;state.settings=settings;const active=document.activeElement,label=active?.getAttribute('aria-label'),selection=active?.selectionStart!=null?[active.selectionStart,active.selectionEnd]:null;root.replaceChildren();root.dataset.pageTitle='夜航船';root.dataset.featureDepth=ctx.device==='phone'?'3':'2';root.dataset.fullscreen=String(!settings);root.classList.toggle('nf-fullscreen',!settings);
  configuration();status();
  if(label){const control=[...root.querySelectorAll('input,textarea,select')].find(node=>node.getAttribute('aria-label')===label);control?.focus({preventScroll:true});if(selection&&control?.setSelectionRange&&['text','password','url'].includes(control.type))control.setSelectionRange(...selection);else if(selection&&control?.tagName==='TEXTAREA')control.setSelectionRange(...selection);}
 }
 function configuration(){const value=snap().value,model=state.form.draft.settings.imageModel;
  root.append(el('div',{class:'nf-heading'},el('h3',{},'夜航船'),toggle('启用夜航船',state.form.draft.settings.enabled===true,value=>change('settings.enabled',value))),el('p',{},'小克醒来后，可以写一篇科普，找配图、审图，留下图片旁白，也能读你的点题和航海日志。'),el('p',{class:'nf-hint'},value?.settings?.enabled?'已开启 · '+(value.imageReady?'配图连接已配置':'可写纯文字，配图连接尚未配置完整'):value?.settings?'已关闭 · 既有文章仍可阅读':'夜航船设置尚未读到'),button('上船阅读',()=>openReader(false),{'data-ferry-read':''}),button('查看作者示范',()=>openReader(true),{'data-ferry-demo':''}),el('p',{class:'nf-hint'},'自动写作依赖已开启的「涨落 / 唤醒」，由他在正常醒来时选择；打开夜航船不会单独定时叫醒他。'),el('p',{class:'nf-hint'},'关闭后暂停写作、找图和留言；已经写下的文章仍可阅读。'),el('h4',{},'配图助手'),el('p',{class:'nf-hint'},'正文仍由小克写。保存配图连接不会向模型发送请求。'),input('接口地址','settings.imageModel.endpoint','url'),input('模型名称','settings.imageModel.model'),select('接口格式',[['','未选择'],['openai','OpenAI 兼容'],['anthropic','Anthropic 兼容']],model.apiFormat,value=>change('settings.imageModel.apiFormat',value)).root);
  const secret=field('密钥',state.apiKey,'password',{autocomplete:'new-password',placeholder:value?.settings?.imageModel?.hasKey?'已保存，留空保留原密钥':'填入密钥'});secret.input.oninput=()=>{state.apiKey=secret.input.value;update();};root.append(secret.root,el('p',{class:'nf-hint'},'已有密钥不会显示。更换接口地址时需要重新填写对应密钥。'),el('div',{class:'sf-actions'},button('保存配图连接',saveSettings,{class:'sf-primary','data-ferry-save':'',disabled:!can('night-ferry-settings-save')})),customization(),feedback);
 }
 function customization(){const value=snap().value,form=state.form.draft.customization;const block=el('details',{class:'nf-customization',open:state.customizationOpen===true},el('summary',{},'自定义阅读'),input('封面副标题','customization.subtitle','text',{maxlength:120}),select('阅读字体',[['','原版阅读字体'],['serif','衬线字体'],['system','系统字体']],form.font??'',value=>change('customization.font',value)).root,input('阅读字号','customization.fontSize','number',{min:14,max:28,step:1}),action('保存阅读设置','night-ferry-customization-save',()=>({customization:structuredClone(form)})));
  block.addEventListener('toggle',()=>{if(block.isConnected)state.customizationOpen=block.open;});
  if(value?.customization===undefined)block.append(el('p',{class:'nf-hint'},'自定义阅读设置尚未接入。'));return block;
 }
 async function openReader(demo){
  if(settings&&!await beforeClose())return false;
  sessionStorage.setItem('ld-ferry-return',JSON.stringify({surface:'sea-v2',at:Date.now(),ferryId:snap().value?.ferryId}));
  location.assign('/night-ferry/'+(demo?'demo-cover.html':'')+'?from=sea-v2');return true;
 }
 async function beforeClose(){if(confirming)return false;const dirty=state.form.edited.size||state.apiKey||state.topic||state.journal||state.comment||state.theme;if(!dirty)return true;confirming=true;const accepted=await confirmation(root,'夜航船还有未保存的修改，确定离开吗？草稿和原请求会保留在本次页面会话。');confirming=false;return !disposed&&accepted;}
 async function submit(kind,extra,payload,form){if(!allowed(kind,extra))return;if(['night-ferry-topic-save','night-ferry-journal-save','night-ferry-comment-create'].includes(kind)&&!payload.text?.trim()){state.status='先填写要保存的内容。';status();return;}
  if(kind==='night-ferry-customization-save'&&(!Number.isInteger(payload.customization.fontSize)||payload.customization.fontSize<14||payload.customization.fontSize>28)){state.status='阅读字号请填 14 到 28 之间的整数。';status();return;}
  if(kind==='night-ferry-comment-create'&&snap().value.settings?.enabled!==true){state.status='夜航船已关闭，暂停留言。';status();return;}
  const held={kind,target:{ferryId:snap().value.ferryId,...extra},payload:structuredClone(payload),form:form?structuredClone(form):undefined};if(kind==='night-ferry-settings-save')held.apiKey=state.apiKey;if(kind==='night-ferry-topic-save')held.topic=state.topic;if(kind==='night-ferry-theme-save')held.theme=state.theme;if(kind==='night-ferry-journal-save')held.journal=state.journal;if(kind==='night-ferry-comment-create')held.comment=state.comment;
  if(kind==='night-ferry-customization-save')held.form={customization:structuredClone(state.form.draft.customization)};state.submitted=held;state.status='正在提交夜航船操作…';status();try{await resource.submit({kind,target:held.target,payload:held.payload});}finally{if(!disposed){adopt();render();}}
 }
 function saveSettings(){const form=structuredClone(state.form.draft.settings),saved=snap().value?.settings?.imageModel;if(form.imageModel.endpoint!==(saved?.endpoint??'')&&!state.apiKey.trim()){state.status='更换接口地址时，请重新填写对应密钥。';status();return;}const imageModel={...form.imageModel};delete imageModel.hasKey;if(state.apiKey)imageModel.apiKey=state.apiKey;return submit('night-ferry-settings-save',{}, {enabled:form.enabled,imageModel},{settings:form});}
 if(settings){render();void resource.load();}else void openReader(false);
 return {resource,beforeClose,dispose(){disposed=true;root.querySelectorAll('.sf-confirm').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));resource.dispose();root.remove();}};
}
