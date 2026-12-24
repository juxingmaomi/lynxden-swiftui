export function preferenceState(storage=localStorage){
 const state=new Map(),key='sea:appearance-ink',noteKey='sea:desktop-note',noteOpenKey='sea:desktop-note-open';
 try{const saved=storage.getItem(key);if(saved==='true'||saved==='false'){state.set('appearance.ink',saved==='true');document.documentElement.dataset.ink=saved==='true'?'on':'off';}}catch{}
 try{const saved=storage.getItem(noteKey);if(saved!==null)state.set('visual-note',saved);const open=storage.getItem(noteOpenKey);if(open==='true'||open==='false')state.set('visual-note-open',open==='true');}catch{}
 const set=state.set.bind(state);state.set=(name,value)=>{set(name,value);const savedKey=name==='appearance.ink'?key:name==='visual-note'?noteKey:name==='visual-note-open'?noteOpenKey:null;if(savedKey)try{storage.setItem(savedKey,name==='visual-note'?String(value):String(value===true));}catch{}return state;};return state;
}
