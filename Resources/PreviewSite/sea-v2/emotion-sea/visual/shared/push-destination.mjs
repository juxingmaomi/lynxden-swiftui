export function pushDestination(value,origin){
 const entry='/2.0';
 let url;try{url=new URL(value??entry,origin);}catch{return origin+entry;}
 if(url.origin!==origin)return origin+entry;
 if(url.pathname==='/night-ferry/'||url.pathname==='/night-ferry/demo-cover.html'){url.searchParams.set('from','sea-v2');return url.href;}
 const hash=/^#(?:message=.+|sleep-check=[a-f0-9-]{36})$/.test(url.hash)?url.hash:'';
 return origin+entry+hash;
}
