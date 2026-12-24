// A bounded, in-memory chat simulator. No transport, storage, model or device API.
const clone=value=>structuredClone(value),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function createChatSimulation(initial,older){
 let turns=clone(initial),scenario='normal',outcome='confirmed',revision=1,mode='automatic',activity='idle',recallFailures=0,timing=25,generation=null,disposed=false;
 const calls=[],listeners=new Set(),receipts=new Map(),favorites=new Set(),overrides={},timers=new Set(),outcomes=[];
 const phases=['waiting','reading','tools','replying','completed'],labels={waiting:'等待合成回复',reading:'阅读合成资料',tools:'合成工具运行中',approval:'等待模拟审批',replying:'合成回复中',completed:'合成回复已完成',failed:'合成回复失败',stopped:'合成生成已停止'};
 const page=(id,items,cursor)=>clone({chat:{id,turns:items},pagination:{hasMore:cursor!==null,nextBefore:cursor}});
 const selected=t=>{const user=t?.userVersions.find(v=>v.id===t.selectedUserVersionId),candidate=t?.candidates.find(c=>c.id===t.selectedCandidateId),reply=candidate?.replyVersions.find(v=>v.id===candidate.selectedReplyVersionId);return {user,candidate,reply};};
 const runtime=()=>{const last=turns.at(-1);return clone({synthetic:true,activity,busy:!!generation&&['running','approval'].includes(generation.status),generation,revision,recallFailures,mode,awaiting:last&&!selected(last).reply?{turnId:last.id,userVersionId:last.selectedUserVersionId}:null});};
 const emit=type=>{if(!disposed)for(const listener of listeners)listener({type,state:runtime()});};
 const targetKey=target=>JSON.stringify([target.chatId,target.turnId,target.side,target.candidateId??null,target.versionId??null]);
 function timer(fn,ms){const handle=setTimeout(()=>{timers.delete(handle);if(!disposed)fn();},ms);timers.add(handle);return handle;}
 function clearTimers(){for(const handle of timers)clearTimeout(handle);timers.clear();}
 function allowed({turnId,side,candidateId,versionId}={}){
  const t=turns.find(t=>t.id===turnId),current=selected(t),latest=t===turns.at(-1),busy=runtime().busy||activity!=='idle',archived=t?.sereinArchive?.status==='archived';
  const currentVersion=side==='user'?current.user?.id===versionId:current.candidate?.id===candidateId&&current.reply?.id===versionId;
  const flags={editUser:latest&&!busy&&!archived&&currentVersion,editAssistant:latest&&!busy&&!archived&&currentVersion,regenerate:latest&&!busy&&!archived&&currentVersion,deleteUser:latest&&!busy&&!archived&&currentVersion,deleteAssistant:latest&&!busy&&!archived&&currentVersion,favorite:!!t&&!['receiving','excluded'].includes(t.contextState),illustration:!!t&&!busy,theater:!!t&&!busy,selectCandidate:latest&&!busy&&!archived};
  for(const key of Object.keys(flags))if(overrides[key]===false||t?.syntheticActions?.[key]===false)flags[key]=false;
  return {synthetic:true,allowed:flags,reason:!latest?'只在最新轮提供此模拟操作':busy?'合成回复尚在进行':archived?'合成归档状态不允许修改':!currentVersion?'当前仅在预览，未修改正式选择':'仅为合成权限，不代表真实授权'};
 }
 function identity(command){
  const target=command.target??{},t=turns.find(t=>t.id===target.turnId),current=selected(t);
  if(command.kind==='send')return typeof command.expectedVersion!=='number'||command.expectedVersion===revision;
  if(['edit-user','edit-assistant','regenerate','delete-user','delete-assistant'].includes(command.kind))return !!t&&t===turns.at(-1)&&current.user&&(!target.candidateId||current.candidate?.id===target.candidateId)&&(target.side==='user'?current.user.id===target.versionId:current.reply?.id===target.versionId)&&command.expectedVersion===target.versionId&&!runtime().busy&&t.sereinArchive?.status!=='archived';
  if(['stop','recover','approve','retry-generation'].includes(command.kind))return generation?.id===target.taskId;
  if(command.kind==='select-candidate')return !!t&&t===turns.at(-1)&&t.candidates.some(c=>c.id===target.candidateId&&c.selectedReplyVersionId===target.versionId)&&!runtime().busy;
  return true;
 }
 function startGeneration(turnId,requestId,kind='send'){
  clearTimers();const t=turns.find(t=>t.id===turnId);generation={id:'task-'+requestId,turnId,userVersionId:t.selectedUserVersionId,status:'running',phase:'waiting',label:labels.waiting,kind,approvalId:null,parts:[],text:'',stages:['waiting']};emit('generation');schedule();return generation.id;
 }
 function schedule(){if(mode==='automatic'||mode==='failure'||mode==='approval')timer(()=>advance(),180);}
 function advance(){
  if(!generation||generation.status!=='running')return false;
  if(generation.phase==='tools'&&mode==='approval'&&!generation.approved){generation.phase='approval';generation.status='approval';generation.approvalId='approval-'+generation.id+'-'+generation.stages.length;generation.label=labels.approval;emit('generation');return true;}
  const index=phases.indexOf(generation.phase),next=phases[Math.min(index+1,phases.length-1)];generation.phase=next;generation.label=labels[next];generation.stages.push(next);
  if(next==='tools')generation.parts=[{id:'reading-tool',kind:'tool',text:'读取合成书签',status:'running',detail:'只读取本页合成文字，未执行工具。'}];
  if(next==='replying')generation.text='这是预览里的模拟回复。\n\n你刚输入的文字只保存在这份本地样例里，可以继续检查换行、按钮位置和滚动效果。';
  if(next==='completed'){
   const t=turns.find(t=>t.id===generation.turnId);
   if(mode==='failure'||!t||t.selectedUserVersionId!==generation.userVersionId){generation.status='failed';generation.phase='failed';generation.label=labels.failed;generation.parts.forEach(p=>p.status='failed');emit('failed');return true;}
   const candidateId='generated-'+generation.id,versionId='reply-'+generation.id;generation.status='completed';generation.parts.forEach(p=>p.status='succeeded');
   if(!t.candidates.some(c=>c.id===candidateId))t.candidates.push({id:candidateId,selectedReplyVersionId:versionId,replyVersions:[{id:versionId,text:generation.text,parts:[...clone(generation.parts),{id:'speech',kind:'text',text:generation.text}],createdAt:'2026-12-17T06:40:00.000Z'}]});t.selectedCandidateId=candidateId;t.status='completed';revision++;emit('completed');return true;
  }
  emit('generation');schedule();return true;
 }
 function apply(command){
  const target=command.target??{},t=turns.find(t=>t.id===target.turnId),current=selected(t);
  if(!identity(command))return {outcome:'rejected',reason:'操作身份或版本已经变化'};
  if(command.kind==='send'){
   const id='sent-'+command.requestId;if(!turns.some(t=>t.id===id))turns.push({id,status:'awaiting_assistant',selectedUserVersionId:'user-'+id,userVersions:[{id:'user-'+id,text:command.payload.text,attachments:clone(command.payload.attachments??[]),createdAt:'2026-12-17T06:39:00.000Z'}],selectedCandidateId:null,candidates:[],syntheticActions:{editUser:true,editAssistant:true,regenerate:true,deleteUser:true,deleteAssistant:true}});revision++;return {taskId:startGeneration(id,command.requestId)};
  }
  if(['edit-user','edit-assistant'].includes(command.kind)){
   const role=command.kind==='edit-user'?'user':'assistant',permissions=allowed(target).allowed;if(!permissions[role==='user'?'editUser':'editAssistant'])return {outcome:'rejected',reason:'合成权限不允许'};
   if(role==='user'){const next={...clone(current.user),id:current.user.id+'-edit-'+t.userVersions.length,text:command.payload.text};t.userVersions.push(next);t.selectedUserVersionId=next.id;}
   else{const candidate=current.candidate,next={...clone(current.reply),id:current.reply.id+'-edit-'+candidate.replyVersions.length,text:command.payload.text,syntheticUsage:null,parts:[...(current.reply.parts??[]).filter(p=>['thinking','tool'].includes(p.kind)),{id:'speech',kind:'text',text:command.payload.text}]};candidate.replyVersions.push(next);candidate.selectedReplyVersionId=next.id;}
   revision++;emit('mutation');return {};
  }
  if(command.kind==='delete-user'){if(!allowed(target).allowed.deleteUser)return {outcome:'rejected',reason:'合成权限不允许'};turns=turns.filter(x=>x.id!==t.id);revision++;emit('mutation');return {};}
  if(command.kind==='delete-assistant'){if(!allowed(target).allowed.deleteAssistant)return {outcome:'rejected',reason:'合成权限不允许'};t.selectedCandidateId=null;t.status='awaiting_assistant';revision++;emit('mutation');return {};}
  if(command.kind==='select-candidate'){if(!allowed(target).allowed.selectCandidate)return {outcome:'rejected',reason:'合成权限不允许'};t.selectedCandidateId=target.candidateId;revision++;emit('mutation');return {};}
  if(command.kind==='regenerate'||command.kind==='generate'){if(!t||t!==turns.at(-1)||!allowed(target).allowed.regenerate||command.kind==='generate'&&target.versionId!==current.user?.id)return {outcome:'rejected',reason:'合成状态不允许'};return {taskId:startGeneration(t.id,command.requestId,'regenerate')};}
  if(['favorite','illustration','theater'].includes(command.kind)&&!allowed(target).allowed[command.kind])return {outcome:'rejected',reason:'合成权限不允许'};
  if(command.kind==='favorite'){const key=targetKey(target);command.payload.enabled?favorites.add(key):favorites.delete(key);emit('favorite');return {};}
  if(command.kind==='stop'){clearTimers();generation.status='stopped';generation.label=labels.stopped;generation.parts.forEach(p=>{if(p.status==='running')p.status='cancelled';});emit('generation');return {};}
  if(command.kind==='recover'||command.kind==='retry-generation'){generation.status='running';if(['failed','approval'].includes(generation.phase))generation.phase='waiting';generation.parts.forEach(p=>{if(p.status==='cancelled')p.status='running';});generation.label=labels[generation.phase]??labels.waiting;if(mode==='failure')mode='automatic';emit('generation');schedule();return {};}
  if(command.kind==='approve'){if(generation.approvalId!==target.approvalId)return {outcome:'rejected',reason:'审批身份已变化'};generation.approved=command.payload.allow;generation.status=command.payload.allow?'running':'stopped';generation.phase=command.payload.allow?'tools':'approval';generation.label=command.payload.allow?'已记录模拟允许，未执行真实工具':'已拒绝模拟审批';emit('generation');if(command.payload.allow)schedule();return {};}
  return {};
 }
 const api={synthetic:true,calls,
  subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},getRuntime:runtime,getPermissions:allowed,setPermissions(value){Object.assign(overrides,value);emit('permissions');},isFavorite:target=>favorites.has(targetKey(target)),
  setScenario(value){scenario=value;},setOutcome(value){outcome=value;},queueOutcomes(...values){outcomes.push(...values);},setActivity(value){activity=value;emit('activity');},setRecallFailures(value){recallFailures=value;},setGenerationMode(value){mode=value;if(mode==='manual')clearTimers();else if(generation?.status==='running')schedule();emit('mode');},setTiming(value){timing=value;},advanceGeneration:advance,
  revise(id,fn){turns=turns.map(t=>t.id===id?fn(clone(t)):t);revision++;emit('mutation');},
  async read({chatId,before,signal}){const mode=scenario;calls.push({kind:'read',chatId,before});await pause(mode==='slow'?180:15);signal?.throwIfAborted();if(['offline','expired'].includes(mode))throw Error(mode);return page(chatId,mode==='empty'?[]:before?older:turns,before||mode==='empty'?null:turns[0]?.id??null);},
  async refresh({chatId,ids,nextBefore}){const mode=scenario;await pause(mode==='slow'?180:1);if(['offline','expired'].includes(mode))throw Error(mode);if(mode==='empty')return page(chatId,[],null);const loaded=ids.map(id=>[...older,...turns].find(t=>t.id===id)).filter(Boolean),seen=new Set(loaded.map(t=>t.id));return page(chatId,[...loaded,...turns.filter(t=>!seen.has(t.id))],nextBefore);},
  async recall({requestId,text,attempt}){calls.push({kind:'recall',requestId,attempt});await pause(timing);if(recallFailures>0){if(Number.isFinite(recallFailures))recallFailures--;return {ok:false,reason:'合成记忆召回失败'};}return {ok:true};},
  async perform(command){const frozen=clone(command),id=frozen.requestId??crypto.randomUUID();calls.push(frozen);await pause(timing);if(receipts.has(id)&&receipts.get(id).result.outcome!=='rejected')return clone(receipts.get(id).result);const selectedOutcome=outcomes.length?outcomes.shift():outcome,record={command:frozen,result:{outcome:selectedOutcome==='refresh-failed'?'confirmed':selectedOutcome,refresh:selectedOutcome==='refresh-failed'?'failed':'ok'},applied:false,explicit:false};if(record.result.outcome==='confirmed'){const result=apply(frozen);record.result={...record.result,...result};record.applied=record.result.outcome==='confirmed';}receipts.set(id,record);return clone(record.result);},
  setReceipt(requestId,value){const record=receipts.get(requestId);if(!record)return false;record.explicit=true;record.result={outcome:value==='refresh-failed'?'confirmed':value,refresh:value==='refresh-failed'?'failed':'ok'};if(record.result.outcome==='confirmed'&&!record.applied){record.result={...record.result,...apply(record.command)};record.applied=record.result.outcome==='confirmed';}emit('receipt');return true;},
  async checkReceipt({requestId}){calls.push({kind:'receipt-check',requestId});await pause(timing);const record=receipts.get(requestId);return clone(record?{...record.result,explicit:record.explicit}:{outcome:'unknown',explicit:false});},
  dispose(){disposed=true;clearTimers();listeners.clear();}
 };
 return api;
}
