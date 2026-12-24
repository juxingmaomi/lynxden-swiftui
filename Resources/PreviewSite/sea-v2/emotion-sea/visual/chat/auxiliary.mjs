import {requestId as freshId} from '../../../core/request-id.mjs';
import {el,button} from '../shared/dom.mjs';
import {loadStyle} from '../shared/controls.mjs';
import {createAttachmentUpload} from './attachment-upload.mjs';
import {errorMessage} from '../shared/notice.mjs';

export function createChatAuxiliary({app,features={},navigate,notify,source}){
 loadStyle(new URL('./auxiliary.css',import.meta.url));
 const files=[];let field,menu,dialog,recording,transcript='',voiceStatus='',voiceBusy=false,disposed=false;
 const events=new AbortController(),tray=el('div',{class:'sea-media-tray'});app.querySelector('.sea-composer')?.prepend(tray);
 tray.addEventListener('pointerdown',e=>{if(e.target.closest('button')&&document.activeElement?.id==='input'&&e.button===0)e.preventDefault();},{signal:events.signal});
 const uploads=createAttachmentUpload({features,onChange:()=>{paintFiles();paintUpload();}});void uploads.load();
 const fileUploads=createAttachmentUpload({features,scope:'chat-files',onChange:()=>{paintFiles();paintUpload();}});
 const isImage=item=>/^image\/(png|jpeg|gif|webp)$/.test(item.file.type);
 const resourceFor=item=>isImage(item)?uploads:fileUploads;
 const uploadPending=item=>resourceFor(item).snapshot().pending?.target.selectionId===item.id;
 function changed(){paintFiles();paintUpload();}
 function remove(item){if(uploadPending(item)||item.sending)return;const i=files.indexOf(item);if(i<0)return;files.splice(i,1);if(item.url)URL.revokeObjectURL(item.url);changed();}
 function paintFiles(){tray.replaceChildren(...files.map(item=>el('span',{class:'sea-attachment-chip'},button(item.file.name,()=>preview(item)),button('×',()=>remove(item),{'aria-label':'移除'+item.file.name,disabled:uploadPending(item)||item.sending===true}))));}
 function addFiles(selected){for(const file of selected){const image=/^image\/(png|jpeg|gif|webp)$/.test(file.type);files.push({id:freshId(),file,url:image?URL.createObjectURL(file):null});}if(files.some(item=>!isImage(item))&&fileUploads.snapshot().status!=='loading')void fileUploads.load();changed();}
 function pick(images){
  const chooser=el('input',{type:'file',multiple:true,hidden:true,...(images?{accept:'image/png,image/jpeg,image/gif,image/webp'}:{})});
  app.append(chooser);chooser.addEventListener('cancel',()=>chooser.remove(),{once:true});
  chooser.addEventListener('change',()=>{if(!disposed)addFiles(chooser.files);chooser.remove();},{once:true});chooser.click();
 }
 function closeDialog(){if(dialog?.hasAttribute('data-voice'))cancelVoice();dialog?.close();}
 function showDialog(title,...nodes){
  closeDialog();const current=el('dialog',{class:'sea-v2-dialog sea-media-dialog','aria-label':title},el('h2',{},title),...nodes,button('关闭',()=>closeDialog()));dialog=current;app.append(current);
  current.addEventListener('close',()=>{current.remove();if(dialog===current){if(current.hasAttribute('data-voice'))cancelVoice();dialog=null;field?.focus({preventScroll:true});}},{once:true});current.showModal();return current;
 }
 function preview(item){const upload=resourceFor(item),status=el('p',{role:'status'}),textFile=!isImage(item)&&/\.(txt|md|csv|json|log|yaml|yml)$/i.test(item.file.name),content=item.url?el('img',{src:item.url,alt:item.file.name}):el(textFile?'pre':'p',{},item.file.name);if(item.url)content.addEventListener('error',()=>{item.previewFailed=true;paintUpload();},{once:true});if(textFile)void item.file.text().then(text=>{content.textContent=text.slice(0,64000)||'文件没有文字。';}).catch(()=>{content.textContent='文件预览失败，可取消后重新选择。';});const current=showDialog('附件预览',content,status,button('上传附件',async()=>{const result=await upload.upload(item);item.notice=result.outcome==='rejected'?'上传明确失败，文件保留。':result.outcome==='confirmed'?'上传已确认。':'上传结果待核对，不重复上传。';paintUpload();},{'data-attachment-upload':''}),button('核对上传结果',async()=>{const result=await upload.check();if(result.outcome==='closed')item.notice=result.reason;paintUpload();},{'data-attachment-check':''}),button('只重新读取',()=>upload.load(),{'data-attachment-reread':''}),button('取消这个附件',()=>{remove(item);closeDialog();},{'data-attachment-remove':''}));current.dataset.attachment=item.id;paintUpload();}
 function paintUpload(){
  const item=files.find(file=>file.id===dialog?.dataset.attachment);if(!item||disposed)return;
  const s=resourceFor(item).snapshot(),pending=uploadPending(item),saved=s.value?.items?.find(file=>file.selectionId===item.id&&file.status==='uploaded');
  dialog.querySelector('[role=status]').textContent=pending?s.working?'正在处理附件，请稍候。':'上传结果待核对，文件保留，不重复上传。':s.issue==='saved-refresh'?'上传已确认，列表未读回，请只重新读取。':item.previewFailed?'图片预览失败，可取消此附件重新选择。附件尚未发送。':saved&&(s.capabilities.bindImages===true||s.capabilities.bindFiles===true)?isImage(item)?'图片已上传，将随下一条文字消息发送。':saved.ref.readable?'文件已上传，小克可读取文字，将随下一条消息发送。':'文件已上传，可查看和下载；正文尚未解析。':saved?'附件已上传。主聊天附件发送接口尚未接入，移除后可发送文字。':item.notice||(s.capabilities.upload?'附件尚未上传。':'附件发送接口尚未接入。已选文件留在本页，移除后可发送文字。');
  const submit=dialog.querySelector('[data-attachment-upload]');submit.disabled=s.status!=='ready'||s.capabilities.upload!==true||!!s.pending||!!saved;submit.title=s.capabilities.upload===true?'上传当前选中的文件':'附件上传接口尚未接入';
  dialog.querySelector('[data-attachment-check]').hidden=!pending;dialog.querySelector('[data-attachment-check]').disabled=s.working;dialog.querySelector('[data-attachment-reread]').hidden=s.issue!=='saved-refresh'&&s.status!=='failed';dialog.querySelector('[data-attachment-remove]').disabled=pending||item.sending===true;
 }
 function closeMenu(){menu?.remove();menu=null;}
 function attachments(){
  if(menu){closeMenu();return;}
  menu=el('div',{class:'sea-composer-menu',role:'menu','aria-label':'附件与更多'});
  const entries=[['选择图片',()=>pick(true)],['选择文件',()=>pick(false)],['语音输入',voice],['收藏',()=>navigate('favorites')],['便签',()=>navigate('notes')],['用量',()=>navigate('usage')],['连接与模型',()=>navigate('connection')]];
  if(source?.sharedDraft)entries.splice(3,0,['共用草稿',()=>source.sharedDraft.open()]);
  for(const [label,run]of entries)menu.append(button(label,()=>{closeMenu();run();},{role:'menuitem'}));
  app.append(menu);const rect=app.querySelector('.plus-btn').getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,rect.left))+'px';menu.style.bottom=Math.max(8,innerHeight-rect.top+8)+'px';menu.style.maxHeight=Math.max(0,rect.top-(visualViewport?.offsetTop??0)-32)+'px';
  menu.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;const buttons=[...menu.querySelectorAll('button:not(:disabled)')],current=buttons.indexOf(document.activeElement),index=e.key==='Home'?0:e.key==='End'?buttons.length-1:(current+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;e.preventDefault();buttons[index]?.focus({preventScroll:true});buttons[index]?.scrollIntoView({block:'nearest'});});menu.querySelector('button')?.focus({preventScroll:true});
 }
 document.addEventListener('pointerdown',e=>{if(menu&&!menu.contains(e.target)&&!e.target.closest('.plus-btn'))closeMenu();},{signal:events.signal});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu){e.preventDefault();closeMenu();field?.focus();}},{signal:events.signal});
 function paintVoice(){
  if(!dialog?.matches('[data-voice]'))return;
  dialog.querySelector('[role=status]').textContent=voiceStatus;
  dialog.querySelector('pre').textContent=transcript;
  dialog.querySelector('[data-voice-start]').disabled=voiceBusy||!!recording||typeof features.voice?.start!=='function';
  dialog.querySelector('[data-voice-stop]').disabled=voiceBusy||!recording;
  dialog.querySelector('[data-voice-insert]').disabled=voiceBusy||!!recording||!transcript;
 }
 function voice(){
  voiceStatus=typeof features.voice?.start==='function'?'准备好了，点击开始。':'语音接口尚未接入。';transcript='';
  const current=showDialog('语音输入',el('p',{role:'status'},voiceStatus),el('pre',{class:'sea-voice-transcript'}),button('开始录音',startVoice,{'data-voice-start':''}),button('结束并转写',stopVoice,{'data-voice-stop':''}),button('写入输入框',()=>{if(!transcript||!field)return;const end=field.value.length;field.setRangeText(transcript,end,end,'end');field.dispatchEvent(new Event('input',{bubbles:true}));closeDialog();},{'data-voice-insert':''}),button('取消录音',()=>closeDialog()));current.dataset.voice='';paintVoice();
 }
 async function startVoice(){
  if(disposed||voiceBusy||recording||typeof features.voice?.start!=='function')return;
  const owner=dialog,controller=new AbortController();recording={controller,session:null};voiceBusy=true;voiceStatus='正在准备录音…';paintVoice();
  try{const session=await features.voice.start({signal:controller.signal});if(disposed||owner!==dialog||!owner.open||controller.signal.aborted){session?.cancel();return;}recording.session=session;voiceStatus='正在录音。';}
  catch(error){if(owner===dialog){recording=null;voiceStatus='录音未开始。'+error.message;}}
  finally{if(owner===dialog){voiceBusy=false;paintVoice();}}
 }
 async function stopVoice(){
  if(disposed||voiceBusy||!recording?.session)return;
  const owner=dialog,active=recording;voiceBusy=true;voiceStatus='正在转写…';paintVoice();
  try{const result=await active.session.stop();if(disposed||owner!==dialog||!owner.open||active.controller.signal.aborted)return;transcript=result.text??'';voiceStatus=transcript?'转写完成，确认后写入当前输入框。':'没有识别到文字，可以重新录音。';}
  catch(error){if(owner===dialog)voiceStatus='转写失败，聊天草稿已保留。'+error.message;}
  finally{active.session.cancel();if(recording===active)recording=null;if(owner===dialog){voiceBusy=false;paintVoice();}}
 }
 function cancelVoice(){recording?.controller.abort();recording?.session?.cancel();recording=null;voiceBusy=false;}
 function open(kind,{field:input}={}){if(input)field=input;if(disposed)return;if(kind==='attachments')attachments();else if(kind==='voice')voice();else void navigate(kind==='model'?'connection':'usage');}
 const composer=app.querySelector('.sea-composer');
 composer?.addEventListener('paste',event=>{const images=[...(event.clipboardData?.files??[])].filter(file=>/^image\/(png|jpeg|gif|webp)$/.test(file.type));if(images.length){event.preventDefault();addFiles(images);}},{signal:events.signal});
 composer?.addEventListener('dragover',event=>{if(event.dataTransfer?.types.includes('Files'))event.preventDefault();},{signal:events.signal});
 composer?.addEventListener('drop',event=>{const selected=event.dataTransfer?.files;if(selected?.length){event.preventDefault();addFiles(selected);}},{signal:events.signal});
 return {open,files,uploads,async beforeSend({choice}){if(!choice&&files.length){
  const selected=files.slice(),images=[],refs=[];
  for(const item of selected){
   if(!files.includes(item)){notify('附件选择已变化，文字草稿已保留。');return false;}
   const upload=resourceFor(item);let s=upload.snapshot();
   if(!s.value?.items?.some(file=>file.selectionId===item.id&&file.status==='uploaded')){
    if(s.pending){notify('附件上传结果未确认，请点文件查看结果。',{kind:'error'});return false;}
    if(s.status!=='ready'&&!await upload.load()){notify(errorMessage(upload.snapshot().issue,'附件读取失败，请重试。'),{kind:'error'});return false;}
    s=upload.snapshot();
    if(!s.value?.items?.some(file=>file.selectionId===item.id&&file.status==='uploaded')){
     const result=await upload.upload(item);
     if(result.outcome!=='confirmed'){notify(['unknown','pending'].includes(result.outcome)?'附件上传结果未确认，请点文件查看结果。':errorMessage(result,'附件上传失败，请重试。'),{kind:'error'});return false;}
    }
   }
  }
  if(selected.some(item=>!files.includes(item))){notify('附件选择已变化，文字草稿已保留。');return false;}
  for(const item of selected){const s=resourceFor(item).snapshot(),ref=s.value?.items?.find(i=>i.selectionId===item.id&&i.status==='uploaded')?.ref;if(!ref||s.capabilities[isImage(item)?'bindImages':'bindFiles']!==true){notify(s.issue==='saved-refresh'?'附件已上传，列表读取失败，请点文件重新读取。':'附件暂时无法发送，请点文件查看。',{kind:'error'});return false;}(isImage(item)?images:refs).push(ref);}
  if(images.length>4||refs.length>4||new Set([...images,...refs].map(i=>i.id)).size!==selected.length){notify('图片和文件各最多 4 个，请移除重复附件。');return false;}
  return {images,files:refs,submitted:()=>{selected.forEach(item=>item.sending=true);changed();},rejected:()=>{selected.forEach(item=>item.sending=false);changed();},confirmed:()=>{selected.forEach(item=>item.sending=false);selected.forEach(remove);}};}return true;},dispose(){disposed=true;events.abort();closeMenu();cancelVoice();closeDialog();uploads.dispose();fileUploads.dispose();for(const item of files)if(item.url)URL.revokeObjectURL(item.url);files.splice(0);tray.remove();app.querySelectorAll('input[type=file]').forEach(n=>n.remove());}};
}
