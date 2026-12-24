export const capacity=1000;
export function countBlocks(blocks){return blocks.reduce((n,b)=>n+1+(b.type==='group'?countBlocks(b.children??[]):0),0);}
export function locate(blocks,id){for(const list of [blocks,...blocks.filter(b=>b.type==='group').map(b=>b.children??[])]){const index=list.findIndex(b=>b.id===id);if(index>=0)return {list,index,item:list[index]};}return null;}
export function moveBlock(blocks,id,delta){const found=locate(blocks,id);if(!found)return false;const next=found.index+delta;if(next<0||next>=found.list.length)return false;[found.list[next],found.list[found.index]]=[found.list[found.index],found.list[next]];return true;}
export function canAdd(blocks,block){return countBlocks(blocks)+countBlocks([block])<=capacity;}
export function initial(){const entry=(id,title)=>({id,title,text:'这段内容是合成提示词，用于检查正文、分组、开关和顺序。',enabled:true,role:'system',activation:'always'});return [
 {id:'automatic',title:'后台说明',automatic:true,text:'可编辑规则 · 合成样例'},
 {id:'skills',title:'我能做的事',type:'group',children:[entry('thought','念头池')]},
 {id:'wake',title:'约醒与自主唤醒',type:'group',children:[entry('normal-wake','平时聊天的约醒'),entry('auto-wake','自主唤醒')]},
 {id:'engawa',title:'檐廊与心率',type:'group',children:[entry('engawa-look','翻檐廊'),entry('heart-look','看心率')]}
];}
