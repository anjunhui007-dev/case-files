// A triangle BVH for surface picking and brush-local candidate queries.
// Leaf bounds are refitted after deformations; no tree rebuild per frame.
export class BVH {
  constructor(positions,indices){
    this.p=positions;this.i=indices;const nf=indices.length/3;
    this.order=Uint32Array.from({length:nf},(_,i)=>i);
    this.leaf=new Int32Array(nf);this.nodes=[];
    const centers=new Float32Array(nf*3);
    for(let f=0;f<nf;f++)for(let a=0;a<3;a++)centers[f*3+a]=(positions[indices[f*3]*3+a]+positions[indices[f*3+1]*3+a]+positions[indices[f*3+2]*3+a])/3;
    const build=(lo,hi,parent)=>{
      const id=this.nodes.length,node={lo,hi,parent,left:-1,right:-1,b:new Float32Array(6)};
      this.nodes.push(node);
      if(hi-lo<=12){
        for(let j=lo;j<hi;j++)this.leaf[this.order[j]]=id;
        this.refresh(id);return id;
      }
      const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
      for(let j=lo;j<hi;j++)for(let k=0;k<3;k++){const v=centers[this.order[j]*3+k];min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);}
      let axis=0;for(let k=1;k<3;k++)if(max[k]-min[k]>max[axis]-min[axis])axis=k;
      this.order.subarray(lo,hi).sort((a,b)=>centers[3*a+axis]-centers[3*b+axis]);
      const mid=(lo+hi)>>1;node.left=build(lo,mid,id);node.right=build(mid,hi,id);this.refresh(id);return id;
    };
    build(0,nf,-1);this.mark=new Uint32Array(this.nodes.length);this.stamp=0;this.dirty=[];this.stack=[];
  }
  refresh(id){
    const n=this.nodes[id],b=n.b;
    if(n.left>=0){const a=this.nodes[n.left].b,c=this.nodes[n.right].b;for(let k=0;k<3;k++){b[k]=Math.min(a[k],c[k]);b[k+3]=Math.max(a[k+3],c[k+3]);}return;}
    b[0]=b[1]=b[2]=Infinity;b[3]=b[4]=b[5]=-Infinity;
    for(let j=n.lo;j<n.hi;j++)for(let c=0;c<3;c++){
      const v=this.i[this.order[j]*3+c]*3;
      for(let k=0;k<3;k++){const p=this.p[v+k];if(p<b[k])b[k]=p;if(p>b[k+3])b[k+3]=p;}
    }
  }
  refit(faces){
    const stamp=++this.stamp,dirty=this.dirty;dirty.length=0;
    for(const f of faces){let id=this.leaf[f];while(id>=0&&this.mark[id]!==stamp){this.mark[id]=stamp;dirty.push(id);id=this.nodes[id].parent;}}
    dirty.sort((a,b)=>b-a);for(const id of dirty)this.refresh(id);
  }
  nearFaces(x,y,z,r,visit){
    const stack=this.stack;stack.length=0;stack.push(0);const r2=r*r;
    while(stack.length){
      const node=this.nodes[stack.pop()],b=node.b;
      const dx=Math.max(b[0]-x,0,x-b[3]),dy=Math.max(b[1]-y,0,y-b[4]),dz=Math.max(b[2]-z,0,z-b[5]);
      if(dx*dx+dy*dy+dz*dz>r2)continue;
      if(node.left>=0)stack.push(node.left,node.right);else for(let j=node.lo;j<node.hi;j++)visit(this.order[j]);
    }
  }
  planeFaces(axis,visit){
    const stack=this.stack;stack.length=0;stack.push(0);
    while(stack.length){const n=this.nodes[stack.pop()];if(n.b[axis]>0||n.b[axis+3]<0)continue;if(n.left>=0)stack.push(n.left,n.right);else for(let j=n.lo;j<n.hi;j++)visit(this.order[j]);}
  }
  ray(origin,dir,hit){
    let best=Infinity,face=-1,uBest=0,vBest=0;
    const stack=this.stack;stack.length=0;stack.push(0);
    const ox=origin[0],oy=origin[1],oz=origin[2],dx=dir[0],dy=dir[1],dz=dir[2],p=this.p,idx=this.i;
    while(stack.length){
      const n=this.nodes[stack.pop()],b=n.b;let lo=0,hi=best,ok=true;
      for(let k=0;k<3;k++){
        const o=origin[k],d=dir[k];
        if(Math.abs(d)<1e-12){if(o<b[k]||o>b[k+3]){ok=false;break;}continue;}
        const a=(b[k]-o)/d,c=(b[k+3]-o)/d;lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c));if(hi<lo){ok=false;break;}
      }
      if(!ok)continue;
      if(n.left>=0){stack.push(n.left,n.right);continue;}
      for(let j=n.lo;j<n.hi;j++){
        const f=this.order[j],a=idx[f*3]*3,bb=idx[f*3+1]*3,c=idx[f*3+2]*3;
        const e1x=p[bb]-p[a],e1y=p[bb+1]-p[a+1],e1z=p[bb+2]-p[a+2],e2x=p[c]-p[a],e2y=p[c+1]-p[a+1],e2z=p[c+2]-p[a+2];
        const qx=dy*e2z-dz*e2y,qy=dz*e2x-dx*e2z,qz=dx*e2y-dy*e2x,det=e1x*qx+e1y*qy+e1z*qz;
        if(Math.abs(det)<1e-10)continue;
        const inv=1/det,tx=ox-p[a],ty=oy-p[a+1],tz=oz-p[a+2],u=(tx*qx+ty*qy+tz*qz)*inv;
        if(u<0||u>1)continue;
        const rx=ty*e1z-tz*e1y,ry=tz*e1x-tx*e1z,rz=tx*e1y-ty*e1x,v=(dx*rx+dy*ry+dz*rz)*inv;
        if(v<0||u+v>1)continue;
        const t=(e2x*rx+e2y*ry+e2z*rz)*inv;
        if(t>1e-6&&t<best){best=t;face=f;uBest=u;vBest=v;}
      }
    }
    if(face<0)return false;
    hit.face=face;hit.t=best;hit.u=uBest;hit.v=vBest;
    hit.point[0]=ox+dx*best;hit.point[1]=oy+dy*best;hit.point[2]=oz+dz*best;return true;
  }
}
