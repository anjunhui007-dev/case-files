// Smooth boundary blend for shared vertices of two static brush footprints.
// Both strokes start from the same overlapped vertex, so the seam is not
// displaced twice; the nearer footprint becomes dominant away from the plane.
function blendAlpha(a,b) {
  const max = Math.max(a,b);
  if(max<=1e-9)return .5;
  const t=Math.min(1,Math.abs(a-b)/(max*.5));
  return .5+.5*Math.sign(a-b)*t*t*(3-2*t);
}
function weight(p,off,center,r) {
  const d=Math.min(1,Math.hypot(p[off]-center[0],p[off+1]-center[1],p[off+2]-center[2])/Math.max(r,1e-8));
  return 1-4*d*d*d+3*d*d*d*d;
}
export function symmetricStaticStroke(tool, first, second) {
  const mesh=tool.getMesh(),a=first.getPickedVertices(),b=second.getPickedVertices();
  const mark=tool._caseSymMarks?.length===mesh.getNbVertices()?tool._caseSymMarks:(tool._caseSymMarks=new Uint8Array(mesh.getNbVertices()));
  for(const v of a)mark[v]=1;
  const overlap=[];for(const v of b)if(mark[v])overlap.push(v);
  for(const v of a)mark[v]=0;
  if(!overlap.length){tool.stroke(first,false);tool.stroke(second,true);return;}
  const p=mesh.getVertices(),c=mesh.getColors(),m=mesh.getMaterials();
  const arrays=[p,c,m],base=new Float32Array(overlap.length*9),after=new Float32Array(base.length),alpha=new Float32Array(overlap.length);
  const h1=first.getIntersectionPoint(),h2=second.getIntersectionPoint(),r1=Math.sqrt(first.getLocalRadius2()),r2=Math.sqrt(second.getLocalRadius2());
  for(let j=0;j<overlap.length;j++){const off=overlap[j]*3;alpha[j]=blendAlpha(weight(p,off,h1,r1),weight(p,off,h2,r2));for(let k=0;k<3;k++)base.set(arrays[k].subarray(off,off+3),j*9+k*3);}
  tool._main.getStateManager().pushVertices(Uint32Array.from(overlap));
  tool.stroke(first,false);
  for(let j=0;j<overlap.length;j++){const off=overlap[j]*3;for(let k=0;k<3;k++){const n=j*9+k*3;after.set(arrays[k].subarray(off,off+3),n);arrays[k].set(base.subarray(n,n+3),off);}}
  tool.stroke(second,true);
  for(let j=0;j<overlap.length;j++){const off=overlap[j]*3,t=alpha[j];for(let k=0;k<3;k++)for(let a=0;a<3;a++)arrays[k][off+a]=after[j*9+k*3+a]*t+arrays[k][off+a]*(1-t);}
  const ids=Uint32Array.from(overlap);
  mesh.updateGeometry(mesh.getFacesFromVertices(ids),ids);
  mesh.updateDuplicateColorsAndMaterials(ids);mesh.updateDrawArrays();
}
