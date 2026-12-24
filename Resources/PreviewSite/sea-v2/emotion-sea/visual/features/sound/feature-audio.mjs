// Audio is a browser resource. Starting a player never writes a server receipt.
export function featureAudio(state,key,changed){
 let player=state.get(key);
 if(!player){
  const listeners=new Set();player={audio:null,item:null,status:'idle',position:0,duration:0,error:'',order:'sequence',volume:1,duck:1,listeners};state.set(key,player);
  const emit=reason=>listeners.forEach(fn=>fn(reason));player.changed=emit;player.setVolume=value=>{if(Number.isFinite(value)){player.volume=Math.max(0,Math.min(1,value));if(player.audio)player.audio.volume=player.volume*player.duck;}};
  player.setDuck=value=>{if(Number.isFinite(value)){player.duck=Math.max(0,Math.min(1,value));if(player.audio)player.audio.volume=player.volume*player.duck;}};
  player.play=async(url,item)=>{
   const source=new URL(url,location.href);if(source.origin!==location.origin||!source.pathname.startsWith('/api/sound/'))throw Error('音频地址不可用。');
   if(!player.audio){player.audio=new Audio();for(const name of ['playing','pause','timeupdate','durationchange','ended','error'])player.audio.addEventListener(name,()=>{
    player.position=player.audio.currentTime;player.duration=Number.isFinite(player.audio.duration)?player.audio.duration:0;
    if(name==='playing')player.status='playing';if(key!=='music.audio'&&['playing','pause','ended','error'].includes(name))document.dispatchEvent(new CustomEvent('sea-speech-state',{detail:{id:key,playing:name==='playing'}}));if(name==='pause')player.status='paused';if(name==='ended'){player.status='ended';player.onEnded?.();}if(name==='error'){player.status='failed';player.error='音频读取或播放失败，请手动重试。';}emit(name);
   });}
   player.audio.volume=player.volume*player.duck;player.error='';player.item=item;player.status='loading';if(player.audio.src!==source.href)player.audio.src=source.href;emit();
   try{await player.audio.play();return true;}catch(error){player.status='failed';player.error='播放未开始，请手动重试。';emit();return false;}
  };
  player.pause=()=>player.audio?.pause();player.seek=position=>{if(player.audio&&Number.isFinite(position))player.audio.currentTime=Math.max(0,Math.min(player.duration,position));};
  player.stop=()=>{player.audio?.pause();player.audio?.removeAttribute('src');player.audio?.load();player.status='idle';player.item=null;player.position=0;emit();};
 }
 player.listeners.add(changed);return {player,dispose(){player.listeners.delete(changed);}};
}
