import {begin,loadStyle,el,button,note,toggle,confirmation,section} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';

const settings=[['apps','让他知道我打开了哪些 App','关闭时上报只保留给你看，不自动告诉小克，也不作为你在的证据。'],['health','让他知道我的身体（手表：心率、HRV、睡眠、步数等）','自动分享开关不影响主动查看。重新打开后，近期旧数据也可能被分享，包括关闭期间收到的数据。'],['away','我离开很久（3 小时以上）再回来时，让他看一眼自己这段时间做了什么','只在回来后的那条消息中附带已知活动摘要；没有读到的资料保持未知。']];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function mountConnectedPresence(ctx){
 let issued;
 const root=begin(ctx.host,'presence');loadStyle(new URL('./page.css',import.meta.url));root.dataset.featureDepth='3';
 const store=ctx.state??new Map(),state=store.get('presence.connected')??{draft:null,base:null,baseVersion:null,message:'',submitted:null,confirmed:false};store.set('presence.connected',state);
 let resource,adopted,working=false,disposed=false,confirming=false;const snapshot=()=>resource.snapshot(),dirty=()=>state.draft&&!same(state.draft,state.base),locked=()=>working||!!snapshot().pending||state.confirmed;
 resource=createFeatureResource({scope:'presence',port:ctx.features,onChange:()=>{adopt();render();}});
 function adopt(){const s=snapshot();if(s.value?.settings&&s.value!==adopted){adopted=s.value;const current=s.value.settings,saving=state.submitted?.kind==='presence-settings';if(!state.draft||!saving&&same(state.draft,state.base)){state.draft=structuredClone(current);state.base=structuredClone(current);state.baseVersion=s.version;}else if(same(state.base,current))state.baseVersion=s.version;}
  if(!s.pending&&s.result?.outcome==='confirmed'&&state.submitted){finish(state.submitted);state.submitted=null;}
  if(s.status==='ready'&&state.confirmed){state.confirmed=false;state.message=dirty()?'提交已确认；后来修改仍未保存。':'操作已确认，已读回最新内容。';}
 }
 function finish(command){if(command.kind==='presence-settings'){state.base=structuredClone(command.payload.settings);state.baseVersion=snapshot().version;state.message=dirty()?'提交已确认；后来修改仍未保存。':'在不在设置已确认。';}else state.message=command.kind==='presence-sleep'?'睡眠确认已收到。':command.kind==='presence-activity'?'清醒时间已记录。':'令牌生成已确认。';}
 function status(){const s=snapshot();if(s.pending)return '结果待核对，原请求保留，不会重复提交。';if(s.issue==='saved-refresh'||state.confirmed)return '操作已确认，页面尚未读回；只重新读取，不重复提交。';if(state.message)return state.message;return ({unread:'尚未读取在不在设置。',loading:'正在读取，已有修改保留。',failed:'在不在读取失败，已读内容和修改保留。',expired:'登录已过期，已读内容和修改保留。',unavailable:'在不在接口尚未接入。'})[s.status]??'';}
 function fold(title,entries,renderEntry){return el('details',{class:'presence-fold'},el('summary',{},title),...(entries?.length?entries.map(renderEntry):[note(entries?'还没有记录。':'尚未读到。')]));}
 function render(){if(disposed||root.querySelector('dialog[open]'))return;const s=snapshot(),value=s.value;
  const content=el('div',{},note('后台靠聊天、手机 App 和台式机活动判断动静。这里展示已读到的上报；未读到的资料保持未知。'),el('h3',{class:'presence-heading'},'在不在'));
  if(state.draft)for(const [key,label,help]of settings){const control=toggle(label,state.draft[key],checked=>{state.draft[key]=checked;state.message='有未保存的修改。';root.querySelector('[role=status]').textContent=state.message;});control.querySelector('input').disabled=s.capabilities.save!==true||typeof state.draft[key]!=='boolean';content.append(el('section',{class:'presence-toggle'},control,note(help)));}
  else content.append(note('开关尚未读到。'));
  content.append(button('保存在不在设置',()=>submitSettings(),{class:'sf-primary',disabled:locked()||s.status!=='ready'||s.capabilities.save!==true||!state.draft||state.baseVersion!==s.version||value?.presenceId==null,'data-presence-save':''}));
  if(state.draft&&state.baseVersion!==s.version&&s.status==='ready')content.append(note('在不在设置已变化，原设置和修改保留，请核对最新内容。'),button('核对最新设置',()=>review()));
  content.append(el('p',{class:'presence-token-state'},'令牌　'+(value?.token?.issued===true?'已生成':value?.token?.issued===false?'尚未生成':'尚未读到')),button('生成令牌',()=>confirmAction('presence-token','生成新的手机上报令牌？旧令牌将失效，新令牌仅本次显示。',{}),{disabled:locked()||s.status!=='ready'||s.capabilities.token!==true||value?.presenceId==null}));
  if(issued&&s.capabilities.token===true){
   const text=el('textarea',{readonly:true,'aria-label':'新手机上报令牌'});text.value=issued;
   content.append(section('请现在保存新令牌',text,button('选中令牌',()=>{text.focus();text.select();}),
    button('已保存，隐藏令牌',()=>{issued=null;render();})));
  }
  if(value?.token?.display!=null&&s.capabilities.readToken===true){const text=el('textarea',{readonly:true,'aria-label':'手机上报令牌'});text.value=value.token.display;content.append(el('details',{class:'presence-fold'},el('summary',{},'查看令牌'),text,button('选中令牌',()=>{text.focus();text.select();})));}
  content.append(fold('最近收到的手机上报',value?.phoneEvents,item=>el('p',{class:'presence-line'},el('time',{},item.at),el('span',{},item.text))),fold('手表传来的身体数据',value?.health,item=>el('p',{class:'presence-line'},el('time',{},item.at),el('span',{},item.text))),fold('手表的睡眠记录',value?.sleepRecords,item=>el('p',{class:'presence-line'},el('time',{},item.at),el('span',{},item.text))),el('details',{class:'presence-fold'},el('summary',{},'他醒来时会看到的【她的身体】'),value?.bodyText==null?note('身体卡片尚未读到。'):el('pre',{},value.bodyText)),button('手表与主动查看',()=>ctx.navigate?.('watch')),el('section',{class:'presence-sleep'},button('我醒着',()=>submit({kind:'presence-activity',target:{presenceId:value?.presenceId},payload:{source:'manual'}}),{disabled:locked()||s.status!=='ready'||s.capabilities.activity!==true||value?.presenceId==null}),note(value?.confirmedSleep?'已确认睡眠。':'可以手动确认睡眠；没有读到的作息保持未知。'),button('我睡了',()=>confirmAction('presence-sleep','确认告诉他「我睡了」？',{source:'manual'}),{disabled:locked()||s.status!=='ready'||s.capabilities.sleep!==true||value?.presenceId==null})),el('p',{class:'sf-status',role:'status'},status()),button('刷新在不在',()=>load(),{disabled:working||!!s.pending,'data-presence-reload':''}));
  if(s.pending)content.append(button('核对操作结果',()=>check(),{disabled:working,'data-presence-check':''}));root.replaceChildren(content);
 }
 async function review(){const s=snapshot(),latest=s.value?.settings,version=s.version;confirming=true;const approved=await confirmation(root,'最新设置：'+JSON.stringify(latest)+'\n我的修改：'+JSON.stringify(state.draft)+'\n保留我的修改，以最新版本继续编辑？');confirming=false;if(disposed)return;if(approved&&version===snapshot().version){state.base=structuredClone(latest);state.baseVersion=version;state.message='已核对，修改仍未保存。';}else if(approved)state.message='设置再次变化，请重新核对。';render();}
 async function confirmAction(kind,message,payload){const s=snapshot();if(locked()||s.status!=='ready')return;const version=s.version,presenceId=s.value?.presenceId;confirming=true;const approved=await confirmation(root,message);confirming=false;if(disposed)return;if(!approved){render();return;}if(version!==snapshot().version||presenceId!==snapshot().value?.presenceId){state.message='设置已变化，请重新确认。';render();return;}await submit({kind,target:{presenceId},payload});}
 async function submitSettings(){const s=snapshot();if(!state.draft||state.baseVersion!==s.version)return;await submit({kind:'presence-settings',target:{presenceId:s.value?.presenceId},payload:{settings:structuredClone(state.draft),baseVersion:state.baseVersion}});}
 async function submit(command){const s=snapshot(),cap={ 'presence-settings':'save','presence-token':'token','presence-sleep':'sleep','presence-activity':'activity'}[command.kind];if(disposed||locked()||s.status!=='ready'||s.capabilities[cap]!==true||command.target.presenceId==null)return;state.submitted=structuredClone(command);working=true;state.message='正在提交…';render();try{accept(await resource.submit(command));}finally{working=false;render();}}
 function accept(result){if(disposed)return;
  if(result.command?.kind==='presence-token'){
   issued=result.oneTimeToken;
  }
 if(result.outcome==='confirmed'){if(state.submitted)finish(state.submitted);state.submitted=null;state.confirmed=snapshot().status!=='ready';}else if(result.outcome==='closed'){state.submitted=null;state.message='原请求已封存，请核对最新内容。';}else if(result.outcome==='rejected'){state.submitted=null;state.message='操作明确失败，原设置和修改保留。'+(result.reason?' '+result.reason:'');}else state.message='结果待核对，原请求保留，不会重复提交。';}
 async function check(){if(working||!snapshot().pending)return;working=true;render();try{accept(await resource.check());}finally{working=false;render();}}
 async function load(){if(disposed||working||snapshot().pending)return;state.message='';await resource.load();render();}
 render();void load();return {resource,async beforeClose(){if(confirming)return false;if(dirty()){confirming=true;const approved=await confirmation(root,'在不在设置尚未保存，确定放弃本页修改并离开吗？');confirming=false;if(disposed)return false;render();if(!approved)return false;state.draft=structuredClone(state.base);}return true;},dispose(){issued=null;disposed=true;resource.dispose();root.querySelectorAll('dialog').forEach(dialog=>dialog.dispatchEvent(new Event('cancel',{cancelable:true})));root.remove();}};
}
