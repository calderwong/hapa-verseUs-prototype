// Leo canine extension. Codex geometry/compositor; Qwen-assisted GPT Image artwork.
// Shares the forward textured-mesh approach used by the Hapa human demos, with
// independent named canine anchors. No MediaPipe/human face indices are used.
export const ORDER=['left','front','right'];
const W=760;let H=912;
const smooth=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const mkCanvas=()=>Object.assign(document.createElement('canvas'),{width:W,height:H});
function program(g,vs,fs){let p=g.createProgram();for(let[type,src]of[[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){let s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));g.attachShader(p,s);g.deleteShader(s)}g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));return p}
const vs=`#version 300 es
in vec2 sourceA;in vec2 sourceB;in vec2 canonical;in vec2 destination;
out vec2 uvA;out vec2 uvB;out vec2 uvBase;
void main(){uvA=sourceA;uvB=sourceB;uvBase=canonical;gl_Position=vec4(destination.x*2.-1.,1.-destination.y*2.,0.,1.);}`;
const fs=`#version 300 es
precision highp float;precision highp sampler2DArray;
uniform sampler2DArray art;uniform int poseA;uniform int poseB;uniform float blend;
uniform vec2 pantOffsets[3];uniform vec2 eyeRadius;uniform vec2 mouthRadius;uniform vec4 mouthCut;uniform vec4 neckShape;uniform vec3 neckSpan;uniform vec2 eyes[6];uniform vec2 mouths[3];uniform vec2 noses[3];uniform vec4 weights;
in vec2 uvA;in vec2 uvB;in vec2 uvBase;out vec4 color;
float ellipse(vec2 p,vec2 c,vec2 r){return 1.-smoothstep(.78,1.,length((p-c)/r));}
vec4 samplePose(int pose,vec2 uv){int layer=pose*5;vec4 base=texture(art,vec3(uv,float(layer)));vec4 c=base;
 float e=max(ellipse(uv,eyes[pose*2],eyeRadius),ellipse(uv,eyes[pose*2+1],eyeRadius));
 c=mix(c,texture(art,vec3(uv,float(layer+1))),e*weights.x);
 c=mix(c,texture(art,vec3(uv,float(layer+4))),e*weights.w);
 c=mix(c,texture(art,vec3(uv,float(layer+2))),e*weights.y);
 // Restrict pant to the mouth below the nose; never replace the nasal bridge.
 float m=ellipse(uv,mouths[pose]+mouthCut.xy,mouthRadius)*smoothstep(noses[pose].y+mouthCut.z,noses[pose].y+mouthCut.w,uv.y);
 c=mix(c,texture(art,vec3(uv+pantOffsets[pose],float(layer+3))),m*weights.z);return c;}
vec4 premul(vec4 c){return vec4(c.rgb*c.a,c.a);}
void main(){vec4 a=premul(samplePose(poseA,uvA)),b=premul(samplePose(poseB,uvB));vec4 head=mix(a,b,blend);
 // One continuous attachment, entirely above the fixed ornamental collar.
 float join=neckShape.x-neckShape.y*smoothstep(neckSpan.x,neckSpan.y,abs(uvBase.x-neckShape.z));float bodyWeight=smoothstep(join,join+neckShape.w,uvBase.y);
 vec4 fixedBody=texture(art,vec3(uvBase,5.));
 // Keep outer ruff strands until they meet the fixed silhouette; a horizontal
 // alpha fade through empty body pixels would cut a triangular neck notch.
 bodyWeight*=mix(smoothstep(.47,.54,uvBase.y),1.,fixedBody.a);if(bodyWeight>=1.){color=fixedBody;return;}vec4 body=premul(fixedBody);vec4 c=mix(head,body,bodyWeight);color=vec4(c.rgb/max(c.a,.00001),c.a);}`;
export function deformed(rig,turn=0,ear=0,tail=0,breath=0){let z=Math.max(0,Math.min(2,turn+1)),a=Math.min(1,Math.floor(z)),b=a+1,t=z-a;let va=rig.poses[ORDER[a]].vertices,vb=rig.poses[ORDER[b]].vertices;let out=new Float32Array(va.length*2);
 const la=rig.poses[ORDER[a]].landmarks,lb=rig.poses[ORDER[b]].landmarks;
 const cfg=rig.motion;const point=k=>la[k].map((x,j)=>x*(1-t)+lb[k][j]*t);
 for(let i=0;i<va.length;i++){let x=va[i][0]*(1-t)+vb[i][0]*t,y=va[i][1]*(1-t)+vb[i][1]*t;const ox=x,oy=y;
  for(let side of ['L','R']){let root=point('earBase'+side),tip=point('earTip'+side),w=(1-smooth(cfg.ear.innerWidth,cfg.ear.outerWidth,Math.abs(x-tip[0])))*(1-smooth(root[1]-cfg.ear.height,root[1]+cfg.ear.feather,y));let angle=ear*cfg.ear.radians*(side==='L'?-1:1)*w,c=Math.cos(angle),s=Math.sin(angle),dx=x-root[0],dy=(y-root[1])*rig.height/rig.width;x=root[0]+dx*c-dy*s;y=root[1]+(dx*s+dy*c)*rig.width/rig.height;}
  // Small tail-tip curl; base and body stay fixed. This is a seated tail, not locomotion.
  let tw=smooth(cfg.tail.x0,cfg.tail.x1,ox)*smooth(cfg.tail.y0,cfg.tail.y1,oy)*(1-smooth(cfg.tail.y2,cfg.tail.y3,oy));x+=tail*cfg.tail.dx*tw;y+=tail*cfg.tail.dy*tw;
  let chest=smooth(cfg.breath.y0,cfg.breath.y1,oy)*(1-smooth(cfg.breath.y2,cfg.breath.y3,oy))*(1-smooth(cfg.breath.innerWidth,cfg.breath.outerWidth,Math.abs(ox-cfg.breath.centerX)));x+=(ox-cfg.breath.centerX)*breath*cfg.breath.dx*chest;y-=breath*cfg.breath.dy*chest;
  out[i*2]=x;out[i*2+1]=y;
 }return{vertices:out,a,b,t};}
export function minimumArea(vertices,indices){let min=Infinity;for(let j=0;j<indices.length;j+=3){let a=indices[j]*2,b=indices[j+1]*2,c=indices[j+2]*2;min=Math.min(min,(vertices[b]-vertices[a])*(vertices[c+1]-vertices[a+1])-(vertices[b+1]-vertices[a+1])*(vertices[c]-vertices[a]));}return min;}
export class LeoRenderer{
 static async load(target){const [rig,expr]=await Promise.all(['rig.json','expressions.json'].map(async p=>{let r=await fetch(p);if(!r.ok)throw Error('Missing '+p);return r.json()}));H=Math.round(W*rig.height/rig.width);target.width=W;target.height=H;const cache=new Map();async function image(p){if(!cache.has(p)){let im=new Image();im.src=p;cache.set(p,im.decode().then(()=>im))}return cache.get(p)}
  const cells=[];
  for(const pose of ORDER){const p=rig.poses[pose];for(const state of ['neutral','relaxed','blink','pant','alert']){const info=state==='neutral'?p:expr[pose].find(s=>s.state===state);if(!info)throw Error('Missing '+pose+'/'+state);const im=await image(info.path);let c=mkCanvas(),ctx=c.getContext('2d'),m=info.matrix||info.transform;ctx.setTransform(m[0]*W/rig.width,m[3]*H/rig.height,m[1]*W/rig.width,m[4]*H/rig.height,m[2]*W/rig.width,m[5]*H/rig.height);const[x,y,w,h]=info.crop;ctx.drawImage(im,x,y,w,h,0,0,w,h);cells.push(c)}}
  return new LeoRenderer(target,rig,cells);
 }
 constructor(target,rig,cells){this.canvas=target;this.ctx=target.getContext('2d',{willReadFrequently:true});this.rig=rig;this.surface=mkCanvas();this.gl=this.surface.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true});if(!this.gl)throw Error('WebGL2 is required');let g=this.gl;g.disable(g.DITHER);this.p=program(g,vs,fs);g.useProgram(this.p);this.u=Object.fromEntries(['art','poseA','poseB','blend','eyes','mouths','noses','weights','pantOffsets','eyeRadius','mouthRadius','mouthCut','neckShape','neckSpan'].map(k=>[k,g.getUniformLocation(this.p,k)]));g.uniform2fv(this.u.eyes,ORDER.flatMap(k=>['eyeL','eyeR'].flatMap(n=>rig.poses[k].landmarks[n])));g.uniform2fv(this.u.mouths,ORDER.flatMap(k=>rig.poses[k].landmarks.mouth));g.uniform2fv(this.u.noses,ORDER.flatMap(k=>rig.poses[k].landmarks.nose));
 g.uniform2fv(this.u.pantOffsets,rig.regions.pantOffsets.flat());g.uniform2fv(this.u.eyeRadius,rig.regions.eyes);g.uniform2fv(this.u.mouthRadius,rig.regions.mouth);g.uniform4fv(this.u.mouthCut,rig.regions.mouthCut);g.uniform4fv(this.u.neckShape,rig.regions.neckShape);g.uniform3fv(this.u.neckSpan,rig.regions.neckSpan);this.texture=g.createTexture();g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D_ARRAY,this.texture);g.texStorage3D(g.TEXTURE_2D_ARRAY,1,g.RGBA8,W,H,15);cells.forEach((c,i)=>g.texSubImage3D(g.TEXTURE_2D_ARRAY,0,0,0,i,W,H,1,g.RGBA,g.UNSIGNED_BYTE,c));for(const k of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D_ARRAY,k,g.LINEAR);g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.uniform1i(this.u.art,0);
 this.vao=g.createVertexArray();g.bindVertexArray(this.vao);this.buffers={};for(const name of ['sourceA','sourceB','canonical','destination']){let b=this.buffers[name]=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,new Float32Array(rig.vertices.flat()),g.DYNAMIC_DRAW);let at=g.getAttribLocation(this.p,name);g.enableVertexAttribArray(at);g.vertexAttribPointer(at,2,g.FLOAT,false,0,0)}this.index=g.createBuffer();g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,this.index);g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint16Array(rig.indices),g.STATIC_DRAW);
 }
 render(state={}){const {turn=0,ear=0,tail=0,breath=0,relaxed=0,blink=0,pant=0,alert=0,close=false}=state;let d=deformed(this.rig,turn,ear,tail,breath);this.lastMinimumArea=minimumArea(d.vertices,this.rig.indices);if(this.lastMinimumArea<=0)throw Error('Folded canine mesh');const g=this.gl;g.useProgram(this.p);g.bindVertexArray(this.vao);g.uniform1i(this.u.poseA,d.a);g.uniform1i(this.u.poseB,d.b);g.uniform1f(this.u.blend,d.t);g.uniform4f(this.u.weights,relaxed,blink,pant,alert);for(const[name,arr]of[['sourceA',this.rig.poses[ORDER[d.a]].vertices.flat()],['sourceB',this.rig.poses[ORDER[d.b]].vertices.flat()],['destination',d.vertices]]){g.bindBuffer(g.ARRAY_BUFFER,this.buffers[name]);g.bufferSubData(g.ARRAY_BUFFER,0,arr instanceof Float32Array?arr:new Float32Array(arr))}g.viewport(0,0,W,H);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.drawElements(g.TRIANGLES,this.rig.indices.length,g.UNSIGNED_SHORT,0);
 const c=this.ctx;c.clearRect(0,0,W,H);c.save();if(close){c.translate(W/2,H*.48);c.scale(this.rig.view.zoom,this.rig.view.zoom);c.translate(-W*this.rig.view.center[0],-H*this.rig.view.center[1])}else{c.translate(W*.04,H*.04);c.scale(.92,.92)}c.drawImage(this.surface,0,0);c.restore();return d;
 }
 rawPixels(){const p=new Uint8Array(W*H*4);this.gl.readPixels(0,0,W,H,this.gl.RGBA,this.gl.UNSIGNED_BYTE,p);return p;}
 pixels(){return this.ctx.getImageData(0,0,W,H).data;}
}
