const dayFormatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
const clockFormatter=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function noteTime(value,now=new Date()){
 const date=new Date(value),day=dayFormatter.format(date),today=dayFormatter.format(now),yesterday=dayFormatter.format(new Date(now.getTime()-86400000));
 if(day===today)return '今天 '+clockFormatter.format(date);
 if(day===yesterday)return '昨天 '+clockFormatter.format(date);
 return day.slice(0,4)===today.slice(0,4)?day.slice(5):day;
}
