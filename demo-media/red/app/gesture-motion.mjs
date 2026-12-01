import {rigs,poseBetween,mixPoint,smooth} from './gesture-rig.mjs';
import {meshes} from './gesture-contours.mjs';
const W=1122,H=1402;
const makeCanvas=()=>Object.assign(document.createElement('canvas'),{width:W,height:H});
function bone(p,a,b,c,d){const l=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/l,dy=(b[1]-a[1])/l,x=p[0]-a[0],y=p[1]-a[1],u=(x*dx+y*dy)/l,v=-x*dy+y*dx,n=Math.hypot(d[0]-c[0],d[1]-c[1]),nx=(d[0]-c[0])/n,ny=(d[1]-c[1])/n;return [c[0]+u*n*nx-v*ny,c[1]+u*n*ny+v*nx]}
export function motionMesh(a,b,t,k){const q=poseBetween(rigs[a],rigs[b],t);const m=meshes(a)[k],n=meshes(b)[k],[from,to]=m.bone;const v=[];for(let i=0;i<m.points.length;i++){let pa=m.points[i],pb=n.points[i];const da=bone(pa,rigs[a][from],rigs[a][to],q[from],q[to]),db=bone(pb,rigs[b][from],rigs[b][to],q[from],q[to]);let dest=mixPoint(da,db,t);if(k===1){const blend=Math.max(0,(Math.floor(i/2)/(m.points.length/2-1)-.7)/.3);const ha=bone(pa,rigs[a].w,rigs[a].h,q.w,q.h),hb=bone(pb,rigs[b].w,rigs[b].h,q.w,q.h);dest=mixPoint(dest,mixPoint(ha,hb,t),blend)}if(k===0){pa=m.points[i];pb=pa;dest=bone(pa,rigs.ready.c,rigs.ready.e,q.c,q.e);
// The plate's cuff is ~14px inward on its outer edge. Pin the attachment
// under that cuff; fade the correction out before the elbow/forearm join.
const row=Math.floor(i/2)/(m.points.length/2-1),anchor=1-smooth(Math.min(1,row/.6));
dest=mixPoint(dest,[pa[0]+(i%2===0?14:0),pa[1]-12],anchor)}v.push(...dest,...pa,...pb)}return {vertices:v,indices:m.indices};}
export class GestureMotion{
 static async load(canvas,base='/projects/red-motion-20261015-v11/frames/'){const images={};await Promise.all(['rest','plate',...Object.keys(rigs)].map(async n=>{const i=new Image();i.src=base+`${n}.png`;await i.decode();if(i.width!==W||i.height!==H)throw Error('Wrong frame dimensions: '+n);images[n]=i}));return new GestureMotion(canvas,images)}
 constructor(canvas,images){this.canvas=canvas;this.images=images;this.ctx=canvas.getContext('2d');this.base=makeCanvas();const b=this.base.getContext('2d');b.drawImage(images.plate,0,0);b.save();b.beginPath();b.rect(0,0,W,560);b.clip();b.clearRect(0,0,W,560);b.drawImage(images.rest,0,0);b.restore();this.work=makeCanvas();this.gl=this.work.getContext('webgl2',{premultipliedAlpha:true,antialias:true,preserveDrawingBuffer:true});if(!this.gl)throw Error('WebGL2 unavailable');const gl=this.gl;
 const vs=`#version 300 es
 in vec2 position;in vec2 sourcePoint;in vec2 targetPoint;out vec2 sourceUV;out vec2 targetUV;void main(){sourceUV=sourcePoint/vec2(1122.,1402.);targetUV=targetPoint/vec2(1122.,1402.);gl_Position=vec4(position.x/561.-1.,1.-position.y/701.,0.,1.);}`;
 const fs=`#version 300 es
 precision highp float;in vec2 sourceUV;in vec2 targetUV;uniform sampler2D sourceArt,targetArt;uniform float amount;out vec4 color;
 vec4 skin(sampler2D tex,vec2 uv){vec4 c=texture(tex,uv);float mask=clamp(min((c.r-c.b-0.025)/0.05,(c.r-c.g-0.005)/0.025),0.,1.);c.a*=mask;return vec4(c.rgb*c.a,c.a);}
 void main(){vec4 a=skin(sourceArt,sourceUV),b=skin(targetArt,targetUV);color=mix(a,b,amount);}`;
 this.program=gl.createProgram();for(const[type,source]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(this.program,s);gl.deleteShader(s)}for(const[i,n]of ['position','sourcePoint','targetPoint'].entries())gl.bindAttribLocation(this.program,i,n);gl.linkProgram(this.program);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(this.program));gl.useProgram(this.program);this.amount=gl.getUniformLocation(this.program,'amount');gl.uniform1i(gl.getUniformLocation(this.program,'sourceArt'),0);gl.uniform1i(gl.getUniformLocation(this.program,'targetArt'),1);
 this.textures={};this.meshes={};for(const name of Object.keys(rigs)){this.meshes[name]=meshes(name);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,images[name]);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);this.textures[name]=t}
 this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,2,gl.FLOAT,false,24,i*8)}this.index=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.index);
 }
 render(a,b,t,faceCanvas){if(!rigs[a]||!rigs[b]||!Number.isFinite(t))throw Error('Invalid pose');t=Math.max(0,Math.min(1,t));const gl=this.gl,q=poseBetween(rigs[a],rigs[b],t);gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(this.program);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.CULL_FACE);gl.uniform1f(this.amount,t);for(const [i,n]of[a,b].entries()){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,this.textures[n])}
 const x=this.ctx;x.fillStyle='#929292';x.fillRect(0,0,this.canvas.width,this.canvas.height);x.drawImage(this.base,0,0,this.canvas.width,this.canvas.height);
 if(faceCanvas)x.drawImage(faceCanvas,0,0,faceCanvas.width,560*faceCanvas.height/H,0,0,this.canvas.width,560*this.canvas.height/H);
 for(let k=0;k<3;k++){for(const [unit,name]of(k===0?['ready','ready']:[a,b]).entries()){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,this.textures[name])}const {vertices:v,indices}=motionMesh(a,b,t,k);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.DYNAMIC_DRAW);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
if(k===0){
 x.drawImage(this.work,0,0,this.canvas.width,this.canvas.height);
 // Sleeve in front of upper arm, behind raised forearm/hand. Preserve the
 // generated cuff's actual curved edge and alpha instead of a straight cut.
 const scale=this.canvas.width/W;
 x.drawImage(this.images.plate,95,740,235,115,95*scale,740*scale,235*scale,115*scale);
 gl.clear(gl.COLOR_BUFFER_BIT);
}}
 x.drawImage(this.work,0,0,this.canvas.width,this.canvas.height);this.canvas.dataset.pose=`${a}:${b}:${t.toFixed(4)}`;return q}
 destroy(){const gl=this.gl;for(const t of Object.values(this.textures))gl.deleteTexture(t);gl.deleteBuffer(this.buffer);gl.deleteBuffer(this.index);gl.deleteProgram(this.program)}
}
