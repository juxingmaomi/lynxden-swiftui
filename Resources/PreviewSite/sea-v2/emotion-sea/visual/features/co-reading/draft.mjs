import {sameTarget} from '../engawa/port.mjs';
export function readingSourceSignature(snapshot,target){const v=snapshot.value,b=v?.books?.find(b=>b.bookId===target.bookId),a=v?.annotations?.find(a=>a.id===target.annotationId);return JSON.stringify([snapshot.version,v?.readingRevision,b?.title,b?.chunks?.find(c=>c.id===target.chunkId),a]);}
export function captureReadingDraft(host,readingTarget,text){
 if(typeof host?.read!=='function'||typeof host?.fill!=='function')return null;
 const previousDraft=host.read();if(!previousDraft||previousDraft.revision==null||typeof previousDraft.text!=='string'||!previousDraft.target)return null;
 return structuredClone({target:previousDraft.target,previousDraft,readingTarget,text});
}
export async function fillReadingDraft(host,command){
 const current=host.read();if(!current||current.revision!==command.previousDraft.revision||current.text!==command.previousDraft.text||!sameTarget(current.target,command.target))return {outcome:'changed'};
 // The host repeats the same comparison atomically before writing its one chat draft.
 return host.fill(structuredClone(command));
}
