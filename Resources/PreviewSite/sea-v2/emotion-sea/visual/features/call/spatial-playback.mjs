const points={left:[-.65,0,-.1],right:[.65,0,-.1],behind:[0,0,.8],front:[0,0,-1],near:[-.25,0,-.1],far:[0,0,-2.5]};

export function spatialPath(from,to){
 let target=points[to]||points.front;
 if(from&&(to==='near'||to==='far')){
  const scale=(to==='near'?.27:2.5)/(Math.hypot(...from)||1);target=from.map(value=>value*scale);
 }
 return from&&from[0]*target[0]<0?[[0,0,.8],target]:[target];
}

export class SpatialPlayback{
 constructor(audio){this.audio=audio;this.position=null;this.label=null;this.enabled=false;this.context=null;}
 resumeFromGesture(){return this.context?this.context.resume():Promise.resolve();}
 async enable(enabled){
  if(!enabled)return this.disable();
  if(this.enabled&&this.context){await this.context.resume();return;}
  this.enabled=true;
  if(!this.context){
   this.context=new AudioContext();this.source=this.context.createMediaElementSource(this.audio);this.panner=this.context.createPanner();
   this.panner.panningModel='HRTF';this.panner.distanceModel='inverse';this.panner.refDistance=.8;this.panner.maxDistance=10;this.panner.rolloffFactor=.65;this.panner.connect(this.context.destination);
  }
  this.source.disconnect();this.source.connect(this.panner);await this.context.resume();this.move(this.label||'left',true);
 }
 async disable(){
  this.enabled=false;
  if(this.context){this.source.disconnect();this.source.connect(this.context.destination);await this.context.resume();}
 }
 async suspend(){this.enabled=false;if(this.context){this.source.disconnect();this.source.connect(this.context.destination);await this.context.suspend();}}
 move(label,immediate=false){
  if(!points[label]||!this.enabled||!this.panner)return;
  if(label===this.label&&!immediate)return;
  const at=this.context.currentTime,path=spatialPath(this.position,label);this.label=label;
  for(const [name,index] of [['positionX',0],['positionY',1],['positionZ',2]]){
   const parameter=this.panner[name];parameter.cancelScheduledValues(at);parameter.setValueAtTime(parameter.value,at);
   path.forEach((point,i)=>parameter.linearRampToValueAtTime(point[index],at+(immediate?.01:.8)*(i+1)));
  }
  this.position=path.at(-1);
 }
 async close(){await this.context?.close();this.context=null;this.source=null;this.panner=null;this.enabled=false;this.position=null;this.label=null;}
}
