// Original illustration routes retain their own login, task and data rules.
export function illustrationReads(fetcher,onExpired){
 async function request(path,{body,signal}={}){
  const response=await fetcher('/api/illustrations/'+path,{credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:signal??AbortSignal.timeout(30000),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(response.status===401){onExpired?.();throw Object.assign(Error('expired'),{status:401});}
  if(!response.ok){const detail=await response.json().catch(()=>({}));throw Object.assign(Error(detail.error??'配图资料读取失败'),{status:response.status});}
  return response.json();
 }
 return {
  settings:signal=>request('settings',{signal}),
  records:(query,signal)=>request('records?'+new URLSearchParams(query),{signal}),
  detail:(id,signal)=>request('gallery/'+encodeURIComponent(id),{signal}),
  gallery:(query,signal)=>request('gallery?'+new URLSearchParams(query),{signal}),
  recipe:(body,signal)=>request('preview',{body,signal}),
  models:(body,signal)=>request('planner/models',{body,signal}),
  test:(body,signal)=>request('planner/test',{body,signal})
 };
}
