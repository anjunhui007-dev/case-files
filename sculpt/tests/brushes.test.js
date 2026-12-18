import {SceneObject} from '../src/scene/scene.js?v=5';
import test from 'node:test';
import assert from 'node:assert/strict';
import {SculptMesh} from '../src/mesh/mesh.js';
import {primitive,SHAPES} from '../src/mesh/primitives.js';
import {History} from '../src/mesh/history.js';
import {BrushEngine} from '../src/brushes/brush.js';
import {resampleMesh} from '../src/mesh/resample.js';
import {normalizeProject,snapshotProject} from '../src/storage/project.js';
import {SoftwareRenderer} from '../src/core/software.js';
import {OrbitCamera} from '../src/camera/orbit.js';
const hit=(m,x=0,y=0)=>{const h={point:new Float32Array(3),normal:new Float32Array(3)};assert(m.pick([x,y,4],[0,0,-1],h));return h;};
const options={mode:'clay',radius:.26,strength:.7,frontOnly:true,symmetry:'none'};
const xyz=(m,v)=>m.positions.slice(v*3,v*3+3);
function positionsMap(p){const key=(x,y,z)=>[x,y,z].map(v=>Math.round(v*1e5)).join(',');const map=new Map();for(let j=0;j<p.length;j+=3)map.set(key(p[j],p[j+1],p[j+2]),j/3);return {key,map};}
test('X symmetry changes reflected real vertices identically and does not double the center',()=>{
  const m=new SculptMesh(5),h=hit(m,.42,.05),b=new BrushEngine(new History()),base=m.positions.slice(),{key,map}=positionsMap(base);
  const count=b.dab(m,h,{...options,symmetry:'x'});assert(count>0);let bilateral=0;
  for(let v=0;v<m.count;v++){
    const k=v*3,x=base[k],y=base[k+1],z=base[k+2],other=map.get(key(-x,y,z));assert.notEqual(other,undefined);
    const d=other*3;assert(Math.abs(m.positions[k]+m.positions[d])<3e-6);assert(Math.abs(m.positions[k+1]-m.positions[d+1])<3e-6);assert(Math.abs(m.positions[k+2]-m.positions[d+2])<3e-6);
    if(Math.abs(m.positions[k+2]-z)>1e-5&&Math.abs(x)>.2)bilateral++;
  }assert(bilateral>10);
  const a=new SculptMesh(5),c=new SculptMesh(5),brush=new BrushEngine(new History());brush.dab(a,hit(a),options);brush.dab(c,hit(c),{...options,symmetry:'x'});
  for(let k=0;k<a.positions.length;k++)assert(Math.abs(a.positions[k]-c.positions[k])<1e-6);
});
test('Y and Z reflections use the correct object-space axis',()=>{
  for(const axis of ['y','z']){
    const m=new SculptMesh(4),p=m.positions.slice(),b=new BrushEngine(new History()),h=hit(m,.12,.39);
    b.dab(m,h,{...options,symmetry:axis});const a=axis==='y'?1:2,{key,map}=positionsMap(p);let changed=0;
    for(let j=0;j<p.length;j+=3){const q=[p[j],p[j+1],p[j+2]];q[a]*=-1;const v=map.get(key(...q));assert.notEqual(v,undefined);
      for(let k=0;k<3;k++)assert(Math.abs(m.positions[j+k]-(k===a?-1:1)*m.positions[v*3+k])<3e-6);if(Math.abs(p[j+2]-m.positions[j+2])>1e-5)changed++;
    }assert(changed>5);
  }
});
test('painting and removing mask alters only protection and is exactly undoable',()=>{
  const m=new SculptMesh(5),hist=new History(),b=new BrushEngine(hist),base=m.positions.slice(),none=m.mask.slice(),faceStamp=m.faceStamp;
  hist.begin();assert(b.dab(m,hit(m,.25),{...options,mode:'mask',symmetry:'x'})>0);assert(hist.end(m));
  const painted=m.mask.slice();assert(m.maskedCount>0);assert.deepEqual(m.positions,base);assert.equal(m.faceStamp,faceStamp);
  assert(hist.undo(m));assert.deepEqual(m.mask,none);assert.equal(m.maskedCount,0);assert.equal(m.faceStamp,faceStamp);
  assert(hist.redo(m));assert.deepEqual(m.mask,painted);assert(m.maskedCount>0);
  hist.begin();assert(b.dab(m,hit(m,.25),{...options,mode:'unmask',symmetry:'x'})>0);assert(hist.end(m));assert(m.mask.reduce((a,b)=>a+b)<painted.reduce((a,b)=>a+b));
});
test('fully protected vertices cannot move under any deformation brush',()=>{
  const m=new SculptMesh(4),hist=new History(),b=new BrushEngine(hist);for(let v=0;v<m.count;v++)m.setMask(v,1);
  const base=m.positions.slice(),h=hit(m,.12);for(const mode of ['clay','dig','smooth','flatten']){hist.begin();assert.equal(b.dab(m,h,{...options,mode,symmetry:'x'}),0);assert(!hist.end(m));}
  hist.begin();assert.equal(b.startGrab(m,h,{...options,mode:'grab',symmetry:'x'}),0);assert.equal(b.moveGrab(m,[.2,.1,.3]),0);b.endGrab();assert(!hist.end(m));
  assert.deepEqual(m.positions,base);
});
test('flatten pulls local points toward tangent plane; distant geometry unchanged',()=>{
  const m=new SculptMesh(5),b=new BrushEngine(new History()),h=hit(m,.15,.05),ids=[...m.nearby(h.point,.4,h.normal,true)],before=m.positions.slice();
  const dist=p=>ids.reduce((sum,v)=>{const k=v*3;return sum+Math.abs((p[k]-h.point[0])*h.normal[0]+(p[k+1]-h.point[1])*h.normal[1]+(p[k+2]-h.point[2])*h.normal[2]);},0);
  assert(b.dab(m,h,{...options,mode:'flatten',radius:.4,strength:1})>0);assert(dist(m.positions)<dist(before));for(let v=0;v<m.count;v++)if(before[v*3+2]<0)assert.deepEqual(xyz(m,v),before.slice(v*3,v*3+3));
});
test('symmetric grab reflects the axis displacement and does not pull center seam sideways',()=>{
  const m=new SculptMesh(4),b=new BrushEngine(new History()),base=m.positions.slice(),h=hit(m,.3,.12),{key,map}=positionsMap(base);
  assert(b.startGrab(m,h,{...options,mode:'grab',symmetry:'x'})>0);assert(b.moveGrab(m,[.15,.1,.04])>0);b.endGrab();
  for(let j=0;j<base.length;j+=3){const v=map.get(key(-base[j],base[j+1],base[j+2]));assert(Math.abs(m.positions[j]+m.positions[v*3])<1e-6);assert(Math.abs(m.positions[j+1]-m.positions[v*3+1])<1e-6);}
});
test('all four base shapes are finite, closed and keep clean geometry on refinement',()=>{
  for(const shape of SHAPES){
    const m=new SculptMesh(3,null,shape),p=primitive(3,shape);assert.equal(m.shape,shape);assert.deepEqual(m.positions,p.positions);assert(m.normals.every(Number.isFinite));
    assert(m.normals.some(x=>Math.abs(x)>.2));
    const elevated=resampleMesh(m,4);assert.deepEqual(elevated.positions,primitive(4,shape).positions);assert(elevated.mask.every(x=>x===0));
    assert(m.indices.length===20*4**3*3);
  }
  const c=new SculptMesh(3,null,'cube');assert(Math.abs(c.positions[0]+.45117)<.04);let onFace=0;
  for(let j=0;j<c.positions.length;j+=3){const r=Math.max(...c.positions.slice(j,j+3).map(Math.abs));assert(Math.abs(r-.73)<1e-6);onFace++;}assert.equal(onFace,c.count);
});
test('mask and primitive survive refinement and version 1 / 2 project restoration',()=>{
  const old=new SculptMesh(3),v1=normalizeProject({version:1,level:3,positions:Array.from(old.positions)});const restored=new SculptMesh(v1.level,v1.positions,v1.shape,v1.mask);assert.equal(restored.maskedCount,0);assert.deepEqual(old.positions,restored.positions);
  const m=new SculptMesh(3,null,'cylinder');m.setMask(0,1);m.setMask(1,.5);const refined=resampleMesh(m,4);
  assert.equal(refined.mask[0],1);assert.equal(refined.mask[1],.5);assert(refined.mask.slice(m.count).some(x=>x>0&&x<1));
  const snapshot=snapshotProject(m),v2=normalizeProject(snapshot),again=new SculptMesh(v2.level,v2.positions,v2.shape,v2.mask);
  assert.equal(again.shape,'cylinder');assert.deepEqual(again.mask,m.mask);assert.deepEqual(again.positions,m.positions);
  assert.throws(()=>normalizeProject({...snapshot,mask:[1]}));assert.throws(()=>normalizeProject({...snapshot,shape:'invalid'}));
});
test('software renderer draws actual projected faces and mask colors in compatibility mode',()=>{
  const oldWindow=global.window;global.window={devicePixelRatio:1};
  try{
    const colors=new Set(),ctx={clearRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){colors.add(this.fillStyle);},stroke(){}};
    const canvas={clientWidth:640,clientHeight:480,width:640,height:480,getContext(){return ctx;}},r=new SoftwareRenderer(canvas),c=new OrbitCamera(),m=new SculptMesh(3);
    const obj=new SceneObject(m);r.setScene([obj]);c.update(r.resize());r.draw(c,obj);const plain=new Set(colors);assert(plain.size>10);
    for(let v=0;v<m.count;v++)m.setMask(v,1);colors.clear();r.draw(c,obj);assert([...colors].some(s=>{const [red,green,blue]=s.match(/\d+/g).map(Number);return blue>red&&blue>green;}));
    r.showMask=false;colors.clear();r.draw(c,obj);assert.deepEqual(colors,plain);
  }finally{global.window=oldWindow;}
});
