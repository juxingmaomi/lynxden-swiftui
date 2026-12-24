import {createMediaSession} from '../sound/media-session.mjs';
import {featureAudio} from '../sound/feature-audio.mjs';
import {musicTitle,parseLyrics,musicRequests} from './track.mjs';

export async function playMusicTrack(features,player,track,path){
 const own=player.lyricsSequence=(player.lyricsSequence??0)+1;
 player.originalLyrics=[];player.translatedLyrics=[];player.lyricMode='original';player.lyricsStatus='loading';
 const work=player.play(path+'?'+new URLSearchParams({id:track.id,source:track.source}),track);
 if(features.musicLyrics)void features.musicLyrics(track).then(result=>{
  if(own!==player.lyricsSequence)return;player.originalLyrics=parseLyrics(result.lyric);player.translatedLyrics=parseLyrics(result.tlyric);player.lyricMode=player.originalLyrics.length?'original':'translated';player.lyricsStatus='ready';player.changed('lyrics');
 },()=>{if(own===player.lyricsSequence){player.lyricsStatus='failed';player.changed('lyrics');}});
 return work;
}

export function createChatMusic({state,features,notify,thinkingTags=()=>[]}){
 const session=createMediaSession({state,features},'music','musicId',()=>{}),audio=featureAudio(state,'music.audio',reason=>{if(reason==='error'||audio.player.status==='failed')notify(audio.player.error);});
 let disposed=false,sequence=0,initialized=false;const seen=new Set(),speakers=new Set(),events=new AbortController();
 const volumes=()=>{const settings=session.state.draft??session.snapshot().value?.settings;if(settings){audio.player.setVolume(settings.volume);audio.player.setDuck(speakers.size?settings.speakingVolume:1);}};
 document.addEventListener('sea-speech-state',e=>{if(e.detail.playing)speakers.add(e.detail.id);else speakers.delete(e.detail.id);volumes();},{signal:events.signal});
 async function open(song){
  const player=audio.player;if(player.song===song&&player.audio&&player.status!=='failed'){if(player.status==='playing')player.pause();else await player.play(player.audio.src,player.item);return;}
  const own=++sequence;player.pause();await session.load();if(disposed||own!==sequence)return;
  const s=session.snapshot(),info=musicTitle(song),source=s.value?.settings.source,form=session.state.form;form.query=[info.title,info.artist].filter(Boolean).join(' ');form.source=source;
  if(!session.can('music-search')){notify(session.message()||'点歌搜索当前不可用。');return;}
  const result=await session.submit('music-search',{query:form.query,source});if(disposed||own!==sequence)return;
  if(result.outcome!=='confirmed'){notify(session.message());return;}
  const tracks=session.snapshot().value?.search?.results??[],normalize=value=>value.toLocaleLowerCase().replace(/[\s\p{P}\p{S}]/gu,''),score=t=>(normalize(t.name)===normalize(info.title)?4:0)+(info.artist&&normalize(t.artist).includes(normalize(info.artist))?2:0),track=[...tracks].sort((a,b)=>score(b)-score(a))[0];
  if(!track){notify('没有找到这首歌，可以在音乐面板换个来源。');return;}
  form.trackId=track.id;form.trackSource=track.source;player.song=song;volumes();await playMusicTrack(features,player,track,s.value.streamPath);
 }
 function readHead({snapshot,outreach=[]}){
  const rows=snapshot.turns.flatMap(turn=>{const c=turn.candidates.find(c=>c.id===turn.selectedCandidateId),r=c?.replyVersions.find(r=>r.id===c.selectedReplyVersionId);return r&&turn.status==='completed'?[{id:r.id,text:r.text??r.parts?.filter(p=>p.kind==='text'||p.kind==='music').map(p=>p.kind==='music'?'<music>'+p.text+'</music>':p.text).join('')}]:[];}).concat(outreach.filter(e=>e.action==='message').map(e=>({id:e.id,text:e.text})));
  const added=rows.filter(row=>!seen.has(row.id));rows.forEach(row=>seen.add(row.id));if(!initialized){initialized=true;return;}
  const songs=added.flatMap(row=>musicRequests(row.text,thinkingTags()));if(!songs.length)return;
  void (async()=>{await session.load();if(!disposed&&session.snapshot().value?.settings.autoPlay===true)await open(songs.at(-1));})();
 }
 if(features.read)void session.load();
 return {open,readHead,dispose(){disposed=true;sequence++;events.abort();audio.dispose();session.dispose();}};
}
