// Per-reading-instance simulated operation identities. This is not persistent receipt storage.
import {requestId as newId} from '../../../core/request-id.mjs';
export const operationKey=command=>JSON.stringify([command.kind,command.target?.chatId,command.target?.turnId??null,command.target?.side??null,command.target?.candidateId??null,command.target?.versionId??null,command.target?.conversation??null,command.target?.taskId??null,command.target?.approvalId??null,command.target?.draftId??null]);
export function createOperationStore(source){
 const records=new Map();
 return {records,get:command=>records.get(operationKey(command)),
  async attempt(command,{newCommand=false}={}){
   const key=operationKey(command),prior=records.get(key),payload=JSON.stringify(command.payload);
   if(prior&&(prior.pending||['unknown','pending'].includes(prior.result?.outcome)||prior.result?.outcome==='confirmed'&&!newCommand))return prior;
   const requestId=prior?.result?.outcome==='rejected'&&!prior.result.retired&&prior.payload===payload?prior.command.requestId:command.requestId??newId();
   const record={key,payload,command:structuredClone({...command,requestId}),pending:true,result:null};records.set(key,record);
   record.completion=(async()=>{try{record.result=await source.perform(record.command);}catch(error){record.result={outcome:command.kind==='send'?'unknown':'rejected',reason:error?.message??'模拟提交失败'};}finally{record.pending=false;}})();await record.completion;
   return record;
  },
  async check(record){const result=await source.checkReceipt({requestId:record.command.requestId});record.result=result;return record;}
 };
}
