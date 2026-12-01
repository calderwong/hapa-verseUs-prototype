import {compileMouthTimeline,sampleMouthTimeline} from '../core/mouth-timeline.mjs';
import {loadAudioSource} from './audio-readiness.mjs';
import {compileScore,sampleScore} from '../core/performance-score.mjs';
import {gestureAt,validatePlan} from '../core/drive-contract.mjs';
export class RedPlayer extends EventTarget{
 constructor(canvas,{packageURL='/v1/avatar-package',audioURL=x=>x}={}){super();Object.assign(this,{canvas,packageURL,audioURL});this.audio=new Audio();this.disposed=false;this.epoch=0;this.mouth=0;this.turn=0;this.last=performance.now();this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;this.audio.onended=()=>this.emit('ended');this.audio.onerror=()=>this.emit('failed');this.expressionWeights=[1,0,0,0];}
 emit(status){if(this.disposed)return;this.dispatchEvent(new CustomEvent('playback',{detail:{status,audioTime:this.audio.currentTime,duration:Number.isFinite(this.audio.duration)?this.audio.duration:null,id:this.job?.id}}))}
 setActivity(value){this.activity=value}
 async load(){
  try{
   const response=await fetch(this.packageURL);if(!response.ok)throw Error('Current Red package unavailable');
   const [contract,{ReferenceMorph},{BlendedExpressionComposer},{GestureMotion},idle,speech]=await Promise.all([
    import('/skill/package.mjs'),import('/tools/preview/reference-morph-v8.mjs'),import('/app/expression-blend.mjs'),import('/app/gesture-motion.mjs'),import('/app/idle-motion.mjs'),import('/app/speech-motion.mjs')]);
   this.package=contract.validatePackage(await response.json());this.assertSupported=plan=>contract.assertPlanSupported(this.package,plan);
   if(this.package.renderer!=='red-pose-art-speech-v2-idle-v2')throw Error('Unsupported Red renderer');
   const resources=contract.resolveResources(this.package,new URL('/',location.href));
   const make=()=>Object.assign(document.createElement('canvas'),{width:this.package.canvas[0],height:this.package.canvas[1]});
   [this.canvas.width,this.canvas.height]=this.package.canvas;this.faceCanvas=make();this.bodyCanvas=make();
   this.face=await ReferenceMorph.load(this.faceCanvas,resources.face);if(this.disposed)return this.releaseRenderer();
   const manifest=await fetch(resources.face+'expression-manifest.json');if(!manifest.ok)throw Error('Expression map unavailable');
   this.composer=await BlendedExpressionComposer.load(this.face,await manifest.json(),resources.face,resources);if(this.disposed)return this.releaseRenderer();
   this.body=await GestureMotion.load(this.bodyCanvas,resources.body);if(this.disposed)return this.releaseRenderer();
   this.idleRenderer=new idle.IdleRenderer(this.canvas);this.idleClock=new idle.IdleClock();this.naturalBlink=idle.naturalBlink;
   this.speechMotion=new speech.SpeechMotion();this.articulation=new speech.SpeechArticulation();this.speechFeatures=speech.speechFeatures;
   this.canvas.dataset.packageRevision=this.package.revision;this.canvas.dataset.renderer=this.package.renderer;this.last=performance.now();this.frame(this.last);
  }catch(error){this.releaseRenderer();throw error}
 }
 releaseRenderer(){for(const name of ['speechRenderer','previousSpeechRenderer']){this.composer?.[name]?.destroy();if(this.composer)this.composer[name]=null}for(const name of ['face','body','idleRenderer']){this[name]?.destroy();this[name]=null}}
 async unlock(){this.context??=new AudioContext();if(!this.analyser){const source=this.context.createMediaElementSource(this.audio);this.analyser=this.context.createAnalyser();this.analyser.fftSize=2048;this.analyser.smoothingTimeConstant=.35;this.samples=new Float32Array(2048);this.spectrum=new Float32Array(this.analyser.frequencyBinCount);source.connect(this.analyser);this.analyser.connect(this.context.destination)}await this.context.resume();if(this.context.state!=='running')throw Error('Press Replay to enable sound')}
 async play(job,{paused=false}={}){this.stop();if(this.disposed||!job?.audio)return;validatePlan(job.plan);if(!this.assertSupported)throw Error('Avatar is not ready');this.assertSupported(job.plan);const score=job.score?compileScore(job.score,{expectedPlan:job.plan}):null;this.mouthTimeline=job.mouthTimeline?compileMouthTimeline(job.mouthTimeline,{text:job.plan.text,audio:score?.audio}):null;if(this.mouthTimeline&&!score)throw Error("Mouth cues require an exact-audio score");this.score=score;const epoch=this.epoch;this.job=job;try{if(score){
 this.audioRequest=new AbortController();let bytes;
 if(job.audioBytes instanceof Uint8Array){if(job.audioBytes.byteLength<44||job.audioBytes.byteLength>4000000)throw Error('Performance audio exceeds limit');bytes=job.audioBytes}
 else{const response=await fetch(this.audioURL(job.audio),{signal:this.audioRequest.signal});if(!response.ok)throw Error('Performance audio unavailable');const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>4000000)throw Error('Performance audio exceeds limit');chunks.push(chunk)}bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}}

 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');if(digest!==score.audio.sha256)throw Error('Performance score does not match this audio');if(this.disposed||epoch!==this.epoch)return;this.audioBlob=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));const duration=await loadAudioSource(this.audio,this.audioBlob,this.audioRequest.signal);if(Math.abs(duration-score.audio.duration)>.025)throw Error('Performance score duration does not match audio');
 }else this.audio.src=this.audioURL(job.audio);if(paused){if(!score)throw Error("Frame inspection requires a bound performance score");if(this.disposed||epoch!==this.epoch)return;this.emit("paused");return}await this.unlock();if(this.disposed||epoch!==this.epoch)return;await this.audio.play();if(this.disposed||epoch!==this.epoch){this.audio.pause();return}this.emit('started')}catch(error){if(epoch===this.epoch){this.emit('failed');this.stop()}throw error}}
 pause(){if(!this.audio.paused){this.audio.pause();this.emit('paused')}}
 async resume(){if(!this.job||this.disposed)return;const epoch=this.epoch;await this.unlock();if(epoch!==this.epoch)return;await this.audio.play();if(epoch!==this.epoch){this.audio.pause();return}this.emit('started')}
 seek(seconds){if(!Number.isFinite(seconds)||seconds<0||!Number.isFinite(this.audio.duration)||seconds>this.audio.duration)throw Error('Seek outside audio');this.audio.currentTime=seconds;this.speechMotion?.reset();this.articulation?.reset()}

 stop(){this.epoch++;this.audioRequest?.abort();this.audioRequest=null;if(this.audioBlob){URL.revokeObjectURL(this.audioBlob);this.audioBlob=null}this.score=null;this.mouthTimeline=null;if(this.job&&!this.audio.paused&&!this.audio.ended)this.emit('cancelled');this.audio.pause();this.audio.currentTime=0;this.job=null;this.mouth=0;this.turn=0;this.speechMotion?.reset();this.articulation?.reset();this.expressionWeights=[1,0,0,0];}
 frame(now){
  if(this.disposed)return;const dt=Math.min(.1,Math.max(0,(now-this.last)/1000));this.last=now;
  const playing=!!this.job&&!this.audio.paused&&!this.audio.ended&&this.context?.state==='running',p=this.job&&!this.audio.ended?this.job.plan:null,time=this.audio.currentTime,duration=Number.isFinite(this.audio.duration)?this.audio.duration:1;
  if(playing){this.analyser.getFloatTimeDomainData(this.samples);this.analyser.getFloatFrequencyData(this.spectrum)}
  const features=playing?this.speechFeatures(this.samples,this.spectrum,this.context.sampleRate,this.analyser.fftSize):null;
  let speech=this.speechMotion.advance(dt,features,{playing});this.mouth=speech.open;
  const scored=p&&this.score?sampleScore(this.score,time,{reduced:this.reduced}):null;
  if(scored)this.turn=scored.turn;else if(playing||!p)this.turn+=((p&&!this.reduced?p.turn:0)-this.turn)*(1-Math.exp(-dt*3));
  const frozen=!!p&&!playing||document.hidden;
  const idle=this.idleClock.advance(dt,{activity:playing?1:['thinking','preparing-speech','preparing-playback'].includes(this.activity)?.45:0,frozen,reduced:this.reduced});
  const blink=frozen||this.reduced?0:this.naturalBlink(this.idleClock.time);let left=blink,right=blink;
  if(!scored&&p?.wink!=='none'&&p&&time>.8&&time<1.24){const w=Math.sin((time-.8)/.44*Math.PI);if(p.wink==='left')left=Math.max(left,w);else right=Math.max(right,w)}
  if(scored){left=Math.max(left,scored.wink.left);right=Math.max(right,scored.wink.right)}
  if(frozen||this.reduced)left=right=0;
  const expression=scored?.expression||p?.expression||'neutral',target=scored?.weights||['neutral','smile','concern','surprise'].map(x=>Number(x===expression));
  this.expressionWeights=scored||frozen?target:this.expressionWeights.map((x,i)=>x+(target[i]-x)*(1-Math.exp(-dt*9)));
  const timed=p&&this.mouthTimeline?sampleMouthTimeline(this.mouthTimeline,time,this.expressionWeights):null;
  const articulation=timed?.articulation||this.articulation.advance(dt,speech,this.expressionWeights,{playing});if(timed){speech={...speech,...timed};this.mouth=timed.open}
  this.composer.update({expression,weights:this.expressionWeights,mouth:this.mouth,leftEye:left,rightEye:right,speech:{...speech,articulation}});
  const displayTurn=Math.max(-1,Math.min(1,this.turn+idle.turn));this.face.render(displayTurn,{full:true,jaw:speech.jaw});
  const g=scored?scored.gesture:p&&!this.reduced?gestureAt(p.gesture,time,duration):{a:'ready',b:'ready',t:0};
  this.body.render(g.a,g.b,g.t,this.faceCanvas);this.idleRenderer.render(this.bodyCanvas,idle);
  this.canvas.dataset.state=JSON.stringify({playing,mouth:this.mouth,turn:this.turn,displayTurn,gesture:scored?.gestureName||p?.gesture||'rest',audioTime:time,scoreVersion:this.score?.version||null,cueIds:scored?.cueIds||[],expressionWeights:this.expressionWeights,gesturePose:g,speech,articulation,idle:{...idle,paused:frozen},packageRevision:this.package.revision,renderer:this.package.renderer,glError:this.face.gl.getError()||this.body.gl.getError()||this.idleRenderer.gl.getError()||this.composer.speechRenderer.gl.getError()||this.composer.previousSpeechRenderer.gl.getError()});
  this.raf=requestAnimationFrame(n=>this.frame(n));
 }
 dispose(){this.stop();this.disposed=true;cancelAnimationFrame(this.raf);this.releaseRenderer();this.audio.removeAttribute('src');this.audio.load();this.context?.close();}
}
