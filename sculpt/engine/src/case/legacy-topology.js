// Indexed icosphere: no duplicate seams or degenerate pole triangles.
export function sphere(level = 5) {
  level = Math.max(2, Math.min(6, Math.round(level)));
  const t=(1+Math.sqrt(5))/2, points=[-1,t,0,1,t,0,-1,-t,0,1,-t,0,0,-1,t,0,1,t,0,-1,-t,0,1,-t,t,0,-1,t,0,1,-t,0,-1,-t,0,1];
  for(let i=0;i<points.length;i+=3){const d=Math.hypot(points[i],points[i+1],points[i+2]);points[i]/=d;points[i+1]/=d;points[i+2]/=d;}
  let faces=[0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1];
  for(let n=0;n<level;n++){
    const cache=new Map(), next=[];
    const midpoint=(a,b)=>{
      const key=Math.min(a,b)*65536+Math.max(a,b);
      if(cache.has(key))return cache.get(key);
      let x=points[a*3]+points[b*3],y=points[a*3+1]+points[b*3+1],z=points[a*3+2]+points[b*3+2],d=Math.hypot(x,y,z);
      const v=points.length/3;points.push(x/d,y/d,z/d);cache.set(key,v);return v;
    };
    for(let i=0;i<faces.length;i+=3){
      const a=faces[i],b=faces[i+1],c=faces[i+2],ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);
      next.push(a,ab,ca,b,bc,ab,c,ca,bc,ab,bc,ca);
    }
    faces=next;
  }
  return {level,positions:new Float32Array(points),indices:new Uint32Array(faces)};
}
export function adjacency(indices, vertexCount) {
  const offsets=new Uint32Array(vertexCount+1);
  for(const v of indices)offsets[v+1]++;
  for(let i=1;i<offsets.length;i++)offsets[i]+=offsets[i-1];
  const cursor=offsets.slice(), faces=new Uint32Array(indices.length);
  for(let i=0;i<indices.length;i++)faces[cursor[indices[i]]++]=Math.floor(i/3);
  return {offsets,faces};
}
