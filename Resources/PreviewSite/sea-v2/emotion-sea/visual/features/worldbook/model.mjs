export const kinds=[['people','人'],['event','事'],['place','地点'],['thing','物件'],['slang','黑话'],['entry','条目']];
export const schema={people:[['who','人物是谁'],['stance','关系与态度'],['recent','最近动态'],['impression','印象']],event:[['when','发生时间'],['who','谁参与了'],['what','具体是什么'],['stance','关系与态度'],['followup','后续']],place:[['where','在哪里'],['relation','和我们的关系'],['recent','最近动态']],thing:[['what','具体是什么'],['usage','怎么用'],['recent','最近动态']],slang:[['meaning','是什么意思'],['origin','怎么来的'],['usage','怎么用']],entry:[]};
export const words=value=>String(value??'').split(/[，,\n]/).map(s=>s.trim()).filter(Boolean);
export function exportWorldbook(cards){return {entries:Object.fromEntries(cards.filter(card=>!card.archived).map((card,uid)=>[uid,{
 uid,comment:card.title,key:[...(card.keywords??[]),...(card.aliases??[])],content:card.body,disable:!card.enabled||card.inject===false,order:card.priority??0,scanDepth:card.scanDepth==null?null:card.scanDepth*2,
 extensions:{lynx_worldbook:{kind:card.kind??'entry',key:card.key??card.title,displayKey:card.key??card.title,title:card.title,fields:card.fields??{_head:card.body},keywords:card.keywords??[],aliases:card.aliases??[],secondary:card.secondary??{all:[],any:[],not:[]},scan_depth:card.scanDepth??null,refs:card.refs??[],priority:card.priority??0,enabled:card.enabled,inject:card.inject!==false,archived:false,triggerSource:card.source,streak:card.streak,cooldown:card.cooldown}}
 }]))};}
export function parseImport(text,current=[]){const input=JSON.parse(text);if(!input||typeof input.entries!=='object'||input.entries===null||Array.isArray(input.entries))throw Error('请选择含有 entries 的世界书 JSON。');const identities=new Set(current.map(c=>((c.kind??'entry')+'/'+(c.key??c.title)).normalize('NFKC').toLowerCase())),cards=[],skipped=[];
 for(const [id,row]of Object.entries(input.entries)){
  if(!row||typeof row.content!=='string'||!row.content.trim())throw Error('卡片正文不能为空。');
  const extra=row.extensions?.lynx_worldbook,keywords=Array.isArray(row.key)?row.key.filter(x=>typeof x==='string'&&x.trim()):[],title=(typeof row.comment==='string'?row.comment:keywords[0]??'').trim(),kind=kinds.some(([kind])=>kind===extra?.kind)?extra.kind:'entry',key=String(extra?.displayKey||title).replace(/[\\/\r\n]/g,' ').trim();
  if(!key)throw Error('卡片需要一个名字。');const identity=(kind+'/'+key).normalize('NFKC').toLowerCase();if(identities.has(identity)){skipped.push(title);continue;}
  const card={id:'import-'+id,kind,key,title:title||key,body:row.content,fields:{_head:row.content},keywords,aliases:[],enabled:!row.disable,inject:true,priority:Number.isInteger(row.order)?Math.min(9999,Math.max(-9999,row.order)):0,secondary:{all:[],any:[],not:[]},scanDepth:Number.isInteger(row.scanDepth)?Math.min(10,Math.max(0,Math.ceil(row.scanDepth/2))):null,source:'both',streak:1,cooldown:0,refs:[],archived:false};
  if(extra?.fields){for(const name of ['title','fields','keywords','aliases','enabled','inject','priority','secondary','streak','cooldown','refs'])if(extra[name]!==undefined)card[name]=structuredClone(extra[name]);card.scanDepth=extra.scan_depth??null;card.source=['both','user','assistant'].includes(extra.triggerSource)?extra.triggerSource:'both';}
  identities.add(identity);cards.push(card);
 }
 return {cards,skipped};
}
export function worldbookStatus(row){return row.status==='waiting'?'等待连续命中（'+row.consecutive+'/'+row.required+'）':({included:'已带入',cooldown:'去重跳过',budget:'超过本轮长度上限'})[row.status]??row.status;}
export const worldbookHits=row=>(row.hits??[]).map(({role,keyword})=>(role==='assistant'?'小克':'你')+' · '+keyword).join('、');
export function tryCards(cards,text){return cards.filter(c=>!c.archived&&c.enabled&&c.inject!==false).filter(c=>{const tokens=[...(c.keywords??[]),...(c.aliases??[])];const primary=(tokens.length?tokens:[c.title]).some(w=>text.includes(w)),condition=c.secondary??{};return primary&&(condition.all??[]).every(w=>text.includes(w))&&(!(condition.any??[]).length||condition.any.some(w=>text.includes(w)))&&(condition.not??[]).every(w=>!text.includes(w));});}
export function issuesFor(cards){return cards.filter(c=>!c.archived&&!(c.keywords??[]).length&&!(c.aliases??[]).length).map(c=>({id:c.id,title:c.title,detail:'这张卡还没有额外的关键词或别名，只匹配标题。'}));}
