import {mountConnectedWork} from './connected.mjs';
import {workTransport} from '../../../core/transport/work.mjs';
import {el} from '../shared/dom.mjs';

export function codexWorkUrl(parent=location.origin){
 const url=new URL('/sea-v2/emotion-sea/visual/work-live.html',new URL(parent).hostname==='192.168.1.60'?'https://192.168.1.60:4327':'https://houhou.november0516.com');
 url.searchParams.set('embedded','1');url.searchParams.set('parentOrigin',parent);
 return url;
}

// One toolbar and two persistent views. Each service keeps its own auth and port.
export function mountWorkWorkspace({host,device='desktop',state=new Map(),windowControls,notify,port=workTransport(),codexUrl=codexWorkUrl()}={}){
 const root=el('section',{class:'sea-work sw-workspace','aria-label':'独立工作窗'}),ccHost=el('div',{class:'sw-work-pane','data-work-pane':'cc'});
 root.append(ccHost);host.append(root);
 let frame,active='cc',ready=false,disposed=false,visible=true;
 const url=new URL(codexUrl),events=new AbortController();
 function send(action){if(ready)frame.contentWindow.postMessage({type:'sea-work-control',action,theme:document.documentElement.dataset.theme,visible:visible&&active==='codex'},url.origin);}
 function choose(id){
  if(disposed||!['cc','codex'].includes(id))return;
  cc.dismiss();active=id;cc.setVisible(visible&&id==='cc');
  if(id==='codex'&&!frame){frame=el('iframe',{class:'sw-work-pane','data-work-pane':'codex',title:'猴猴独立工作窗',src:url.href,referrerpolicy:'no-referrer'});root.append(frame);}
  ccHost.hidden=id!=='cc';if(frame)frame.hidden=id!=='codex';cc.selectEngine(id);send('view');
  state.set('visual-work-engine',id);
 }
 const cc=mountConnectedWork({host:ccHost,port,device,state,notify,embedded:true,engines:[{id:'cc',label:'CC'},{id:'codex',label:'猴猴 · Codex'}],onEngineChange:choose,onToolbarAction:action=>{if(active!=='codex')return false;send(action);return true;},windowControls});
 root.prepend(cc.header);
 window.addEventListener('message',event=>{if(event.origin!==url.origin||event.source!==frame?.contentWindow||event.data?.type!=='sea-work-ready')return;ready=true;send('view');},{signal:events.signal});
 const theme=new MutationObserver(()=>send('view'));theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 if(state.get('visual-work-engine')==='codex')choose('codex');
 return {root,header:cc.header,resource:cc.resource,resize:next=>cc.resize(next),setVisible(value){visible=value;cc.setVisible(value&&active==='cc');send('view');},dispose(){disposed=true;events.abort();theme.disconnect();cc.dispose();frame?.remove();root.remove();}};
}
