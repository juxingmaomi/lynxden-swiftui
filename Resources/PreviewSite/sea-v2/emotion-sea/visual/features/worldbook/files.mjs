// File bytes and download URLs belong to this dialog, never to the chat or a backend.
export function createWorldbookFiles(dialog){
 let disposed=false,sequence=0,selected=null;
 const urls=new Set();
 function invalidate(){sequence++;selected=null;}
 async function read(file,{onStart,onRead,onError}){
  if(disposed||!file)return false;
  selected=file;const token=++sequence;onStart?.(file);
  const current=()=>!disposed&&dialog.open&&dialog.isConnected&&token===sequence&&selected===file;
  try{const text=await file.text();if(!current())return false;onRead(text,file);return true;}
  catch(error){if(!current())return false;onError(error,file);return false;}
 }
 function download(text,name='lynxden-worldbook.json'){
  if(disposed||!dialog.open||!dialog.isConnected)return false;
  const url=URL.createObjectURL(new Blob([text],{type:'application/json;charset=utf-8'}));urls.add(url);
  const link=document.createElement('a');link.href=url;link.download=name;link.hidden=true;dialog.append(link);link.click();link.remove();return true;
 }
 function dispose(){if(disposed)return;disposed=true;invalidate();for(const url of urls)URL.revokeObjectURL(url);urls.clear();dialog.removeEventListener('close',dispose);dialog.removeEventListener('cancel',dispose);}
 dialog.addEventListener('close',dispose,{once:true});
 dialog.addEventListener('cancel',dispose,{once:true});
 return {read,invalidate,download,dispose};
}
