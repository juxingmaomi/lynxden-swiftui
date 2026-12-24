import {preferenceState} from './shared/preference-state.mjs';
import {browserMaintenance} from './features/more/browser-maintenance.mjs';
import {readingDraft} from './chat/reading-draft.mjs';
import {createFeatures} from '../../core/transport/features.mjs';
import {createPhonePort} from '../../core/transport/phone.mjs';
import {createEditPort} from '../../core/transport/edit.mjs';
import {openChatReadSource} from '../../core/transport/read-source.mjs';
import {mountVisualChat} from './chat/controller.mjs';
import {mountShell} from './shell/shell.mjs';
import {createVisualNavigation} from './shared/navigation.mjs';
import {createChatAuxiliary} from './chat/auxiliary.mjs';
import {createMessageFavorites} from './chat/favorite-action.mjs';
import {mountUsageIndicators} from './chat/usage-indicators.mjs';
import {mountAppearanceView} from './chat/appearance-view.mjs';
import {createMessageActionPort} from '../../core/transport/message-actions.mjs';
import {createMessageMedia} from '../../core/transport/message-media.mjs';
import {bindConnectedActions} from './chat/connected-actions.mjs';
import {savedReplyLocator} from './chat/historical-reply.mjs';
import {restoreTheme,mountThemeHotspot} from './chat/theme-hotspot.mjs';
import {createProactiveEditPort} from '../../core/transport/proactive-actions.mjs';
import {bindProactiveActions} from './chat/proactive-actions.mjs';
import {createMessageCopier} from './chat/copy-message.mjs';
import {bindChatDeepLinks} from './chat/deep-links.mjs';
import {createChatMusic} from './features/music/playback.mjs';
import {bindClientDiagnostics} from './features/diagnostics/client-records.mjs';
import {createNotice,errorMessage} from './shared/notice.mjs';
import {protectPage} from './shared/page-protection.mjs';
export async function startChat({sending=true,editing=true,limit=50,features={},source:providedSource,generationPort}={}){
const root=document.documentElement,host=document.querySelector('#visual-root');
restoreTheme();
const device=innerWidth<800?'phone':'desktop';
root.dataset.device=device;
root.dataset.depth='1';
const notice=document.querySelector('.sea-v2-notice');
const notices=createNotice(notice),notify=notices.show,protection=protectPage({device});
function onTheme(){root.dataset.theme=root.dataset.theme==='light'?'harbor':'light';}
let expired=false,reader,shell,navigation,auxiliary,favorites,usage,appearance,themeHotspot,copier,deepLinks,music,clientDiagnostics,source,reading,lifecycle;
function onExpired(){
  expired=true;
  notices.dispose();protection.dispose();
  reader?.dispose();
  navigation?.dispose();auxiliary?.dispose();favorites?.dispose();usage?.dispose();appearance?.dispose();
  copier?.dispose();deepLinks?.dispose();music?.dispose();clientDiagnostics?.dispose();
  shell?.dispose();themeHotspot?.dispose();
  host.replaceChildren();
  const entry='/sea-v2/emotion-sea/visual/app.html';
  location.replace('/login?next='+encodeURIComponent(location.pathname===entry?entry:location.pathname));
}
try{
  const edits=editing?createEditPort(fetch,onExpired):undefined;
  source=providedSource??await openChatReadSource({limit,onExpired,edits});const state=preferenceState();
  if(!providedSource){
    source.messageActions=createMessageActionPort(fetch,onExpired,{chatId:source.chatId});
    source.messageMedia=createMessageMedia({chatId:source.chatId,onExpired});
    source.bindMessageActions=bindConnectedActions;
    source.proactiveActions=createProactiveEditPort(fetch,onExpired);
    source.bindOutreachActions=bindProactiveActions;
    source.onExpired=onExpired;
    source.openMusic=query=>music.open(query);
    source.openTheater=()=>navigate('theater');
  }
  if(source.featureApi&&!providedSource)features=browserMaintenance(createFeatures({notify,chatId:source.chatId,onExpired,voiceEnabled:source.voiceEnabled,connectionEnabled:source.connectionEnabled}),{workerUrl:'/sea-v2/emotion-sea/visual/sea-worker.mjs',workerScope:'/sea-v2/'});
  source.features=features;
  clientDiagnostics=bindClientDiagnostics(state);
  music=createChatMusic({state,features,notify,thinkingTags:()=>source.thinkingTags??[]});
  const navigate=(...args)=>navigation?.navigate(...args)??false;
  async function locateMessage(target){
    if(!await navigate('chat'))return false;if(reader.locate(target))return true;
    if(source.featureApi&&target.chatId===source.chatId&&target.entryId){
      while(reader.reader.snapshot().nextBefore){if(!await reader.load('older'))break;if(reader.locate(target))return true;}
      notify('未找到原主动消息，收藏内容仍保留。');return false;
    }
    if(source.featureApi&&target.chatId===source.chatId&&target.turnId){
      while(reader.reader.snapshot().nextBefore&&!reader.reader.snapshot().turns.some(t=>t.id===target.turnId)){
        if(!await reader.load('older'))break;
        if(reader.locate(target))return true;
      }
      notify('未找到原回复版本，收藏内容仍保留。');return false;
    }
    if(source.featureApi&&target.chatId===source.chatId&&target.versionId)return locateSaved(target);
    notify('原消息属于其他聊天，收藏正文仍保留。');return false;
  }
  shell=mountShell({host,device,theme:root.dataset.theme,onTheme,state,features,navigate,onLocateMessage:locateMessage});
  favorites=createMessageFavorites({features,notify});
  source.messageFavorites=favorites;
  reader=mountVisualChat({host:shell.chatHost,device,source,onTheme,notify,navigate,onOpenWork:()=>device==='desktop'?shell.openWork():navigate('work'),onRead:head=>{void usage?.resource.load();music.readHead(head);},send:sending?{onExpired,port:generationPort,onAuxiliary:(...args)=>auxiliary?.open(...args),beforeSend:args=>auxiliary?.beforeSend(args)}:undefined,
    decorateMessage:(row,{turn,side,version,candidate,outreach,snapshot})=>side==='assistant'?favorites.bind(row,{target:outreach?{chatId:snapshot.chatId,entryId:outreach.id,versionId:outreach.id,side}:{chatId:snapshot.chatId,turnId:turn.id,side,candidateId:candidate?.id??null,versionId:version.id},text:version.text??version.parts?.filter(p=>p.kind==='text').map(p=>p.text).join('\n')??'',createdAt:version.createdAt}):undefined});
  auxiliary=createChatAuxiliary({app:reader.app,features,navigate,notify,source});
  if(sending)features.call=createPhonePort({onExpired,composer:reader.composer,voiceEnabled:!!features.voice});
  usage=mountUsageIndicators({app:reader.app,shell,features});
  appearance=mountAppearanceView({features});
  themeHotspot=mountThemeHotspot({onTheme});
  reading=readingDraft(reader.composer?.field,()=>source.chatId);
  const locateSaved=savedReplyLocator({host:reader.app,onExpired,notify});
  copier=createMessageCopier({host:reader.app,notify});
  navigation=createVisualNavigation({readingDraft:reading,shell,device,source,state,features,notify,onTheme,onCopyText:copier.copy,onDraft:text=>{const field=reader.composer?.field;if(!field||field.value.trim())return false;field.value=text;field.dispatchEvent(new Event('input',{bubbles:true}));return true;},onLocateMessage:locateMessage});
  lifecycle=new AbortController();let disposed=false;
  deepLinks=bindChatDeepLinks({notify,onExpired,locate:async id=>{
   await navigate('chat');
   do{
    const snapshot=reader.reader.snapshot();
    if(reader.locate({chatId:source.chatId,entryId:id,versionId:id,side:'assistant'}))return true;
    for(const turn of snapshot.turns){
     if(turn.userVersions.some(item=>item.id===id)&&reader.locate({chatId:source.chatId,turnId:turn.id,versionId:id,side:'user'}))return true;
     for(const candidate of turn.candidates)if(candidate.replyVersions.some(item=>item.id===id)&&reader.locate({chatId:source.chatId,turnId:turn.id,candidateId:candidate.id,versionId:id,side:'assistant'}))return true;
    }
    if(!snapshot.nextBefore||!await reader.load('older'))break;
   }while(true);
   return locateSaved({chatId:source.chatId,versionId:id});
  }});
  const dispose=()=>{if(disposed)return;disposed=true;lifecycle.abort();notices.dispose();protection.dispose();deepLinks.dispose();copier.dispose();music.dispose();clientDiagnostics.dispose();reading.dispose();auxiliary.dispose();navigation.dispose();favorites.dispose();usage.dispose();appearance.dispose();themeHotspot.dispose();features.dispose?.();reader.dispose();source.dispose();shell.dispose();};
  addEventListener('pagehide',e=>{if(!e.persisted)dispose();},{signal:lifecycle.signal});
  await reader.ready;
  await deepLinks.open();
  return {...reader,navigation,auxiliary,appearance,features,dispose};
}catch(error){
 if(!expired){
  lifecycle?.abort();notices.dispose();protection.dispose();
  reader?.dispose();navigation?.dispose();auxiliary?.dispose();favorites?.dispose();usage?.dispose();appearance?.dispose();
  copier?.dispose();deepLinks?.dispose();music?.dispose();clientDiagnostics?.dispose();reading?.dispose();themeHotspot?.dispose();shell?.dispose();
  if(!providedSource){source?.dispose();features.dispose?.();}
  const box=document.createElement('section');box.className='sea-start-error';box.setAttribute('role','alert');
  const message=document.createElement('p');message.textContent=errorMessage(error,'读取聊天失败，请重试。');
  const retry=document.createElement('button');retry.type='button';retry.textContent='重新读取';
  retry.addEventListener('click',()=>{retry.disabled=true;void startChat({sending,editing,limit,features,source:providedSource,generationPort});});
  box.append(message,retry);host.replaceChildren(box);
 }
}
}
