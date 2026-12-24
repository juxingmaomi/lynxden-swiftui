export const hasStorageId=id=>typeof id==='string'&&id.trim().length>0;
export function validStorageTarget(value,kind,target={}){
 if(!hasStorageId(value?.storageId))return false;
 if(kind==='storage-download-intent')return hasStorageId(target.backupId)&&value.dailyBackups?.some(item=>item.id===target.backupId&&item.verified===true)===true;
 if(kind==='storage-download-cancel-intent')return hasStorageId(target.downloadId)&&value.download?.id===target.downloadId&&value.download.state==='running';
 return false;
}
