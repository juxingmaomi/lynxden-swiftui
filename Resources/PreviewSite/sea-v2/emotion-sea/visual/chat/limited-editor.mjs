import {button,el} from '../shared/dom.mjs';
import {loadStyle} from '../shared/controls.mjs';
import {icon} from '../shared/icons.mjs';
import {mountInlineEditor} from './inline-editor.mjs';

export function bindLimitedEditor({row,source,turn,side,snapshot,version,operations,refresh}){
  if(!source.edits)return;
  const target={chatId:snapshot.chatId,turnId:turn.id,side,versionId:version.id,
    candidateId:turn.selectedCandidateId??null,conversation:snapshot.conversation};
  loadStyle(new URL('./actions.css',import.meta.url));
  const permitted=turn.id===snapshot.turns.at(-1)?.id&&source.edits.permits(target);
  function open(initialText,session){
    if(!row._editor&&(permitted||session))row._editor=mountInlineEditor({row,version,side,target,operations,refresh,initialText,session:session&&!permitted?{...session,conflict:true}:session,restricted:true});
  }
  row._openEditor=open;
  row._dispose=()=>row._editor?.dispose();
  if(!permitted)return;
  const edit=button('',()=>open(),{class:'msg-ic act-edit','aria-label':side==='user'?'编辑提问':'编辑回复'});edit.append(icon('edit'));
  row.querySelector('.message-content').append(el('div',{class:'sea-meta-row'},edit));
}
