export const tabs=[['music','音乐'],['voice','小克声音'],['call','电话'],['process','声音处理'],['assets','素材'],['favorites','收藏'],['history','记录']];
export function soundModel(){return{dirty:false,enabled:false,profile:'new',name:'',voice:'',model:'eleven_v4',stability:.5,similarity:.75,tags:'',autoRead:false,range:'voice',volume:.8,values:{},rules:[],assets:[],jobs:[],job:null,days:30};}
export const processGroups=[
 ['念之前',[['把英文动作标记转为表达标签','actions','check'],['合并重复气息标签，限制标签密度','merge','check'],['连接过短的句头','join','check'],['每段字数','chars','number',160],['单条语音最多字数','maxChars','number',500]]],
 ['检查声音',[['听写复核漏字、重复','review','check'],['有时间戳证据时剪去重复开头','trim','check'],['检查明显偏高的音段','pitch','check'],['降低偏高音段的音量','reducePitch','check'],['质量不合适时最多重做几次','retries','number',0],['参考音高 Hz','referencePitch','number',120],['音高阈值倍数','pitchRatio','number',2]]],
 ['细节检查',[['检查突出的气声','breath','check'],['平衡每一小段话的响度','balance','check']]],
 ['念回来',[['用前段请求衔接语气','connect','check'],['衔接段落音量','connectVolume','check'],['播放语速处理','speed','number',1],['目标响度 dB','loudness','number',-18],['开头渐入 ms','fadeIn','number',25],['结尾淡出 ms','fadeOut','number',80],['句尾留白 ms','tail','number',150]]],
 ['素材与混音',[['减轻、渐入并贴近孤立气息','gentle','check'],['在较长停顿里补充气息','fillBreath','check'],['每段最多补充几口','breaths','number',2],['气息音量','breathVolume','number',.4],['氛围音量','ambientVolume','number',.3]]],
 ['声音盒',[['使用亲盒和气息盒','boxes','check'],['同一素材略微变化','variation','check'],['按场景补充音效','scene','check'],['场景持续分钟数','minutes','number',15]]]
];
