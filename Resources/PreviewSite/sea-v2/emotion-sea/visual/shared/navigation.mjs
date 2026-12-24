import {el,button} from './dom.mjs';
import {getVisualPage,titles,routeDetails} from '../registry.mjs';
import {mountPageState} from './page-state.mjs';
import {bindVisualEdgeBack} from './edge-back.mjs';
export function createVisualNavigation({readingDraft,shell,device,source,state,notify,onTheme,onDraft,features,onLocateMessage,onCopyText}) {
  let current=null,currentRoot=null,route='chat',primaryRoute='chat',serial=0,disposed=false,workPage=null;
  const stack=[],primaryStack=[],positions=new Map(),focusTargets=new Map(),previews=new Map(),controller=new AbortController();
  function scrollContainer(page){return page.querySelector('.sea-v2-hub,.dj-more-menu')??page.querySelector('.sea-v2-route-content')??page;}
  function savePosition(){const active=document.activeElement;focusTargets.set(route,{destination:active?.dataset.destination,feature:active?.dataset.featureRoute,label:active?.getAttribute('aria-label'),text:active?.textContent});if(currentRoot){positions.set(route,scrollContainer(currentRoot).scrollTop);previews.set(route,currentRoot.cloneNode(true));}}
  function restoreFocus(container,id){const saved=focusTargets.get(id);let node=[...container.querySelectorAll('button,input,textarea,select')].find(n=>saved?.destination?n.dataset.destination===saved.destination:saved?.feature?n.dataset.featureRoute===saved.feature:saved?.label?n.getAttribute('aria-label')===saved.label:saved?.text&&n.textContent===saved.text);if(node){node.focus({preventScroll:true});return true;}return false;}
  async function navigate(id,{back=false,replace=false,draft,owner}={}) {
    if(disposed)return false;
    if(features&&typeof draft==='string')return false;
    if(features&&!features.supports?.(id)&&!['chat','home','now','calendar','work','cleanup','memory','summary','photos','thought','wake','presence','watch','body','scene','fluctuation','hub','settings','appearance','connection','prompt','worldbook','usage','favorites','notes'].includes(id.split(':')[0])){notify('这项功能尚未接入。');return false;}
    if(id===route&&!back){if(typeof draft==='string')return await onDraft?.(draft)??false;return true;}
    if(current?.beforeClose&&(await current.beforeClose())===false)return false;
    if(typeof draft==='string'&&(await onDraft?.(draft))!==true)return false;
    const token=++serial;let mount,details;try{details=routeDetails(id);}catch{notify('没有这个页面分类。');return false;}
    const settingsTab=device==='desktop'&&['music','call'].includes(details.base)?'sound':device==='desktop'&&!details.fullscreen&&['body','wake','thought','night-ferry','co-reading','worldbook','devices','sound','theater','illustration','appearance','more'].includes(details.base)?details.base:null;
    if(id!=='chat')try{if(features&&id==='now')mount=(await import('../pages/now/connected.mjs')).mountConnectedNow;
      else if(features&&id==='calendar')mount=(await import('../pages/calendar/connected.mjs')).mountConnectedCalendar;
      else if(id==='work'){const [{mountWorkWorkspace},{workTransport},{loadStyle}]=await Promise.all([import('../work/workspace.mjs'),import('../../../core/transport/work.mjs'),import('./controls.mjs')]);mount=ctx=>{loadStyle(new URL('../work/work.css',import.meta.url));const mounted=mountWorkWorkspace({host:ctx.host,port:workTransport(),device:ctx.device,notify:ctx.notify,state:ctx.state,windowControls:ctx.device==='phone'?{onBackToChat:()=>ctx.navigate('chat')}:null});return {chrome:false,setVisible:value=>mounted.setVisible(value),dispose:()=>mounted.dispose()};};}
      else mount=await getVisualPage(settingsTab?'settings':id);}catch{notify('此页仍在本批迁移中，暂未开放 · 合成');return false;}
    if(token!==serial||disposed)return false;savePosition();
    if(!back&&!replace){stack.push(route);primaryStack.push(primaryRoute);}
    if(['chat','home','hub','now','calendar'].includes(id))primaryRoute=id;else if(back&&owner)primaryRoute=owner;else if(replace)primaryRoute='hub';
    current?.dispose?.();current=null;currentRoot=null;for(const child of [...shell.pageHost.children])if(child!==workPage?.page)child.remove();route=id;shell.setRoute(id,{activePrimary:primaryRoute});
    const primary=['chat','home','hub','now','calendar'].includes(id)||details.fullscreen,panel=device==='desktop'&&!primary;document.documentElement.dataset.fullscreen=String(details.fullscreen);
    document.documentElement.dataset.routeKind=panel?'panel':id==='hub'&&device==='desktop'?'menu':'primary';
    if(id==='chat'){document.documentElement.dataset.depth='1';if(back)restoreFocus(shell.chatHost,id);if(typeof draft==='string')shell.chatHost.querySelector('#input')?.focus({preventScroll:true});return true;}
    if(id==='work'&&workPage){currentRoot=workPage.page;current=workPage.current;currentRoot.hidden=false;workPage.mounted.setVisible(true);document.documentElement.dataset.depth='1';return true;}
    const page=el('div',{class:'sea-v2-route',tabindex:-1,'data-page':id,'data-owner':settingsTab?'settings':id,...(panel?{role:'dialog','aria-modal':'false','aria-label':titles[id]??id}:{})}),content=el('div',{class:'sea-v2-route-content'}),backButton=button(panel?'关闭':'‹',()=>goBack(),{class:'sea-v2-route-back','aria-label':'返回上一页'});
    const title=panel&&(id==='settings'||settingsTab)?'聊天设置':panel&&id==='connection'?'API / 聊天连接':details.title;
    if(!['home','hub','now','calendar'].includes(id)&&!details.fullscreen)page.append(el('header',{class:'sea-v2-route-head'},...(panel?[el('span',{},title),...(!features?[el('small',{},'合成')]:[]),backButton]:[backButton,el('span',{},title),...(!features?[el('small',{},'合成')]:[])])));
    if(panel&&(id==='settings'||settingsTab)){
      const heading=page.querySelector('.sea-v2-route-head > span');
      if(heading)heading.append(el('small',{class:'sea-app-version'},'情绪海 v2.1'));
    }
    page.append(content);shell.pageHost.append(page);currentRoot=page;
    const frames=new Map();
    function onSlots(slots){if(currentRoot!==page||token!==serial||disposed)return;for(const [name,node]of Object.entries(slots)){if(!['headerTools','tabs','footer'].includes(name))continue;const key=name==='headerTools'?'tools':name,old=frames.get(key);if(!node){old?.remove();frames.delete(key);continue;}if(old?.firstElementChild===node){old.hidden=!!node.hidden;continue;}const owner=node.closest('[data-feature]')?.dataset.feature??(settingsTab?'settings':details.base),frame=el('div',{class:`sea-feature sf-owner-slot sf-owner-${key}`,'data-feature':owner},node);old?.remove();frames.set(key,frame);frame.hidden=!!node.hidden;if(key==='tools')page.querySelector('.sea-v2-route-head')?.insertBefore(frame,backButton);else if(key==='tabs')page.insertBefore(frame,content);else{page.append(frame);page.classList.add('has-footer');}}}
    const mounted=mount({readingDraft,host:content,device,source,state,navigate,notify,onTheme,features,onLocateMessage,locateMessage:onLocateMessage,onCopyText,resetLayout:shell.resetLayout,onSlots,initialTab:settingsTab,subsection:device==='desktop'&&['music','call'].includes(details.base)?details.base:details.subsection,featureMode:details.subsection==='settings'?'settings':details.subsection==='cover'?'cover':null})??{};
    if(details.subsection==='controls')mounted.configure?.();
    onSlots({headerTools:mounted.headerTools,tabs:mounted.tabs,footer:mounted.footer});
    if(mounted.chrome===false)page.querySelector('.sea-v2-route-head')?.remove();
    if(mounted.headerHeight&&page.querySelector('.sea-v2-route-head'))page.querySelector('.sea-v2-route-head').style.height=mounted.headerHeight+'px';
    if(mounted.modal){page.setAttribute('role','dialog');page.setAttribute('aria-modal','true');page.classList.add('is-modal');shell.pageHost.prepend(el('div',{class:'sea-v2-panel-backdrop','aria-hidden':'true',onclick:()=>goBack()}));}
    if(mounted.configure){const gear=button('⚙',()=>mounted.configure(),{class:'sea-v2-route-gear','aria-label':'打开功能设置'});page.querySelector('.sea-v2-route-head')?.append(gear);}
    let restoreTop=positions.get(id)??0,restoreFrame=0;
    function restoreScroll(){if(!restoreTop)return;cancelAnimationFrame(restoreFrame);restoreFrame=requestAnimationFrame(()=>{const scroller=scrollContainer(page);if(scroller.scrollHeight-scroller.clientHeight>=restoreTop){scroller.scrollTop=restoreTop;restoreTop=0;}});}
    function syncTitle(){if(currentRoot!==page)return;const feature=content.querySelector('[data-page-title]'),title=page.querySelector('.sea-v2-route-head>span');if(feature&&title){if(title.querySelector('.sea-app-version'))title.firstChild.nodeValue=feature.dataset.pageTitle;else title.textContent=feature.dataset.pageTitle;}const depth=content.querySelector('[data-feature-depth]')?.dataset.featureDepth;document.documentElement.dataset.depth=primary?(content.querySelector('.sea-v2-hub[data-page=preferences]')?'2':'1'):depth??'3';restoreScroll();}
    const observer=new MutationObserver(syncTitle);observer.observe(content,{attributes:true,childList:true,subtree:true,attributeFilter:['data-page-title','data-feature-depth','data-page']});syncTitle();
    const status=features||['home','hub','work'].includes(id)||details.fullscreen?null:mountPageState({host:page,content,id,state,notify});
    current={...mounted,dispose(){observer.disconnect();cancelAnimationFrame(restoreFrame);status?.dispose();mounted.dispose?.();page.remove();}};
    if(id==='work'){workPage={page,mounted,current,destroy:current.dispose};current.dispose=()=>{mounted.setVisible(false);page.hidden=true;};}
    restoreScroll();if(panel&&!back)backButton.focus({preventScroll:true});
    if(back&&!restoreFocus(page,id))(page.querySelector('button,input,textarea,select')??page).focus({preventScroll:true});
    return true;
  }
  async function goBack(){if(current?.back?.())return true;const previous=stack.at(-1)??'chat';if(await navigate(previous,{back:true,owner:primaryStack.at(-1)??'chat'})){stack.pop();primaryStack.pop();return true;}return false;}
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&!document.querySelector('.dj-thought-folio:not([hidden])')&&route!=='chat'){e.preventDefault();goBack();}if(e.key==='Tab'&&currentRoot?.classList.contains('is-modal')&&!document.querySelector('dialog[open]')){const nodes=[...currentRoot.querySelectorAll('button,input,textarea,select,a[href]')].filter(n=>!n.disabled&&n.getClientRects().length),index=nodes.indexOf(document.activeElement);if(nodes.length&&(index<0||e.shiftKey&&index===0||!e.shiftKey&&index===nodes.length-1)){e.preventDefault();nodes[e.shiftKey?nodes.length-1:0].focus();}}},{signal:controller.signal});
  document.addEventListener('pointerdown',e=>{if(current?.dismissOutside&&currentRoot&&!currentRoot.contains(e.target)&&!e.target.closest('button,a,input,textarea,select,summary,dialog'))void goBack();},{signal:controller.signal});
  function bindEdge(){return device==='phone'?bindVisualEdgeBack({host:shell.pageHost,getOwner:()=>({id:route,serial,element:currentRoot,canBack:!!currentRoot&&!['home','chat','now','calendar'].includes(route)&&(route!=='hub'||currentRoot.querySelector('.sea-v2-hub')?.dataset.page==='preferences')}),getPreview:()=>current?.getBackPreview?.()??previews.get(stack.at(-1))?.cloneNode(true),onBack:goBack}):null;}
  let edge=bindEdge();
  return {navigate,back:goBack,get route(){return route;},get page(){return current;},replaceShell(next,nextDevice){edge?.dispose();shell=next;device=nextDevice;if(workPage)shell.pageHost.append(workPage.page);shell.setRoute(route,{activePrimary:primaryRoute});edge=bindEdge();},dispose(){disposed=true;serial++;controller.abort();edge?.dispose();current?.dispose?.();workPage?.destroy();}};
}
