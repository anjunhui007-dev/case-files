import {sphere} from './topology.js?v=3';
// The icosphere vertex order is nested. Interpolate displacement from the
// undeformed reference, rather than flattening the spherical midpoints.
export function resampleLevel(mesh,target){
  const oldLevel=mesh.level;
  if(target<=oldLevel){const n=sphere(target).positions.length;return mesh.positions.slice(0,n);}
  let current=mesh.positions;
  for(let level=oldLevel;level<target;level++){
    const old=sphere(level),next=sphere(level+1),p=next.positions.slice();p.set(current);
    let v=current.length/3;const cache=new Set();
    const insert=(a,b)=>{
      const key=Math.min(a,b)*65536+Math.max(a,b);if(cache.has(key))return;cache.add(key);
      for(let k=0;k<3;k++)p[v*3+k]+=((current[a*3+k]-old.positions[a*3+k])+(current[b*3+k]-old.positions[b*3+k]))*.5;
      v++;
    };
    for(let f=0;f<old.indices.length;f+=3){const a=old.indices[f],b=old.indices[f+1],c=old.indices[f+2];insert(a,b);insert(b,c);insert(c,a);}
    current=p;
  }
  return current;
}
