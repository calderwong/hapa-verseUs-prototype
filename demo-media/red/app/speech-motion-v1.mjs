const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,Number.isFinite(x)?x:0));
// Audio-responsive articulation, not phoneme recognition. The clock and silence
// come from the audio element; spectral balance only diversifies vowel shapes.
export function speechFeatures(samples,spectrum,sampleRate,fftSize){
 let sq=0;for(const s of samples)sq+=s*s;const rms=Math.sqrt(sq/Math.max(1,samples.length));
 let low=0,mid=0,high=0;
 for(let i=1;i<spectrum.length;i++){const hz=i*sampleRate/fftSize,p=Math.pow(10,spectrum[i]/10);if(hz<180)continue;if(hz<800)low+=p;else if(hz<2600)mid+=p;else if(hz<6000)high+=p;}
 const sum=low+mid+high+1e-10;
 return {rms,round:clamp((low/sum-.40)*1.5),wide:clamp((mid/sum-.24)*1.5),frication:clamp(high/sum)};
}
export class SpeechMotion{
 constructor(){this.reset()}
 reset(){this.open=0;this.round=0;this.wide=0;this.level=.07;this.quiet=0;this.velocity=0}
 advance(dt,features,{playing=true,strength=1}={}){
  dt=clamp(dt,0,.05);const f=features||{rms:0,round:0,wide:0,frication:0};
  if(!playing){this.open=0;this.velocity=0;return {open:0,round:this.round,wide:this.wide,jaw:0}}
  this.level+=(Math.max(.035,f.rms)-this.level)*(1-Math.exp(-dt*(f.rms>this.level?3:.22)));
  this.quiet=f.rms<.006?this.quiet+dt:0;
  const voiced=clamp((f.rms-.005)/(Math.max(.055,this.level*1.6))),target=this.quiet>.045?0:Math.min(.78,Math.pow(voiced,.65)*.72*(1-.55*f.frication))*clamp(strength,.35,1.3);
  // Exact critically damped spring prevents overshoot and frame-rate dependence.
  const omega=target>this.open?28:23,e=Math.exp(-omega*dt),delta=this.open-target,temp=(this.velocity+omega*delta)*dt;
  this.open=clamp(target+(delta+temp)*e,0,.9);this.velocity=(this.velocity-omega*temp)*e;
  this.round+=(f.round-this.round)*(1-Math.exp(-dt*7));this.wide+=(f.wide-this.wide)*(1-Math.exp(-dt*7));
  return {open:this.open,round:this.round,wide:this.wide,jaw:this.open*.16};
 }
}
export function mouthWeights(speech,expressions=[1,0,0,0]){
 const open=clamp(speech.open),activation=clamp(open*1.9),round=clamp(speech.round)*.65,wide=clamp(speech.wide+expressions[1]*.22)*.62;
 const sum=Math.max(1,round+wide),r=round/sum,w=wide/sum,basic=Math.max(0,1-r-w),full=clamp((open-.34)/.50);
 const values=[(1-activation)*expressions[0],activation*basic*(1-full),activation*basic*full,activation*r,activation*w,(1-activation)*expressions[1],(1-activation)*expressions[2],(1-activation)*expressions[3]];
 const total=values.reduce((a,b)=>a+b,0);return values.map(x=>x/Math.max(total,1e-9));
}
