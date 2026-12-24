class SeaCallPCM extends AudioWorkletProcessor {
 buffer=new Float32Array(2048);
 offset=0;
 process(inputs){
  const frame=inputs[0]?.[0];
  if(frame)for(const sample of frame){
   this.buffer[this.offset++]=sample;
   if(this.offset===this.buffer.length){
    this.port.postMessage(this.buffer,[this.buffer.buffer]);
    this.buffer=new Float32Array(2048);this.offset=0;
   }
  }
  return true;
 }
}
registerProcessor('sea-call-pcm',SeaCallPCM);
