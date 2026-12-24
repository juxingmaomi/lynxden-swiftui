export function workTransport({fetcher=fetch,storage=sessionStorage,onRead=()=>{},keyPrefix='sea-v2.work'}={}){
 const key=keyPrefix+'.pending';
 const draftKey=keyPrefix+'.drafts';
 const pending=new Map(JSON.parse(storage.getItem(key)??'[]'));
 const drafts=new Map(JSON.parse(storage.getItem(draftKey)??'[]'));
 const commandOf=record=>{const {draftOwnership,confirmed,...command}=record;return command;};
 function save(){storage.setItem(key,JSON.stringify([...pending]));}
 async function call(action,body,signal){
  const response=await fetcher('/api/sea/work/'+action,{method:body?'POST':'GET',signal,cache:'no-store',
   credentials:'same-origin',redirect:'error',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(response.status===401)throw Error('expired');
  const data=await response.json();
  if(!response.ok)throw Object.assign(Error(data.reason??'工作接口不可用'),{status:response.status});
  return data;
 }
 async function request(action,c){
  if(c.kind==='work-upload'){
   const {file,base64,...payload}=c.payload;
   payload.name=file?.name??payload.name;
   if(action==='perform'){
    if(file){
     if(!file.size||file.size>20*1024*1024)return {outcome:'rejected',reason:'请选择 20 MB 以内的非空附件',requestId:c.requestId,target:c.target};
     try{payload.base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reader.onabort=()=>reject(Error('文件读取失败'));reader.readAsDataURL(file);});}
     catch(error){return {outcome:'rejected',reason:error.message,requestId:c.requestId,target:c.target};}
    }else payload.base64=base64;
   }
   c={...c,payload};
  }
  const {requestId,target}=c;
  if(action==='perform'){
   const {base64,...uploadIdentity}=c.payload;
   const ownerKey=JSON.stringify([target.sessionId,target.taskId??null]),entry=drafts.get(ownerKey),ownership=['work-create-task','work-submit','interjection'].includes(c.kind)&&entry?.text===c.payload.text?{key:ownerKey,revision:entry.revision,text:entry.text}:undefined;
   pending.set(requestId,{...(c.kind==='work-upload'?{...c,payload:uploadIdentity}:c),...(ownership?{draftOwnership:ownership}:{})});save();
  }
  let result;
  try{result=await call(action,c);}
  catch(error){
   if(action!=='perform'||![400,403,404,409,422].includes(error.status))throw error;
   result={outcome:'rejected',reason:error.message,requestId,target};
  }
  if(result.requestId===requestId&&result.target&&['sessionId','taskId','approvalId'].every(k=>target[k]===result.target[k])
    &&['confirmed','closed','rejected'].includes(result.outcome)){
   for(const id of [requestId,...(result.outcome==='confirmed'&&c.payload.sourceRequestId?[c.payload.sourceRequestId]:[])]){
    const record=pending.get(id),owner=record?.draftOwnership,entry=owner&&drafts.get(owner.key);
    if(result.outcome==='confirmed'&&owner&&entry?.revision===owner.revision&&entry?.text===owner.text){
     if(!saveDraft(owner.key,{text:'',revision:entry.revision+1}))pending.set(id,{...record,confirmed:true});else pending.delete(id);
    }else pending.delete(id);
   }
   save();
  }
  return result;
 }
 function saveDraft(key,entry){drafts.set(key,structuredClone(entry));try{storage.setItem(draftKey,JSON.stringify([...drafts]));return true;}catch{return false;}}
 return {
  recover:()=>structuredClone([...pending.values()].filter(record=>!record.confirmed).map(commandOf)),
  restoreDrafts:()=>structuredClone([...drafts].filter(([key,entry])=>![...pending.values()].some(record=>record.draftOwnership?.key===key&&record.draftOwnership.revision===entry.revision&&record.draftOwnership.text===entry.text))),
  saveDraft,
  async read(_,options){
   const data=await call('read',null,options.signal);
   if(!options.signal?.aborted)onRead(data);
   return data;
  },
  perform:c=>request('perform',c),check:c=>request('check',c),
  async preview(target,{signal}){
   const {base64,...value}=await call('preview',target,signal);
   if(base64)value.bytes=Uint8Array.from(atob(base64),s=>s.charCodeAt(0));
   return value;
  },
  async download(target,{signal}={}){
   const {base64,...value}=await call('download',target,signal);
   if(base64!==undefined)value.bytes=Uint8Array.from(atob(base64),s=>s.charCodeAt(0));
   return value;
  }
 };
}
export function workInterval(snapshot){
 const active=snapshot.value?.sessions.filter(s=>s.tasks.some(t=>['running','waiting','approval','rewriting','stopping','starting'].includes(t.status)))??[];
 return active.some(s=>s.engine==='cc')?1200:active.length?4000:15000;
}
