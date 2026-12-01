// Forward vertex morph: corresponding lip boundaries meet at a shared position
// before artwork is blended. No iterative inverse warp or raw mouth crossfade.
const makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const vertex=`#version 300 es
precision highp float;precision highp int; precision highp sampler2DArray;
in vec2 gridPoint; uniform sampler2DArray flows; uniform vec2 gridSize; uniform vec2 size; uniform int pose; uniform float weights[STATE_COUNT];
out vec2 coords[STATE_COUNT];out vec2 maskPoint;out vec2 oralPoint;
void main(){vec2 base=gridPoint/(gridSize-1.)*(size-1.);vec2 position=base;for(int i=0;i<STATE_COUNT;i++){vec2 flow=texelFetch(flows,ivec3(ivec2(gridPoint),pose*STATE_COUNT+i),0).rg;position+=weights[i]*flow;coords[i]=(base+flow+.5)/size;}maskPoint=(base-size*.5)/vec2(82.,54.);oralPoint=(base-size*.5)/vec2(54.,22.);vec2 p=(position+.5)/size;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);}`;
const fragment=`#version 300 es
precision highp float;precision highp int;precision highp sampler2DArray;
uniform sampler2DArray artwork;uniform int pose;uniform float weights[STATE_COUNT];in vec2 coords[STATE_COUNT];in vec2 maskPoint;in vec2 oralPoint;uniform float clarity;out vec4 color;
void main(){vec3 rgb=vec3(0.),crisp=vec3(0.);float total=0.;for(int i=0;i<STATE_COUNT;i++){if(weights[i]>.00001){vec3 sampleColor=texture(artwork,vec3(coords[i],float(pose*STATE_COUNT+i))).rgb;float strong=pow(weights[i],1.65);rgb+=sampleColor*weights[i];crisp+=sampleColor*strong;total+=strong;}}float core=(1.-smoothstep(.55,1.,length(oralPoint)))*clarity;rgb=mix(rgb,crisp/max(total,.00001),core);float alpha=1.-smoothstep(.72,1.,length(maskPoint));color=vec4(rgb,alpha);}`;
export class SpeechRenderer{
 static async load(url='/app/speech-art-v2/manifest.json'){
  const response=await fetch(url);if(!response.ok)throw Error('Speech artwork manifest unavailable');const manifest=await response.json();
  if(!['hapa.red-speech-art.v1','hapa.red-speech-art.v2'].includes(manifest.version))throw Error('Unsupported speech artwork');
  const layers=[];
  for(const pose of manifest.poses){for(const state of pose.states){
   const img=new Image();img.src=state.url;await img.decode();if(img.width!==1122||img.height!==1402)throw Error('Speech keyframe dimensions changed');
   const c=makeCanvas(...manifest.size),ctx=c.getContext('2d'),[a,b,tx,d,e,ty]=state.alignment,det=a*e-b*d;
   if(Math.abs(det)<.9||Math.abs(det)>1.1)throw Error('Speech alignment outside reviewed bounds');
   const inv=[e/det,-d/det,-b/det,a/det,(b*ty-e*tx)/det,(d*tx-a*ty)/det];
   ctx.translate(-pose.crop[0],-pose.crop[1]);ctx.transform(...inv);ctx.drawImage(img,0,0);
   layers.push(ctx.getImageData(0,0,...manifest.size).data);
  }}
  return new SpeechRenderer(manifest,layers);
 }
 constructor(manifest,layers){
  this.manifest=manifest;this.stateCount=manifest.poses[0].states.length;if(![8,9].includes(this.stateCount)||manifest.poses.some(p=>p.states.length!==this.stateCount))throw Error('Inconsistent mouth state count');this.canvas=makeCanvas(...manifest.size);const gl=this.gl=this.canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true});if(!gl)throw Error('Speech morph needs WebGL2');
  const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
  this.program=gl.createProgram();const vs=shader(gl.VERTEX_SHADER,vertex.replaceAll('STATE_COUNT',String(this.stateCount))),fs=shader(gl.FRAGMENT_SHADER,fragment.replaceAll('STATE_COUNT',String(this.stateCount)));gl.attachShader(this.program,vs);gl.attachShader(this.program,fs);gl.linkProgram(this.program);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(this.program));gl.useProgram(this.program);
  const [w,h]=manifest.size,[gx,gy]=manifest.grid,n=layers.length;this.textures=[];
  const tex=(unit,internal,width,height,format,type)=>{gl.activeTexture(gl.TEXTURE0+unit);const t=gl.createTexture();this.textures.push(t);gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,internal,width,height,n);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,unit===0?gl.LINEAR:gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,unit===0?gl.LINEAR:gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t};
  tex(0,gl.RGBA8,w,h);layers.forEach((data,i)=>gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,w,h,1,gl.RGBA,gl.UNSIGNED_BYTE,data));
  tex(1,gl.RG32F,gx,gy);manifest.poses.flatMap(p=>p.states).forEach((s,i)=>gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,gx,gy,1,gl.RG,gl.FLOAT,new Float32Array(s.flow)));
  gl.uniform1f(gl.getUniformLocation(this.program,'clarity'),manifest.version==='hapa.red-speech-art.v2'?.65:0);gl.uniform1i(gl.getUniformLocation(this.program,'artwork'),0);gl.uniform1i(gl.getUniformLocation(this.program,'flows'),1);gl.uniform2f(gl.getUniformLocation(this.program,'size'),w,h);gl.uniform2f(gl.getUniformLocation(this.program,'gridSize'),gx,gy);this.poseLocation=gl.getUniformLocation(this.program,'pose');this.weightsLocation=gl.getUniformLocation(this.program,'weights[0]');
  const vertices=[],indices=[];for(let y=0;y<gy;y++)for(let x=0;x<gx;x++){vertices.push(x,y);if(x<gx-1&&y<gy-1){const i=y*gx+x;indices.push(i,i+1,i+gx,i+1,i+gx+1,i+gx)}}
  this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);this.buffers=[gl.createBuffer(),gl.createBuffer()];gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[0]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);const loc=gl.getAttribLocation(this.program,'gridPoint');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[1]);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);this.count=indices.length;
 }
 render(pose,weights){const gl=this.gl,index=this.manifest.poses.findIndex(p=>p.name===pose);if(index<0||weights.length!==this.stateCount||weights.some(x=>!Number.isFinite(x)||x<0))throw Error('Invalid speech morph weights');gl.useProgram(this.program);gl.bindVertexArray(this.vao);this.textures.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D_ARRAY,t)});gl.uniform1i(this.poseLocation,index);gl.uniform1fv(this.weightsLocation,weights);gl.viewport(0,0,...this.manifest.size);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,this.count,gl.UNSIGNED_SHORT,0);return this.canvas}
 destroy(){for(const t of this.textures)this.gl.deleteTexture(t);for(const b of this.buffers)this.gl.deleteBuffer(b);this.gl.deleteVertexArray(this.vao);this.gl.deleteProgram(this.program)}
}
