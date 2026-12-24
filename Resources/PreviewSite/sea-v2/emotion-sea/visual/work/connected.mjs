import {workInterval} from '../../../core/transport/work.mjs';
import {el,button} from '../shared/dom.mjs';
import {confirmation} from '../shared/controls.mjs';
import {icon} from '../shared/icons.mjs';
import {textBlocks} from '../chat/text.mjs';
import {createWorkResource} from './resource.mjs';
import {mountWorkFiles} from './files.mjs';
import {createWorkAttachments} from './attachments.mjs';
import {paintWorkContext,paintWorkPermissions} from './native-panels.mjs';

const taskLabels={idle:'尚未开始',starting:'准备任务',running:'进行中',waiting:'等待中',approval:'等待审批',rewriting:'改写中',stopping:'正在停止',ended:'已结束',failed:'失败',stopped:'已停止',interrupted:'任务被中断',unknown:'结果待核对'};
const toolLabels={pending:'等待中',running:'进行中',completed:'已完成',failed:'失败',stopped:'已停止',approval:'等待审批'};
const outcomeLabels={pending:'等待工作回执',unknown:'工作结果待核对',confirmed:'工作请求已确认',rejected:'工作请求未完成',closed:'原请求已关闭'};
const decisionLabels={'allow-once':'允许一次','allow-session':'本次会话允许',deny:'拒绝',cancel:'拒绝并停止',answer:'提交回答'};
const kindLabels={'work-create-session':'新建会话','work-create-task':'新建任务','work-submit':'发送','interjection':'插话','work-stop':'停止','work-resume':'续接任务','work-approval':'审批','work-select-model':'切换模型','work-select-reasoning':'切换推理档位','work-background':'保存背景信息','work-rename-session':'修改会话名称','work-archive-session':'归档会话'};
Object.assign(kindLabels,{'work-upload':'上传附件','work-select-permission':'修改权限','work-default-permission':'保存默认权限','work-rewrite-reply':'整理答复','work-select-reply':'切换答复'});

function svgIcon(d){
  const s=document.createElementNS('http://www.w3.org/2000/svg','svg');
  s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');
  const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);s.append(p);
  return s;
}

// This window only uses an injected work port. It never runs a task itself.
export function mountConnectedWork({host,port={},device='desktop',notify=()=>{},state=new Map(),chatHref=new URL('../app.html',import.meta.url),embedded=false,engines=null,activeEngine='cc',onEngineChange=null,onToolbarAction=null,windowControls=null}){
  let disposed=false,visible=true,listOpen=false,panel=null,moreMenu=null,confirmBusy=false,sessionId=null,taskId=null,engineFilter=activeEngine||'cc';
  const selection=state.get('visual-work-selection')??{sessionId:null,taskId:null,archived:false,tasks:new Map()};
  state.set('visual-work-selection',selection);
  sessionId=selection.sessionId;taskId=selection.taskId;
  const events=new AbortController();
  const root=el('section',{class:'sea-work sw-connected','aria-label':'独立工作窗'}),header=el('header',{class:'sw-header'}),sidebar=el('aside',{class:'sw-sidebar','aria-label':'工作会话列表'}),main=el('main',{class:'sw-main'});
  root.append(header,el('div',{class:'sw-layout'},sidebar,main));host.append(root);
  const resource=createWorkResource({port,state,onChange:paint});
  const attachments=createWorkAttachments({resource,state,onChange:paint});
  const answerDrafts=state.get('visual-work-answers')??new Map();state.set('visual-work-answers',answerDrafts);

  const listButton=button('',()=>{if(onToolbarAction?.('list'))return;listOpen=!listOpen;paintSidebar();if(listOpen)void resource.load();},{class:'sw-icon-btn','aria-label':'会话列表',title:'展开/收起会话列表','aria-expanded':String(listOpen)});
  listButton.append(svgIcon('M4 7h16M4 12h16M4 17h12'));

  if(embedded&&!engines&&!onEngineChange){
    const codex=new URL('/sea-v2/emotion-sea/visual/work-live.html',location.hostname==='192.168.1.60'?'https://192.168.1.60:4327':'https://houhou.november0516.com');
    if(document.documentElement.dataset.theme==='harbor')codex.searchParams.set('night','');
    engines=[{id:'cc',label:'CC'},{id:'codex',label:'猴猴 · Codex',href:codex.href}];
  }
  const engineList=engines??[{id:'cc',label:'CC'},{id:'codex',label:'猴猴 · Codex'}];
  const engineSwitch=el('div',{class:'sw-engine-switch',role:'group','aria-label':'切换工作引擎'});
  const engineButtons=new Map();
  for(const item of engineList){
    if(item.href&&!onEngineChange){
      const a=el('a',{class:'sw-engine-tab','data-engine':item.id,href:item.href,...(item.selected?{'aria-current':'page'}:{target:'_blank',rel:'noopener'})},item.label);
      engineSwitch.append(a);engineButtons.set(item.id,a);
    }else{
      const b=button(item.label,()=>{
        if(onEngineChange){onEngineChange(item.id);return;}
        engineFilter=item.id;
        syncEngineTabs();
        chooseSelection();
        paint();
      },{class:'sw-engine-tab','data-engine':item.id,'aria-pressed':String(item.id===engineFilter)});
      engineSwitch.append(b);engineButtons.set(item.id,b);
    }
  }
  function syncEngineTabs(){
    for(const [id,node] of engineButtons){
      if(node.tagName==='BUTTON')node.setAttribute('aria-pressed',String(id===(onEngineChange?root.dataset.workEngine??engineFilter:engineFilter)));
    }
  }

  const filesButton=button('文件',()=>{if(!onToolbarAction?.('files'))showPanel('文件');},{class:'sw-pill-btn is-secondary-mobile'});
  const approvalButton=button('审批',()=>{if(!onToolbarAction?.('approval'))showPanel('批准');},{class:'sw-pill-btn'});
  const moreButton=button('',()=>{if(!onToolbarAction?.('more'))toggleMoreMenu();},{class:'sw-icon-btn','aria-label':'更多工作操作',title:'权限、背景与会话管理','aria-haspopup':'menu','aria-expanded':'false'});
  moreButton.append(svgIcon('M5 12h.01M12 12h.01M19 12h.01'));

  const headLeft=el('div',{class:'sw-head-left'},listButton,engineSwitch);
  const headRight=el('div',{class:'sw-head-right'},filesButton,approvalButton,moreButton);
  if(!embedded&&!windowControls){
    const chatBack=el('a',{href:String(chatHref),class:'sw-pill-btn',title:'返回小克聊天'},'小克');
    headRight.prepend(chatBack);
  }
  if(windowControls?.onBackToChat){
    const lynxBack=button('',()=>windowControls.onBackToChat(),{class:'sw-icon-btn sw-lynx-back','aria-label':'切换回小克聊天',title:'切换回小克聊天'});
    lynxBack.append(icon('lynx'));
    headRight.append(lynxBack);
  }
  if(windowControls?.onMinimize||windowControls?.onMaximize||windowControls?.onClose){
    const winGroup=el('div',{class:'sw-win-controls'});
    if(windowControls.onMinimize)winGroup.append(button('−',()=>windowControls.onMinimize(),{class:'sw-win-btn','aria-label':'最小化工作窗',title:'最小化到顶栏'}));
    if(windowControls.onMaximize){
      const maxBtn=button('□',()=>{const maxed=windowControls.onMaximize();maxBtn.textContent=maxed?'❐':'□';maxBtn.title=maxed?'还原窗口大小':'最大化工作窗';},{class:'sw-win-btn','aria-label':'最大化或还原工作窗',title:'最大化工作窗'});
      winGroup.append(maxBtn);
    }
    if(windowControls.onClose)winGroup.append(button('×',()=>windowControls.onClose(),{class:'sw-win-btn is-close','aria-label':'关闭工作窗',title:'关闭工作窗'}));
    headRight.append(winGroup);
  }
  header.append(headLeft,headRight);

  const notice=el('p',{class:'sw-notice',role:'status'}),messages=el('section',{class:'sw-messages','aria-label':'工作对话'}),modelSelect=el('select',{'aria-label':'当前工作模型'}),reasoningSelect=el('select',{'aria-label':'工作推理档位'}),field=el('textarea',{'aria-label':'工作草稿',rows:1,placeholder:'告诉它需要帮你做什么…'});
  const send=button('发送',()=>onPrimaryAction(),{class:'sw-send'});
  const interjection=button('插话',()=>submitText('interjection'),{class:'sw-interject',hidden:true});
  const newTask=button('＋ 新任务',()=>selectTask(null),{class:'sw-pill-btn'});
  const resume=button('续接',()=>{
    if(resource.snapshot().value?.continuation==='latest-with-text'){
      field.placeholder='输入接下来要做的事，再点发送。';field.focus();return;
    }
    return perform('work-resume',taskTarget());
  },{class:'sw-pill-btn',hidden:true});
  const attach=button('＋',()=>resource.snapshot().capabilities['work-upload']?attachments.choose(sessionId):showPanel('文件'),{class:'sw-attach-btn','aria-label':'添加工作附件',title:'添加附件或查看文件'});
  main.append(notice,messages,el('footer',{class:'sw-composer'},
    el('div',{class:'sw-model-bar'},el('div',{class:'sw-model-picks'},modelSelect,reasoningSelect),el('div',{class:'sw-quick-acts'},resume,newTask)),
    attachments.root,
    el('div',{class:'sw-input-row'},attach,field,interjection,send)
  ));

  function resizeField(){field.style.height='auto';field.style.height=Math.min(field.scrollHeight,110)+'px';}
  let composing=false;
  field.addEventListener('compositionstart',()=>composing=true,{signal:events.signal});
  field.addEventListener('compositionend',()=>composing=false,{signal:events.signal});
  field.addEventListener('input',()=>{resizeField();if(sessionId)resource.editDraft(sessionId,taskId,field.value);paintControls();paintNotice();},{signal:events.signal});
  field.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||composing||event.keyCode===229)return;
    if(device==='desktop'){
      if(event.ctrlKey||event.metaKey){
        event.preventDefault();
        const start=field.selectionStart??field.value.length,end=field.selectionEnd??start;
        field.setRangeText('\n',start,end,'end');
        field.dispatchEvent(new Event('input',{bubbles:true}));
        return;
      }
      if(!event.shiftKey&&!event.altKey){
        event.preventDefault();
        if(!send.disabled&&!send.classList.contains('is-stopping'))void submitText();
      }
    }
  },{signal:events.signal});
  modelSelect.addEventListener('change',()=>perform('work-select-model',sessionTarget(),{modelId:modelSelect.value}),{signal:events.signal});
  reasoningSelect.addEventListener('change',()=>perform('work-select-reasoning',sessionTarget(),{reasoning:reasoningSelect.value}),{signal:events.signal});

  function closeMoreMenu(){if(moreMenu){moreMenu.remove();moreMenu=null;moreButton.setAttribute('aria-expanded','false');}}
  function toggleMoreMenu(){
    if(moreMenu){closeMoreMenu();return;}
    const session=currentSession(),task=currentTask();
    moreMenu=el('div',{class:'sw-more-menu',role:'menu'});
    const items=[
      ['文件列表',()=>showPanel('文件'),!task],
      ['工作权限',()=>showPanel('权限'),false],
      ['背景信息',()=>showPanel('背景信息'),!session],
      ['修改会话名称',()=>showPanel('修改名称'),!session||!resource.can('work-rename-session',sessionTarget())],
      [session?.archived?'取消归档':'归档会话',()=>archiveSession(),!session||!resource.can('work-archive-session',sessionTarget())],
      ['刷新状态',()=>resource.load(),resource.snapshot().status==='loading'],
    ];
    for(const [label,fn,disabled] of items){
      const b=button(label,()=>{closeMoreMenu();void fn();},{role:'menuitem',disabled});
      moreMenu.append(b);
    }
    document.body.append(moreMenu);
    const box=moreButton.getBoundingClientRect();
    moreMenu.style.top=Math.min(innerHeight-moreMenu.offsetHeight-10,box.bottom+6)+'px';
    moreMenu.style.right=Math.max(10,innerWidth-box.right)+'px';
    moreButton.setAttribute('aria-expanded','true');
  }
  document.addEventListener('pointerdown',e=>{if(moreMenu&&!moreMenu.contains(e.target)&&!moreButton.contains(e.target))closeMoreMenu();},{signal:events.signal});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&moreMenu){e.preventDefault();closeMoreMenu();}},{signal:events.signal});

  function filteredSessions(){
    const all=resource.snapshot().value?.sessions??[];
    const hasEngineField=all.some(s=>s.engine);
    if(!hasEngineField||!engineFilter)return all;
    const matched=all.filter(s=>s.engine===engineFilter);
    return matched.length?matched:all;
  }
  function currentSession(){return filteredSessions().find(session=>session.id===sessionId)??(resource.snapshot().value?.sessions??[]).find(session=>session.id===sessionId);}
  function currentTask(){return currentSession()?.tasks.find(task=>task.id===taskId);}
  function sessionTarget(){return {sessionId};}
  function taskTarget(){return {sessionId,taskId};}
  function remember(){selection.sessionId=sessionId;selection.taskId=taskId;if(sessionId)selection.tasks.set(sessionId,taskId);}
  function chooseSelection(){
    const sessions=filteredSessions();
    if(!sessions.some(session=>session.id===sessionId)){
      const session=sessions.find(item=>selection.archived||!item.archived)??sessions[0];
      sessionId=session?.id??null;taskId=session?selection.tasks.get(session.id)??session.tasks[0]?.id??null:null;
    }
    const session=sessions.find(item=>item.id===sessionId);
    if(taskId!==null&&!session?.tasks.some(task=>task.id===taskId))taskId=session?.tasks[0]?.id??null;
    remember();
  }
  function selectSession(id){
    field.placeholder='告诉它需要帮你做什么…';
    if(id===sessionId){if(device==='phone'){listOpen=false;paintSidebar();}return;}
    closePanel();sessionId=id;
    const session=currentSession();taskId=selection.tasks.has(id)?selection.tasks.get(id):session?.tasks[0]?.id??null;
    remember();if(device==='phone')listOpen=false;paint();
  }
  function selectTask(id){if(!sessionId)return;closePanel();field.placeholder='告诉它需要帮你做什么…';taskId=id;remember();paint();field.focus();}
  function onPrimaryAction(){
    const task=currentTask(),terminal=['ended','failed','stopped','interrupted'];
    if(task&&!terminal.includes(task.status)&&task.status!=='idle'){
      if(task.status!=='stopping'&&resource.can('work-stop',taskTarget()))void perform('work-stop',taskTarget());
      return;
    }
    void submitText();
  }
  function paintSidebar(){
    if(disposed)return;
    const snapshot=resource.snapshot(),sessions=filteredSessions();
    sidebar.hidden=!listOpen;listButton.setAttribute('aria-expanded',String(listOpen));
    const create=button('＋ 新建会话',()=>showPanel('新建会话'),{class:'sw-new-session'});create.disabled=!resource.can('work-create-session');
    sidebar.replaceChildren(create,el('label',{class:'sw-archive'},el('input',{type:'checkbox',checked:selection.archived,onchange:event=>{selection.archived=event.currentTarget.checked;paintSidebar();}}),'查看已归档'));
    if(activeEngine==='codex'&&!embedded)sidebar.append(el('a',{href:'/',target:'_blank',rel:'noopener',class:'sw-pill-btn'},'账号与服务'));
    const visible=sessions.filter(session=>selection.archived||!session.archived);
    for(const session of visible){
      const active=session.tasks.find(task=>task.id===selection.tasks.get(session.id))??session.tasks[0];
      sidebar.append(button('',()=>selectSession(session.id),{class:'sw-session'+(session.id===sessionId?' is-on':''),'data-session':session.id,'aria-current':session.id===sessionId?'true':'false'}));
      sidebar.lastChild.append(el('strong',{},session.title||'未命名会话'),el('small',{},session.archived?'已归档':active?taskLabels[active.status]??active.status:'尚无任务'));
    }
    if(snapshot.status==='ready'&&!visible.length)sidebar.append(el('p',{class:'sw-empty'},selection.archived?'暂无工作会话':'暂无未归档会话'));
  }
  function paintModels(){
    const snapshot=resource.snapshot(),session=currentSession(),models=snapshot.value?.models??[];
    modelSelect.replaceChildren(el('option',{value:''},models.length?'选择模型':'未提供模型'),...models.map(model=>el('option',{value:model.id},model.name??model.id)));
    modelSelect.value=session?.modelId??'';
    const model=models.find(item=>item.id===session?.modelId),options=model?.reasoningOptions??[];
    reasoningSelect.replaceChildren(el('option',{value:''},options.some(o=>o.id==='')?'默认思考':options.length?'思考深度':session?.reasoning?`think · ${session.reasoning}`:'思考 · 默认'),...options.filter(option=>option.id!=='').map(option=>el('option',{value:option.id},option.name??option.id)));
    reasoningSelect.value=options.some(option=>option.id===session?.reasoning)?session.reasoning:'';
    modelSelect.disabled=!resource.can('work-select-model',sessionTarget())||!models.length;
    reasoningSelect.disabled=!resource.can('work-select-reasoning',sessionTarget())||!options.length;
  }
  function paintNotice(){
    const snapshot=resource.snapshot(),status=snapshot.status;
    const labels={unread:'',loading:snapshot.value?'':'正在读取工作会话…',unavailable:'工作服务尚未连接',expired:'登录已过期，请刷新',failed:'读取失败，请点右上角刷新'};
    const text=snapshot.issue==='saved-refresh'?'工作请求已确认，页面重读失败，请刷新状态。':status==='ready'?snapshot.draftIssue??'':labels[status]??snapshot.issue;
    notice.textContent=text??'';notice.hidden=!text;
  }
  function paintControls(){
    const session=currentSession(),task=currentTask(),target=taskTarget(),text=field.value.trim(),modelId=session?.modelId,models=resource.snapshot().value?.models??[];
    const knownModel=models.some(model=>model.id===modelId);
    field.disabled=!session;
    const latestOnly=resource.snapshot().value?.continuation==='latest-with-text';
    const terminal=['ended','failed','stopped','interrupted'];
    const isRunning=Boolean(task&&!terminal.includes(task.status)&&task.status!=='idle');
    const canContinue=task===session?.tasks[0]&&terminal.includes(task?.status);
    const busy=session?.tasks.some(t=>['starting','running','waiting','stopping','rewriting','unknown'].includes(t.status));
    send.classList.toggle('is-stopping',isRunning);
    if(isRunning){
      send.textContent=task.status==='stopping'?'停止中':'■ 停止';
      send.disabled=task.status==='stopping'||!resource.can('work-stop',target);
      send.title='停止当前任务';
    }else{
      send.textContent='发送';
      send.disabled=(latestOnly&&(session?.archived||busy||!!task&&!canContinue))||!text||!knownModel||!resource.can(task?'work-submit':'work-create-task',task?target:sessionTarget());
      send.title=device==='desktop'?'Enter 发送 · Ctrl+Enter 换行':'发送任务';
    }
    const canInterject=Boolean(task&&isRunning&&resource.can('interjection',target));
    interjection.hidden=!canInterject;
    interjection.disabled=!text||!canInterject||(latestOnly&&!['running','waiting'].includes(task?.status));
    resume.hidden=!task||!terminal.includes(task.status);
    resume.disabled=latestOnly?(!canContinue||busy||session?.archived||!resource.can('work-submit',target)):!resource.can('work-resume',target);
    newTask.disabled=!session;
    filesButton.disabled=!task&&!(onEngineChange&&root.dataset.workEngine&&root.dataset.workEngine!==engineFilter);
    const pendingApprovals=(task?.approvals??[]).filter(a=>a.status==='pending').length;
    const delegated=onEngineChange&&root.dataset.workEngine&&root.dataset.workEngine!==engineFilter;
    approvalButton.disabled=!delegated&&!task;
    approvalButton.textContent=!delegated&&pendingApprovals?`审批 (${pendingApprovals})`:'审批';
    approvalButton.classList.toggle('has-badge',!delegated&&pendingApprovals>0);
    if(resource.snapshot().capabilities['work-upload']){attach.disabled=!session||session.archived||!resource.can('work-upload',sessionTarget());attach.setAttribute('aria-label','添加工作附件');}
  }
  function paintMessages(){
    const snapshot=resource.snapshot(),session=currentSession(),task=currentTask(),opened=new Set([...messages.querySelectorAll('details[data-fold][open]')].map(node=>node.dataset.fold));messages.replaceChildren();
    if(!session){messages.append(el('p',{class:'sw-empty'},snapshot.status==='ready'?'还没有工作会话，点左上角列表新建一个吧。':'正在连接工作窗…'));paintReceipts();return;}
    const taskSelect=el('select',{'aria-label':'当前工作任务'},el('option',{value:''},'新任务 · 草稿'),...session.tasks.map(item=>el('option',{value:item.id},item.title||'未命名任务')));
    taskSelect.value=taskId??'';taskSelect.addEventListener('change',()=>selectTask(taskSelect.value||null));
    messages.append(el('header',{class:'sw-task-heading'},el('div',{class:'sw-task-head-meta'},el('h2',{},session.title||'未命名会话'),taskSelect)));
    if(!task){messages.append(el('p',{class:'sw-empty'},'在下方写下要交给它处理的任务吧。'));paintReceipts();return;}
    const model=snapshot.value.models.find(item=>item.id===task.modelId);
    const statusParts=[taskLabels[task.status]??task.status??'尚未提供任务状态'];
    if(task.modelId&&task.modelId!==session.modelId)statusParts.push(model?.name??task.modelId);
    messages.append(el('p',{class:'sw-task-status'},statusParts.join(' · ')));
    if(task.reason)messages.append(el('p',{class:'sw-notice',role:'status'},task.reason));
    const rows=task.messages??[];
    for(const message of rows){
      const isUser=message.role==='user';
      messages.append(el('article',{class:`sw-row ${isUser?'sw-human':'sw-assistant'}`,...(message.id?{'data-message':message.id}:{})},
        isUser?el('span',{class:'sw-role-tag'},'指令'):null,
        el('div',{class:'sw-bubble'},...textBlocks(message.text??''))
      ));
    }
    const reasoning=Array.isArray(task.reasoning)?task.reasoning.join('\n\n'):task.reasoning;
    if(reasoning)messages.append(el('details',{class:'sw-thinking','data-fold':task.id,open:opened.has(task.id)},el('summary',{},`思考 · ${reasoning.slice(0,36).replace(/\s+/g,' ')}${reasoning.length>36?'…':''}`),el('pre',{},reasoning)));
    if(task.reply)messages.append(el('article',{class:'sw-row sw-assistant'},el('div',{class:'sw-bubble'},...textBlocks(task.reply))));
    if(task.replyVersions?.length>1||resource.snapshot().capabilities['work-rewrite-reply']){
      const replyBar=el('div',{class:'sw-reply-bar'});
      if(task.replyVersions?.length>1){const versions=el('select',{'aria-label':'工作答复版本'},...task.replyVersions.map(item=>el('option',{value:item.id},item.title)));versions.value=task.selectedReplyId;versions.disabled=!resource.can('work-select-reply',taskTarget());versions.onchange=()=>perform('work-select-reply',taskTarget(),{replyId:versions.value});replyBar.append(versions);}
      if(resource.snapshot().capabilities['work-rewrite-reply']){const rewrite=button('整理答复',()=>perform('work-rewrite-reply',taskTarget(),{sourceId:task.selectedReplyId}),{class:'sw-pill-btn'});rewrite.disabled=task!==session.tasks[0]||task.status!=='ended'||session.archived||!resource.can('work-rewrite-reply',taskTarget());replyBar.append(rewrite);}
      messages.append(replyBar);
    }
    const tools=task.tools??[];
    if(tools.length){
      const group=el('div',{class:'sw-tools-group'});
      tools.forEach((tool,idx)=>{
        const st=tool.status??'completed',foldKey=`tool-${task.id}-${idx}`,hasBody=Boolean(tool.text?.trim());
        const glyph=st==='completed'?'✓':st==='failed'||st==='stopped'?'×':'';
        const preview=hasBody?tool.text.split('\n')[0].trim():'';
        if(hasBody){
          const d=el('details',{class:'sw-tool','data-status':st,'data-fold':foldKey,open:opened.has(foldKey)},
            el('summary',{class:'sw-tool-head'},
              el('i',{class:'sw-tool-dot','aria-hidden':'true'},glyph),
              el('strong',{},tool.name??'工具'),
              preview?el('span',{class:'sw-tool-preview'},preview):null,
              el('em',{class:'sw-tool-badge'},toolLabels[st]??st),
              el('span',{class:'sw-tool-chev','aria-hidden':'true'},'›')
            ),
            el('pre',{class:'sw-tool-body'},tool.text)
          );
          group.append(d);
        }else{
          group.append(el('div',{class:'sw-tool is-flat','data-status':st},
            el('div',{class:'sw-tool-head'},
              el('i',{class:'sw-tool-dot','aria-hidden':'true'},glyph),
              el('strong',{},tool.name??'工具'),
              el('em',{class:'sw-tool-badge'},toolLabels[st]??st)
            )
          ));
        }
      });
      messages.append(group);
    }
    if(task.rewrite){
      const st=task.rewrite.status??'completed',glyph=st==='completed'?'✓':st==='failed'?'×':'';
      messages.append(el('details',{class:'sw-tool sw-rewrite','data-status':st,'data-fold':`rewrite-${task.id}`,open:opened.has(`rewrite-${task.id}`)},
        el('summary',{class:'sw-tool-head'},el('i',{class:'sw-tool-dot','aria-hidden':'true'},glyph),el('strong',{},'整理答复'),el('em',{class:'sw-tool-badge'},toolLabels[st]??st),task.rewrite.text?el('span',{class:'sw-tool-chev','aria-hidden':'true'},'›'):null),
        task.rewrite.text?el('pre',{class:'sw-tool-body'},task.rewrite.text):null
      ));
    }
    if(task.cleanupWarning)messages.append(el('p',{class:'sw-notice sw-cleanup',role:'status'},task.cleanupWarning));
    if(!rows.length&&!task.reply&&!reasoning&&!task.tools?.length)messages.append(el('p',{class:'sw-empty'},'这个任务还没有消息'));
    paintApprovals(messages,task);paintReceipts();
  }
  function paintApprovals(host,task){
    for(const approval of task?.approvals??[]){
      const target={sessionId,taskId:task.id,approvalId:approval.id},section=el('section',{class:'sw-approval','data-approval':approval.id},el('h3',{},approval.title??'工作审批'));
      if(approval.text)section.append(el('pre',{},approval.text));
      const answerKey=JSON.stringify([sessionId,task.id,approval.id]),answers=answerDrafts.get(answerKey)??{};answerDrafts.set(answerKey,answers);
      if(approval.status==='pending')for(const question of approval.questions??[]){const label=el('label',{},question.question),input=el('input',{type:'text','aria-label':question.question,value:answers[question.question]??''});input.oninput=()=>{answers[question.question]=input.value;};label.append(input);if(question.options?.length)label.append(el('small',{},question.options.map(option=>option.label+(option.description?'：'+option.description:'')).join('；')));section.append(label);}
      section.append(el('p',{},approval.status==='pending'?'等待你的确认':approval.status==='approved'?'已允许':approval.status==='denied'?'已拒绝':approval.status??'审批状态尚未提供'));
      if(approval.status==='pending')for(const decision of approval.decisions??[]){
        const action=button(decisionLabels[decision]??decision,async()=>{if(decision==='answer'&&(approval.questions??[]).some(question=>!answers[question.question]?.trim())){notify('请回答每个问题');return;}const submitted=structuredClone(answers);if(!await confirm(`确认${decisionLabels[decision]??decision}这项审批？`,target))return;await perform('work-approval',target,{decision,...(decision==='answer'?{answers:submitted}:{})});});
        action.disabled=!resource.can('work-approval',target);section.append(action);
      }
      host.append(section);
    }
  }
  function paintReceipts(){
    const records=resource.snapshot().records.filter(record=>['work-create-session','work-default-permission'].includes(record.command.kind)||record.command.target.sessionId===sessionId&&(record.command.target.taskId===taskId||record.command.target.taskId==null));
    for(const record of records){
      const command=record.command,result=record.result,title=record.pending?'等待工作回执':outcomeLabels[result?.outcome]??'工作结果待核对';
      const receipt=el('section',{class:'sw-receipt','data-request':command.requestId},el('h3',{},`${kindLabels[command.kind]??command.kind} · ${title}`),el('p',{},`原会话：${command.target.sessionId??'新会话'}${command.target.taskId?` · 原任务：${command.target.taskId}`:''}`));
      if(command.payload.text)receipt.append(el('pre',{},command.payload.text));
      if(result?.reason)receipt.append(el('p',{},result.reason));
      if(record.transferRequestId)receipt.append(el('p',{},'这段插话已单独提交为新任务，请核对新任务请求。'));
      if(record.refreshRequired)receipt.append(el('p',{},'请刷新状态，只重读原请求的结果。'));
      else if(!record.pending&&['pending','unknown'].includes(result?.outcome)){
        const check=button('核对原请求',()=>resource.check(command.requestId));check.disabled=typeof port.check!=='function';receipt.append(check);
        if(check.disabled)receipt.append(el('p',{},'回执核对接口尚未接入，原文保留。'));
      }
      if(resource.canTransfer(command.requestId)){
        receipt.append(button('先核对原文与原任务',()=>resource.reviewTransfer(command.requestId)));
        if(record.reviewed){const transfer=button('确认作为新任务',async()=>{
          const target=command.target;
          if(!await confirm(`原任务 ${target.taskId} 已结束。确认把这段未确认的插话作为新任务？\n\n${command.payload.text}`,target))return;
          const oldIds=new Set(currentSession().tasks.map(task=>task.id)),result=await resource.transfer(command.requestId,{modelId:currentSession()?.modelId});
          if(!disposed&&result.outcome==='confirmed'&&sessionId===target.sessionId&&taskId===target.taskId){const added=currentSession()?.tasks.filter(task=>!oldIds.has(task.id))??[];if(added.length===1)selectTask(added[0].id);}
        });transfer.disabled=!resource.can('work-create-task',sessionTarget())||!resource.snapshot().value.models.some(model=>model.id===currentSession()?.modelId);receipt.append(transfer);}
      }
      messages.append(receipt);
    }
  }
  function paint(){
    if(disposed)return;
    const beforeSession=sessionId,beforeTask=taskId;chooseSelection();if((beforeSession!==sessionId||beforeTask!==taskId)&&panel?.label!=='新建会话')closePanel();
    if(sessionId!==beforeSession||taskId!==beforeTask)field.placeholder='告诉它需要帮你做什么…';
    const readingOpen=!!messages.querySelector('details[open]');
    const scroll=messages.scrollTop,atEnd=!readingOpen&&messages.scrollHeight-scroll-messages.clientHeight<16;
    paintSidebar();paintNotice();paintModels();paintMessages();
    attachments.render(sessionId);
    if(port.recover&&sessionId===beforeSession&&taskId===beforeTask)messages.scrollTop=atEnd?messages.scrollHeight:scroll;
    const draft=sessionId?resource.draft(sessionId,taskId):'';if(field.value!==draft){field.value=draft;resizeField();}
    paintControls();panel?.update?.();
  }
  async function perform(kind,target,payload={}){
    const result=await resource.submit({kind,target,payload});
    if(disposed)return result;
    if(result.outcome==='rejected'&&!result.command)notify(result.reason??'这个操作尚未接入');
    return result;
  }
  async function submitText(kind){
    if(disposed||!sessionId||!field.value.trim())return;
    const session=currentSession(),target=currentTask()?taskTarget():sessionTarget(),text=field.value;
    kind=kind??(target.taskId?'work-submit':'work-create-task');
    const oldIds=new Set(session.tasks.map(task=>task.id));
    const selectedFiles=attachments.capture(sessionId);
    if(kind==='interjection'&&selectedFiles.ids.length){notify('插话暂不带新附件，请等本轮结束再发送文件。');return;}
    const result=await perform(kind,target,kind==='interjection'?{text}:{text,modelId:session.modelId,...(selectedFiles.ids.length?{attachmentIds:selectedFiles.ids}:{})});
    attachments.trackSend(result,selectedFiles);attachments.render(sessionId);
    if(!disposed&&(kind==='work-create-task'||kind==='work-submit')&&result.outcome==='confirmed'&&sessionId===target.sessionId&&taskId===(target.taskId??null)){
      const added=currentSession()?.tasks.filter(task=>!oldIds.has(task.id))??[];
      if(added.length===1)selectTask(added[0].id);
    }
  }
  async function confirm(message,target){
    if(disposed||confirmBusy)return false;confirmBusy=true;
    try{const accepted=await confirmation(root,message);return accepted&&!disposed&&target.sessionId===sessionId&&(target.taskId==null||target.taskId===taskId);}
    finally{confirmBusy=false;}
  }
  async function archiveSession(){
    const session=currentSession(),target=sessionTarget();if(!session)return;
    await perform('work-archive-session',target,{archived:!session.archived});
  }
  function closePanel(){if(!panel)return;const entry=panel;panel=null;entry.files?.dispose();entry.dialog.close();entry.dialog.remove();}
  function showPanel(label){
    if(disposed)return;closePanel();
    const target=taskTarget(),session=currentSession(),task=currentTask(),dialog=el('dialog',{class:'sea-v2-dialog sw-panel','aria-label':label},el('div',{class:'sw-panel-heading'},el('h2',{},label),button('关闭',()=>closePanel()))),body=el('div',{});dialog.append(body);
    const entry={dialog,label,target,update:null,files:null};panel=entry;root.append(dialog);
    dialog.addEventListener('cancel',()=>entry.files?.dispose());
    dialog.addEventListener('close',()=>{entry.files?.dispose();dialog.remove();if(panel===entry)panel=null;},{once:true});
    if(label==='文件'){
      entry.files=mountWorkFiles({host:body,port:activeEngine==='cc'?{preview:port.preview}:port,sessionId:target.sessionId,taskId:target.taskId,files:task?.files??[]});
      entry.update=()=>entry.files.setContext({sessionId:target.sessionId,taskId:target.taskId,files:currentTask()?.files??[]});
    }else if(label==='批准'){
      entry.update=()=>{body.replaceChildren();const active=currentTask();if(!active?.approvals?.length)body.append(el('p',{class:'sw-empty'},'这个任务没有待审批项'));else paintApprovals(body,active);};entry.update();
    }else if(label==='权限'){
      entry.update=()=>{body.replaceChildren();const value=resource.snapshot().value,identity=value?.runtimeIdentity,permissions=value?.permissions;
        body.append(el('p',{},identity?.account?`运行账号：${identity.account}${identity.administrator===true?' · 管理员':identity.administrator===false?' · 标准账号':''}`:'工作运行账号尚未核验'));
        if(!permissions?.length)body.append(el('p',{},'工作权限尚未提供'));else for(const item of permissions)body.append(el('p',{},`${item.name??item.id}：${item.status??(item.allowed===true?'已开放':item.allowed===false?'未开放':'尚未提供')}`));paintWorkPermissions({host:body,resource,session:currentSession(),perform});};entry.update();
    }else if(label==='新建会话'){
      const models=resource.snapshot().value?.models??[],title=el('input',{type:'text','aria-label':'新会话名称',placeholder:'会话名称'}),select=el('select',{'aria-label':'新会话模型'},el('option',{value:''},'请选择模型'),...models.map(model=>el('option',{value:model.id},model.name??model.id))),status=el('p',{class:'sw-notice',role:'status'});
      const save=button('新建',async()=>{if(save.disabled)return;const oldIds=new Set(resource.snapshot().value.sessions.map(item=>item.id));save.disabled=true;status.textContent='等待新会话回执…';const result=await perform('work-create-session',{}, {title:title.value,modelId:select.value,engine:engineFilter});if(disposed||panel!==entry)return;if(result.outcome==='confirmed'&&!result.refreshRequired){closePanel();const added=resource.snapshot().value.sessions.filter(item=>!oldIds.has(item.id));if(added.length===1)selectSession(added[0].id);}else{status.textContent=result.reason??outcomeLabels[result.outcome]??'结果待核对';update();}});
      const update=()=>save.disabled=!title.value.trim()||!select.value||!resource.can('work-create-session');title.addEventListener('input',update);select.addEventListener('change',update);entry.update=update;body.append(title,select,save,status);update();
    }else if(label==='背景信息'||label==='修改名称'){
      if(!session){body.append(el('p',{},'请先选择工作会话'));dialog.showModal();return;}
      if(label==='背景信息'&&session.context){entry.update=()=>{body.replaceChildren();paintWorkContext(body,currentSession());};entry.update();dialog.showModal();return;}
      const background=label==='背景信息',input=el(background?'textarea':'input',{'aria-label':background?'工作背景':'会话名称',...(background?{rows:7}:{type:'text'})}),status=el('p',{class:'sw-notice',role:'status'});input.value=background?session.background??'':session.title??'';
      let revision=0;input.addEventListener('input',()=>{revision++;update();});
      if(background&&resource.snapshot().value?.continuation==='latest-with-text'&&!resource.snapshot().capabilities['work-background']){
       input.readOnly=true;status.textContent='当前工作服务没有独立的背景保存接口。';
      }
      const kind=background?'work-background':'work-rename-session',save=button('保存',async()=>{if(save.disabled)return;const sentRevision=revision,text=input.value;save.disabled=true;status.textContent='等待保存回执…';const result=await perform(kind,{sessionId:target.sessionId},background?{text}:{title:text});if(disposed||panel!==entry)return;status.textContent=result.reason??outcomeLabels[result.outcome]??'结果待核对';if(result.outcome==='confirmed'&&!result.refreshRequired&&revision===sentRevision)dialog.close();else update();});
      const update=()=>save.disabled=!resource.can(kind,{sessionId:target.sessionId})||(!background&&!input.value.trim());entry.update=update;body.append(input,save,status);update();
    }
    dialog.showModal();
  }
  // The independent entry owns its polling. Embedded windows follow the same cadence.
  function scheduleWatch(delay=workInterval(resource.snapshot())){
    clearTimeout(timer);
    if(embedded&&!disposed&&visible&&!document.hidden&&!host.hidden)timer=setTimeout(watch,delay);
  }
  async function watch(){
    if(disposed)return;
    const snapshot=resource.snapshot();
    if(visible&&!document.hidden&&!host.hidden&&!panel&&document.activeElement?.tagName!=='SELECT'&&snapshot.status!=='loading'&&!snapshot.records.some(r=>r.pending)){
      await resource.load({quiet:true});
    }
    scheduleWatch();
  }
  let timer;
  document.addEventListener('visibilitychange',()=>scheduleWatch(0),{signal:events.signal});
  paint();void resource.load().then(()=>scheduleWatch());
  return {root,header,resource,render:paint,selectEngine(id){root.dataset.workEngine=id;syncEngineTabs();paintControls();},control(action){if(action==='list'){listOpen=!listOpen;paintSidebar();if(listOpen)void resource.load();}else if(action==='files')showPanel('文件');else if(action==='approval')showPanel('批准');else if(action==='more')toggleMoreMenu();},setVisible(value){if(visible===value)return;visible=value;clearTimeout(timer);if(!value){closeMoreMenu();closePanel();}else queueMicrotask(()=>scheduleWatch(0));},dismiss(){closeMoreMenu();closePanel();},resize(next){if(disposed||next===device)return;device=next;paintSidebar();paintControls();},dispose(){disposed=true;clearTimeout(timer);events.abort();closeMoreMenu();closePanel();for(const dialog of root.querySelectorAll('.sf-confirm'))dialog.dispatchEvent(new Event('cancel',{cancelable:true}));attachments.dispose();resource.dispose();root.remove();}};
}
