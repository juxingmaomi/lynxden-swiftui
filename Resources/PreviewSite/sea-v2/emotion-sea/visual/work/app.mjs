import {mountConnectedWork} from './connected.mjs';

// Each mount owns a work window. A real work port is supplied by the host,
// never borrowed from the main chat or replaced by a synthetic source.
export function mountWorkApp({host,port={},state=new Map(),notify,chatHref,embedded=false,engines=null,activeEngine='cc',onEngineChange=null,onToolbarAction=null,windowControls=null}={}){
 const root=host.ownerDocument.documentElement;
 const narrow=matchMedia('(max-width: 799px)');
 root.dataset.device=narrow.matches?'phone':'desktop';
 const work=mountConnectedWork({host,port,state,device:root.dataset.device,notify,chatHref,embedded,engines,activeEngine,onEngineChange,onToolbarAction,windowControls});
 function resize(){root.dataset.device=narrow.matches?'phone':'desktop';work.resize(root.dataset.device);}
 narrow.addEventListener('change',resize);
 return {work,state,dispose(){narrow.removeEventListener('change',resize);work.dispose();}};
}
