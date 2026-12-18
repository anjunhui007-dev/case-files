import {primitive} from './primitives.js?v=5';
// The indexed vertex order is nested. Transfer displacement from the base
// primitive and interpolate mask weights for newly-created midpoint vertices.
function midpoints(indices,count,apply){
  let v=count;const cache=new Set();
  const insert=(a,b)=>{const key=Math.min(a,b)*65536+Math.max(a,b);if(cache.has(key))return;cache.add(key);apply(v++,a,b);};
  for(let f=0;f<indices.length;f+=3){const a=indices[f],b=indices[f+1],c=indices[f+2];insert(a,b);insert(b,c);insert(c,a);}
}
export function resampleMesh(mesh,target){
  const oldLevel=mesh.level,shape=mesh.shape||'sphere';
  if(target<=oldLevel){const n=10*4**target+2;return {positions:mesh.positions.slice(0,n*3),mask:mesh.mask.slice(0,n)};}
  let current=mesh.positions,mask=mesh.mask;
  for(let level=oldLevel;level<target;level++){
    const old=primitive(level,shape),next=primitive(level+1,shape),p=next.positions.slice(),m=new Float32Array(p.length/3);p.set(current);m.set(mask);
    midpoints(old.indices,current.length/3,(v,a,b)=>{
      for(let k=0;k<3;k++)p[v*3+k]+=((current[a*3+k]-old.positions[a*3+k])+(current[b*3+k]-old.positions[b*3+k]))*.5;
      m[v]=(mask[a]+mask[b])*.5;
    });
    current=p;mask=m;
  }
  return {positions:current,mask};
}
export function resampleLevel(mesh,target){return resampleMesh(mesh,target).positions;}
