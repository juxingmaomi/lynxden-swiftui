import {visible} from '../reading.mjs';

// Only bind an edit to a complete, accepted head. Older pages never grant permissions.
export function editSnapshot(raw,page){
  const turn=page.chat.turns.at(-1);
  if(!turn||!raw.healthy||raw.busy)return null;
  const {user,candidate,reply}=visible(turn);
  return Object.freeze({
    chatId:page.chat.id,turnId:turn.id,conversation:raw.resourceVersions.conversation,
    userId:user?.id,candidateId:candidate?.id??null,replyId:reply?.id,
    user:raw.actions?.editUser===true&&raw.actions?.regeneration?.allowed===true,
    assistant:raw.actions?.editAssistant===true,
  });
}

export function createEditPort(send,onExpired=()=>{}){
  let snapshot,active=false;
  const uncertain=new Map();
  async function rejected(response){
    const status=response.status;
    let code;
    try{code=(await response.json()).code;}catch{}
    const reasons={400:'修改内容无效，请检查正文。',401:'登录已过期，请重新登录。',403:'当前连接没有编辑权限。',409:'消息版本已变化，请重读后核对。',413:'修改内容过长。',428:'缺少原版本，请重新读取。'};
    if(status===401||code==='lan_login_required')onExpired();
    return {outcome:'rejected',status,code,reason:code==='busy'?'正在处理另一项操作，请稍后重新读取。':reasons[status]};
  }
  async function checkReceipt({requestId}){
    const target=uncertain.get(requestId);
    if(!target)return {outcome:'unknown'};
    const response=await send('/api/edit-receipts/'+encodeURIComponent(requestId),{
      credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(response.status===401)onExpired();
    if(!response.ok)return {outcome:'unknown'};
    const data=await response.json();
    if(data.requestId!==requestId||!data.versionId||typeof data.versionId!=='string'||
       ['chatId','turnId','side','candidateId','versionId','conversation'].some(key=>data.target?.[key]!==target[key]))return {outcome:'unknown'};
    uncertain.delete(requestId);
    if(snapshot?.conversation===target.conversation)snapshot=null;
    return {outcome:'confirmed',versionId:data.versionId};
  }
  function permits(target){
    const s=snapshot;
    if(!s||!s.conversation||s.chatId!==target.chatId||s.turnId!==target.turnId||
       s.candidateId!==target.candidateId||!target.versionId||s.conversation!==target.conversation)return false;
    return target.side==='user'?s.user&&s.userId===target.versionId:
      target.side==='assistant'&&s.assistant&&s.replyId===target.versionId;
  }
  async function perform(command){
    const {target,kind,expectedVersion,payload,requestId}=command;
    if(active||uncertain.size)return {outcome:'unknown'};
    if(!requestId||!permits(target)||kind!=='edit-'+target.side||expectedVersion!==target.versionId||
       typeof payload?.text!=='string'||!payload.text.trim()){
      return {outcome:'rejected',reason:'当前消息或权限已变化，请重新读取。'};
    }
    active=true;
    try{
      const response=await send('/api/turns/latest/'+target.side,{
        method:'PATCH',signal:AbortSignal.timeout(30000),credentials:'same-origin',mode:'same-origin',redirect:'error',
        headers:{'X-Sea-Edit-Id':requestId,'X-Sea-Target':encodeURIComponent(JSON.stringify(target)),'Content-Type':'application/json','X-XK-Client':'2','If-Match':target.conversation},
        body:JSON.stringify({text:payload.text}),
      });
      if([400,401,403,409,413,428].includes(response.status))return await rejected(response);
      if(response.ok){
        const data=await response.json();
        if(typeof data.versionId==='string'&&data.versionId){
          if(snapshot?.conversation===target.conversation)snapshot=null;
          return {outcome:'confirmed',versionId:data.versionId};
        }
      }
    }catch{
      // A disconnected client cannot conclude that the server rejected the edit.
    }finally{active=false;}
    uncertain.set(requestId,{...target});
    return {outcome:'unknown'};
  }
  return {update:value=>{snapshot=value;},permits,perform,
    checkReceipt};
}
