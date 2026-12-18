// CPU compatibility: world-space transformed geometry, globally depth-sorted
// faces. Reuse per-mesh projection buffers and face-order storage.
export class SoftwareRenderer{
  constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:true});if(!this.ctx)throw Error('그래픽 사용 불가');this.mode='CPU 호환';this.scale=Math.min(1,window.devicePixelRatio||1);this.color=[.72,.59,.48];this.wire=false;this.showMask=true;this.cache=new Map();this.order=[];}
  setScene(objects){this.objects=objects;const live=new Set(objects.map(o=>o.mesh));for(const k of this.cache.keys())if(!live.has(k))this.cache.delete(k);}
  resize(){const c=this.canvas,w=Math.max(1,Math.round(c.clientWidth*this.scale)),h=Math.max(1,Math.round(c.clientHeight*this.scale));if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c.clientWidth/Math.max(1,c.clientHeight);}
  draw(camera,active){
    const c=this.canvas,ctx=this.ctx,w=c.width,h=c.height,mat=camera.vp,order=this.order;ctx.clearRect(0,0,w,h);order.length=0;
    for(const o of this.objects||[]){
      const m=o.mesh,src=m.positions,i=m.indices,M=o.model;let b=this.cache.get(m);
      if(!b){b={p:new Float32Array(src.length),world:new Float32Array(src.length),faces:Array.from({length:i.length/3},(_,f)=>({f,d:0,b:null,o:null}))};this.cache.set(m,b);}
      const p=b.p,world=b.world;
      for(let k=0;k<src.length;k+=3){const A=src[k],B=src[k+1],C=src[k+2],x=world[k]=M[0]*A+M[4]*B+M[8]*C+M[12],y=world[k+1]=M[1]*A+M[5]*B+M[9]*C+M[13],z=world[k+2]=M[2]*A+M[6]*B+M[10]*C+M[14],d=mat[3]*x+mat[7]*y+mat[11]*z+mat[15];p[k]=((mat[0]*x+mat[4]*y+mat[8]*z+mat[12])/d+1)*w*.5;p[k+1]=(1-(mat[1]*x+mat[5]*y+mat[9]*z+mat[13])/d)*h*.5;p[k+2]=d;}
      for(let f=0;f<i.length;f+=3){const a=i[f]*3,bv=i[f+1]*3,d=i[f+2]*3;if(p[a+2]<.02||p[bv+2]<.02||p[d+2]<.02)continue;const cross=(p[bv]-p[a])*(p[d+1]-p[a+1])-(p[bv+1]-p[a+1])*(p[d]-p[a]);if(cross>=0)continue;const item=b.faces[f/3];item.d=p[a+2]+p[bv+2]+p[d+2];item.b=b;item.o=o;order.push(item);}
    }
    order.sort((a,b)=>b.d-a.d);const eye=camera.eye,shade=(v,l)=>Math.max(0,Math.min(255,Math.round(v*l*255)));ctx.lineWidth=.65;
    for(const item of order){
      const o=item.o,m=o.mesh,i=m.indices,n=m.faceNormals,mask=m.mask,p=item.b.p,src=item.b.world,M=o.model,f=item.f*3,a=i[f]*3,b=i[f+1]*3,d=i[f+2]*3;
      const x=n[f],y=n[f+1],z=n[f+2],nx=M[0]*x+M[4]*y+M[8]*z,ny=M[1]*x+M[5]*y+M[9]*z,nz=M[2]*x+M[6]*y+M[10]*z,len=Math.hypot(nx,ny,nz)||1;
      const vx=eye[0]-(src[a]+src[b]+src[d])/3,vy=eye[1]-(src[a+1]+src[b+1]+src[d+1])/3,vz=eye[2]-(src[a+2]+src[b+2]+src[d+2])/3,view=Math.max(0,(vx*nx+vy*ny+vz*nz)/(len*(Math.hypot(vx,vy,vz)||1)));
      const light=.29+.45*Math.max(0,(-.46*nx+.69*ny+.61*nz)/len)+.14*Math.max(0,(.86*nx+.19*ny-.48*nz)/len)+.31*view,k=this.showMask?(mask[i[f]]+mask[i[f+1]]+mask[i[f+2]])*.3:0,col=this.color,dim=o===active?1:.78;
      const fill='rgb('+shade(col[0]*dim*(1-k)+.20*k,light)+','+shade(col[1]*dim*(1-k)+.43*k,light)+','+shade(col[2]*dim*(1-k)+.80*k,light)+')';
      ctx.beginPath();ctx.moveTo(p[a],p[a+1]);ctx.lineTo(p[b],p[b+1]);ctx.lineTo(p[d],p[d+1]);ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=this.wire?'rgba(20,23,30,.7)':fill;ctx.stroke();
    }
  }
}
