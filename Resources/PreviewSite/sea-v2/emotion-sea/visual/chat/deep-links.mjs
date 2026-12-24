import {el,button} from '../shared/dom.mjs';

export function bindChatDeepLinks({locate,notify,onExpired,fetcher=fetch}){
 let dialog,disposed=false,lastMessage='';
 const events=new AbortController();
 async function request(path,body){
  const response=await fetcher(path,{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(response.status===401){onExpired();throw Error('登录已过期。');}
  const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error??'睡眠确认暂未完成。'),{status:response.status});return result;
 }
 async function open(){
  if(disposed)return;
  const message=/^#message=(.+)$/.exec(location.hash);
  if(message&&lastMessage!==location.hash){let id;try{id=decodeURIComponent(message[1]);}catch{return;}if(await locate(id))lastMessage=location.hash;return;}
  const match=/^#sleep-check=([a-f0-9-]{36})$/.exec(location.hash);
  if(!match||dialog?.dataset.check===match[1])return;
  dialog?.close();
  const id=match[1],status=el('p',{role:'status'},'正在核对这轮提醒…');
  const awake=button('我还醒着',async()=>{awake.disabled=true;try{await request('/api/presence/sleep-check',{id});if(!disposed){current.close();notify('记下了，你还醒着。');}}catch(error){status.textContent=error.message;awake.disabled=error.status===409;}},{disabled:true});
  const retry=button('重新核对',()=>void verify(),{hidden:true});
  const current=dialog=el('dialog',{class:'sea-v2-dialog','aria-label':'睡眠确认','data-check':id},el('h2',{},'薇薇，你还醒着吗？'),status,retry,awake,button('关闭',()=>current.close()));
  current.addEventListener('close',()=>{current.remove();if(dialog===current)dialog=null;if(location.hash===match[0])history.replaceState(history.state,'',location.pathname+location.search);},{once:true});document.body.append(current);current.showModal();
  async function verify(){retry.hidden=true;status.textContent='正在核对这轮提醒…';try{const check=await request('/api/presence/sleep-check?id='+id);if(disposed||dialog!==current)return;status.textContent=check.active?'确认后会取消这轮提醒，从现在重新计算活动时间。':'这轮提醒已经结束。';awake.disabled=!check.active;}catch(error){if(dialog===current){status.textContent=error.message;retry.hidden=false;}}}
  await verify();
 }
 addEventListener('hashchange',()=>{lastMessage='';void open();},{signal:events.signal});
 return {open,dispose(){disposed=true;events.abort();dialog?.close();}};
}
