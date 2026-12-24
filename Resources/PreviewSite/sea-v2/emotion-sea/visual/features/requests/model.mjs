export const records=[
  {id:'sample-request-3',time:'12/17 14:37',mode:'订阅',model:'默认模型',lead:'再看看聊天排版。',failed:false,blocks:[['工具名单','memory_search · 合成工具定义'],['CC 加的两句','合成宿主说明，不是实际提示词。'],['提示词条目','合成条目 · 保留来源与层级'],['历史记录','先从手机界面开始吧。'],['这一轮我说的','再看看聊天排版。']]},
  {id:'sample-request-2',time:'12/17 08:15',mode:'API',model:'合成模型',lead:'先从手机界面开始吧。',failed:true,blocks:[['失败原因','合成读取失败，没有请求真实服务。'],['这一轮我说的','先从手机界面开始吧。']]},
  {id:'sample-request-1',time:'12/17 08:13',mode:'订阅',model:'默认模型',lead:'再放一段长一点的内容。',failed:false,blocks:[['工具名单','memory_search · 合成'],['这一轮我说的','再放一段长一点的内容。']]},
  {id:'summary-demo',category:'summary',time:'12/17 14:38',mode:'摘要',model:'合成总结模型',lead:'整理午后安排',blocks:[['输入范围','合成消息 1–4'],['摘要结果','看书、浇花和散步。']]},
  {id:'image-demo',category:'image',time:'12/17 14:39',mode:'转录',model:'合成图像模型',lead:'海边书签',blocks:[['图片说明','合成书签示例，未读取照片。'],['转录结果','海边的下午']]},
];
export const categories=[['sent','发给小克'],['summary','发给总结模型'],['recall','记忆召回请求'],['image','图片转录请求'],['diagnostics','故障记录']];
