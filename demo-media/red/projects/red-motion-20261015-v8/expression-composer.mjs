// Pose-specific GPT Image drawings, blended only inside bounded facial regions.
export const STATES=['talk','talk-half','blink','blink-half','smile','concern','surprise'];
export const clamp=x=>Math.max(0,Math.min(1,Number.isFinite(x)?x:0));
export function keyWeights(v){v=clamp(v);return v<=.5?[1-2*v,2*v,0]:[0,2-2*v,2*v-1]}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
export class ExpressionComposer {
  static async load(renderer,manifest,base){
    const assets={};await Promise.all(Object.keys(manifest.poses).flatMap(pose=>STATES.map(async state=>{const i=new Image();i.src=base+`expressions/${pose}-${state}.png`;try{await i.decode()}catch{throw Error(`Missing or invalid ${pose} ${state} drawing`)};if(i.width!==1122||i.height!==1402)throw Error('Unexpected drawing dimensions');(assets[pose]??={})[state]=i})));
    return new ExpressionComposer(renderer,manifest,assets);
  }
  constructor(renderer,manifest,assets){this.renderer=renderer;this.manifest=manifest;this.assets=assets;this.output={};this.cache={};this.parts={};for(const pose of Object.keys(manifest.poses)){this.output[pose]=canvas(540,580);this.parts[pose]={};for(const state of STATES){const m=manifest.poses[pose];let regions=state.startsWith('talk')?[[...m.mouth,75,49]]:state.startsWith('blink')?m.eyes.map(([x,y])=>[x,y,48,24]):[...m.eyes.map(([x,y])=>[x,y-16,60,55]),[...m.mouth,78,53]];this.parts[pose][state]=regions.map(region=>this.patch(pose,state,region));}}}
  patch(pose,state,[x,y,rx,ry]){const c=canvas(540,580),ctx=c.getContext('2d');ctx.drawImage(this.assets[pose][state],200,0,540,580,0,0,540,580);ctx.globalCompositeOperation='destination-in';ctx.save();ctx.translate(x-200,y);ctx.scale(rx,ry);const g=ctx.createRadialGradient(0,0,.60,0,0,1);g.addColorStop(0,'#fff');g.addColorStop(1,'#fff0');ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();ctx.globalCompositeOperation='source-over';return c}
  compose(pose,{expression='neutral',mouth=0,leftEye=0,rightEye=0}={}){
    if(!['neutral','smile','concern','surprise'].includes(expression))throw Error('Unknown expression');
    const values=[mouth,leftEye,rightEye].map(v=>Math.round(clamp(v)*24)/24),key=JSON.stringify([expression,...values]);if(this.cache[pose]===key)return this.output[pose];this.cache[pose]=key;
    const c=this.output[pose],ctx=c.getContext('2d'),p=this.parts[pose];ctx.clearRect(0,0,540,580);ctx.drawImage(this.renderer.images[pose],200,0,540,580,0,0,540,580);
    if(expression!=='neutral')for(const part of p[expression])ctx.drawImage(part,0,0);
    const blend=(half,full,v)=>{const [,h,f]=keyWeights(v);if(!h&&!f)return;this.blendCanvas??=canvas(540,580);const b=this.blendCanvas.getContext('2d');b.clearRect(0,0,540,580);b.globalCompositeOperation='source-over';b.globalAlpha=h;b.drawImage(half,0,0);b.globalCompositeOperation='lighter';b.globalAlpha=f;b.drawImage(full,0,0);b.globalAlpha=1;b.globalCompositeOperation='source-over';ctx.drawImage(this.blendCanvas,0,0)};
    blend(p['talk-half'][0],p.talk[0],values[0]);for(let i=0;i<2;i++)blend(p['blink-half'][i],p.blink[i],values[i+1]);this.renderer.updatePosePatch(pose,c);return c;
  }
  update(state){for(const pose of Object.keys(this.output))this.compose(pose,state)}
}
