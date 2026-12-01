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
 reset(){this.open=0;this.round=0;this.wide=0;this.level=.07;this.quiet=0;this.velocity=0;this.frication=0}
 advance(dt,features,{playing=true,strength=1}={}){
  dt=clamp(dt,0,.05);const f=features||{rms:0,round:0,wide:0,frication:0};
  if(!playing){this.open=0;this.velocity=0;return {open:0,round:this.round,wide:this.wide,frication:0,jaw:0}}
  this.level+=(Math.max(.035,f.rms)-this.level)*(1-Math.exp(-dt*(f.rms>this.level?3:.22)));
  this.quiet=f.rms<.006?this.quiet+dt:0;
  const voiced=clamp((f.rms-.005)/(Math.max(.055,this.level*1.6))),target=this.quiet>.045?0:Math.min(.78,Math.pow(voiced,.65)*.72*(1-.55*f.frication))*clamp(strength,.35,1.3);
  // Exact critically damped spring prevents overshoot and frame-rate dependence.
  const omega=target>this.open?28:23,e=Math.exp(-omega*dt),delta=this.open-target,temp=(this.velocity+omega*delta)*dt;
  this.open=clamp(target+(delta+temp)*e,0,.9);this.velocity=(this.velocity-omega*temp)*e;
  this.round+=(f.round-this.round)*(1-Math.exp(-dt*7));this.wide+=(f.wide-this.wide)*(1-Math.exp(-dt*7));
  this.frication+=(f.frication-this.frication)*(1-Math.exp(-dt*11));
  return {open:this.open,round:this.round,wide:this.wide,frication:this.frication,jaw:this.open*.14};
 }
}
// Continuous, sparse articulation mix. Clearer shape selection avoids averaging
// multiple mouth interiors into a soft, almost-closed mouth at conversational levels.
const ease=(lo,hi,x)=>{const t=clamp((x-lo)/(hi-lo));return t*t*(3-2*t)};
export function mouthWeights(speech,expressions=[1,0,0,0]){
 const open=clamp(speech.open),activation=ease(.012,.38,open);
 const round=clamp(speech.round)*.82,wide=clamp(speech.wide+expressions[1]*.12)*.78;
 // High-frequency energy supplies occasional restrained lip-to-teeth articulation;
 // it cannot identify F/V versus other fricatives and is deliberately capped.
 const fv=ease(.25,.8,clamp(speech.frication))*.38;
 const shapes=[Math.max(.12,1-round-wide-fv),round,wide,fv].map(v=>Math.pow(v,1.65));
 const total=shapes.reduce((a,b)=>a+b,0),[basic,r,w,f]=shapes.map(v=>v/total),full=ease(.12,.55,open);
 const values=[(1-activation)*expressions[0],activation*basic*(1-full),activation*basic*full,activation*r,activation*w,(1-activation)*expressions[1],(1-activation)*expressions[2],(1-activation)*expressions[3],activation*f];
 const sum=values.reduce((a,b)=>a+b,0);return values.map(x=>Math.max(0,x)/Math.max(sum,1e-9));
}
// Rate-limit the final pose mixture, not only jaw openness: nonlinear mouth
// selection can otherwise turn a small audio change into a large visual jump.
export class SpeechArticulation{
 constructor(){this.reset()}
 reset(){this.weights=[1,0,0,0,0,0,0,0,0]}
 advance(dt,speech,expressions,{playing=true}={}){
  const desired=mouthWeights(playing?speech:{...speech,open:0},expressions);
  if(!playing){this.weights=desired;return [...desired]}
  dt=clamp(dt,0,.05);const largest=Math.max(...desired.map((v,i)=>Math.abs(v-this.weights[i])));
  const gain=Math.min(1-Math.exp(-dt*24),dt*5/Math.max(largest,1e-9));
  this.weights=this.weights.map((v,i)=>v+(desired[i]-v)*gain);return [...this.weights];
 }
}
