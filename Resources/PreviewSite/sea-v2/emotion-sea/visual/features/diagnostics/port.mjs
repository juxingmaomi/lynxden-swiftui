import {strictFeaturePort} from '../engawa/port.mjs';
import {validAcknowledgement} from './model.mjs';
const adapters=new WeakMap();
export function diagnosticsPort(port){
 const base=strictFeaturePort(port);if(!base)return undefined;if(adapters.has(base))return adapters.get(base);const adapter={};if(base.read)adapter.read=(...args)=>base.read(...args);
 for(const method of ['perform','check'])if(base[method])adapter[method]=async command=>{const result=await base[method](command);if(command.kind==='diagnostics-send'&&result.outcome==='confirmed'&&!validAcknowledgement(result,command))return {outcome:'unknown',reason:'未收到原批次的明确接收清单，只核对原请求'};return result;};adapters.set(base,adapter);return adapter;
}
