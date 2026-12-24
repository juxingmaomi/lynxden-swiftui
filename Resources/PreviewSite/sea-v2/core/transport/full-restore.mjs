export function fullRestoreTransport({fetcher=fetch,storage=sessionStorage}={}){
 const prefix='/api/sea/full-restore/',pendingKey='sea-v2.full-restore.pending',completedKey='sea-v2.full-restore.completed',uploads=new WeakMap();
 async function request(action,body,options={}){
  const res=await fetcher(prefix+action,{credentials:'same-origin',cache:'no-store',redirect:'error',...options,...(body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});
  const value=await res.json();if(!res.ok)throw Object.assign(Error(value.reason??'整套恢复请求未完成'),{status:res.status});return value;
 }
 async function preview(query,{signal}={}){
  const {file,...body}=query;let uploaded=uploads.get(file);
  if(!uploaded){const res=await fetcher(prefix+'upload',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'content-type':'application/octet-stream'},body:file,signal});uploaded=await res.json();if(!res.ok)throw Error(uploaded.reason??'整套备份上传未完成');uploads.set(file,uploaded);}
  return request('preview',{...body,uploadId:uploaded.uploadId},{signal});
 }
 async function check(command){const result=await request('receipts/'+encodeURIComponent(command.requestId));if(['confirmed','rejected'].includes(result.outcome))storage.removeItem(pendingKey);if(result.outcome==='confirmed'&&result.phase==='ready')storage.setItem(completedKey,command.requestId);if(result.phase==='rolled-back')storage.removeItem(completedKey);return result;}
 return {preview,status:()=>request('status'),check,lastCompleted:()=>storage.getItem(completedKey),rollback:async requestId=>{
   storage.setItem(pendingKey,JSON.stringify({requestId,rollback:true}));
   try{return await request('rollback',{requestId});}
   catch(error){
    if(error.status&&error.status<500){storage.removeItem(pendingKey);throw error;}
    throw Error('撤回结果待核对，请核对原整套恢复请求。');
   }
  },
  recover:()=>{const record=storage.getItem(pendingKey);return record?JSON.parse(record):null;},
  async perform(command){const {file,...payload}=command.payload;const wire={...command,payload};storage.setItem(pendingKey,JSON.stringify({...wire,payload:{...payload,password:undefined}}));try{return await request('perform',wire);}catch(error){if(error.status&&error.status<500){storage.removeItem(pendingKey);return {scope:'restore',outcome:'rejected',requestId:command.requestId,target:command.target,expectedVersion:command.expectedVersion,reason:error.message};}return {scope:'restore',outcome:'unknown',requestId:command.requestId,target:command.target,expectedVersion:command.expectedVersion};}}
 };
}
