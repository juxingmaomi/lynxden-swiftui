import {mountWorkApp} from './app.mjs';
import {workTransport,workInterval} from '../../../core/transport/work.mjs';
import {codexAuth} from '../../../core/transport/codex-auth.mjs';
import {restoreTheme} from '../chat/theme-hotspot.mjs';

const host=document.querySelector('#work-root'),state=new Map(),codex=document.documentElement.dataset.workEngine==='codex';
const embedded=codex&&new URLSearchParams(location.search).get('embedded')==='1'&&!!document.documentElement.dataset.embedParent;
const parentOrigin=embedded?decodeURIComponent(document.documentElement.dataset.embedParent):null;
if(embedded)document.documentElement.dataset.workEmbedded='';
const auth=codex?codexAuth():null,port=workTransport({onRead:snapshot=>schedule(snapshot),...(codex?{fetcher:async(url,init)=>{const response=await auth.request(url,init);if(response.status===401)showLogin();return response;},keyPrefix:'sea-v2.codex-work'}:{})});
restoreTheme();
const night=new URLSearchParams(location.search).has('night')||document.documentElement.dataset.theme==='harbor';
document.documentElement.dataset.theme=night?'harbor':'light';
let app,timer,visible=true,loginForm;
function ready(){if(embedded)window.parent.postMessage({type:'sea-work-ready'},parentOrigin);}
function schedule(latest){
 clearTimeout(timer);
 if(!app||document.hidden||!visible||loginForm)return;
 const current=app.work.resource;
 timer=setTimeout(async()=>{
  const snapshot=current.snapshot();
  if(snapshot.status!=='loading'&&!snapshot.records.some(r=>r.pending)&&!host.querySelector('dialog[open]')&&document.activeElement?.tagName!=='SELECT'){
   await current.load({quiet:true});
  }
  if(app?.work.resource===current)schedule();
 },workInterval(latest??current.snapshot()));
}
function mount(){
 const current=new URL(location.href),home=current.hostname==='192.168.1.60';
 const codexUrl=new URL('/sea-v2/emotion-sea/visual/work-live.html',codex?location.origin:home?'https://192.168.1.60:4327':'https://houhou.november0516.com');
 const ccUrl=new URL('/sea-v2/emotion-sea/visual/work-live.html',codex?home?'https://192.168.1.60:4317':'https://lynx.november0516.com':location.origin);
 if(night){codexUrl.searchParams.set('night','');ccUrl.searchParams.set('night','');}
 app=mountWorkApp({host,state,port,chatHref:new URL(night?'app.html?night':'app.html',ccUrl).href,activeEngine:codex?'codex':'cc',engines:embedded?[{id:'codex',label:'猴猴 · Codex'}]:[{id:'cc',label:'CC',href:ccUrl.href,selected:!codex},{id:'codex',label:'猴猴 · Codex',href:codexUrl.href,selected:codex}]});
 app.work.setVisible(visible);schedule();ready();
}
function showLogin(){
 if(loginForm)return;
 clearTimeout(timer);if(app){app.work.setVisible(false);app.work.root.hidden=true;}
 const form=loginForm=document.createElement('form'),title=document.createElement('h2'),input=document.createElement('input'),submit=document.createElement('button'),notice=document.createElement('p');
 form.className='sw-login';title.textContent='猴猴工作窗';input.type='password';input.autocomplete='current-password';input.required=true;input.setAttribute('aria-label','工作窗密码');submit.textContent='进入工作窗';notice.setAttribute('role','status');form.append(title,input,submit,notice);host.append(form);ready();
 form.onsubmit=async event=>{event.preventDefault();submit.disabled=true;try{await auth.login(input.value);input.value='';form.remove();loginForm=null;if(app){app.work.root.hidden=false;app.work.setVisible(visible);await app.work.resource.load();schedule();ready();}else mount();}catch(error){notice.textContent=error.message;}finally{submit.disabled=false;}};
}
async function boot(){
 if(!auth){mount();return;}
 try{const status=await auth.authenticate();if(status.authenticated)mount();else showLogin();}
 catch{showLogin();loginForm.querySelector('[role=status]').textContent='工作窗连接暂不可用，可以重新登录。';}
}
window.addEventListener('message',event=>{
 if(!embedded||event.source!==window.parent||event.origin!==parentOrigin||event.data?.type!=='sea-work-control')return;
 const {action,theme}=event.data;
 if(!['view','list','files','approval','more'].includes(action))return;
 if(['light','harbor'].includes(theme))document.documentElement.dataset.theme=theme;
 visible=event.data.visible===true;app?.work.setVisible(visible&&!loginForm);schedule();
 if(visible&&!loginForm&&action!=='view')app?.work.control(action);
});
void boot();
window.addEventListener('pagehide',()=>{clearTimeout(timer);app?.dispose();app=null;loginForm?.remove();loginForm=null;});
window.addEventListener('pageshow',event=>{if(event.persisted&&!app)void boot();});
document.addEventListener('visibilitychange',()=>{
 if(app&&!document.hidden&&visible&&!loginForm&&app.work.resource.snapshot().status!=='loading')void app.work.resource.load({quiet:true});
 schedule();
});
