// Bind the confirmation to a server preview and to the exact selection gesture.
export function reviewCleanup(preview,count,includeUnsettled,revision){
  if(!preview.version||!Number.isSafeInteger(count)||count<1||count>preview.rows.length||
      typeof includeUnsettled!=='boolean'||!Number.isSafeInteger(revision))throw Error('移出范围无效');
  const selected=preview.rows.slice(0,count).map(({turnId,userVersionId,replyVersionId,covered})=>({turnId,userVersionId,replyVersionId,covered}));
  if(!includeUnsettled&&selected.some(row=>row.covered!==true))throw Error('未确认的原话需要明确允许');
  const turnIds=selected.map(row=>row.turnId);
  if(new Set(turnIds).size!==count||turnIds.some(id=>!id))throw Error('轮次不完整');
  const payload=Object.freeze({version:preview.version,count,includeUnsettled,turnIds:Object.freeze(turnIds)});
  return Object.freeze({payload,confirm(current,n,allow,epoch){
    if(revision!==epoch||current.version!==payload.version||count!==n||allow!==includeUnsettled||
      selected.some((row,i)=>current.rows[i]?.turnId!==turnIds[i]||current.rows[i].userVersionId!==row.userVersionId||
        current.rows[i].replyVersionId!==row.replyVersionId||current.rows[i].covered!==row.covered))return null;
    return payload;
  }});
}
