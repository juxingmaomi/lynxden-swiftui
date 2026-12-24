import {el,begin,section,note} from '../../shared/controls.mjs';
import {mountConnectedLicenses} from './connected.mjs';
export function mountPage(ctx){
 if(ctx.features!==undefined)return mountConnectedLicenses(ctx);
 const root=begin(ctx.host,'licenses'),link=(label,relative)=>el('a',{href:new URL(relative,import.meta.url).href,target:'_blank',rel:'noopener'},label);
 root.append(section('来源与许可',note('情绪海画面与界面结构依据本机预览室逐页提取；原预览室不作为运行依赖。'),
  el('p',{},link('Clear Han Serif 字体来源','../../../assets/han-serif/NOTICE.txt'),' · ',link('字体许可证','../../../assets/han-serif/OFL-1.1.txt')),
  note('手机底栏默认采用 bilalgursen/liquid-glass 的官方 MIT ESM 折射引擎；原生 CSS 轻玻璃保留为可选与降级。没有引入 React 或旧 GlassLens 编译包。'),
  el('p',{},link('官方折射来源与版本','../../shared/glass/official/NOTICE.txt'),' · ',link('官方折射 MIT 许可','../../shared/glass/official/LICENSE.txt')),
  el('p',{},link('夜航船来源','../night-ferry/NOTICE.txt'),' · ',link('夜航船 MIT 许可','../night-ferry/LICENSE.txt'),' · ',link('世界书 MIT 许可','../worldbook/LICENSE.txt'))),
  section('独立模拟',note('仅本机合成数据，无后端、真实模型、对话、文件、设备或推送接入。')));
 return{dispose(){root.remove();}};
}
