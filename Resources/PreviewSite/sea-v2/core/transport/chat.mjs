import {editSnapshot} from './edit.mjs';
import {messageActionSnapshot} from './message-actions.mjs';
import {pageContext} from './timeline.mjs';
import {proactiveEditSnapshot} from './proactive-actions.mjs';
import {readPage} from '../page.mjs';

function ensure(ok){if(!ok)throw new Error('聊天分页已变化，请重新读取。');}

export function expandChatPage(raw,prior){
  const {sync,chat,pagination}=raw;
  let full=chat;
  if(sync?.base!=null){
    ensure(prior?.sync?.token===sync.base && Array.isArray(sync.removed) && Array.isArray(sync.turnIds));
    const ids=new Set(sync.turnIds);
    ensure(ids.size===sync.turnIds.length && Array.isArray(chat.turns));
    const turns=new Map(prior.chat.turns.map(t=>[t.id,t]));
    const changed=new Set();
    for(const t of chat.turns){
      ensure(ids.has(t.id)&&!changed.has(t.id));
      changed.add(t.id);
      turns.set(t.id,t);
    }
    full={...prior.chat,...chat};
    for(const field of sync.removed){
      ensure(typeof field==='string' && field!=='id' && field!=='turns' && !Object.hasOwn(chat,field));
      delete full[field];
    }
    full.turns=sync.turnIds.map(id=>{ensure(turns.has(id));return turns.get(id);});
    ensure(full.id===prior.chat.id);
  }
  const result={chat:full,pagination,sync:sync?{token:sync.token}:undefined};
  const page=readPage(result);
  ensure(new Set(page.turns.map(t=>t.id)).size===page.turns.length);
  ensure(pagination.loaded===page.turns.length && Number.isSafeInteger(pagination.total) && pagination.total>=pagination.loaded);
  ensure(!pagination.hasMore || pagination.nextBefore===page.turns[0]?.id);
  return result;
}

// Each instance belongs to one reader. No fetch, storage or write capability is implicit.
export function createChatTransport(get,limit=50){
  ensure(Number.isInteger(limit)&&limit>0&&limit<=100);
  let head,serial=0;
  async function request(before,prior,signal){
    const q=new URLSearchParams({view:'chat',limit:String(limit)});
    if(before)q.set('before',before);
    else{
      q.set('sync','1');
      if(prior?.sync?.token)q.set('since',prior.sync.token);
    }
    const raw=await get('/api/ui-state?'+q,signal);
    signal?.throwIfAborted();
    ensure(raw.healthy!==false&&typeof raw.resourceVersions?.conversation==='string'&&raw.resourceVersions.conversation.length>0);
    const page=expandChatPage(raw,prior);
    const latest=page.chat.turns.at(-1);
    const generation={version:raw.generationVersion,busy:!!raw.busy,turnId:latest?.id,phoneSessionId:latest?.phoneSessionId,
      interrupted:latest?.errorCode==='interrupted',failed:latest?.status==='failed',awaiting:latest?.status==='awaiting_assistant',retry:raw.actions?.retry===true,stopped:latest?.errorCode==='turn_stopped',
      recall:latest?.status==='failed'&&latest.errorCode==='serein_recall_failed',reviewedRetry:raw.capabilities?.reviewedRetry===1,reviewRetry:raw.actions?.reviewRetry===true};
    return {...page,generation,edit:before?null:editSnapshot(raw,page),outreachEdit:before?null:proactiveEditSnapshot(raw,page),messageActions:before?null:messageActionSnapshot(raw,page),thinkingTags:page.chat.chatSettings?.thinkingTags,version:raw.resourceVersions.conversation};
  }
  async function collect({chatId,before,signal},ids=[]){
    const ticket=++serial;
    const prior=head?.chat.id===chatId?head:null;
    const first=await request(before,before?null:prior,signal);
    ensure(ticket===serial&&first.chat.id===chatId);
    if(before)ensure(prior&&first.version===prior.version&&first.pagination.total===prior.pagination.total);
    const context=pageContext(first.chat);
    if(!before){context.edit=first.edit;context.outreachEdit=first.outreachEdit;context.messageActions=first.messageActions;context.thinkingTags=first.thinkingTags;}
    let turns=first.chat.turns.slice(),cursor=first.pagination.nextBefore;
    const seen=new Set(turns.map(t=>t.id));
    // Re-read across page boundaries until the oldest displayed anchor is covered.
    // No partial updates reach the reader if the revision changes in flight.
    while(cursor && ids.length && !seen.has(ids[0])){
      const older=await request(cursor,null,signal);
      ensure(ticket===serial&&older.chat.id===chatId&&older.version===first.version);
      ensure(older.pagination.total===first.pagination.total&&older.chat.turns.length);
      for(const t of older.chat.turns){ensure(!seen.has(t.id));seen.add(t.id);}
      context.sessions.unshift(...pageContext(older.chat).sessions);
      turns=older.chat.turns.concat(turns);
      cursor=older.pagination.nextBefore;
      ensure(turns.length<=first.pagination.total);
    }
    if(!before){
      ensure(cursor?turns.length<first.pagination.total:turns.length===first.pagination.total);
      head=first;
    }
    return {context,chat:{id:chatId,turns},pagination:{...first.pagination,loaded:turns.length,hasMore:!!cursor,nextBefore:cursor}};
  }
  // Compare a filtered delta without advancing the displayed page or any action version.
  async function changed(){
    const prior=head;
    if(!prior)return false;
    const value=await request(null,prior);
    return prior===head&&(value.chat.id!==prior.chat.id||value.version!==prior.version||
      value.generation.version!==prior.generation.version||value.generation.busy!==prior.generation.busy);
  }
  return {changed,generation:()=>head?.generation,read:args=>collect(args),refresh:args=>collect(args,args.ids)};
}
