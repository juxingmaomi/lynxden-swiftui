export const diagnosticFields=['id','time','client','clientBuild','operation','code','traceId','generationId','status','elapsedMs'];
const codes=['unknown','slow','TypeError','TimeoutError','AbortError','NetworkError','SyntaxError','ReferenceError','storage','backend_unavailable','serein_recall_failed','receipt_completed','receipt_failed','receipt_interrupted'];
const operations=['api','stream','runtime','unhandled_promise','generation','load_diagnostics'];
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
export function diagnosticRow(input){
 if(!input||typeof input!=='object')return null;
 const row=Object.fromEntries(diagnosticFields.filter(key=>input[key]!==undefined).map(key=>[key,input[key]]));
 if(!uuid(row.id)||!Number.isSafeInteger(row.time)||!['ios','mobile','desktop'].includes(row.client)||!operations.includes(row.operation)||!codes.includes(row.code))return null;
 if(row.clientBuild!==undefined&&(typeof row.clientBuild!=='string'||!/^[a-f0-9]{7,12}$/.test(row.clientBuild)))return null;
 if(row.traceId!==undefined&&!uuid(row.traceId)||row.generationId!==undefined&&!uuid(row.generationId))return null;
 if(row.status!==undefined&&(!Number.isInteger(row.status)||row.status<100||row.status>599)||row.elapsedMs!==undefined&&(!Number.isInteger(row.elapsedMs)||row.elapsedMs<0||row.elapsedMs>86400000))return null;
 return row;
}
export function freezeDiagnostic(event,identity){return diagnosticRow({...event,...identity});}
export function hasDiagnosticQueue(value){return Array.isArray(value?.rows)||Array.isArray(value?.legacyRows);}
export function diagnosticQueue(legacy,rows){const unique=new Map();for(const raw of [...legacy,...rows]){const row=diagnosticRow(raw);if(row)unique.set(row.id,row);}return [...unique.values()].sort((a,b)=>a.time-b.time).slice(-50);}
export function validAcknowledgement(receipt,command){return Array.isArray(receipt.acknowledgedIds)&&new Set(receipt.acknowledgedIds).size===receipt.acknowledgedIds.length&&receipt.acknowledgedIds.every(id=>command.payload.ids.includes(id));}
export function acknowledgeDiagnostics(rows,ids){return rows.filter(row=>!ids.includes(row.id));}
