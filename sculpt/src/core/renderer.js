import {SoftwareRenderer} from './software.js?v=4';
const vert=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float protection;
uniform mat4 vp;
out vec3 n;out vec3 world;out float maskWeight;
void main(){world=position;n=normal;maskWeight=protection;gl_Position=vp*vec4(position,1.0);}`;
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
    this.program=program;this.u={};for(const k of ['vp','eye','clay','lines','showMask'])this.u[k]=gl.getUniformLocation(program,k);
    this.vao=this.is2?gl.createVertexArray():null;this.positions=gl.createBuffer();this.normals=gl.createBuffer();this.indices=gl.createBuffer();this.masks=gl.createBuffer();this.edges=null;
    this.mesh=null;this.color=[.72,.59,.48];this.wire=false;this.showMask=true;this.scale=Math.min(1.6,window.devicePixelRatio||1);
    gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
  }
  setMesh(mesh){
    const g=this.gl;this.mesh=mesh;if(this.is2)g.bindVertexArray(this.vao);
    g.bindBuffer(g.ARRAY_BUFFER,this.positions);g.bufferData(g.ARRAY_BUFFER,mesh.positions,g.DYNAMIC_DRAW);g.vertexAttribPointer(0,3,g.FLOAT,false,0,0);g.enableVertexAttribArray(0);
    g.bindBuffer(g.ARRAY_BUFFER,this.normals);g.bufferData(g.ARRAY_BUFFER,mesh.normals,g.DYNAMIC_DRAW);g.vertexAttribPointer(1,3,g.FLOAT,false,0,0);g.enableVertexAttribArray(1);
    g.bindBuffer(g.ARRAY_BUFFER,this.masks);g.bufferData(g.ARRAY_BUFFER,mesh.mask,g.DYNAMIC_DRAW);g.vertexAttribPointer(2,1,g.FLOAT,false,0,0);g.enableVertexAttribArray(2);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,this.indices);g.bufferData(g.ELEMENT_ARRAY_BUFFER,this.is2?mesh.indices:new Uint16Array(mesh.indices),g.STATIC_DRAW);if(this.is2)g.bindVertexArray(null);
    if(this.edges){g.deleteBuffer(this.edges);this.edges=null;}
    mesh.dirtyLo=mesh.count;mesh.dirtyHi=-1;mesh.maskDirtyLo=mesh.count;mesh.maskDirtyHi=-1;
  }
  resize(){const c=this.canvas,w=Math.max(1,Math.round(c.clientWidth*this.scale)),h=Math.max(1,Math.round(c.clientHeight*this.scale));if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c.clientWidth/Math.max(1,c.clientHeight);}
  upload(){
    const m=this.mesh;if(!m)return;const g=this.gl;
    if(m.dirtyHi>=m.dirtyLo){
      const a=m.dirtyLo*3,b=(m.dirtyHi+1)*3;
      g.bindBuffer(g.ARRAY_BUFFER,this.positions);if(this.is2)g.bufferSubData(g.ARRAY_BUFFER,a*4,m.positions,a,b-a);else g.bufferSubData(g.ARRAY_BUFFER,a*4,m.positions.subarray(a,b));
      g.bindBuffer(g.ARRAY_BUFFER,this.normals);if(this.is2)g.bufferSubData(g.ARRAY_BUFFER,a*4,m.normals,a,b-a);else g.bufferSubData(g.ARRAY_BUFFER,a*4,m.normals.subarray(a,b));
      m.dirtyLo=m.count;m.dirtyHi=-1;
    }
    if(m.maskDirtyHi>=m.maskDirtyLo){
      const a=m.maskDirtyLo,b=m.maskDirtyHi+1;g.bindBuffer(g.ARRAY_BUFFER,this.masks);
      if(this.is2)g.bufferSubData(g.ARRAY_BUFFER,a*4,m.mask,a,b-a);else g.bufferSubData(g.ARRAY_BUFFER,a*4,m.mask.subarray(a,b));
      m.maskDirtyLo=m.count;m.maskDirtyHi=-1;
    }
  }
  draw(camera){
    const g=this.gl,m=this.mesh;if(!m||g.isContextLost())return;this.upload();
    g.viewport(0,0,this.canvas.width,this.canvas.height);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
    g.useProgram(this.program);g.uniformMatrix4fv(this.u.vp,false,camera.vp);g.uniform3fv(this.u.eye,camera.eye);g.uniform3fv(this.u.clay,this.color);g.uniform1i(this.u.lines,0);g.uniform1i(this.u.showMask,this.showMask?1:0);
    if(this.is2)g.bindVertexArray(this.vao);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,this.indices);
    if(this.wire){g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1,1);}
    g.drawElements(g.TRIANGLES,m.indices.length,this.is2?g.UNSIGNED_INT:g.UNSIGNED_SHORT,0);
    if(this.wire){
      g.disable(g.POLYGON_OFFSET_FILL);
      if(!this.edges){const src=m.indices,out=this.is2?new Uint32Array(src.length*2):new Uint16Array(src.length*2);for(let j=0;j<src.length;j+=3){let k=j*2;out[k]=src[j];out[k+1]=src[j+1];out[k+2]=src[j+1];out[k+3]=src[j+2];out[k+4]=src[j+2];out[k+5]=src[j];}this.edges=g.createBuffer();g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,this.edges);g.bufferData(g.ELEMENT_ARRAY_BUFFER,out,g.STATIC_DRAW);}
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,this.edges);g.uniform1i(this.u.lines,1);g.drawElements(g.LINES,m.indices.length*2,this.is2?g.UNSIGNED_INT:g.UNSIGNED_SHORT,0);
    }
    if(this.is2)g.bindVertexArray(null);
  }
}
