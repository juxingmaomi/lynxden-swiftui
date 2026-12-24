import {createFeatureResource} from '../shared/feature-resource.mjs';

// File selection and object URLs stay with the composer; this owns only the supplied resource.
export function createAttachmentUpload({features,onChange=()=>{},scope='attachments'}){
 const resource=createFeatureResource({scope,port:features,onChange});
 function upload(item){
  const state=resource.snapshot();
  if(state.pending)return Promise.resolve({outcome:['unknown','pending'].includes(state.result?.outcome)?state.result.outcome:'pending',command:state.pending,reason:'附件上传结果待核对，不重复上传。'});
  if(state.issue==='saved-refresh')return Promise.resolve({outcome:'rejected',reason:'附件上传已确认，列表尚未读回，请只重新读取。'});
  if(state.status!=='ready')return Promise.resolve({outcome:'rejected',reason:'附件上传信息尚未读到，请先重新读取。'});
  if(state.capabilities?.upload!==true)return Promise.resolve({outcome:'rejected',reason:'附件上传尚未接入。'});
  return resource.submit({kind:scope==='chat-files'?'file-upload':'attachment-upload',target:{selectionId:item.id},payload:{file:item.file}});
 }
 return {snapshot:resource.snapshot,upload,check:resource.check,load:resource.load,dispose:resource.dispose};
}
