import {utterances} from './utterances.mjs';

export function canCaptureCall(){return isSecureContext&&!!globalThis.AudioContext&&!!globalThis.AudioWorkletNode&&!!navigator.mediaDevices?.getUserMedia;}

export async function captureCall({settings,signal,onAudio,onSpeech,onEnded}){
 signal.throwIfAborted();
 const context=new AudioContext();
 let stream,source,node;
 const close=()=>{
  if(node){node.port.onmessage=null;node.port.close();node.disconnect();}
  source?.disconnect();stream?.getTracks().forEach(track=>track.stop());
  if(context.state!=='closed')void context.close().catch(()=>{});
 };
 signal.addEventListener('abort',close,{once:true});
 try{
  // Resume inside the click gesture, before waiting for media permission.
  const resuming=context.resume();void resuming.catch(()=>{});
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
  signal.throwIfAborted();await resuming;
  await context.audioWorklet.addModule(new URL('./pcm-worklet.mjs',import.meta.url));
  signal.throwIfAborted();
  const splitter=utterances({...settings,sampleRate:context.sampleRate,onAudio,onSpeech});
  node=new AudioWorkletNode(context,'sea-call-pcm');
  node.port.onmessage=({data})=>{if(!signal.aborted)splitter.push(data);};
  source=context.createMediaStreamSource(stream);source.connect(node);
  // The processor writes no audio to its output; the destination pulls PCM.
  node.connect(context.destination);
  stream.getAudioTracks().forEach(track=>track.addEventListener('ended',onEnded,{once:true,signal}));
 }catch(error){signal.removeEventListener('abort',close);close();throw error;}
}
