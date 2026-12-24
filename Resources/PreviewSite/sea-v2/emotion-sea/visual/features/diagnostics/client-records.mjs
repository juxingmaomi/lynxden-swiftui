export function bindClientDiagnostics(state){
 const controller=new AbortController(),signal=controller.signal;
 const record=(operation,error)=>{let s=state.get('connected-diagnostics');if(!s){s={mode:'errors',rows:[],queues:new Map(),active:null,preview:false,message:''};state.set('connected-diagnostics',s);}const code=['TypeError','TimeoutError','AbortError','NetworkError','SyntaxError','ReferenceError'].includes(error?.name)?error.name:'unknown';s.pendingClient=[...(s.pendingClient??[]),{operation,code,time:Date.now()}].slice(-50);};
 addEventListener('error',e=>{if(e.error)record('runtime',e.error);},{signal});
 addEventListener('unhandledrejection',e=>record('unhandled_promise',e.reason),{signal});
 return {dispose:()=>controller.abort()};
}
