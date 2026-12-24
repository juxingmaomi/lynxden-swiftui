export const hasBackupId=id=>typeof id==='string'&&id.trim().length>0;
export function validBackupTarget(value,kind,target={}){
 if(!hasBackupId(value?.vaultId))return false;
 if(kind==='backup-create-intent')return value.activeJob?.state!=='running';
 if(kind==='backup-cancel-intent')return hasBackupId(target.jobId)&&value.activeJob?.id===target.jobId&&value.activeJob.state==='running';
 if(kind==='backup-download-cancel-intent')return hasBackupId(target.downloadId)&&value.download?.id===target.downloadId&&value.download.state==='running';
 if(!hasBackupId(target.backupId))return false;
 const backup=value.temporaryBackups?.find(item=>item.id===target.backupId);
 if(kind==='backup-delete-intent')return !!backup;
 if(kind==='backup-download-intent')return backup?.verified===true||(value.activeJob?.backupId===target.backupId&&value.activeJob.state==='ready'&&value.activeJob.verified===true);
 return false;
}
export const sameBackupPasswords=(before,after)=>before.password===after.password&&before.repeat===after.repeat;
const phaseNames={snapshot:'正在整理资料副本…',validating:'正在核对备份内容…',packing:'正在压缩并加密…',verifying:'正在校验加密文件…'};
export function backupTaskMessage(snapshot,createdJobId){
 const job=snapshot.value?.activeJob;
 if(job)return phaseNames[job.phase]??({ready:'校验通过，等待明确下载。',cancelled:'已取消生成。',failed:'备份生成失败。',unknown:'结果待核对。'}[job.state]??'任务状态未知。');
 if(snapshot.status!=='ready'||!snapshot.value)return '';
 if(createdJobId)return '任务编号已确认，任务详情尚未读到；只刷新状态。';
 return Object.hasOwn(snapshot.value,'activeJob')?'还没有备份任务。':'备份任务详情尚未读到。';
}
