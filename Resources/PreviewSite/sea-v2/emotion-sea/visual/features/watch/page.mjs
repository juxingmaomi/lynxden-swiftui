import {begin,loadStyle,el,button,note,section,toggle,saveAction} from '../appearance/ui.mjs';
import {mountConnectedWatch} from './connected.mjs';
export function mountPage(ctx){
 if(ctx.features!==undefined)return mountConnectedWatch(ctx);
 const root=begin(ctx.host,'watch');root.dataset.featureDepth='3';loadStyle(new URL('./page.css',import.meta.url));const state=ctx.state??new Map();let health=state.get('visual-watch-health')??false;const history=el('div',{class:'watch-history'},el('p',{},el('time',{},'12-17 14:37'),el('span',{},'心率 68 · 静息心率 62 · HRV 42 · 合成')),el('p',{},el('time',{},'12-16 22:30'),el('span',{},'静息心率 62 · 合成'))),card=el('pre',{class:'watch-card',hidden:true},'【她的身体】\n心率 68 · 静息心率 62 · HRV 42\n合成记录，未访问手表或 HealthKit。');
 const save=saveAction(ctx,{label:'保存手表开关',kind:'watch-settings',target:{presenceId:'synthetic'},payload:()=>({health,synthetic:true}),confirmed:value=>state.set('visual-watch-health',value.health)});
 root.append(note('本页从原“在不在”设置中的手表部分拆出；全部数值为合成，真实上报未接入。'),section('让他知道我的身体',toggle('自动分享手表数据',health,value=>health=value),note('关闭后数据只保留在下面，不在聊天或唤醒中自动分享。重新开启后，近期旧数据也可能被分享，包括关闭期间收到的记录。'),save.root),el('details',{class:'watch-fold',open:true},el('summary',{},'手表传来的身体数据'),history),el('details',{class:'watch-fold'},el('summary',{},'手表的睡眠记录'),note('尚未读到合成睡眠记录，保持未知。')),section('主动查看',note('自动分享开关不影响主动查看；“她的心率”已启用时，小克仍可按需查看近期数据。'),button('主动查看合成心率',()=>{card.hidden=false;ctx.notify?.('只展示合成记录，未读取手表。');}),card),button('返回在不在设置',()=>ctx.navigate?.('presence')));
 return {beforeClose:()=>!save.pending,dispose(){save.dispose();root.remove();}};
}
