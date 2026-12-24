export const optionTitles=['今日诗','每日一画','最新论文','每日天文图','历史上的今天','书架'];
export function createPorch(){return{enabled:true,chatLook:false,scope:'recent',items:[],draft:{title:'',text:'',url:'',images:[]},options:optionTitles.map((title,i)=>({id:'option-'+i,title,enabled:true,time:''})),operation:null};}
export function validDelivery(draft){if(!draft.text.trim()&&!draft.url.trim()&&!draft.images.length)return'请写下内容或加合成附件。';if(draft.images.length>4)return'每份最多四张合成图片。';if(draft.text.length>12000)return'文字最多 12000 字。';return'';}
export const visibleItems=(state,scope)=>scope==='mine'?state.items.filter(x=>x.origin==='delivery'):scope==='browse'?state.items.filter(x=>x.origin==='browse'):scope==='recent'?state.items.slice(0,5):state.items;
