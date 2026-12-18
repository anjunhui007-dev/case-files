import {SoftwareRenderer} from './software.js?v=5';
const vert=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float protection;
uniform mat4 vp;uniform mat4 model;
out vec3 n;out vec3 world;out float maskWeight;
void main(){world=(model*vec4(position,1.0)).xyz;n=mat3(model)*normal;maskWeight=protection;gl_Position=vp*vec4(world,1.0);}`;
const frag=`#version 300 es
precision highp float;
in vec3 n;in vec3 world;in float maskWeight;
uniform vec3 eye;uniform vec3 clay;uniform bool lines;uniform bool showMask;
out vec4 outColor;
void main(){
  if(lines){outColor=vec4(0.08,0.09,0.11,0.60);return;}
  vec3 N=normalize(n),V=normalize(eye-world);
  vec3 key=normalize(vec3(-0.6,0.9,0.8)),fill=normalize(vec3(0.9,0.2,-0.5));
  float a=max(dot(N,key),0.0),b=max(dot(N,fill),0.0);
  float spec=pow(max(dot(N,normalize(key+V)),0.0),27.0);
  float rim=pow(1.0-max(dot(N,V),0.0),2.4);
  vec3 base=mix(clay,vec3(0.20,0.43,0.80),showMask?maskWeight*0.9:0.0);
  vec3 c=base*(0.29+0.45*a+0.14*b+0.31*max(dot(N,V),0.0))+vec3(0.20)*spec+vec3(0.12,0.14,0.18)*rim;
  outColor=vec4(c,1.0);
}`;
function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(msg);}return s;}
export class Renderer{
  constructor(canvas){
    this.canvas=canvas;
    const options={alpha:true,antialias:true,depth:true,preserveDrawingBuffer:false};
    let gl=canvas.getContext('webgl2',options);this.is2=!!gl;
    if(!gl)gl=canvas.getContext('webgl',options);
    if(!gl)return new SoftwareRenderer(canvas);
    this.mode=this.is2?'WebGL 2':'WebGL 1';
    const vs=this.is2?vert:vert.replace('#version 300 es','').replace(/layout\(location=\d\) in/g,'attribute').replace(/out (vec3|float)/g,'varying $1');
    const fs=this.is2?frag:frag.replace('#version 300 es','').replace(/in (vec3|float)/g,'varying $1').replace('out vec4 outColor;','').replaceAll('outColor','gl_FragColor');
    this.gl=gl;const v=shader(gl,gl.VERTEX_SHADER,vs),f=shader(gl,gl.FRAGMENT_SHADER,fs),program=gl.createProgram();
    gl.attachShader(program,v);gl.attachShader(program,f);gl.bindAttribLocation(program,0,'position');gl.bindAttribLocation(program,1,'normal');gl.bindAttribLocation(program,2,'protection');gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    this.program=program;this.u={};for(const k of ['vp','model','eye','clay','lines','showMask'])this.u[k]=gl.getUniformLocation(program,k);
    this.buffers=new Map();
    this.mesh=null;this.color=[.72,.59,.48];this.wire=false;this.showMask=true;this.scale=Math.min(1.6,window.devicePixelRatio||1);
    gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
  }
  setScene(objects){this.objects=objects;const g=this.gl,live=new Set(objects.map(o=>o.mesh));
    for(const [m,b] of this.buffers)if(!live.has(m)){for(const k of ['positions','normals','indices','masks','edges'])if(b[k])g.deleteBuffer(b[k]);if(b.vao)g.deleteVertexArray(b.vao);this.buffers.delete(m);}
  }
  bind(mesh){
    const g=this.gl;let b=this.buffers.get(mesh);
    if(!b){
      b={vao:this.is2?g.createVertexArray():null,positions:g.createBuffer(),normals:g.createBuffer(),masks:g.createBuffer(),indices:g.createBuffer(),edges:null};this.buffers.set(mesh,b);
      if(this.is2)g.bindVertexArray(b.vao);
      for(const [key,data,slot,size] of [['positions',mesh.positions,0,3],['normals',mesh.normals,1,3],['masks',mesh.mask,2,1]]){g.bindBuffer(g.ARRAY_BUFFER,b[key]);g.bufferData(g.ARRAY_BUFFER,data,g.DYNAMIC_DRAW);g.vertexAttribPointer(slot,size,g.FLOAT,false,0,0);g.enableVertexAttribArray(slot);}
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,b.indices);g.bufferData(g.ELEMENT_ARRAY_BUFFER,this.is2?mesh.indices:new Uint16Array(mesh.indices),g.STATIC_DRAW);
      mesh.dirtyLo=mesh.maskDirtyLo=mesh.count;mesh.dirtyHi=mesh.maskDirtyHi=-1;
    }else if(this.is2)g.bindVertexArray(b.vao);
    else for(const [key,slot,size] of [['positions',0,3],['normals',1,3],['masks',2,1]]){g.bindBuffer(g.ARRAY_BUFFER,b[key]);g.vertexAttribPointer(slot,size,g.FLOAT,false,0,0);g.enableVertexAttribArray(slot);}
    return b;
  }
  resize(){const c=this.canvas,w=Math.max(1,Math.round(c.clientWidth*this.scale)),h=Math.max(1,Math.round(c.clientHeight*this.scale));if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c.clientWidth/Math.max(1,c.clientHeight);}
  upload(m,buff){
    const g=this.gl;
    if(m.dirtyHi>=m.dirtyLo){
      const a=m.dirtyLo*3,b=(m.dirtyHi+1)*3;
      g.bindBuffer(g.ARRAY_BUFFER,buff.positions);if(this.is2)g.bufferSubData(g.ARRAY_BUFFER,a*4,m.positions,a,b-a);else g.bufferSubData(g.ARRAY_BUFFER,a*4,m.positions.subarray(a,b));
      g.bindBuffer(g.ARRAY_BUFFER,buff.normals);if(this.is2)g.bufferSubData(g.ARRAY_BUFFER,a*4,m.normals,a,b-a);else g.bufferSubData(g.ARRAY_BUFFER,a*4,m.normals.subarray(a,b));
      m.dirtyLo=m.count;m.dirtyHi=-1;
    }
    if(m.maskDirtyHi>=m.maskDirtyLo){
      const a=m.maskDirtyLo,b=m.maskDirtyHi+1;g.bindBuffer(g.ARRAY_BUFFER,buff.masks);
      if(this.is2)g.bufferSubData(g.ARRAY_BUFFER,a*4,m.mask,a,b-a);else g.bufferSubData(g.ARRAY_BUFFER,a*4,m.mask.subarray(a,b));
      m.maskDirtyLo=m.count;m.maskDirtyHi=-1;
    }
  }
  draw(camera,active){
    const g=this.gl;if(!this.objects||g.isContextLost())return;
    g.viewport(0,0,this.canvas.width,this.canvas.height);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
    g.useProgram(this.program);g.uniformMatrix4fv(this.u.vp,false,camera.vp);g.uniform3fv(this.u.eye,camera.eye);g.uniform1i(this.u.showMask,this.showMask?1:0);
    const dim=this.color.map(x=>x*.78),type=this.is2?g.UNSIGNED_INT:g.UNSIGNED_SHORT;
    for(const o of this.objects){
      const m=o.mesh,b=this.bind(m);this.upload(m,b);g.uniformMatrix4fv(this.u.model,false,o.model);g.uniform3fv(this.u.clay,o===active?this.color:dim);g.uniform1i(this.u.lines,0);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,b.indices);
      if(this.wire){g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1,1);}
      g.drawElements(g.TRIANGLES,m.indices.length,type,0);
      if(this.wire){
        g.disable(g.POLYGON_OFFSET_FILL);
        if(!b.edges){const src=m.indices,out=this.is2?new Uint32Array(src.length*2):new Uint16Array(src.length*2);for(let j=0;j<src.length;j+=3){let k=j*2;out[k]=src[j];out[k+1]=src[j+1];out[k+2]=src[j+1];out[k+3]=src[j+2];out[k+4]=src[j+2];out[k+5]=src[j];}b.edges=g.createBuffer();g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,b.edges);g.bufferData(g.ELEMENT_ARRAY_BUFFER,out,g.STATIC_DRAW);}
        g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,b.edges);g.uniform1i(this.u.lines,1);g.drawElements(g.LINES,m.indices.length*2,type,0);
      }
    }
    if(this.is2)g.bindVertexArray(null);
  }
}
