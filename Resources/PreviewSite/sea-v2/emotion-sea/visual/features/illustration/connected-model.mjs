// Draft bookkeeping for the illustration and ferry forms. Values come only from the port or the user.
export const hasStudioId=id=>typeof id==='string'&&id.trim().length>0;
export const knownStudioItem=(value,list,id)=>hasStudioId(id)&&value?.[list]?.some(item=>item.id===id)===true;
const itemTargets={
 'illustration-role-delete':['roleId','roles'],
 'illustration-gallery-favorite':['imageId','gallery'],
 'illustration-gallery-delete':['imageId','gallery'],
 'illustration-job-cancel':['jobId','jobs'],
 'illustration-artist-delete':['artistId','artists'],
 'illustration-plan-delete':['planId','plans'],
 'illustration-vibe-delete':['vibeId','vibes']
 ,'illustration-vibe-save':['vibeId','vibes']
 ,'illustration-vibe-encode':['vibeId','vibes']
};
export function validIllustrationTarget(value,kind,target={}){
 if(!hasStudioId(value?.studioId))return false;
 if(kind==='illustration-prompt-create')return hasStudioId(target.chatId)&&hasStudioId(target.replyId)&&target.chatId===value.promptSource?.chatId&&target.replyId===value.promptSource?.replyId;
 const item=itemTargets[kind];if(item)return knownStudioItem(value,item[1],target[item[0]]);
 if(kind==='illustration-role-save'&&Object.hasOwn(target,'roleId'))return knownStudioItem(value,'roles',target.roleId);
 if(kind==='illustration-artist-save'&&Object.hasOwn(target,'artistId'))return knownStudioItem(value,'artists',target.artistId);
 if(['illustration-plan-save','illustration-job-create'].includes(kind)&&Object.hasOwn(target,'planId'))return knownStudioItem(value,'plans',target.planId);
 return true;
}
export function formState(value={}){return {draft:structuredClone(value),base:null,version:null,edited:new Set(),needsReview:false};}
export function editForm(state,path,value){const keys=path.split('.');let object=state.draft;for(const key of keys.slice(0,-1))object=object[key]??={};object[keys.at(-1)]=value;state.edited.add(path);}
function leaves(object,prefix=''){return Object.entries(object??{}).flatMap(([key,value])=>{const path=prefix?prefix+'.'+key:key;return value&&typeof value==='object'&&!Array.isArray(value)?leaves(value,path):[[path,value]];});}
function at(object,path){return path.split('.').reduce((value,key)=>value?.[key],object);}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function adoptForm(state,value,version,submitted){
 const changed=state.version!==null&&state.version!==version;
 if(changed&&state.edited.size&&!submitted&&!equal(state.base,value))state.needsReview=true;
 if(submitted)for(const path of [...state.edited])if(Object.hasOwn(submitted,path.split('.')[0])&&equal(at(state.draft,path),at(submitted,path)))state.edited.delete(path);
 for(const [path,next] of leaves(value)){
  const sent=submitted&&at(submitted,path);
  if(!state.edited.has(path)||(submitted&&sent!==undefined&&equal(at(state.draft,path),sent))){editForm(state,path,structuredClone(next));state.edited.delete(path);}
 }
 state.base=structuredClone(value);state.version=version;
 if(submitted)state.needsReview=false;
}
export function acknowledgeForm(state){state.needsReview=false;}
export function validateStudioPlan(plan){
 if(!plan||typeof plan.name!=='string'||!plan.name.trim())throw Error('方案需要名称。');
 if(plan.positiveTarget&&plan.positiveTarget===plan.negativeTarget)throw Error('正面和负面用途不能指向同一输入。');
 const result=structuredClone(plan);
 for(const key of ['workflow','layout'])if(plan[key]!==undefined&&plan[key]!==''){
  const value=typeof plan[key]==='string'?JSON.parse(plan[key]):plan[key];
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error(key==='layout'?'漫画布局必须是 JSON 对象。':'工作流必须是 JSON 对象。');
  result[key]=value;
 }
 return result;
}
const channelId=id=>id==='novelai'?'nai':id;
export function parseStudioPlans(text,channel){const input=JSON.parse(text),values=Array.isArray(input)?input:input?.plans;if(!Array.isArray(values)||values.length>100)throw Error('方案库必须是最多100项的列表。');if(!Array.isArray(input)&&channel&&input.kind!==channelId(channel))throw Error('请选择当前渠道的方案文件。');return values.map(row=>{
 if(!Array.isArray(input)&&(!row.config||typeof row.config!=='object'||Array.isArray(row.config)))throw Error('方案配置格式无效。');
 const config=row.config;return validateStudioPlan(config?{...row,channel:input.kind??row.channel,positive:config.style,negative:config.negative,width:config.width,height:config.height,seed:config.seed,steps:config.steps,sampler:config.sampler,scale:config.scale,workflow:config.workflow??'',layout:config.layout??''}:row);
 });}
export function studioPlanSettings(plan){const config=plan.config??{},result={customModel:''},kind=channelId(plan.channel);const mapping=kind==='comfy'?{endpoint:'comfyEndpoint',endpointId:'endpointId',orientationLock:'orientation'}:{model:'novelModel',endpointId:'endpointId',artistId:'artist',quality:'qualityPrompt',vibeIds:'vibeIds',cfgRescale:'rescale',noiseSchedule:'noise',varietyBoost:'variety',orientationLock:'orientation'};for(const [key,name]of Object.entries(mapping))if(config[key]!==undefined)result[name]=structuredClone(config[key]);return result;}
export function applyStudioPlan(form,plan){for(const [path]of leaves(form.draft.plan))form.edited.add('plan.'+path);form.draft.plan=structuredClone(plan);for(const [path,value]of leaves(plan))editForm(form,'plan.'+path,structuredClone(value));for(const [key,value]of Object.entries(studioPlanSettings(plan)))editForm(form,'settings.'+key,value);}
export function exportStudioPlans(plans,channel){return {format:'lynx-illustration-plans',kind:channelId(channel),plans:plans.map(plan=>({id:plan.id,name:plan.name,config:structuredClone(plan.config??{width:plan.width,height:plan.height,style:plan.positive,negative:plan.negative,seed:plan.seed,steps:plan.steps,sampler:plan.sampler,scale:plan.scale,workflow:plan.workflow})}))};}
export function parseStudioArtists(text){const input=JSON.parse(text),rows=Array.isArray(input)?input:input?.artists;if(!Array.isArray(rows))throw Error('画师库需要名称和画师串。');return rows.map(row=>{const text=row.text??row.prompt;if(typeof row.name!=='string'||!row.name.trim()||typeof text!=='string')throw Error('画师库需要名称和画师串。');return {...row,text,quality:row.quality??'',negative:row.negative??'',preview:row.preview??''};});}
export function exportStudioArtists(artists){return {format:'lynx-artists',artists:artists.map(({text,...row})=>({...row,prompt:text}))};}
export async function prepareArtistPreview(file){
 if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>15*1024*1024)throw Error('请选择15MB以内的 PNG、JPG 或 WebP 图片。');
 const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();if(!image.naturalWidth||image.naturalWidth*image.naturalHeight>40_000_000)throw Error('图片尺寸过大。');const canvas=document.createElement('canvas'),ratio=Math.min(1,320/image.width,320/image.height);canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.8);}finally{URL.revokeObjectURL(url);}
}
