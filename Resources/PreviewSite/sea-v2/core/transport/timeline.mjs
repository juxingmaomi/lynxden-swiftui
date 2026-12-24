import {visible,choices} from '../reading.mjs';

// The server sends session summaries per page, but outreach belongs to the whole snapshot.
export function pageContext(chat){
  return {
    sessions:(chat.phoneSessions??[]).map(({id,status,turnCount,preview})=>({id,status,turnCount,preview})),
    outreach:(chat.autonomousEntries??[]).filter(e=>e.action==='message'&&e.id&&Number.isFinite(e.at))
      .map(entry=>{const attempt=chat.autonomy?.attempts?.find(item=>item.id===(entry.attemptId||entry.id));return {...entry,reason:entry.reason??attempt?.reason,tokenUsage:entry.tokenUsage??attempt?.tokenUsage,generationDurationMs:attempt&&Number.isFinite(attempt.at)&&Number.isFinite(attempt.finishedAt)&&attempt.finishedAt>=attempt.at?attempt.finishedAt-attempt.at:undefined,number:chat.outreachNumbers?.[entry.id]?.message};}),
    historicalChat:chat.historicalChat,
  };
}

export function timeline(snapshot,context){
  const items=[],calls=new Map(context.sessions.map(item=>[item.id,item])),shown=new Set();
  const time=turn=>Date.parse(visible(turn).user?.createdAt);
  const start=snapshot.nextBefore?time(snapshot.turns[0]):-Infinity;
  const outreach=[...new Map(context.outreach.map(e=>[e.id,e])).values()]
    .filter(e=>e.at>=start).sort((a,b)=>a.at-b.at);
  let cursor=0;
  function through(at){
    while(outreach[cursor]?.at<=at)items.push({kind:'outreach',...outreach[cursor++]});
  }
  for(const [index,turn] of snapshot.turns.entries()){
    through(time(turn));
    if(turn.phoneSessionId){
      const id=turn.phoneSessionId;
      if(!shown.has(id))items.push({kind:'call',id,session:calls.get(id)});
      shown.add(id);
      continue;
    }
    items.push({kind:'turn',turn,index});
    if(turn.status==='failed'||turn.status==='awaiting_assistant'){
      items.push({kind:turn.status==='failed'?'failed':'waiting',id:turn.id,turn,failureNotice:turn.failedAttempt?.failureNotice});
    }else if(turn===snapshot.turns.at(-1)&&!visible(turn).reply&&choices(turn).length){
      items.push({kind:'unselected',id:turn.id,turn});
    }
  }
  through(Infinity);
  return items;
}
