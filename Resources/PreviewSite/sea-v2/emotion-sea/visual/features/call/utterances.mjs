// Split mono PCM on the original phone settings. Keep a short lead-in for
// the first syllable and ignore clicks that never reach the speech minimum.
export function utterances({sampleRate,threshold,pause,maxSeconds,onAudio,onSpeech=()=>{}}){
 let lead=[],leadSamples=0,parts=[],size=0,voiced=0,quiet=0,started=false;
 const minimum=sampleRate*.18;
 // Stay under the existing 16 MiB WAV limit even on high-rate input devices.
 const limit=Math.min(sampleRate*maxSeconds,(16*1024*1024-44)/2-2048);
 function reset(){lead=[];leadSamples=0;parts=[];size=voiced=quiet=0;started=false;}
 return {reset,push(frame){
  let energy=0;for(const sample of frame)energy+=sample*sample;
  const loud=Math.sqrt(energy/frame.length)>=threshold;
  if(!size&&!loud){
   lead.push(frame);leadSamples+=frame.length;
   while(leadSamples>sampleRate*.3&&lead.length>1)leadSamples-=lead.shift().length;
   return;
  }
  if(!size){parts=lead;size=leadSamples;lead=[];leadSamples=0;}
  parts.push(frame);size+=frame.length;
  if(loud){voiced+=frame.length;quiet=0;}else quiet+=frame.length;
  if(!started&&voiced>=minimum){started=true;onSpeech();}
  if(quiet<sampleRate*pause/1000&&size<limit)return;
  const audio=started?wav(parts,size,sampleRate):null;
  reset();if(audio)onAudio(audio);
 }};
}

function wav(parts,size,rate){
 const bytes=new ArrayBuffer(44+size*2),v=new DataView(bytes);
 const tag=(at,value)=>[...value].forEach((c,i)=>v.setUint8(at+i,c.charCodeAt(0)));
 tag(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');
 v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
 v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
 tag(36,'data');v.setUint32(40,size*2,true);
 let offset=44;for(const part of parts)for(const x of part){v.setInt16(offset,Math.max(-32768,Math.min(32767,Math.round(x*32768))),true);offset+=2;}
 return new Blob([bytes],{type:'audio/wav'});
}
