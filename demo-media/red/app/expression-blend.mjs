// Adapted from the existing v8 ExpressionComposer. Reuse its loaded drawings,
// masks and patch output; extend expression changes with weighted crossfades.
import {ExpressionComposer,keyWeights,clamp} from '/projects/red-motion-20261015-v8/expression-composer.mjs';
import {SpeechRenderer} from './speech-renderer.mjs';
import {mouthWeights} from './speech-motion.mjs';
import {mouthWeights as previousWeights} from './speech-motion-v1.mjs';
export class BlendedExpressionComposer extends ExpressionComposer {
 static async load(renderer,manifest,base,resources={}){const composer=await ExpressionComposer.load(renderer,manifest,base);Object.setPrototypeOf(composer,this.prototype);[composer.speechRenderer,composer.previousSpeechRenderer]=await Promise.all([SpeechRenderer.load(resources.speech),SpeechRenderer.load(resources.previousSpeech||'/app/speech-art/manifest.json')]);return composer}
 compose(pose,{expression='neutral',weights,mouth=0,leftEye=0,rightEye=0,speech=null}={}){
  const names=['neutral','smile','concern','surprise'];
  weights??=names.map(n=>Number(n===expression));
  const values=[mouth,leftEye,rightEye].map((v,i)=>i===0&&speech?clamp(v):Math.round(clamp(v)*24)/24);
  const previous=speech?.revision==='previous',sr=previous?this.previousSpeechRenderer:this.speechRenderer,mw=speech?(previous?previousWeights(speech,weights):(speech.articulation??mouthWeights(speech,weights))):null;
  const w=weights.map(v=>Math.round(clamp(v)*60)/60),key=JSON.stringify([w,...values,mw]);
  if(this.cache[pose]===key)return this.output[pose];this.cache[pose]=key;
  const c=this.output[pose],ctx=c.getContext('2d'),p=this.parts[pose];
  ctx.clearRect(0,0,540,580);ctx.drawImage(this.renderer.images[pose],200,0,540,580,0,0,540,580);
  this.expressionLayer??=Object.assign(document.createElement('canvas'),{width:540,height:580});
  const layer=this.expressionLayer.getContext('2d');layer.clearRect(0,0,540,580);layer.globalCompositeOperation='lighter';
  for(let i=1;i<names.length;i++){layer.globalAlpha=w[i];for(const patch of p[names[i]])layer.drawImage(patch,0,0)}
  layer.globalAlpha=1;ctx.drawImage(this.expressionLayer,0,0);
  const blend=(half,full,v)=>{const [,h,f]=keyWeights(v);if(!h&&!f)return;this.blendCanvas??=Object.assign(document.createElement('canvas'),{width:540,height:580});const b=this.blendCanvas.getContext('2d');b.clearRect(0,0,540,580);b.globalCompositeOperation='source-over';b.globalAlpha=h;b.drawImage(half,0,0);b.globalCompositeOperation='lighter';b.globalAlpha=f;b.drawImage(full,0,0);b.globalAlpha=1;b.globalCompositeOperation='source-over';ctx.drawImage(this.blendCanvas,0,0)};
  if(speech){const info=sr.manifest.poses.find(p=>p.name===pose);ctx.drawImage(sr.render(pose,mw),info.crop[0]-200,info.crop[1])}else blend(p['talk-half'][0],p.talk[0],values[0]);for(let i=0;i<2;i++)blend(p['blink-half'][i],p.blink[i],values[i+1]);
  this.renderer.updatePosePatch(pose,c);return c;
 }
}
