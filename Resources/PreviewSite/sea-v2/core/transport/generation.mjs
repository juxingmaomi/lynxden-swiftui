const id=value=>typeof value==='string'&&value.trim().length>0;
export function textRequest({text,generationVersion,requestId=crypto.randomUUID()}){
 if(!id(text)||typeof generationVersion!=='string'||!/^[a-f0-9]{64}$/.test(generationVersion)||
    typeof requestId!=='string'||!/^[a-zA-Z0-9_-]{16,100}$/.test(requestId))throw Error('缺少发送内容、请求身份或会话版本');
 return Object.freeze({text,baseVersion:generationVersion,requestId});
}

// A saved user turn can outlive an interrupted reply. Never infer a safe resend.
export function reconcileGeneration(request,receipt){
 if(!id(request?.requestId)||receipt?.requestId!==request.requestId||receipt.found!==true||
    !id(receipt.turnId)||!id(receipt.currentVersion))return {outcome:'unknown'};
 const {turnId,state,candidateId}=receipt;
 if(state==='running')return {outcome:'pending',turnId};
 if(state==='completed'&&id(candidateId))return {outcome:'confirmed',turnId,candidateId};
 if(['failed','interrupted'].includes(state))return {outcome:'reply-incomplete',turnId,state};
 return {outcome:'unknown'};
}
