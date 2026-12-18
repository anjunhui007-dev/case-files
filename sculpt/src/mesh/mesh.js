import {adjacency} from './topology.js?v=5';
import {primitive} from './primitives.js?v=5';
import {BVH} from './bvh.js?v=5';
export class SculptMesh {
  constructor(level=5, positions=null, shape='sphere', mask=null, indices=null){
    if(indices&&(!positions||positions.length%3||positions.length/3>60000||positions.length<9||indices.length%3||!indices.length||indices.length>360000||Array.from(indices).some(i=>!Number.isInteger(i)||i<0||i>=positions.length/3)))throw Error('잘못된 결합 메쉬');
    const topo=indices?{level:null,shape:'joined',positions:new Float32Array(positions.length),indices:Uint32Array.from(indices)}:primitive(level,shape);this.level=topo.level;this.shape=topo.shape;this.positions=topo.positions;this.indices=topo.indices;
    if(positions){if(positions.length!==this.positions.length)throw Error('잘못된 메쉬 크기');for(const x of positions)if(!Number.isFinite(x)||Math.abs(x)>100)throw Error('잘못된 정점');this.positions.set(positions);}
    this.geometryRevision=0;this.count=this.positions.length/3;this.mask=new Float32Array(this.count);this.maskedCount=0;
    if(mask){if(mask.length!==this.count)throw Error('잘못된 마스크 크기');for(let i=0;i<this.count;i++){const x=mask[i];if(!Number.isFinite(x)||x<0||x>1)throw Error('잘못된 마스크 값');this.mask[i]=x;if(x>0.00001)this.maskedCount++;}}
    this.maskDirtyLo=0;this.maskDirtyHi=this.count-1;this.normals=new Float32Array(this.positions.length);this.faceNormals=new Float32Array(this.indices.length);
    const a=adjacency(this.indices,this.count);this.offsets=a.offsets;this.faces=a.faces;
    this.faceMark=new Uint32Array(this.indices.length/3);this.vertexMark=new Uint32Array(this.count);this.queryMark=new Uint32Array(this.count);
    this.faceStamp=0;this.queryStamp=0;this.dirtyFaces=[];this.dirtyVertices=[];this.candidates=[];
    for(let f=0;f<this.indices.length/3;f++)this.faceNormal(f);
    for(let v=0;v<this.count;v++)this.vertexNormal(v);
    this.bvh=new BVH(this.positions,this.indices);
    this.dirtyLo=0;this.dirtyHi=this.count-1;
  }
  setMask(v,value){
    const old=this.mask[v],next=Math.fround(Math.max(0,Math.min(1,value)));
    if(next===old)return false;
    this.mask[v]=next;
    if(old<=.00001&&next>.00001)this.maskedCount++;else if(old>.00001&&next<=.00001)this.maskedCount--;
    if(v<this.maskDirtyLo)this.maskDirtyLo=v;if(v>this.maskDirtyHi)this.maskDirtyHi=v;return true;
  }
  faceNormal(f){
    const p=this.positions,i=this.indices,k=f*3,a=i[k]*3,b=i[k+1]*3,c=i[k+2]*3;
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
    this.faceNormals[k]=y*w-z*v;this.faceNormals[k+1]=z*u-x*w;this.faceNormals[k+2]=x*v-y*u;
  }
  vertexNormal(v){
    let x=0,y=0,z=0;for(let j=this.offsets[v];j<this.offsets[v+1];j++){const f=this.faces[j]*3;x+=this.faceNormals[f];y+=this.faceNormals[f+1];z+=this.faceNormals[f+2];}
    const n=Math.hypot(x,y,z)||1,k=v*3;this.normals[k]=x/n;this.normals[k+1]=y/n;this.normals[k+2]=z/n;
  }
  update(changed){
    if(!changed.length)return;this.geometryRevision++;
    const stamp=++this.faceStamp,df=this.dirtyFaces,dv=this.dirtyVertices;df.length=0;dv.length=0;
    for(const v of changed)for(let j=this.offsets[v];j<this.offsets[v+1];j++){const f=this.faces[j];if(this.faceMark[f]!==stamp){this.faceMark[f]=stamp;df.push(f);}}
    for(const f of df){
      this.faceNormal(f);
      for(let k=0;k<3;k++){const v=this.indices[f*3+k];if(this.vertexMark[v]!==stamp){this.vertexMark[v]=stamp;dv.push(v);}}
    }
    for(const v of dv){this.vertexNormal(v);if(v<this.dirtyLo)this.dirtyLo=v;if(v>this.dirtyHi)this.dirtyHi=v;}
    this.bvh.refit(df);
  }
  pick(origin,dir,hit){
    if(!this.bvh.ray(origin,dir,hit))return false;
    const i=hit.face*3,a=this.indices[i]*3,b=this.indices[i+1]*3,c=this.indices[i+2]*3,u=hit.u,v=hit.v,w=1-u-v,n=this.normals;
    for(let k=0;k<3;k++)hit.normal[k]=n[a+k]*w+n[b+k]*u+n[c+k]*v;
    const d=Math.hypot(...hit.normal)||1;for(let k=0;k<3;k++)hit.normal[k]/=d;return true;
  }
  nearby(point,r,normal,frontOnly=true){
    const vertices=this.candidates;vertices.length=0;const [x,y,z]=point,r2=r*r,stamp=++this.queryStamp,p=this.positions,n=this.normals;
    this.bvh.nearFaces(x,y,z,r,f=>{
      for(let k=0;k<3;k++){
        const v=this.indices[f*3+k];if(this.queryMark[v]===stamp)continue;this.queryMark[v]=stamp;
        const j=v*3,dx=p[j]-x,dy=p[j+1]-y,dz=p[j+2]-z;
        if(dx*dx+dy*dy+dz*dz>r2)continue;
        if(frontOnly&&normal&&n[j]*normal[0]+n[j+1]*normal[1]+n[j+2]*normal[2]<0.05)continue;
        vertices.push(v);
      }
    });return vertices;
  }
}
