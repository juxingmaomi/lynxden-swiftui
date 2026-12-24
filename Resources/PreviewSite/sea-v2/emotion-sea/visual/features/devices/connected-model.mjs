export function validDeviceLimits(limits){return !!limits&&['vibration','suction','electric'].every(key=>Number.isInteger(limits[key])&&limits[key]>=0&&limits[key]<=100);}
export function deviceActionAllowed(snapshot,kind,{deviceId='',programId=''}={}){
 const v=snapshot.value??{},current=v.current??{},catalog=v.catalog??{};
 if(snapshot.status!=='ready'||!v.devicesId||snapshot.capabilities[kind]!==true||snapshot.pending||snapshot.issue==='saved-refresh')return false;
 if(kind==='devices-settings')return v.settings?.enabled===false;
 if(kind==='device-authorize')return v.authorization?.available===true&&v.authorization?.status!=='granted';
 if(kind==='device-stop')return v.settings?.enabled===true||current.connected===true||['running','paused'].includes(current.status);
 if(v.authorization?.status!=='granted')return false;
 if(kind==='device-enable')return typeof v.settings?.enabled==='boolean';
 if(v.settings?.enabled!==true)return false;
 if(kind==='device-scan')return !current.connected&&catalog.status!=='loading'&&catalog.status!=='unavailable';
 if(kind==='device-connect')return catalog.status==='ready'&&!current.connected&&(catalog.items??[]).some(item=>item.id===deviceId&&item.available!==false);
 if(kind==='device-start')return catalog.status==='ready'&&current.connected===true&&!!current.deviceId&&['idle','stopped','failed'].includes(current.status)&&(catalog.programs??[]).some(item=>item.id===programId);
 if(kind==='device-pause')return !!current.deviceId&&!!current.jobId&&current.status==='running';
 if(kind==='device-resume')return !!current.deviceId&&!!current.jobId&&current.status==='paused';
 return false;
}
