// Hapa-owned finishing layer: deform the assembled face, shirt and arm together.
// Reference direction: GPT Image inhale study; source textures remain unchanged.
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
export const PERIOD=5.8;
export function firstPassSample(time,gain=1){
 const cycle=((time%PERIOD)+PERIOD)%PERIOD/PERIOD;
 // Shorter inhale, longer release; both ends have zero velocity.
 const breath=cycle<.42?smooth(cycle/.42):1-smooth((cycle-.42)/.58);
 return {breath:breath*gain,sway:Math.sin(time*Math.PI*2/17.4)*gain,
  roll:Math.sin(time*Math.PI*2/23.2)*gain,turn:Math.sin(time*Math.PI*2/17.4)*.035*gain,
  phase:cycle<.42?'Breathing in':'Breathing out',gain};
}
const ease=t=>{t=clamp(t);return clamp(t*t*t*(t*(t*6-15)+10))};
const wrap=(t,p)=>((t%p)+p)%p;
export const BREATHS=[{seconds:5.4,depth:.82},{seconds:6.2,depth:1},{seconds:5.8,depth:.88},{seconds:6.6,depth:.94}];
export function naturalBlink(time){
 const t=wrap(time,36);
 for(const at of [2.7,7.1,11.6,12,18.9,24.3,29.4,34]){const p=t-at;if(p>=0&&p<.27)return p<.08?ease(p/.08):p<.12?1:1-ease((p-.12)/.15)}
 return 0;
}
function respiration(time){
 let t=wrap(time,24),b=BREATHS[0];
 for(const item of BREATHS){b=item;if(t<item.seconds)break;t-=item.seconds}
 const p=t/b.seconds;
 return {value:(p<.38?ease(p/.38):p<.9?1-ease((p-.38)/.52):0)*b.depth,
  phase:p<.38?'Breathing in':p<.9?'Breathing out':'Resting between breaths'};
}
// Deliberate posture changes with holds: movement is not a perpetual pendulum.
function heldPose(time,keys,period){const t=wrap(time,period);for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const a=keys[i-1],b=keys[i];return a[1]+(b[1]-a[1])*ease((t-a[0])/(b[0]-a[0]))}return keys.at(-1)[1]}
export function idleSample(time,gain=1,mix=1){
 const b=respiration(time),legacy=firstPassSample(time,gain);
 const posture=heldPose(time,[[0,0],[3,0],[7,.65],[11,.65],[16,-.4],[20,-.4],[24,0]],24)*gain;
 const attention=heldPose(time,[[0,0],[4,0],[7,.7],[10,.7],[14,0],[19,0],[23,-.55],[27,-.55],[31,0],[36,0]],36)*gain;
 return {breath:b.value*gain,shoulder:respiration(time-.18).value*gain,
  headBreath:respiration(time-.34).value*gain,posture,attention,
  sway:posture,roll:attention,turn:(.07*attention)*mix+legacy.turn*(1-mix),
  phase:mix>.5?b.phase:legacy.phase,gain,mix,legacy};
}
export class IdleClock{
 constructor(){this.time=0;this.gain=0;this.mix=1;this.sample=idleSample(0,0)}
 advance(dt,{enabled=true,strength=1,activity=0,frozen=false,reduced=false,style='natural'}={}){
  if(!Number.isFinite(dt)||dt<0)throw Error('Invalid idle elapsed time');
  if(reduced){this.gain=0;return this.sample=idleSample(this.time,0,this.mix)}
  if(frozen)return this.sample;
  // Never jump through a long hidden/background interval.
  dt=Math.min(dt,.1);this.time+=dt;
  const target=enabled?clamp(strength,0,1.5)*(1-.82*clamp(activity)):0;
  this.gain+=(target-this.gain)*(1-Math.exp(-dt/1.1));
  this.mix+=((style==='first-pass'?0:1)-this.mix)*(1-Math.exp(-dt/.4));
  if(!enabled&&this.gain<.0001)this.gain=0;
  return this.sample=idleSample(this.time,this.gain,this.mix);
 }
}
function firstPassPoint(x,y,s){
 // Source coordinate system is 1122×1402. Hips stay pinned below y=1240.
 const hip=1-smooth((y-900)/340),head=1-smooth((y-420)/230);
 const chest=Math.exp(-(((y-725)/255)**2))*hip;
 const angle=s.roll*.0042*head,dx=x-470,dy=y-480;
 return [x+(x-561)*.009*chest*s.breath+2.8*s.sway*hip+(Math.cos(angle)-1)*dx-Math.sin(angle)*dy,
  y-(2.8*head+7.5*chest)*s.breath+Math.sin(angle)*dx+(Math.cos(angle)-1)*dy];
}
export function idlePoint(x,y,s){
 if(!s.legacy)return firstPassPoint(x,y,s);
 const old=firstPassPoint(x,y,s.legacy),hip=1-smooth((y-900)/340);
 const head=1-smooth((y-425)/220),chest=Math.exp(-(((y-760)/230)**2))*hip;
 const shoulder=Math.exp(-(((y-620)/175)**2))*hip*(1-head);
 // Head stays rigid. The neck blends into the clavicle; one continuous field
 // also moves the sleeve/arm so there is no independently sliding attachment.
 const angle=.0065*s.attention*head,dx=x-470,dy=y-480;
 const nx=x+6*s.posture*hip+(x-561)*.012*chest*s.breath+(Math.cos(angle)-1)*dx-Math.sin(angle)*dy;
 const ny=y-2.8*head*s.headBreath-6.3*shoulder*s.shoulder-1.5*chest*s.breath
  +.002*(x-561)*s.posture*hip+Math.sin(angle)*dx+(Math.cos(angle)-1)*dy;
 return [old[0]+(nx-old[0])*s.mix,old[1]+(ny-old[1])*s.mix];
}
export class IdleRenderer{
 constructor(canvas){
  this.canvas=canvas;const gl=this.gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
  if(!gl)throw Error('WebGL2 unavailable for breathing');
  this.program=gl.createProgram();
  for(const[type,source]of[[gl.VERTEX_SHADER,`#version 300 es
   in vec2 position;in vec2 uv;out vec2 tex;void main(){tex=uv;gl_Position=vec4(position.x/561.-1.,1.-position.y/701.,0.,1.);}`],
   [gl.FRAGMENT_SHADER,`#version 300 es
   precision highp float;in vec2 tex;uniform sampler2D frame;out vec4 color;void main(){color=texture(frame,tex);}`]]){
   const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(this.program,shader);gl.deleteShader(shader);
  }
  gl.bindAttribLocation(this.program,0,'position');gl.bindAttribLocation(this.program,1,'uv');gl.linkProgram(this.program);
  if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(this.program));gl.useProgram(this.program);
  this.points=[];const indices=[];const cols=32,rows=40;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++)this.points.push([i/cols*1122,j/rows*1402]);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const k=j*(cols+1)+i;indices.push(k,k+1,k+cols+1,k+1,k+cols+2,k+cols+1)}
  this.vertices=new Float32Array(this.points.length*4);this.count=indices.length;
  this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,2,gl.FLOAT,false,16,i*8)}
  this.index=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  this.texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 }
 render(source,s){const gl=this.gl;gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.clearColor(146/255,146/255,146/255,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(this.program);
  for(let i=0;i<this.points.length;i++){const [x,y]=this.points[i],p=idlePoint(x,y,s);this.vertices.set([p[0],p[1],x/1122,y/1402],i*4)}
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.vertices,gl.DYNAMIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
  gl.drawElements(gl.TRIANGLES,this.count,gl.UNSIGNED_SHORT,0);
 }
 destroy(){const gl=this.gl;gl.deleteTexture(this.texture);gl.deleteBuffer(this.buffer);gl.deleteBuffer(this.index);gl.deleteProgram(this.program)}
}
