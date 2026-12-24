const percent=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
export function usageModelText(value){
 const connection={account:'订阅',api:'API'}[value?.connectionMode];
 if(connection)return connection+(value.connectionStatus==='unconfigured'?'未配置':'')+' · '+(value.model||'模型未知');
 return value?.model?'模型 · '+value.model:'连接与模型未知';
}
export function usageGauges(snapshot){
 const value=snapshot.status==='ready'?snapshot.value??{}:{};
 return [
  ['context','本窗上下文',value.contextStatus,value.contextPercent,value.contextUsed!=null&&value.contextLimit!=null?value.contextUsed+' / '+value.contextLimit:'尚未读取上下文用量',false],
  ['cache','缓存命中',value.cacheStatus,value.cachePercent,value.cacheDetail??'尚未读取缓存回执',false],
  ['fiveHour','5 小时订阅',value.fiveHourStatus,value.fiveHourPercent,value.fiveHourDetail??'尚未读取订阅用量',false],
  ['sevenDay','7 天订阅',value.sevenDayStatus,value.sevenDayPercent,value.sevenDayDetail??'尚未读取订阅用量',true],
 ].map(([key,label,status,number,detail,amber])=>{
  const known=status==='ready'?percent(number):null;
  return {key,label,percent:known==null?null:Math.min(100,known),text:known==null?'—':known+'%',detail:known==null?({unavailable:'当前连接不提供这项用量',failed:'用量读取失败',expired:'登录已过期'}[status]??detail):detail,amber};
 });
}
export const usageCapability=(snapshot,name)=>snapshot.status==='ready'&&!snapshot.pending&&snapshot.capabilities?.[name]===true;
export function usageStatus(snapshot){
 if(snapshot.pending)return '更改结果待核对，当前模型保留。';
 return {unread:'尚未读取用量。',loading:'正在读取用量…',failed:'用量读取失败，请重新读取。',expired:'登录已过期，请重新登录后再读取。',unavailable:'用量暂未接入。',ready:''}[snapshot.status]??'';
}
