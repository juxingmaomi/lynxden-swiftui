import {requestId as freshId} from '../../../../core/request-id.mjs';
const identities=new WeakMap();
export function backupFileIdentity(file){if(!file||typeof file!=='object')return null;if(!identities.has(file))identities.set(file,freshId());return identities.get(file);}
export function captureBackupPreview({file,restoreId,version,selectionSequence,password=''}){return {scope:'restore',kind:'restore-preview',target:{restoreId,fileIdentity:backupFileIdentity(file)},expectedVersion:version,selectionSequence,file,password};}
export function validateBackupPreview(query,value){
 if(!value||value.scope!==query.scope||value.restoreId!==query.target.restoreId||value.fileIdentity!==query.target.fileIdentity||value.selectionSequence!==query.selectionSequence||value.version!==query.expectedVersion||typeof value.previewId!=='string'||!value.previewId.trim()||typeof value.backupFormat!=='string')throw Error('备份预览对象或版本已变化，请重新预览。');
 return structuredClone(value);
}
export function restorePreviewReady(state,snapshot){const p=state.preview;return snapshot.status==='ready'&&!!p&&p.restorable===true&&p.restoreId===snapshot.value?.restoreId&&p.fileIdentity===backupFileIdentity(state.file)&&p.selectionSequence===state.selectionSequence&&p.version===snapshot.version&&(snapshot.value.allowedFormats??[]).includes(p.backupFormat)&&(!p.expiresAt||Date.now()<Date.parse(p.expiresAt));}
