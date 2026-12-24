// Same-origin Houhou owner login, including its existing LAN embed session.
// Credentials stay at this origin and never pass through the Lynx parent.
export function codexAuth({fetcher=fetch,storage=localStorage,root=document.documentElement,origin=location.origin}={}){
 const embedded=root.dataset.embedAuth==='session',parent=decodeURIComponent(root.dataset.embedParent??''),key='houhou.device-session.'+parent;
 let token=embedded?storage.getItem(key)??'':'',csrf='';
 async function request(input,options={}){
  const url=new URL(input,origin);if(url.origin!==origin||!url.pathname.startsWith('/api/'))throw Error('工作请求地址无效');
  const headers=new Headers(options.headers);
  if(embedded){headers.set('x-houhou-parent',parent);if(token)headers.set('authorization','Bearer '+token);}
  if(options.method&&options.method!=='GET')headers.set('x-houhou-csrf',csrf);
  return fetcher(url,{...options,headers,mode:'same-origin',credentials:embedded?'omit':'same-origin',referrerPolicy:'same-origin',redirect:'error'});
 }
 async function authenticate(){const res=await request('/api/auth'),data=await res.json();if(!res.ok)throw Error(data.error??'工作窗登录读取失败');csrf=data.csrf??'';return data;}
 async function login(password){const res=await request(embedded?'/api/embed/login':'/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password})}),data=await res.json();if(!res.ok)throw Error(data.error??'工作窗登录未完成');csrf=data.csrf;if(embedded){token=data.token;storage.setItem(key,token);}return authenticate();}
 return {request,authenticate,login};
}
