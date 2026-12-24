import {el,begin,section,note,button} from '../../shared/controls.mjs';
import {createFeatureResource} from '../../shared/feature-resource.mjs';
import {strictFeaturePort,resourceMessage} from '../engawa/port.mjs';

// The notices below are part of this local runtime. Host build metadata is read
// separately and is never inferred from a preview version or a failed read.
export function mountConnectedLicenses(ctx){
 const root=begin(ctx.host,'licenses');let disposed=false,resource;
 const link=(label,relative)=>el('a',{href:new URL(relative,import.meta.url).href,target:'_blank',rel:'noopener'},label);
 resource=createFeatureResource({scope:'licenses',port:strictFeaturePort(ctx.features),onChange:render});
 function render(){if(disposed)return;const s=resource.snapshot(),v=s.status==='ready'?s.value:null;
  root.replaceChildren(section('来源与许可',note('情绪海画面与界面结构依据本机预览室逐页提取；原预览室不作为运行依赖。'),
   el('p',{},link('Clear Han Serif 字体来源','../../../assets/han-serif/NOTICE.txt'),' · ',link('字体许可证','../../../assets/han-serif/OFL-1.1.txt')),
   note('手机底栏采用本地固定版本的官方 MIT ESM 折射引擎；原生 CSS 轻玻璃保留为可选与降级。'),
   el('p',{},link('官方折射来源与版本','../../shared/glass/official/NOTICE.txt'),' · ',link('官方折射 MIT 许可','../../shared/glass/official/LICENSE.txt')),
   el('p',{},link('夜航船来源','../night-ferry/NOTICE.txt'),' · ',link('夜航船 MIT 许可','../night-ferry/LICENSE.txt'),' · ',link('世界书 MIT 许可','../worldbook/LICENSE.txt'))));
  if(v?.clientBuild)root.append(el('p',{},'当前宿主版本 · '+v.clientBuild));
  for(const component of v?.components??[])root.append(el('details',{},el('summary',{},[component.name,component.version].filter(Boolean).join(' · ')),el('pre',{},component.sourceText??''),el('pre',{},component.licenseText??'')));
  root.append(el('p',{role:'status','class':'sf-status','data-license-status':''},resourceMessage(s)),button('重新读取版本与来源',()=>resource.load(),{'data-license-reload':'',disabled:s.status==='loading'}));
 }
 render();if(['unread','loading'].includes(resource.snapshot().status)&&!resource.snapshot().pending)void resource.load();return {resource,dispose(){disposed=true;resource.dispose();root.remove();}};
}
