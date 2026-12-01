// Pose-art renderer with forward triangle rasterization. No iterative inverse map.
// V8 adds bounded jaw articulation and dynamic facial texture patches.
// Endpoint artwork is a rendering input, not independent validation.
export function createCorrespondenceMesh(field) {
  const {width:w,height:h,roi,forward}=field;
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<2||h<2||w*h>100000||roi?.length!==4||roi.some(n=>!Number.isFinite(n))||forward?.length!==w*h)throw Error('Invalid correspondence dimensions');
  const [x0,y0,x1,y1]=roi;if(x1<=x0+1||y1<=y0+1)throw Error('Invalid correspondence bounds');
  const vertices=new Float32Array(w*h*4),indices=new Uint32Array((w-1)*(h-1)*6);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const k=j*w+i,d=forward[k];if(d?.length!==2||d.some(n=>!Number.isFinite(n)||Math.abs(n)>300))throw Error('Invalid displacement');const x=x0+(x1-x0-1)*i/(w-1),y=y0+(y1-y0-1)*j/(h-1);vertices.set([x,y,x+d[0],y+d[1]],k*4)}
  let index=0;for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){const a=j*w+i,b=a+1,c=a+w,d=c+1;indices.set([a,b,c,b,d,c],index);index+=6}
  return {vertices,indices};
}
export class ReferenceMorph {
  static async load(canvas,base){
    const img=async n=>{const i=new Image();i.src=base+n;await i.decode();if(i.width!==1122||i.height!==1402)throw Error('Unexpected reference dimensions');return i};
    const json=async n=>{const r=await fetch(base+n);if(!r.ok)throw Error('Missing '+n);return r.json()};
    const [source,left,right,lf,rf,ls,rs]=await Promise.all([img('source.png'),img('keyframes/left.png'),img('keyframes/right.png'),json('keyframes/left-flow-local.json'),json('keyframes/right-flow-local.json'),json('keyframes/left-silhouette.json'),json('keyframes/right-silhouette.json')]);
    return new ReferenceMorph(canvas,source,{left,right},{left:lf,right:rf},{left:ls,right:rs});
  }
  constructor(canvas,source,images,flows,silhouettes){
    this.canvas=canvas;this.images={neutral:source,...images};this.resources=[];
    const gl=this.gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL2 unavailable');
    const vs=`#version 300 es
    in vec2 aSource;in vec2 aTarget;uniform float amount;uniform float jaw;uniform vec2 targetChin;uniform vec4 crop;uniform highp int mode;
    out vec2 sourcePoint;out vec2 targetPoint;out vec2 outputPoint;
    void main(){sourcePoint=aSource;targetPoint=aTarget;outputPoint=mode==2?mix(aSource,aTarget,amount):aSource;if(mode==2){vec2 chin=mix(vec2(463.,407.),targetChin,amount);float weight=exp(-pow((outputPoint.x-chin.x)/82.,2.))*smoothstep(325.,390.,outputPoint.y)*(1.-smoothstep(420.,535.,outputPoint.y));outputPoint.y+=jaw*7.*weight;}vec2 q=(outputPoint-crop.xy)/crop.zw;gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.);}`;
    const fs=`#version 300 es
    precision highp float;in vec2 sourcePoint;in vec2 targetPoint;in vec2 outputPoint;out vec4 color;
    uniform sampler2D source,target,silhouette;uniform float amount;uniform highp int mode;uniform vec4 roi;uniform vec2 grid;
    vec2 distanceAt(vec2 p){vec2 v=clamp((p-roi.xy)/(roi.zw-roi.xy-1.),0.,1.)*(grid-1.);ivec2 i=ivec2(floor(v));vec2 t=fract(v);ivec2 hi=ivec2(grid)-1;return mix(mix(texelFetch(silhouette,i,0).xy,texelFetch(silhouette,min(i+ivec2(1,0),hi),0).xy,t.x),mix(texelFetch(silhouette,min(i+ivec2(0,1),hi),0).xy,texelFetch(silhouette,min(i+ivec2(1,1),hi),0).xy,t.x),t.y);}
    vec4 pixel(sampler2D tex,vec2 p){vec4 c=texture(tex,p/vec2(1122.,1402.));return vec4(c.rgb*c.a,c.a);}
    void main(){vec4 base=pixel(source,outputPoint),c=base;
      if(mode==1)c=pixel(target,outputPoint);
      if(mode==2){vec4 ca=pixel(source,sourcePoint),cb=pixel(target,targetPoint);c=mix(ca,cb,amount);float d=mix(distanceAt(sourcePoint).x,distanceAt(targetPoint).y,amount);float coverage=smoothstep(-.8,.8,d);c=vec4(c.rgb/max(c.a,.00001)*coverage,coverage);}
      if(mode!=0)c=mix(base,c,1.-smoothstep(440.,550.,outputPoint.y));
      color=vec4(c.rgb+vec3(146./255.)*(1.-c.a),1.);
    }`;
    const program=gl.createProgram();this.resources.push(['program',program]);
    for(const[type,text]of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(program,s);gl.deleteShader(s)}
    gl.bindAttribLocation(program,0,'aSource');gl.bindAttribLocation(program,1,'aTarget');gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));this.program=program;gl.useProgram(program);
    this.uniform=Object.fromEntries(['source','target','silhouette','amount','crop','roi','grid','mode','jaw','targetChin'].map(n=>[n,gl.getUniformLocation(program,n)]));
    const texture=(image,data)=>{const t=gl.createTexture();this.resources.push(['texture',t]);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);if(data){if(data.values?.length!==data.width*data.height||data.values.some(v=>v.length!==2||v.some(n=>!Number.isFinite(n))))throw Error('Invalid silhouette');gl.texImage2D(gl.TEXTURE_2D,0,gl.RG32F,data.width,data.height,0,gl.RG,gl.FLOAT,new Float32Array(data.values.flat()))}else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,data?gl.NEAREST:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,data?gl.NEAREST:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t};
    this.source=texture(source);this.poses={};
    for(const name of ['left','right']){const f=flows[name],s=silhouettes[name];if(s.width!==f.width||s.height!==f.height)throw Error('Mismatched silhouette grid');this.poses[name]={texture:texture(images[name]),silhouette:texture(null,s),field:f,mesh:this.upload(createCorrespondenceMesh(f))};}
    this.quad=this.upload({vertices:new Float32Array(16),indices:new Uint32Array([0,1,2,1,3,2])});
  }
  upload({vertices,indices}){const gl=this.gl,vao=gl.createVertexArray(),buffer=gl.createBuffer(),index=gl.createBuffer();this.resources.push(['vao',vao],['buffer',buffer],['buffer',index]);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,2,gl.FLOAT,false,16,i*8)}gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);gl.bindVertexArray(null);return{vao,buffer,count:indices.length};}
  updatePosePatch(pose,canvas){if(!this.images[pose]||canvas.width!==540||canvas.height!==580)throw Error("Invalid pose patch");const gl=this.gl;gl.bindTexture(gl.TEXTURE_2D,pose==="neutral"?this.source:this.poses[pose].texture);gl.texSubImage2D(gl.TEXTURE_2D,0,200,0,gl.RGBA,gl.UNSIGNED_BYTE,canvas);}
  render(turn,{full=false,jaw=0}={}){if(!Number.isFinite(jaw)||jaw<0||jaw>1)throw Error('Invalid jaw');if(!Number.isFinite(turn))throw Error('Non-finite turn');turn=Math.max(-1,Math.min(1,turn));const gl=this.gl,p=this.poses[turn<0?'left':'right'],u=this.uniform,amount=Math.abs(turn),crop=full?[0,0,1122,1402]:[240,0,460,540];
    gl.useProgram(this.program);gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
    for(const [i,name,texture]of [[0,'source',this.source],[1,'target',p.texture],[2,'silhouette',p.silhouette]]){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(u[name],i)}gl.uniform1f(u.amount,amount);gl.uniform1f(u.jaw,jaw);gl.uniform2f(u.targetChin,turn<0?409:533,turn<0?407:405);gl.uniform4fv(u.crop,crop);gl.uniform4fv(u.roi,p.field.roi);gl.uniform2f(u.grid,p.field.width,p.field.height);
    const [x,y,w,h]=crop;gl.bindVertexArray(this.quad.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.quad.buffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array([x,y,x,y,x+w,y,x+w,y,x,y+h,x,y+h,x+w,y+h,x+w,y+h]));
    gl.uniform1i(u.mode,amount===1?1:0);gl.drawElements(gl.TRIANGLES,this.quad.count,gl.UNSIGNED_INT,0);
    if((amount>0&&amount<1)||jaw>0){gl.uniform1i(u.mode,2);gl.bindVertexArray(p.mesh.vao);gl.drawElements(gl.TRIANGLES,p.mesh.count,gl.UNSIGNED_INT,0)}gl.bindVertexArray(null);
  }
  destroy(){for(const[type,value]of this.resources)this.gl[{texture:'deleteTexture',buffer:'deleteBuffer',program:'deleteProgram',vao:'deleteVertexArray'}[type]](value);this.resources=[];}
}
