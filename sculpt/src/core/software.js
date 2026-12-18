// Compatibility renderer. Projects remain genuine indexed XYZ meshes.
// Prefer the GPU; this path is deliberately lower-resolution by default.
export class SoftwareRenderer {
  constructor(canvas){
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:true});
    if(!this.ctx)throw Error('이 브라우저에서는 GPU 또는 소프트웨어 그래픽을 사용할 수 없습니다.');
    this.mode='CPU 호환';this.scale=Math.min(1,window.devicePixelRatio||1);this.color=[.72,.59,.48];this.wire=false;this.showMask=true;this.mesh=null;this.order=[];
  }
  setMesh(mesh){this.mesh=mesh;const n=mesh.count;this.projected=new Float32Array(n*3);this.depths=new Float32Array(mesh.indices.length/3);this.order.length=0;}
  resize(){const c=this.canvas,w=Math.max(1,Math.round(c.clientWidth*this.scale)),h=Math.max(1,Math.round(c.clientHeight*this.scale));if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c.clientWidth/Math.max(1,c.clientHeight);}
  draw(camera){
    const m=this.mesh,c=this.canvas,ctx=this.ctx;if(!m)return;const src=m.positions,i=m.indices,p=this.projected,mat=camera.vp,w=c.width,h=c.height;
    ctx.clearRect(0,0,w,h);
    for(let k=0;k<src.length;k+=3){
      const x=src[k],y=src[k+1],z=src[k+2],d=mat[3]*x+mat[7]*y+mat[11]*z+mat[15];
      p[k]=((mat[0]*x+mat[4]*y+mat[8]*z+mat[12])/d+1)*w*.5;
      p[k+1]=(1-(mat[1]*x+mat[5]*y+mat[9]*z+mat[13])/d)*h*.5;p[k+2]=d;
    }
    const order=this.order,depths=this.depths;order.length=0;
    for(let f=0;f<i.length;f+=3){
      const a=i[f]*3,b=i[f+1]*3,d=i[f+2]*3;
      if(p[a+2]<.02||p[b+2]<.02||p[d+2]<.02)continue;
      const cross=(p[b]-p[a])*(p[d+1]-p[a+1])-(p[b+1]-p[a+1])*(p[d]-p[a]);if(cross>=0)continue;
      const face=f/3;depths[face]=p[a+2]+p[b+2]+p[d+2];order.push(face);
    }
    order.sort((a,b)=>depths[b]-depths[a]);
    const color=this.color,n=m.faceNormals,mask=m.mask,eye=camera.eye;
    const shade=(v,l)=>Math.max(0,Math.min(255,Math.round(v*l*255)));
    ctx.lineWidth=.65;
    for(const face of order){
      const f=face*3,a=i[f]*3,b=i[f+1]*3,d=i[f+2]*3,nx=n[f],ny=n[f+1],nz=n[f+2],len=Math.hypot(nx,ny,nz)||1;
      const vx=eye[0]-(src[a]+src[b]+src[d])/3,vy=eye[1]-(src[a+1]+src[b+1]+src[d+1])/3,vz=eye[2]-(src[a+2]+src[b+2]+src[d+2])/3,view=Math.max(0,(vx*nx+vy*ny+vz*nz)/(len*(Math.hypot(vx,vy,vz)||1)));
      const light=.29+.45*Math.max(0,(-.46*nx+.69*ny+.61*nz)/len)+.14*Math.max(0,(.86*nx+.19*ny-.48*nz)/len)+.31*view;
      const k=this.showMask?(mask[i[f]]+mask[i[f+1]]+mask[i[f+2]])*.3:0;
      const fill='rgb('+shade(color[0]*(1-k)+.20*k,light)+','+shade(color[1]*(1-k)+.43*k,light)+','+shade(color[2]*(1-k)+.80*k,light)+')';
      ctx.beginPath();ctx.moveTo(p[a],p[a+1]);ctx.lineTo(p[b],p[b+1]);ctx.lineTo(p[d],p[d+1]);ctx.closePath();
      ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=this.wire?'rgba(20,23,30,.7)':fill;ctx.stroke();
    }
    m.dirtyLo=m.count;m.dirtyHi=-1;m.maskDirtyLo=m.count;m.maskDirtyHi=-1;
  }
}
