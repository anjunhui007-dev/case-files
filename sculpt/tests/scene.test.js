import test from 'node:test';
import assert from 'node:assert/strict';
import {SculptMesh} from '../src/mesh/mesh.js?v=5';
import {Scene,SceneObject,SceneHistory,joinObjects} from '../src/scene/scene.js?v=5';
import {symmetrySegments} from '../src/scene/guide.js?v=5';
import {snapshotScene,normalizeScene,snapshotProject,sceneOBJ} from '../src/storage/project.js?v=5';
import {blendWeight,blendAlpha,BrushEngine} from '../src/brushes/brush.js?v=5';
const near=(a,b,t=1e-5)=>assert(Math.abs(a-b)<t,`${a} != ${b}`);
test('mirror blend preserves exact center and has no first derivative cusp',()=>{
  near(blendWeight(.8,.8),.8);near(blendWeight(.8,0),.8);near(blendAlpha(.8,.8),.5);
  const eps=1e-5;
  const left=(blendWeight(.8-eps,.8+eps)-.8)/eps,right=(blendWeight(.8+eps,.8-eps)-.8)/eps;
  assert(Math.abs(left+right)<.01);
});
test('surface guide follows actual XYZ symmetry intersection after sculpt',()=>{
  const m=new SculptMesh(4);
  for(let axis=0;axis<3;axis++){const seg=symmetrySegments(m,axis);assert(seg.length>20);for(const s of seg){near(s.a[axis],0);near(s.b[axis],0);}}
  const h={point:new Float32Array(3),normal:new Float32Array(3)};assert(m.pick([0,0,4],[0,0,-1],h));
  const old=symmetrySegments(m,0),o=new SceneObject(m),history=new SceneHistory(new Scene([o])),brush=new BrushEngine(history);history.begin();brush.dab(m,h,{mode:'clay',radius:.4,strength:.8,frontOnly:true,symmetry:'x'});history.end(m);
  assert(m.geometryRevision>0);assert.notDeepEqual(symmetrySegments(m,0),old);
});
test('transforms invert correctly and scene picks nearest mesh in world distance',()=>{
  const m=new SculptMesh(3),a=new SceneObject(m,{position:[1,2,3],rotation:[35,-40,10],scale:2.4}),p=[.3,-.2,.6],local=a.local(a.world(p));
  p.forEach((v,k)=>near(v,local[k]));
  const x=new SceneObject(new SculptMesh(3),{position:[0,0,1],scale:.5}),y=new SceneObject(new SculptMesh(3),{position:[0,0,-1],scale:2}),scene=new Scene([y,x]);
  const hit={point:new Float32Array(3),normal:new Float32Array(3)};assert.equal(scene.pick([0,0,5],[0,0,-1],hit),x);near(hit.t,3.5,.03);
});
test('join keeps world shape, protection, correct indices and scene undo/redo',()=>{
  const a=new SceneObject(new SculptMesh(3),{position:[-1,1,0]}),b=new SceneObject(new SculptMesh(2,null,'cube'),{position:[2,0,1],rotation:[28,90,3],scale:.7});
  b.mesh.setMask(7,.8);const scene=new Scene([a,b]),history=new SceneHistory(scene),before=scene.snapshot(),joined=joinObjects(scene.objects,[.3,.1,0]);
  assert.equal(joined.mesh.count,a.mesh.count+b.mesh.count);near(joined.mesh.mask[a.mesh.count+7],.8);
  const old=b.world(b.mesh.positions.subarray(21,24)),next=joined.world(joined.mesh.positions.subarray((a.mesh.count+7)*3,(a.mesh.count+8)*3));old.forEach((v,k)=>near(v,next[k]));
  scene.restore({objects:[joined],activeId:joined.id});history.sceneAction(before);assert(history.undo());assert.equal(scene.objects.length,2);assert(history.redo());assert.equal(scene.active,joined);
  const out=normalizeScene(snapshotScene(scene));assert.deepEqual(out.active.mesh.indices,joined.mesh.indices);assert.deepEqual(out.active.mesh.positions,joined.mesh.positions);
});
test('v2 local data migrates, v3 preserves transforms and OBJ world positions',()=>{
  const m=new SculptMesh(2),legacy=normalizeScene(snapshotProject(m));assert.equal(legacy.objects.length,1);assert.deepEqual(legacy.active.mesh.positions,m.positions);
  const a=new SceneObject(m,{position:[2,3,4],rotation:[45,30,60],scale:1.2}),b=new SceneObject(new SculptMesh(2));const scene=new Scene([a,b],a.id),restored=normalizeScene(snapshotScene(scene));
  assert.equal(restored.active.id,a.id);assert.deepEqual(restored.active.transform(),a.transform());
  const obj=sceneOBJ(scene),first=obj.split('\n').find(s=>s.startsWith('v ')).split(' ').slice(1).map(Number);a.world(m.positions.subarray(0,3)).forEach((v,k)=>near(v,first[k]));
  assert.equal(obj.split('\n').filter(s=>s.startsWith('v ')).length,scene.count);
});
test('scene history interleaves stroke and transform without losing original part',()=>{
  const a=new SceneObject(new SculptMesh(2)),b=new SceneObject(new SculptMesh(2)),scene=new Scene([a,b]),h=new SceneHistory(scene);
  h.begin();h.record(a.mesh,0);a.mesh.setMask(0,.6);h.end(a.mesh);const before=b.transform();b.position[0]=2;b.update();h.transformAction(b,before);
  h.undo();assert.equal(b.position[0],0);h.undo();assert.equal(a.mesh.mask[0],0);h.redo();near(a.mesh.mask[0],.6);h.redo();assert.equal(b.position[0],2);
});
import {relaxSeam} from '../src/brushes/seam.js?v=5';
test('seam repair is local, respects masks and is undoable',()=>{
  const m=new SculptMesh(4),a=new SceneObject(m),h=new SceneHistory(new Scene([a]));let seam=-1,outside=-1;
  for(let v=0;v<m.count;v++){if(Math.abs(m.positions[v*3])<1e-6)seam=v;else if(Math.abs(m.positions[v*3])>.4)outside=v;}
  m.positions[seam*3+1]+=.15;m.update([seam]);m.setMask(seam,1);
  const original=m.positions.slice();h.begin();assert(relaxSeam(m,'x',h)>0);assert(h.end(m));
  assert.deepEqual(m.positions.slice(seam*3,seam*3+3),original.slice(seam*3,seam*3+3));assert.deepEqual(m.positions.slice(outside*3,outside*3+3),original.slice(outside*3,outside*3+3));h.undo();assert.deepEqual(m.positions,original);
});
