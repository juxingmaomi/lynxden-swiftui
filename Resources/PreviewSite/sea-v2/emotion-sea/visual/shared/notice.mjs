const failures={
 quota:['额度不足','请检查用量或余额。'],usage_limit:['用量已达上限','额度恢复后再试。'],rate_limit:['请求受限','请稍后重试。'],
 authentication:['登录验证失败','请检查当前连接。'],permission:['没有请求权限','请检查当前连接。'],account_disabled:['账号已停用','请到服务方核实。'],
 timeout:['回复超时','可以重试本轮。'],network:['连接失败','请稍后重试。'],upstream:['模型服务异常','请稍后重试。'],
 serein_recall_failed:['记忆读取失败','可重新读取，或直接回复。'],serein_recall_busy:['记忆服务正忙','稍后重试，或直接回复。'],
 mcp_instructions_unavailable:['记忆连接失败','请检查记忆服务。'],memory_tool:['记忆工具异常','请检查记忆服务。'],
 context_budget_exceeded:['对话容量不足','请整理旧对话。'],image_transcription_failed:['图片读取失败','请重试图片转录。'],
 model_compatibility_error:['模型设置不兼容','请检查模型和参数。'],empty_reply:['没有收到回复','可以重试本轮。'],
 tool_limit:['工具调用已达上限','请先查看操作记录。'],tool_execution:['工具执行失败','请先查看操作记录。'],
 turn_stopped:['回复已停止','可以继续聊天。'],interrupted:['回复中断','请先查看已完成的操作。'],
 process_error:['聊天服务未启动','请检查服务状态。'],storage_error:['聊天保存异常','请查看故障记录。'],
 unknown:['回复未完成','请查看详情。'],
};
export function failureSummary(notice,code){const key=notice?.code??code;const [title,detail]=failures[key]??failures.unknown;return {title,detail};}
export function errorMessage(error,fallback='操作失败，请重试。'){
 const message=typeof error==='string'?error:error?.reason??error?.message??'';
 const status=error?.status,code=error?.code;
 if(status===401||message==='expired')return '登录已过期，请重新登录。';
 if(status===403||message==='denied')return '没有操作权限。';
 if(code==='autonomy_busy')return '小克正在忙，稍后再发。';
 if(status===409)return '内容已变化，请重新读取。';
 if(status===413)return '文件太大，请缩小后重试。';
 if(status===423)return '正在处理其他操作，请稍后再试。';
 if(error?.name==='TimeoutError'||[408,504].includes(status))return '请求超时，请稍后重试。';
 if(/Failed to fetch|fetch failed|NetworkError|Load failed|network request|ERR_|ECONN|ENOTFOUND/i.test(message))return '连接失败，请稍后重试。';
 if(!message||!/[\u4e00-\u9fff]/.test(message)||/[{}]|https?:\/\/|[A-Z]:[\\/]|Bearer\s/i.test(message))return fallback;
 return message.split(/[。\n]/)[0].trim().slice(0,68)+'。';
}
export function createNotice(element){
 let timer,important=false,disposed=false;
 const dismiss=()=>{clearTimeout(timer);important=false;element.hidden=true;};
 function show(value,{kind,action,replace=false}={}){
  if(disposed)return;
  const text=errorMessage(value,'操作失败，请重试。'),error=kind==='error'||kind!=='info'&&/失败|异常|未确认|未知|中断|过期|不足|无权限|没有.*权限|太大|受限|未完成/.test(text);
  if(important&&!error&&!replace)return;
  clearTimeout(timer);important=error;element.replaceChildren();element.append(document.createTextNode(text));
  element.setAttribute('role',error?'alert':'status');element.dataset.tone=error?'error':'info';element.style.pointerEvents='auto';
  if(action){const button=document.createElement('button');button.type='button';button.textContent=action.label;button.addEventListener('click',()=>{dismiss();void action.run();});element.append(button);}
  if(error){const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','关闭提示');close.addEventListener('click',dismiss);element.append(close);}
  element.hidden=false;if(!error)timer=setTimeout(dismiss,2600);
 }
 return {show,dismiss,dispose(){dismiss();disposed=true;}};
}
