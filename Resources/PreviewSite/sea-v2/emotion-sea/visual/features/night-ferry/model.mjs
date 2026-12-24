export function ferryModel(){return{enabled:false,endpoint:'',model:'',format:'openai',dirty:false,entries:[{id:'synthetic-ferry',title:'月光落在海面上',date:'2026-12-20',pages:['这是合成航海日志，不是真实文章。月光穿过云层，在水面留下安静的光。','远处的船帆慢慢转向。我们沿着这段文字，看看夜航船的阅读留白与翻页。','船靠近岸边，灯还亮着。今晚的合成航程到这里，原文章、图片和留言都没有被读取。']}],index:0,page:0,reader:false};}
export const hasFerryId=id=>typeof id==='string'&&id.trim().length>0;
export function validFerryTarget(value,kind,target={}){
 if(!hasFerryId(value?.ferryId))return false;
 if(['night-ferry-bookmark-save','night-ferry-comment-create'].includes(kind)){
  if(!hasFerryId(target.entryId))return false;const entry=value.entries?.find(item=>item.id===target.entryId);if(!entry)return false;
  if(kind==='night-ferry-bookmark-save')return Number.isInteger(target.page)&&target.page>=0&&target.page<(entry.pages?.length??0);
  return value.settings?.enabled===true;
 }
 return true;
}
