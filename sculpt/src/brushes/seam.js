// Optional repair of a previously sculpted seam. A narrow, tapered band is
// relaxed by simultaneous tangential averaging; masked vertices remain fixed.
export function relaxSeam(mesh,axis,history,width=.10,iterations=3){
  const k={x:0,y:1,z:2}[axis];if(k===undefined)return 0;const p=mesh.positions,ids=[],next=new Float32Array(p.length),weights=new Float32Array(mesh.count);
  for(let v=0;v<mesh.count;v++){const t=Math.max(0,1-Math.abs(p[3*v+k])/width),w=t*t*(3-2*t)*(1-mesh.mask[v]);if(w>1e-5){weights[v]=w;ids.push(v);history.record(mesh,v);}}
  for(let n=0;n<iterations;n++){
    for(const v of ids){const i=v*3;let x=0,y=0,z=0,c=0;
      for(let j=mesh.offsets[v];j<mesh.offsets[v+1];j++){const f=mesh.faces[j]*3;for(let a=0;a<3;a++){const u=mesh.indices[f+a];if(u===v)continue;const q=u*3;x+=p[q];y+=p[q+1];z+=p[q+2];c++;}}
      const w=weights[v]*.48;next[i]=c?p[i]+(x/c-p[i])*w:p[i];next[i+1]=c?p[i+1]+(y/c-p[i+1])*w:p[i+1];next[i+2]=c?p[i+2]+(z/c-p[i+2])*w:p[i+2];
      // Preserve the exact plane and avoid dragging a side across the axis.
      next[i+k]=p[i+k];
    }
    for(const v of ids){const i=v*3;p[i]=next[i];p[i+1]=next[i+1];p[i+2]=next[i+2];}
  }
  mesh.update(ids);return ids.length;
}
