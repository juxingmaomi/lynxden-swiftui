import {el,button} from '../shared/dom.mjs';

export function createReplyNavigation(choices,selectedId,{onSelect,disabled=()=>false}={}){
 const index=choices.findIndex(choice=>choice.id===selectedId);
 let working=false;
 const root=el('div',{class:'reply-navigation',role:'group','aria-label':'切换小克的回复'});
 const previous=button('‹',()=>choose(index<0?choices.length-1:index-1),{'aria-label':'上一条回复'}),next=button('›',()=>choose(index<0?0:index+1),{'aria-label':'下一条回复'});
 function sync(){previous.disabled=working||disabled()||!choices.length||index===0;next.disabled=working||disabled()||!choices.length||index===choices.length-1;}
 async function choose(target){if(working||disabled()||!choices[target])return;working=true;sync();try{await onSelect(choices[target].id);}finally{working=false;sync();}}
 root.append(previous,el('span',{'aria-live':'polite'},`${index<0?'—':index+1} / ${choices.length}`),next);sync();return {node:root,sync};
}
