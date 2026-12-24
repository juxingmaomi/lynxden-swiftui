import {el,button,field,select,loadStyle} from '../../shared/controls.mjs';
import {createIllustrationActions} from './job-actions.mjs';
import {requestId} from '../../../../core/request-id.mjs';
import {errorMessage} from '../../shared/notice.mjs';

export function createIllustrationEditor({features,host,state=new Map(),notify=()=>{},refresh=()=>{}}){
 loadStyle(new URL('./page.css',import.meta.url));
 const actions=createIllustrationActions({features,host,notify,refresh});let dialog,disposed=false;
 const drafts=state.get('illustration-job-drafts')??new Map();state.set('illustration-job-drafts',drafts);
 const commands=state.get('illustration-manual-commands')??new Map();state.set('illustration-manual-commands',commands);
 function close(){dialog?.close();dialog?.remove();dialog=null;}
 function show(title,...children){close();dialog=el('dialog',{class:'sea-v2-dialog il-editor','aria-label':title},el('h2',{},title),...children,button('关闭',close));host.append(dialog);dialog.addEventListener('cancel',()=>close(),{once:true});dialog.showModal();return dialog;}
 async function edit(item,{manual=false,replay=false}={}){
  try{
   const view=await features.read('illustration',manual?{}:{imageId:item.id});if(disposed)return;
   const original=manual?{binding:view.value.promptSource,backend:view.value.nativeSettings.backend,settings:view.value.nativeSettings}:view.value.selectedJob;
   const key=manual?'manual:'+original.binding.replyId:item.id,plan=drafts.get(key)??structuredClone(original.plan??{prompt:'',negative:'',nl:'',size:'portrait',characters:[]});drafts.set(key,plan);plan.characters??=[];
   let backend=original.backend,layoutError='';const status=el('p',{class:'il-status',role:'status'}),preview=el('div'),people=el('div');
   const area=(title,name)=>{const control=field(title,plan[name]??'','textarea');control.input.oninput=()=>plan[name]=control.input.value;return control.root;};
   function paintPeople(){people.replaceChildren(...plan.characters.map((person,index)=>{const name=field('人物姓名',person.name??''),tag=field('人物英文标签',person.tag??'','textarea'),nl=field('人物英文描述',person.nl??'','textarea');for(const[key,control]of [['name',name],['tag',tag],['nl',nl]])control.input.oninput=()=>person[key]=control.input.value;return el('details',{class:'il-fold',open:true},el('summary',{},person.name||'人物 '+(index+1)),name.root,tag.root,nl.root,button('移除此人物',()=>{plan.characters.splice(index,1);paintPeople();}));}));}paintPeople();
   const layout=field('漫画分镜 JSON',plan.layout?JSON.stringify(plan.layout,null,2):'','textarea');layout.input.oninput=()=>{try{if(layout.input.value.trim()){const value=JSON.parse(layout.input.value);if(!value||typeof value!=='object'||Array.isArray(value))throw Error();plan.layout=value;}else delete plan.layout;layoutError='';status.textContent='';}catch{layoutError='漫画分镜 JSON 无效，请修正后再出图。';status.textContent=layoutError;}};
   const channel=select('本次生图渠道',[['nai','NovelAI'],['comfy','ComfyUI']],backend,value=>backend=value);channel.root.querySelector('select').disabled=!manual;
   const inspect=button('预览完整出图配方',async()=>{if(layoutError){status.textContent=layoutError;return;}inspect.disabled=true;try{const result=await features.images.recipe({plan,backend,settings:view.value.nativeSettings,...(replay||original.parentId?{sourceJobId:original.id}:{})});if(!disposed&&dialog?.open)preview.replaceChildren(el('p',{},result.note),...(result.warnings??[]).map(text=>el('p',{},text)),el('pre',{class:'il-json'},JSON.stringify(result.parameters,null,2)));}catch(error){status.textContent=error.message;}finally{inspect.disabled=false;}});
   const submit=button('开始出图',async()=>{if(layoutError||!plan.prompt?.trim()&&!plan.nl?.trim()){status.textContent=layoutError||'先填写提示词。';return;}submit.disabled=true;const submittedPlan=structuredClone(plan);
    try{let result;if(manual){let command=commands.get(key)??features.recover?.('illustration');if(command){if(command.kind!=='illustration-job-create'||command.target.replyId!==original.binding.replyId||command.target.studioId!==view.value.studioId)throw Error('请先核对原配图操作。');result=await features.check(command);}else{const latest=await features.read('illustration');if(latest.capabilities?.['illustration-job-create']!==true)throw Error('当前未允许手写出图。');command={scope:'illustration',kind:'illustration-job-create',target:{studioId:latest.value.studioId,replyId:original.binding.replyId},payload:{plan:submittedPlan,settings:latest.value.settings,prompt:submittedPlan.prompt,backend},expectedVersion:latest.version,requestId:requestId()};commands.set(key,command);result=await features.perform(command);}if(['confirmed','rejected','closed'].includes(result?.outcome))commands.delete(key);}
    else result=await actions.run(replay?'illustration-gallery-replay':'illustration-job-render',original,replay?{mode:'new',plan:submittedPlan}:{revision:original.revision,plan:submittedPlan});
    if(result?.outcome==='confirmed'){if(JSON.stringify(plan)===JSON.stringify(submittedPlan)){drafts.delete(key);close();}else status.textContent='这一份已提交，后来修改还没有出图。';if(manual){host.dispatchEvent(new Event('sea-illustration-refresh',{bubbles:true}));await refresh();}notify('已加入后台绘图队列，可以关闭页面。');}else status.textContent=result?.reason??'结果待核对，原提示词保留。';
    }catch(error){status.textContent=error.message;}finally{submit.disabled=false;}});
   show('配图提示词',channel.root,select('画面方向',[['portrait','竖图'],['landscape','横图']],plan.size??'portrait',value=>plan.size=value).root,area('正向提示词','prompt'),area('英文自然语言描述','nl'),area('本张附加负面提示词','negative'),people,button('添加出镜人物',()=>{plan.characters.push({name:'',tag:'',nl:''});paintPeople();}),el('details',{class:'il-fold'},el('summary',{},'漫画分镜'),layout.root),inspect,preview,status,submit);
  }catch(error){notify(errorMessage(error),{kind:'error'});}
 }
 async function details(item){try{const data=await features.images.detail(item.id);if(disposed)return;const controls=el('div',{class:'il-actions'}),content=el('div');
  if(data.status==='done')content.append(el('img',{class:'il-preview',src:'/api/illustrations/images/'+data.id,alt:'聊天配图'}),el('a',{href:'/api/illustrations/images/'+data.id+'?download=1',download:'配图'},'下载原图'),...(data.settings?.saveFormat==='jpeg'?[el('a',{href:'/api/illustrations/images/'+data.id+'?download=1&variant=jpeg',download:'配图.jpg'},'下载 JPG')]:[]));
  content.append(el('p',{},data.error||data.reason||data.plan?.reason||''),el('details',{class:'il-fold',open:true},el('summary',{},'提示词和完整配方'),el('pre',{class:'il-json'},JSON.stringify({plan:data.plan,parameters:data.parameters},null,2))),el('details',{class:'il-fold'},el('summary',{},'规划请求记录'),el('pre',{class:'il-json'},JSON.stringify({messages:data.messages,response:data.plannerResponse??'旧记录未保存原始返回',submittedAt:data.submittedAt},null,2))));
  for(const[title,mode,disabled]of [['同配方换个随机种子','new',!data.canReplay],['按原种子重新生成','exact',!data.parameters],['AI 重写提示词','rewrite',!data.messages?.length]])controls.append(button(title,async()=>{const result=await actions.run('illustration-gallery-replay',data,{mode});if(result?.outcome==='confirmed')close();},{disabled}));
  controls.append(button('修改提示词重画',()=>edit(data,{replay:true}),{disabled:!data.plan?.draw}));show('配图详情',content,controls);
 }catch(error){notify(errorMessage(error),{kind:'error'});}}
 function image(item,settings){show('配图大图',el('a',{href:'/api/illustrations/images/'+item.id+'?download=1'+(settings?.saveFormat==='jpeg'?'&variant=jpeg':''),download:'配图'},'保存图片'),el('img',{class:'il-preview',src:'/api/illustrations/images/'+item.id,alt:'聊天配图原图'}));}
 return {edit,details,image,actions,dispose(){disposed=true;close();}};
}
