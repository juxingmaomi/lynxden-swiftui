const shellPages=['home','now','calendar','hub'];
const features=['appearance','settings','connection','prompt','worldbook','memory','summary','photos','cleanup','thought','wake','presence','watch','body','scene','engawa','co-reading','theater','illustration','favorites','night-ferry','notes','sound','music','call','devices','requests','storage','backup','restore','more','work','diagnostics','licenses','usage'];
export const titles={home:'海面',chat:'聊天',now:'此刻',calendar:'日历',hub:'更多',appearance:'显示与外观',settings:'设置',connection:'API 与订阅',prompt:'提示词',worldbook:'世界书',memory:'短期记忆',summary:'摘要记录',photos:'照片转录',cleanup:'移出旧上下文',thought:'念头池',wake:'唤醒与作息',presence:'在不在',watch:'手表',body:'涨落与感知',scene:'场景',engawa:'檐廊','co-reading':'共读',theater:'小剧场',illustration:'生图',favorites:'收藏','night-ferry':'夜航船',notes:'便签',sound:'声音',music:'音乐',call:'通话',devices:'啵啵贝',requests:'请求记录',storage:'存储',backup:'备份',restore:'恢复',more:'更多设置',work:'独立工作窗',diagnostics:'服务与诊断',licenses:'来源与许可',usage:'安心刻度'};
const subsections={memory:['aux','connections'],prompt:['wake'],requests:['categories'],more:['backup','service','licenses','install','notifications','memory'],sound:['voice','music','call','settings'],wake:['controls','concerns','log','organize'],body:['controls'],'night-ferry':['cover','settings'],'co-reading':['settings'],engawa:['settings'],theater:['settings'],illustration:['settings'],notes:['settings']};
const subTitles={'more:backup':'备份与恢复','more:service':'服务与诊断','more:licenses':'来源与许可','more:install':'安装与设备','more:notifications':'回复通知','more:memory':'Serein 记忆维护','sound:voice':'声音与朗读'};
export function routeDetails(id){const [raw,subsection,...rest]=String(id).split(':'),base=raw==='fluctuation'?'body':raw;if(rest.length||subsection&&!subsections[base]?.includes(subsection))throw Error('未登记的页面分类');return {base,subsection,title:subTitles[id]??titles[base]??id,fullscreen:base==='night-ferry'&&subsection!=='settings'};}
export async function getVisualPage(id) {
  id=routeDetails(id).base;
  if(shellPages.includes(id))return (await import(`./pages/${id}/page.mjs`)).mountPage;
  if(features.includes(id))return (await import(`./features/${id}/page.mjs`)).mountPage;
  throw Error('未登记页面 '+id);
}
