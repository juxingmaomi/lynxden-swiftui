import {requestId} from '../request-id.mjs';
const uuid=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id);
const terminal=job=>!['queued','running'].includes(job.status);
export function createMessageMedia({fetcher=fetch,storage=sessionStorage,chatId='',onExpired=()=>{}}={}){
  const key=target=>'sea:voice:'+chatId+':'+target.messageId+':'+(target.speechIndex??'all');
  const validTarget=target=>typeof target.messageId==='string'&&target.messageId.length>0&&target.messageId.length<=200&&(target.speechIndex===undefined||Number.isInteger(target.speechIndex)&&target.speechIndex>=0&&target.speechIndex<100);
  const matches=(target,job)=>uuid(job?.id)&&job.messageId===target.messageId&&job.speechIndex===target.speechIndex;
  function pending(target){const raw=storage.getItem(key(target));return raw?JSON.parse(raw):null;}
  function clear(target,ticket){if(storage.getItem(key(target))===JSON.stringify(ticket))storage.removeItem(key(target));}
  async function request(path,{method='GET',body,signal}={}){
    const response=await fetcher('/api/sound/'+path,{method,credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:signal??AbortSignal.timeout(15000),headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    if(response.status===401){onExpired();throw Object.assign(Error('登录已过期，请重新登录。'),{status:401});}
    if(!response.ok){const error=await response.json().catch(()=>({}));throw Object.assign(Error(error.error??'语音操作未完成。'),{status:response.status});}
    return response.json();
  }
  function accept(target,ticket,job){
    if(!matches(target,job))return {outcome:'unknown'};
    if(ticket){
      const next={...ticket,jobId:job.id};
      if(terminal(job))clear(target,ticket);
      else if(storage.getItem(key(target))===JSON.stringify(ticket))storage.setItem(key(target),JSON.stringify(next));
    }
    return {outcome:'confirmed',job,owned:ticket?.requestId===job.requestId};
  }
  return {
    pending,
    async read(target,{signal}={}){
      if(!validTarget(target))throw Error('这条语音尚未保存。');
      const ticket=pending(target),state=await request('state',{signal});
      let job;
      if(ticket?.jobId){job=await request('jobs/'+ticket.jobId,{signal});if(job?.id!==ticket.jobId)return {state,outcome:'unknown'};}
      else job=(state.jobs??[]).find(item=>matches(target,item)&&(!ticket||item.requestId===ticket.requestId));
      if(!job)return {state,outcome:ticket?'unknown':'confirmed',job:null};
      return {state,...accept(target,ticket,job)};
    },
    async speak(target,{retry=false,signal}={}){
      if(!validTarget(target))throw Error('这条语音尚未保存。');
      if(pending(target))return {outcome:'unknown'};
      const ticket={requestId:requestId(),jobId:null};
      storage.setItem(key(target),JSON.stringify(ticket));
      try{return accept(target,ticket,await request('speak',{method:'POST',body:{messageId:target.messageId,...(target.speechIndex===undefined?{}:{speechIndex:target.speechIndex}),requestId:ticket.requestId,retry},signal}));}
      catch(error){if(error.status&&error.status<500){clear(target,ticket);throw error;}return {outcome:'unknown'};}
    },
    async job(target,id,{signal}={}){
      if(!uuid(id)||!validTarget(target))throw Error('语音目标无效。');
      const job=await request('jobs/'+id,{signal});
      if(job?.id!==id)return {outcome:'unknown'};
      return accept(target,pending(target),job);
    },
    async cancel(target,job){
      if(!matches(target,job))throw Error('语音目标已经变化。');
      try{const next=await request('jobs/'+job.id+'/cancel',{method:'POST',body:{}});return next?.id===job.id?accept(target,pending(target),next):{outcome:'unknown'};}
      catch(error){if(error.status&&error.status<500)throw error;return {outcome:'unknown'};}
    },
    audioUrl(job){if(!uuid(job?.id)||job.status!=='completed'||job.silent)return null;return job.url==='/api/sound/audio/'+job.id?job.url:null;},
    async favorites(){return (await request('favorites')).items??[];},
    async favorite(job){if(!uuid(job?.id)||job.status!=='completed')throw Error('先生成声音再收藏。');return request('favorites',{method:'POST',body:{jobId:job.id}});},
    async unfavorite(item){if(!uuid(item?.id))throw Error('收藏目标无效。');return request('favorites/'+item.id,{method:'DELETE'});}
  };
}
