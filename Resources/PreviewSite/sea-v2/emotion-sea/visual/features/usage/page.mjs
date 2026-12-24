import {el,button,begin,loadStyle,section,note} from '../../shared/controls.mjs';
import {mountConnectedUsage} from './connected.mjs';
export function mountPage(ctx){if(ctx.features)return mountConnectedUsage(ctx);loadStyle(new URL('./usage.css',import.meta.url));const root=begin(ctx.host,'usage');
 if(ctx.device==='desktop'){
  root.setAttribute('aria-label','安心刻度 · 合成');const gauges=el('div',{class:'sv-usage-gauges'});
  for(const [label,value,detail,width,amber]of [['本窗上下文','11%','21.7k / 200k',14,false],['缓存命中','—','暂无用量回执',0,false],['5 小时订阅','38%','08:02 重置',38,false],['7 天订阅','24%','剩 4天4小时',24,true]])gauges.append(el('div',{class:'sv-usage-gauge'},el('div',{class:'sv-usage-top'},el('span',{},label),el('span',{class:'sv-usage-value'},el('strong',{},value),el('small',{},detail))),el('div',{class:'sv-usage-track'},el('div',{class:'sv-usage-fill'+(amber?' is-amber':''),style:'width:'+width+'%'}))));
  root.append(gauges);return{chrome:false,dismissOutside:true,dispose(){root.remove();}};
 }
 root.append(section('安心刻度 · 合成',...[['本窗上下文','11%'],['5 小时额度','38%'],['7 天额度','24%'],['缓存命中','未知']].map(([label,value])=>el('div',{class:'sv-usage-row'},el('span',{},label),el('strong',{},value))),note('这些是与预览室相同的合成示例，不代表实时额度或真实缓存。')),section('模型与连接',button('默认模型 · 模拟',()=>ctx.navigate('connection')),button('提示词与上下文',()=>ctx.navigate('prompt'))));return{dispose(){root.remove();}};}
