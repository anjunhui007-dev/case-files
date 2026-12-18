const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export class OrbitCamera {
  constructor(){this.yaw=.38;this.pitch=.19;this.distance=4.1;this.target=new Float32Array(3);this.eye=new Float32Array(3);this.forward=new Float32Array(3);this.right=new Float32Array(3);this.up=new Float32Array(3);this.view=new Float32Array(16);this.proj=new Float32Array(16);this.vp=new Float32Array(16);this.fov=38*Math.PI/180;this.aspect=1;this.update(1);}
  update(aspect){
    this.aspect=aspect;const cy=Math.cos(this.yaw),sy=Math.sin(this.yaw),cp=Math.cos(this.pitch),sp=Math.sin(this.pitch);
    const f=this.forward,r=this.right,u=this.up,e=this.eye,t=this.target;
    f[0]=-sy*cp;f[1]=-sp;f[2]=-cy*cp;r[0]=cy;r[1]=0;r[2]=-sy;u[0]=-sy*sp;u[1]=cp;u[2]=-cy*sp;
    for(let k=0;k<3;k++)e[k]=t[k]-f[k]*this.distance;
    const v=this.view;v.set([r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-(r[0]*e[0]+r[1]*e[1]+r[2]*e[2]),-(u[0]*e[0]+u[1]*e[1]+u[2]*e[2]),f[0]*e[0]+f[1]*e[1]+f[2]*e[2],1]);
    const p=this.proj;p.fill(0);let q=1/Math.tan(this.fov/2),near=.02,far=160;p[0]=q/aspect;p[5]=q;p[10]=(far+near)/(near-far);p[11]=-1;p[14]=2*far*near/(near-far);
    for(let col=0;col<4;col++)for(let row=0;row<4;row++){let n=0;for(let k=0;k<4;k++)n+=p[k*4+row]*v[col*4+k];this.vp[col*4+row]=n;}
  }
  orbit(dx,dy){this.yaw-=dx*.008;this.pitch=clamp(this.pitch+dy*.008,-Math.PI/2+.015,Math.PI/2-.015);}
  zoom(scale){this.distance=clamp(this.distance*scale,.45,24);}
  pan(dx,dy,height){const units=2*this.distance*Math.tan(this.fov/2)/Math.max(1,height);for(let k=0;k<3;k++)this.target[k]+=(-dx*this.right[k]+dy*this.up[k])*units;}
  preset(name){const views={front:[0,0],back:[Math.PI,0],left:[-Math.PI/2,0],right:[Math.PI/2,0],top:[0,Math.PI/2-.015]};if(name==='home'){this.target.fill(0);this.distance=4.1;this.yaw=.38;this.pitch=.19;}else if(views[name]){[this.yaw,this.pitch]=views[name];}}
  ray(x,y,width,height,dir){
    const nx=2*x/width-1,ny=1-2*y/height,k=Math.tan(this.fov/2);
    for(let a=0;a<3;a++)dir[a]=this.forward[a]+this.right[a]*nx*k*this.aspect+this.up[a]*ny*k;
    const len=Math.hypot(dir[0],dir[1],dir[2]);for(let a=0;a<3;a++)dir[a]/=len;return dir;
  }
  pixelRadius(radius,point,height){
    const z=(point[0]-this.eye[0])*this.forward[0]+(point[1]-this.eye[1])*this.forward[1]+(point[2]-this.eye[2])*this.forward[2];
    return radius*height/(2*Math.max(.05,z)*Math.tan(this.fov/2));
  }
}
